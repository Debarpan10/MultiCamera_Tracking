"""
Video utilities — frame extraction, metadata reading, resize helpers.
"""
import cv2
import numpy as np
from pathlib import Path
from typing import Optional, Tuple, Generator
from loguru import logger


def get_video_metadata(video_path: str | Path) -> dict:
    """Return FPS, frame count, duration, and resolution of a video file."""
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise ValueError(f"Cannot open video: {video_path}")

    fps        = cap.get(cv2.CAP_PROP_FPS) or 25.0
    frame_cnt  = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    width      = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height     = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    duration   = frame_cnt / fps if fps > 0 else 0.0
    cap.release()

    return {
        "fps": fps,
        "frame_count": frame_cnt,
        "duration_seconds": round(duration, 2),
        "width": width,
        "height": height,
        "resolution": f"{width}x{height}",
    }


def frame_generator(
    video_path: str | Path,
    every_n: int = 1,
) -> Generator[Tuple[int, np.ndarray], None, None]:
    """
    Yield (frame_idx, frame_bgr) tuples from a video.
    `every_n=2` processes every other frame, etc.
    """
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise ValueError(f"Cannot open video: {video_path}")

    idx = 0
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        if idx % every_n == 0:
            yield idx, frame
        idx += 1

    cap.release()


def crop_bbox(
    frame: np.ndarray,
    x1: int,
    y1: int,
    x2: int,
    y2: int,
    min_size: int = 32,
) -> Optional[np.ndarray]:
    """
    Safely crop a bounding box from a frame.
    Returns None if the crop is too small or out of bounds.
    """
    h, w = frame.shape[:2]
    x1 = max(0, int(x1))
    y1 = max(0, int(y1))
    x2 = min(w, int(x2))
    y2 = min(h, int(y2))

    if (x2 - x1) < min_size or (y2 - y1) < min_size:
        return None

    return frame[y1:y2, x1:x2].copy()


def resize_for_reid(crop: np.ndarray, target_hw: Tuple[int, int] = (256, 128)) -> np.ndarray:
    """Resize a BGR crop to (H, W) expected by OSNet."""
    return cv2.resize(crop, (target_hw[1], target_hw[0]), interpolation=cv2.INTER_LINEAR)


def create_video_writer(
    output_path: str | Path,
    fps: float,
    width: int,
    height: int,
) -> cv2.VideoWriter:
    """Create an MP4 VideoWriter."""
    # Use avc1 (H.264) for browser compatibility
    fourcc = cv2.VideoWriter_fourcc(*"avc1")
    writer = cv2.VideoWriter(str(output_path), fourcc, fps, (width, height))
    if not writer.isOpened():
        raise RuntimeError(f"Failed to create VideoWriter at: {output_path}")
    return writer


def bgr_to_rgb(img: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
