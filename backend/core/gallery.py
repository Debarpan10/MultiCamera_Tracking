"""
Global Identity Gallery — thread-safe cross-camera identity matching engine.

Logic:
  • Each detected object in each camera gets a local track_id from YOLO.
  • When a new (cam_id, local_track_id) pair is presented with an embedding,
    we compare against the gallery of known global identities.
  • If cosine similarity > threshold  → assign existing global_id (VALIDATED).
  • Otherwise → register a new global_id.
  • The gallery stores a rolling mean embedding per global_id for stability.
"""
from __future__ import annotations
import threading
import numpy as np
from typing import Dict, List, Optional, Tuple
from collections import defaultdict
from dataclasses import dataclass, field
from loguru import logger

from config import settings


@dataclass
class GalleryEntry:
    global_id: int
    class_id: int
    class_name: str
    first_cam: str
    # Rolling mean embedding
    embeddings: List[np.ndarray] = field(default_factory=list)
    mean_embedding: Optional[np.ndarray] = None
    # Sightings map: cam_id -> list of local_track_ids
    cam_local_ids: Dict[str, List[int]] = field(default_factory=lambda: defaultdict(list))
    frame_counts: Dict[str, int] = field(default_factory=lambda: defaultdict(int))
    conf_sums:   Dict[str, float] = field(default_factory=lambda: defaultdict(float))
    thumbnail_paths: Dict[str, List[str]] = field(default_factory=lambda: defaultdict(list))
    cam_scores:      Dict[str, float]     = field(default_factory=lambda: defaultdict(float))
    description: str = ""

    def update_embedding(self, new_emb: np.ndarray):
        self.embeddings.append(new_emb)
        if len(self.embeddings) > settings.REID_GALLERY_MAX_PER_ID:
            self.embeddings.pop(0)
        stack = np.stack(self.embeddings)
        mean  = stack.mean(axis=0)
        norm  = np.linalg.norm(mean)
        self.mean_embedding = mean / norm if norm > 0 else mean


class GlobalGallery:
    """
    Thread-safe global identity gallery.
    Maintains a registry of known identities across all cameras.
    """

    def __init__(self, similarity_threshold: float = None):
        self._lock       = threading.Lock()
        self._entries: Dict[int, GalleryEntry] = {}
        self._next_id    = 1
        self.threshold   = similarity_threshold or settings.REID_SIMILARITY_THRESHOLD
        # Cache: (cam_id, local_track_id) -> global_id  for quick lookups
        self._track_map: Dict[Tuple[str, int], int] = {}

    def reset(self):
        """Clear the gallery for a new processing session."""
        with self._lock:
            self._entries.clear()
            self._track_map.clear()
            self._next_id = 1

    # ── Core API ──────────────────────────────────────────────────────────



    def match_or_register(
        self,
        embedding: np.ndarray,
        cam_id: str,
        local_track_id: int,
        class_id: int,
        class_name: str,
        confidence: float,
        thumbnail_path: Optional[str] = None,
        is_fallback: bool = False,
        description: str = "",
    ) -> Tuple[int, float, bool]:
        """
        Find the best matching global identity or create a new one.

        Returns:
            (global_id, similarity_score, is_new_identity)
        """
        # Dynamic threshold: be much stricter if using crude fallback embeddings
        effective_threshold = 0.75 if is_fallback else self.threshold

        with self._lock:
            # Fast path: already seen this (cam, local_tid) pair
            cache_key = (cam_id, local_track_id)
            if cache_key in self._track_map:
                gid   = self._track_map[cache_key]
                entry = self._entries[gid]
                entry.frame_counts[cam_id] += 1
                entry.conf_sums[cam_id]    += confidence
                # Update gallery embedding with new sample
                entry.update_embedding(embedding)
                return gid, 1.0, False

            # Find best match across gallery
            best_gid   = -1
            best_score = -1.0

            if self._entries:
                candidates = [
                    (gid, e)
                    for gid, e in self._entries.items()
                    if e.class_id == class_id and e.mean_embedding is not None
                ]
                for gid, entry in candidates:
                    score = float(np.dot(embedding, entry.mean_embedding))
                    if score > best_score:
                        best_score = score
                        best_gid   = gid

            if best_score >= effective_threshold and best_gid >= 0:
                # ✓ Match found — assign existing global ID
                gid   = best_gid
                entry = self._entries[gid]
                is_new = False
            else:
                # New identity
                gid = self._next_id
                self._next_id += 1
                entry = GalleryEntry(
                    global_id=gid,
                    class_id=class_id,
                    class_name=class_name,
                    first_cam=cam_id,
                    description=description,
                )
                self._entries[gid] = entry
                is_new = True
                best_score = 1.0

            # Update entry
            self._track_map[cache_key] = gid
            if local_track_id not in entry.cam_local_ids[cam_id]:
                entry.cam_local_ids[cam_id].append(local_track_id)
            entry.frame_counts[cam_id] += 1
            entry.conf_sums[cam_id]    += confidence
            entry.update_embedding(embedding)
            # Store maximum similarity score for this camera sighting
            entry.cam_scores[cam_id] = max(entry.cam_scores[cam_id], best_score)
            if thumbnail_path:
                if len(entry.thumbnail_paths[cam_id]) < 5:
                    entry.thumbnail_paths[cam_id].append(thumbnail_path)

            return gid, best_score, is_new

    def get_global_id(self, cam_id: str, local_track_id: int) -> Optional[int]:
        with self._lock:
            return self._track_map.get((cam_id, local_track_id))

    def get_all_entries(self) -> List[GalleryEntry]:
        with self._lock:
            return list(self._entries.values())

    def get_entry(self, global_id: int) -> Optional[GalleryEntry]:
        with self._lock:
            return self._entries.get(global_id)

    def cross_cam_match_count(self) -> int:
        """Number of global IDs seen in more than one camera."""
        with self._lock:
            return sum(
                1 for e in self._entries.values()
                if len(e.cam_local_ids) > 1
            )

    def summary(self) -> dict:
        with self._lock:
            return {
                "total_global_ids": len(self._entries),
                "cross_cam_matches": self.cross_cam_match_count(),
                "identities": [
                    {
                        "global_id": e.global_id,
                        "class_name": e.class_name,
                        "cameras_seen": list(e.cam_local_ids.keys()),
                        "frame_counts": dict(e.frame_counts),
                    }
                    for e in self._entries.values()
                ],
            }
