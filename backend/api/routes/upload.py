"""
Upload routes — receive video files per camera slot.
"""
import uuid
import shutil
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, UploadFile, File, HTTPException, Form
from loguru import logger

from config import settings
from schemas.models import UploadResponse
from utils.video_utils import get_video_metadata

router = APIRouter(prefix="/api", tags=["Upload"])

ALLOWED_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm", ".jpg", ".jpeg", ".png"}


@router.post("/upload/{cam_id}", response_model=UploadResponse)
async def upload_video(
    cam_id: str,
    session_id: Optional[str] = Form(default=None),
    file: UploadFile = File(...),
):
    """
    Upload a video file for a specific camera slot (cam1, cam2, cam3).
    If `session_id` is not provided, a new session is created.
    Multiple uploads with the same `session_id` accumulate camera videos.
    """
    # Validate cam_id: Allow any camN or custom camera IDs
    if not cam_id.startswith("cam"):
        raise HTTPException(status_code=400, detail="cam_id must start with 'cam' (e.g. cam1, cam2, ...)")

    # Validate file extension
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix}'. Allowed: {ALLOWED_EXTENSIONS}",
        )

    # Create / reuse session directory
    if not session_id:
        session_id = str(uuid.uuid4())

    session_dir = settings.UPLOAD_DIR / session_id
    session_dir.mkdir(parents=True, exist_ok=True)

    dest_path = session_dir / f"{cam_id}{suffix}"

    # Stream file to disk
    try:
        with dest_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {e}")
    finally:
        await file.close()

    # Read metadata
    try:
        meta = get_video_metadata(dest_path)
    except Exception as e:
        logger.warning(f"Could not read video metadata: {e}")
        meta = {"fps": None, "duration_seconds": None, "resolution": None}

    file_size_mb = round(dest_path.stat().st_size / (1024 * 1024), 2)

    logger.info(
        f"Upload OK — session={session_id} cam={cam_id} "
        f"file={dest_path.name} size={file_size_mb}MB"
    )

    return UploadResponse(
        session_id=session_id,
        cam_id=cam_id,
        filename=file.filename or dest_path.name,
        file_size_mb=file_size_mb,
        duration_seconds=meta.get("duration_seconds"),
        fps=meta.get("fps"),
        resolution=meta.get("resolution"),
    )


@router.delete("/session/{session_id}")
async def delete_session(session_id: str):
    """Delete all uploaded and output files for a session."""
    upload_dir = settings.UPLOAD_DIR / session_id
    output_dir = settings.OUTPUT_DIR / session_id

    removed = []
    for d in [upload_dir, output_dir]:
        if d.exists():
            shutil.rmtree(d)
            removed.append(str(d))

    return {"deleted": removed, "session_id": session_id}
