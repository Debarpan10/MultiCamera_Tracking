"""
Processing Pipeline — orchestrates the full multi-camera ReID workflow.

Flow:
  1. For each camera (cam1 → cam2 → cam3) in order:
     a. Run YOLO detection + tracking frame-by-frame
     b. Extract ReID embedding for each unique local track
     c. Match against GlobalGallery → assign global_id
     d. Annotate frames → write annotated mp4
     e. Save thumbnail crops
  2. Build SessionResult with GlobalIdentity objects
  3. Broadcast WebSocket progress throughout
"""
from __future__ import annotations
import asyncio
import time
import uuid
import cv2
import numpy as np
from pathlib import Path
from typing import Dict, List, Optional, Callable, Awaitable
from loguru import logger

from config import settings
from core.detector import YOLODetector, TrackResult
from core.reid_extractor import ReIDExtractor
from core.gallery import GlobalGallery
from core.annotator import annotate_frame, draw_summary_overlay
from schemas.models import (
    SessionResult, SessionStatus, GlobalIdentity, CamSighting,
    CamStats, ValidationStatus, BoundingBox, Detection, WSMessage,
)
from utils.video_utils import get_video_metadata, frame_generator, create_video_writer
from utils.color_utils import extract_visual_description


# Type alias for WebSocket broadcast callback
BroadcastFn = Callable[[str, dict], Awaitable[None]]


class ProcessingSession:
    """
    Manages the full multi-camera processing pipeline for one session.
    """

    def __init__(
        self,
        session_id: str,
        model_size: str = "s",
        conf_threshold: float = 0.40,
        target_classes: Optional[List[int]] = None,
        reid_threshold: float = 0.55,
        cam_ids: Optional[List[str]] = None,
        broadcast: Optional[BroadcastFn] = None,
    ):
        self.session_id      = session_id
        self.model_size      = model_size
        self.conf_threshold  = conf_threshold
        self.target_classes  = target_classes or [0]
        self.reid_threshold  = reid_threshold
        self._broadcast      = broadcast

        self.upload_dir  = settings.UPLOAD_DIR / session_id
        self.output_dir  = settings.OUTPUT_DIR / session_id
        self.output_dir.mkdir(parents=True, exist_ok=True)
        (self.output_dir / "thumbnails").mkdir(exist_ok=True)

        self.gallery = GlobalGallery(similarity_threshold=reid_threshold)

        # Dynamic camera list from request, or default to cam1/2/3
        self.cam_order = cam_ids or ["cam1", "cam2", "cam3"]

        # Result containers
        self.cam_stats: Dict[str, CamStats] = {}
        self.all_detections: Dict[str, List[Detection]] = {}

        # Per-(cam, local_track_id) → (global_id, similarity, status)
        self._track_global: Dict[str, Dict[int, int]]   = {}   # cam → {ltid: gid}
        self._track_score:  Dict[str, Dict[int, float]] = {}   # cam → {ltid: score}
        self._track_status: Dict[str, Dict[int, str]]   = {}   # cam → {ltid: status}

        self.result: Optional[SessionResult] = None
        self.status = SessionStatus.pending

    # ── WebSocket helpers ─────────────────────────────────────────────────

    async def _emit(self, msg: dict):
        if self._broadcast:
            try:
                await self._broadcast(self.session_id, msg)
            except Exception as e:
                logger.warning(f"WS broadcast failed: {e}")

    # ── Main entry point ──────────────────────────────────────────────────

    async def run(self):
        """
        Run the full pipeline asynchronously. Heavy CV work is offloaded to
        a thread pool via asyncio.get_event_loop().run_in_executor().
        """
        loop = asyncio.get_event_loop()
        self.status = SessionStatus.processing
        t0 = time.perf_counter()

        await self._emit({
            "type": "progress", "session_id": self.session_id,
            "stage": "started", "message": "Pipeline started",
        })

        try:
            self.num_uploaded_cams = sum(1 for cam_id in self.cam_order if self._find_video(cam_id) is not None)
            logger.info(f"Session {self.session_id} has {self.num_uploaded_cams} uploaded cameras.")

            tasks = []
            valid_cams = []

            for cam_id in self.cam_order:
                video_path = self._find_video(cam_id)
                if video_path is None:
                    logger.warning(f"No video found for {cam_id} — skipping.")
                    continue
                valid_cams.append((cam_id, video_path))

            for cam_id, video_path in valid_cams:
                logger.info(f"Processing {cam_id} from {video_path}")
                await self._emit({
                    "type": "progress", "session_id": self.session_id,
                    "stage": f"starting_{cam_id}",
                    "cam_id": cam_id,
                    "message": f"Starting parallel detection on {cam_id}",
                })

                # Queue CPU-intensive processing in thread pool
                tasks.append(
                    loop.run_in_executor(
                        None,
                        self._process_camera,
                        cam_id,
                        video_path,
                        loop,
                    )
                )

            # Run all cameras in parallel and wait for completion
            if tasks:
                results = await asyncio.gather(*tasks)

                for stats in results:
                    self.cam_stats[stats.cam_id] = stats
                    await self._emit({
                        "type": "progress", "session_id": self.session_id,
                        "stage": f"done_{stats.cam_id}",
                        "cam_id": stats.cam_id,
                        "message": f"{stats.cam_id} complete — {stats.unique_local_tracks} tracks",
                        "global_ids_count": len(self.gallery.get_all_entries()),
                    })

            # Build final result
            self.result = self._build_result(time.perf_counter() - t0)
            self.status = SessionStatus.done

            await self._emit({
                "type": "result",
                "session_id": self.session_id,
                "stage": "done",
                "message": "Processing complete",
                "data": {
                    "total_global_ids": self.result.total_global_ids,
                    "cross_cam_matches": self.result.cross_cam_matches,
                },
            })

        except Exception as e:
            logger.exception(f"Pipeline error for session {self.session_id}: {e}")
            self.status = SessionStatus.error
            self.result = SessionResult(
                session_id=self.session_id,
                status=SessionStatus.error,
                model_size=self.model_size,
                error_message=str(e),
            )
            await self._emit({
                "type": "error", "session_id": self.session_id,
                "message": str(e),
            })

    # ── Per-camera processing (runs in executor/thread) ───────────────────

    def _process_camera(self, cam_id: str, video_path: Path, loop: asyncio.AbstractEventLoop) -> CamStats:
        """
        Full per-camera pipeline:
          detect → reid → gallery match → annotate → write video
        """
        meta    = get_video_metadata(video_path)
        fps     = meta["fps"]
        width   = meta["width"]
        height  = meta["height"]
        n_frames = meta["frame_count"]

        stats = CamStats(
            cam_id=cam_id,
            total_frames=n_frames,
            processing_time_sec=0.0,
        )

        detector = YOLODetector(
            model_size=self.model_size,
            cam_id=cam_id,
            conf=self.conf_threshold,
            target_classes=self.target_classes,
        )

        reid = ReIDExtractor.get_instance()

        out_video_path = self.output_dir / f"{cam_id}_annotated.mp4"
        writer = create_video_writer(str(out_video_path), fps, width, height)

        self._track_global[cam_id] = {}
        self._track_score[cam_id]  = {}
        self._track_status[cam_id] = {}

        t0 = time.perf_counter()
        processed = 0
        total_dets = 0
        unique_tids = set()

        for frame_idx, frame in frame_generator(video_path, every_n=settings.PROCESS_EVERY_N_FRAMES):
            tracks: List[TrackResult] = detector.track_frame(frame, frame_idx)
            total_dets += len(tracks)
            processed  += 1

            for t in tracks:
                unique_tids.add(t.local_track_id)

                # Only extract ReID for new or infrequent tracks to save compute
                ltid = t.local_track_id
                already_assigned = ltid in self._track_global[cam_id]

                if t.crop is not None and not already_assigned:
                    embedding = reid.extract(t.crop)
                    if embedding is not None:
                        thumb_path = self._save_thumbnail(cam_id, ltid, frame_idx, t.crop)
                        
                        desc = extract_visual_description(t.crop, t.class_name)

                        gid, score, is_new = self.gallery.match_or_register(
                            embedding=embedding,
                            cam_id=cam_id,
                            local_track_id=ltid,
                            class_id=t.class_id,
                            class_name=t.class_name,
                            confidence=t.confidence,
                            thumbnail_path=thumb_path,
                            is_fallback=reid.is_fallback,
                            description=desc
                        )
                        self._track_global[cam_id][ltid] = gid
                        self._track_score[cam_id][ltid]  = score

                        # Validation status: match if seen in ALL uploaded cameras
                        gallery_entry = self.gallery.get_entry(gid)
                        if gallery_entry and len(gallery_entry.cam_local_ids) == self.num_uploaded_cams:
                            status = "match"
                        else:
                            status = "mismatch"
                        self._track_status[cam_id][ltid] = status

                elif already_assigned:
                    # Update gallery with new crop sample every 30 frames
                    if t.crop is not None and frame_idx % 30 == 0:
                        embedding = reid.extract(t.crop)
                        if embedding is not None:
                            gid = self._track_global[cam_id][ltid]
                            self.gallery.match_or_register(
                                embedding=embedding,
                                cam_id=cam_id,
                                local_track_id=ltid,
                                class_id=t.class_id,
                                class_name=t.class_name,
                                confidence=t.confidence,
                                is_fallback=reid.is_fallback
                            )
                            # Re-check cross-cam status
                            entry = self.gallery.get_entry(gid)
                            if entry and len(entry.cam_local_ids) == self.num_uploaded_cams:
                                self._track_status[cam_id][ltid] = "match"
                            else:
                                self._track_status[cam_id][ltid] = "mismatch"

            # Annotate frame
            annotated = annotate_frame(
                frame, tracks,
                self._track_global[cam_id],
                self._track_status[cam_id],
                self._track_score[cam_id],
                track_to_is_target={},
                cam_label=cam_id.upper(),
                is_fallback=reid.is_fallback
            )
            annotated = draw_summary_overlay(annotated, {
                "total_detections": total_dets,
                "global_ids": len(self.gallery.get_all_entries()),
                "cross_cam_matches": self.gallery.cross_cam_match_count(),
            })
            writer.write(annotated)

            # Progress callback every 50 frames
            if processed % 50 == 0:
                pct = (frame_idx / max(n_frames, 1)) * 100
                asyncio.run_coroutine_threadsafe(
                    self._emit({
                        "type": "progress",
                        "session_id": self.session_id,
                        "stage": f"processing_{cam_id}",
                        "cam_id": cam_id,
                        "frame_idx": frame_idx,
                        "total_frames": n_frames,
                        "progress_pct": round(pct, 1),
                        "detections_count": total_dets,
                        "global_ids_count": len(self.gallery.get_all_entries()),
                        "message": f"{cam_id} frame {frame_idx}/{n_frames} ({pct:.0f}%)",
                    }),
                    loop,
                )

        writer.release()
        
        # Send final 100% progress update
        asyncio.run_coroutine_threadsafe(
            self._emit({
                "type": "progress",
                "session_id": self.session_id,
                "stage": f"processing_{cam_id}",
                "cam_id": cam_id,
                "frame_idx": n_frames,
                "total_frames": n_frames,
                "progress_pct": 100.0,
                "detections_count": total_dets,
                "global_ids_count": len(self.gallery.get_all_entries()),
                "message": f"{cam_id} complete — {n_frames}/{n_frames} (100%)",
            }),
            loop,
        )
        elapsed = time.perf_counter() - t0

        stats.processed_frames      = processed
        stats.total_detections      = total_dets
        stats.unique_local_tracks   = len(unique_tids)
        stats.annotated_video_path  = str(out_video_path)
        stats.processing_time_sec   = round(elapsed, 2)

        logger.success(
            f"[{cam_id}] Done in {elapsed:.1f}s — "
            f"{processed} frames, {len(unique_tids)} unique tracks"
        )
        return stats

    # ── Helpers ───────────────────────────────────────────────────────────

    def _find_video(self, cam_id: str) -> Optional[Path]:
        """Find the uploaded video for a given cam_id."""
        for ext in [".mp4", ".avi", ".mov", ".mkv", ".webm"]:
            p = self.upload_dir / f"{cam_id}{ext}"
            if p.exists():
                return p
        return None

    def _save_thumbnail(
        self, cam_id: str, local_tid: int, frame_idx: int, crop: np.ndarray
    ) -> str:
        """Save a crop thumbnail and return a relative path."""
        thumb_dir = self.output_dir / "thumbnails" / cam_id
        thumb_dir.mkdir(parents=True, exist_ok=True)
        fname = f"tid{local_tid}_f{frame_idx}.jpg"
        fpath = thumb_dir / fname
        resized = cv2.resize(crop, (80, 160))
        cv2.imwrite(str(fpath), resized)
        return str(fpath.relative_to(settings.OUTPUT_DIR))

    def _build_result(self, elapsed: float) -> SessionResult:
        """Construct the final SessionResult from gallery entries."""
        entries = self.gallery.get_all_entries()
        global_ids: List[GlobalIdentity] = []

        first_cam = self.cam_order[0]
        num_uploaded_cams = sum(1 for cid in self.cam_order if self._find_video(cid) is not None)

        for entry in entries:
            cam_sightings: Dict[str, CamSighting] = {}

            for cam_id in self.cam_order:
                if cam_id not in entry.cam_local_ids:
                    continue

                frame_count = entry.frame_counts.get(cam_id, 0)
                conf_sum    = entry.conf_sums.get(cam_id, 0.0)
                avg_conf    = conf_sum / max(frame_count, 1)

                # Get best similarity score for this cam from gallery
                best_score = entry.cam_scores.get(cam_id, 0.0)

                # Validation status: match if seen in all uploaded cameras, else mismatch
                if len(entry.cam_local_ids) == num_uploaded_cams:
                    v_status = ValidationStatus.match
                else:
                    v_status = ValidationStatus.mismatch

                thumb_paths = [
                    "/api/thumbnails/" + p.replace("\\", "/")
                    for p in entry.thumbnail_paths.get(cam_id, [])
                ]

                local_tids = entry.cam_local_ids[cam_id]
                cam_sightings[cam_id] = CamSighting(
                    cam_id=cam_id,
                    local_track_ids=local_tids,
                    frame_count=frame_count,
                    avg_confidence=round(avg_conf, 3),
                    similarity_score=round(best_score, 3),
                    validation_status=v_status,
                    thumbnail_paths=thumb_paths,
                )

            confirmed_cams = [
                cam for cam, s in cam_sightings.items()
                if s.validation_status == ValidationStatus.match
            ]

            global_ids.append(GlobalIdentity(
                global_id=entry.global_id,
                class_name=entry.class_name,
                class_id=entry.class_id,
                first_seen_cam=entry.first_cam,
                cam_sightings=cam_sightings,
                total_detections=sum(entry.frame_counts.values()),
                confirmed_cameras=confirmed_cams,
                description=entry.description,
            ))

        return SessionResult(
            session_id=self.session_id,
            status=SessionStatus.done,
            model_size=self.model_size,
            completed_at=time.time(),
            global_identities=global_ids,
            cam_stats=self.cam_stats,
            total_global_ids=len(global_ids),
            cross_cam_matches=self.gallery.cross_cam_match_count(),
        )
