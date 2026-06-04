"""
Frame Annotator — draws bounding boxes, track IDs, global IDs, and validation
status on frames, then writes annotated videos.
"""
from __future__ import annotations
import cv2
import numpy as np
from typing import Dict, List, Optional, Tuple

from core.detector import TrackResult


# Color palette for global IDs (HSV → BGR)
def _id_color(global_id: int) -> Tuple[int, int, int]:
    hue = (global_id * 37) % 180   # spread hues evenly
    hsv = np.uint8([[[hue, 220, 240]]])
    bgr = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)[0][0]
    return (int(bgr[0]), int(bgr[1]), int(bgr[2]))


STATUS_COLORS = {
    "match":     (45, 218, 255),   # gold/yellow
    "confirmed": (0, 220, 100),   # green
    "pending":   (0, 165, 255),   # orange
    "unknown":   (100, 100, 100), # grey
}

FONT       = cv2.FONT_HERSHEY_DUPLEX
FONT_SCALE = 0.55
THICKNESS  = 2


def annotate_frame(
    frame: np.ndarray,
    tracks: List[TrackResult],
    track_to_global: Dict[int, int],
    track_to_status: Dict[int, str],
    track_to_score: Dict[int, float],
    track_to_is_target: Dict[int, bool] = None,
    cam_label: str = "",
    is_fallback: bool = False,
) -> np.ndarray:
    """
    Draw bounding boxes + labels on a copy of `frame`.

    Args:
        frame:            BGR frame.
        tracks:           YOLO TrackResult objects for this frame.
        track_to_global:  local_track_id → global_id.
        track_to_status:  local_track_id → "match"|"confirmed"|"pending"|"unknown".
        track_to_score:   local_track_id → similarity score.
        track_to_is_target: Flags for specialized highlight.
        cam_label:        camera label overlay (top-left corner).
        is_fallback:      If True, overlays a "Low Precision ReID" warning.
    Returns:
        Annotated BGR frame copy.
    """
    out = frame.copy()

    # Camera label overlay
    if cam_label:
        cv2.rectangle(out, (0, 0), (160, 28), (20, 20, 20), -1)
        cv2.putText(out, cam_label, (6, 20), FONT, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
        
    # ReID Status warning
    if is_fallback:
        cv2.putText(
            out, "LOW PRECISION ReID (Histogram Fallback)", 
            (frame.shape[1] - 320, 20), FONT, 0.4, (0, 0, 255), 1, cv2.LINE_AA
        )

    for t in tracks:
        gid    = track_to_global.get(t.local_track_id, -1)
        status = track_to_status.get(t.local_track_id, "unknown")
        score  = track_to_score.get(t.local_track_id, 0.0)
        is_target = track_to_is_target and track_to_is_target.get(t.local_track_id, False)

        if is_target:
            color = (0, 0, 255)  # Bright Red for targets
            box_thick = THICKNESS + 2
        elif status == "match":
            color = STATUS_COLORS["match"]
            box_thick = THICKNESS + 2
        else:
            color = _id_color(gid) if gid >= 0 else (120, 120, 120)
            box_thick = THICKNESS

        x1, y1, x2, y2 = int(t.x1), int(t.y1), int(t.x2), int(t.y2)

        # Outer box
        cv2.rectangle(out, (x1, y1), (x2, y2), color, box_thick)
        if status == "match":
            # Add a subtle inner border for a premium feel
            cv2.rectangle(out, (x1 + 3, y1 + 3), (x2 - 3, y2 - 3), (255, 255, 255), 1)

        # Label background
        label_top    = max(y1 - 36, 0)
        label_bottom = y1
        cv2.rectangle(out, (x1, label_top), (x2, label_bottom), color, -1)

        # Main label: class + global ID
        if is_target:
            main_text = f"TARGET GID#{gid}"
        elif status == "match":
            main_text = f"[MATCH] GID#{gid}"
        elif gid >= 0:
            main_text = f"{t.class_name}  GID#{gid}"
        else:
            main_text = f"{t.class_name}  T#{t.local_track_id}"

        cv2.putText(
            out, main_text,
            (x1 + 4, label_bottom - 20),
            FONT, FONT_SCALE, (0, 0, 0) if status == "match" else (255, 255, 255), 1, cv2.LINE_AA
        )

        # Sub-label: conf + similarity + status
        status_char = {"match": "★", "confirmed": "✓", "pending": "~", "unknown": "?"}.get(status, "?")
        sub_text    = f"conf:{t.confidence:.2f}  sim:{score:.2f}  {status_char}"
        cv2.putText(
            out, sub_text,
            (x1 + 4, label_bottom - 5),
            FONT, 0.38, (20, 20, 20) if status == "match" else (230, 230, 230), 1, cv2.LINE_AA
        )

        # Status indicator dot (bottom-right of box)
        dot_color = STATUS_COLORS.get(status, (100, 100, 100))
        cv2.circle(out, (x2 - 8, y2 - 8), 6, dot_color, -1)

    return out


def draw_summary_overlay(frame: np.ndarray, stats: dict) -> np.ndarray:
    """
    Draw a translucent summary panel on the top-right of the frame.
    `stats` keys: total_detections, global_ids, cross_cam_matches
    """
    out = frame.copy()
    h, w = out.shape[:2]
    panel_w, panel_h = 230, 80
    overlay = out[8: 8 + panel_h, w - panel_w - 8: w - 8].copy()
    cv2.rectangle(overlay, (0, 0), (panel_w, panel_h), (10, 10, 10), -1)
    alpha = 0.55
    cv2.addWeighted(overlay, alpha, out[8: 8 + panel_h, w - panel_w - 8: w - 8], 1 - alpha, 0,
                    out[8: 8 + panel_h, w - panel_w - 8: w - 8])

    lines = [
        f"Detections : {stats.get('total_detections', 0)}",
        f"Global IDs : {stats.get('global_ids', 0)}",
        f"Cross-cam  : {stats.get('cross_cam_matches', 0)}",
    ]
    for i, line in enumerate(lines):
        cv2.putText(
            out, line,
            (w - panel_w - 4, 28 + i * 20),
            FONT, 0.45, (200, 240, 255), 1, cv2.LINE_AA
        )

    return out
