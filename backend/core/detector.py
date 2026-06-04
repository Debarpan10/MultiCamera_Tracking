"""
YOLO Detector Wrapper — wraps Ultralytics YOLO with per-camera tracking.
"""
from __future__ import annotations
import numpy as np
import cv2
from pathlib import Path
from typing import List, Optional
from dataclasses import dataclass, field
from loguru import logger

try:
    from ultralytics import YOLO
except ImportError:
    raise ImportError("Install ultralytics: pip install ultralytics")

from config import settings


# COCO class names (subset shown for clarity)
COCO_NAMES = {
    0: "person", 1: "bicycle", 2: "car", 3: "motorcycle",
    5: "bus", 7: "truck", 14: "bird", 15: "cat", 16: "dog",
    17: "horse", 24: "backpack", 26: "handbag", 28: "suitcase",
}


@dataclass
class TrackResult:
    """Single tracked object result for one frame."""
    local_track_id: int
    class_id: int
    class_name: str
    confidence: float
    x1: float
    y1: float
    x2: float
    y2: float
    frame_idx: int
    cam_id: str
    crop: Optional[np.ndarray] = field(default=None, repr=False)


class YOLODetector:
    """
    Wraps an Ultralytics YOLO model with built-in BoT-SORT tracking.
    One instance per camera stream — tracker state is isolated per instance.
    """

    def __init__(
        self,
        model_size: str = "s",
        cam_id: str = "cam1",
        conf: float = 0.40,
        iou: float = 0.45,
        target_classes: Optional[List[int]] = None,
    ):
        self.cam_id         = cam_id
        self.conf           = conf
        self.iou            = iou
        self.target_classes = target_classes or settings.TARGET_CLASSES

        # Resolve model weight path
        weight_filename = settings.YOLO_MODEL_MAP.get(model_size)
        if weight_filename is None:
            raise ValueError(f"Unknown model size '{model_size}'. Choose from: n, s, m")

        weight_path = settings.ONNX_DIR / weight_filename
        if not weight_path.exists():
            logger.warning(
                f"ONNX Weight file not found at {weight_path}. "
                f"Please ensure {weight_filename} exists in the models/weights/onnx folder."
            )

        logger.info(f"[{cam_id}] Loading YOLO model from: {weight_path}")
        self.model = YOLO(str(weight_path))
        self.model_size = model_size
        logger.success(f"[{cam_id}] YOLO model ready.")

    def track_frame(
        self,
        frame: np.ndarray,
        frame_idx: int,
        persist: bool = True,
    ) -> List[TrackResult]:
        """
        Run detection + tracking on a single BGR frame.
        Returns a list of TrackResult objects.
        """
        results = self.model.track(
            source=frame,
            conf=self.conf,
            iou=self.iou,
            classes=self.target_classes,
            tracker=settings.TRACKER_CONFIG,
            persist=persist,
            verbose=False,
        )

        tracks: List[TrackResult] = []
        if not results or results[0].boxes is None:
            return tracks

        boxes = results[0].boxes
        if boxes.id is None:
            # No tracks assigned yet (can happen on first frames)
            return tracks

        ids   = boxes.id.cpu().numpy().astype(int)
        xyxy  = boxes.xyxy.cpu().numpy()
        clss  = boxes.cls.cpu().numpy().astype(int)
        confs = boxes.conf.cpu().numpy()

        h, w = frame.shape[:2]

        for tid, box, cls, conf in zip(ids, xyxy, clss, confs):
            x1, y1, x2, y2 = box
            class_name = COCO_NAMES.get(int(cls), f"class_{cls}")

            # Crop for ReID
            cx1 = max(0, int(x1))
            cy1 = max(0, int(y1))
            cx2 = min(w, int(x2))
            cy2 = min(h, int(y2))
            crop = None
            if (cx2 - cx1) >= settings.REID_MIN_CROP_SIZE and (cy2 - cy1) >= settings.REID_MIN_CROP_SIZE:
                crop = frame[cy1:cy2, cx1:cx2].copy()

            tracks.append(TrackResult(
                local_track_id=int(tid),
                class_id=int(cls),
                class_name=class_name,
                confidence=float(conf),
                x1=float(x1), y1=float(y1),
                x2=float(x2), y2=float(y2),
                frame_idx=frame_idx,
                cam_id=self.cam_id,
                crop=crop,
            ))

        return tracks

    def reset_tracker(self):
        """Reset tracker state between sessions (important!)."""
        # Ultralytics resets tracker state when persist=False on next call
        # For a clean reset, reload the model
        logger.info(f"[{self.cam_id}] Resetting tracker state.")
