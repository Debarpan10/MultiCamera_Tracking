"""
Pydantic schemas — request/response models shared across the API.
"""
from __future__ import annotations
from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, Field
import time


# ──────────────────────────────────────────────────────────────────────────────
# Enums
# ──────────────────────────────────────────────────────────────────────────────

class ModelSize(str, Enum):
    nano   = "n"
    small  = "s"
    medium = "m"


class CamID(str, Enum):
    cam1 = "cam1"
    cam2 = "cam2"
    cam3 = "cam3"
    cam4 = "cam4"
    cam5 = "cam5"
    cam6 = "cam6"



class SessionStatus(str, Enum):
    pending    = "pending"
    processing = "processing"
    done       = "done"
    error      = "error"


class ValidationStatus(str, Enum):
    match     = "match"
    mismatch  = "mismatch"
    unknown   = "unknown"


# ──────────────────────────────────────────────────────────────────────────────
# Upload
# ──────────────────────────────────────────────────────────────────────────────

class UploadResponse(BaseModel):
    session_id: str
    cam_id: str
    filename: str
    file_size_mb: float
    duration_seconds: Optional[float] = None
    fps: Optional[float] = None
    resolution: Optional[str] = None
    message: str = "Upload successful"


# ──────────────────────────────────────────────────────────────────────────────
# Processing
# ──────────────────────────────────────────────────────────────────────────────

class ProcessRequest(BaseModel):
    session_id: str
    model_size: ModelSize = ModelSize.small
    conf_threshold: float = Field(default=0.40, ge=0.1, le=0.95)
    target_classes: List[int] = Field(default=[0])   # 0=person
    reid_threshold: float = Field(default=0.55, ge=0.1, le=0.99)
    cam_ids: List[str] = Field(default=["cam1", "cam2", "cam3"])


class ProcessResponse(BaseModel):
    session_id: str
    status: SessionStatus
    message: str


# ──────────────────────────────────────────────────────────────────────────────
# Detection & Tracking
# ──────────────────────────────────────────────────────────────────────────────

class BoundingBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float


class Detection(BaseModel):
    local_track_id: int
    global_id: Optional[int] = None
    class_id: int
    class_name: str
    confidence: float
    bbox: BoundingBox
    frame_idx: int
    cam_id: str


class CamSighting(BaseModel):
    """Summary of how an identity appeared in one camera."""
    cam_id: str
    local_track_ids: List[int] = []
    frame_count: int = 0
    avg_confidence: float = 0.0
    similarity_score: float = 0.0          # how similar to gallery embedding
    validation_status: ValidationStatus = ValidationStatus.unknown
    thumbnail_paths: List[str] = []         # relative paths to saved crops


class GlobalIdentity(BaseModel):
    global_id: int
    class_name: str
    class_id: int
    first_seen_cam: str
    cam_sightings: Dict[str, CamSighting] = {}
    total_detections: int = 0
    description: str = ""
    confirmed_cameras: List[str] = []



# ──────────────────────────────────────────────────────────────────────────────
# Results
# ──────────────────────────────────────────────────────────────────────────────

class CamStats(BaseModel):
    cam_id: str
    total_frames: int = 0
    processed_frames: int = 0
    total_detections: int = 0
    unique_local_tracks: int = 0
    annotated_video_path: Optional[str] = None
    processing_time_sec: float = 0.0


class SessionResult(BaseModel):
    session_id: str
    status: SessionStatus
    model_size: str
    created_at: float = Field(default_factory=time.time)
    completed_at: Optional[float] = None
    global_identities: List[GlobalIdentity] = []
    cam_stats: Dict[str, CamStats] = {}
    total_global_ids: int = 0
    cross_cam_matches: int = 0
    error_message: Optional[str] = None


# ──────────────────────────────────────────────────────────────────────────────
# WebSocket Messages
# ──────────────────────────────────────────────────────────────────────────────

class WSMessage(BaseModel):
    type: str                              # "progress" | "result" | "error"
    session_id: str
    stage: Optional[str] = None           # "detecting_cam1" | "reid" | "done"
    cam_id: Optional[str] = None
    frame_idx: Optional[int] = None
    total_frames: Optional[int] = None
    progress_pct: Optional[float] = None
    detections_count: Optional[int] = None
    global_ids_count: Optional[int] = None
    message: Optional[str] = None
    data: Optional[dict] = None
