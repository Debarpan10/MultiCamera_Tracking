"""
Results routes — fetch final analysis results and serve annotated videos.
"""
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pathlib import Path

from schemas.models import SessionResult, SessionStatus
from api.routes.process import get_session
from config import settings

router = APIRouter(prefix="/api", tags=["Results"])


@router.get("/results/{session_id}", response_model=SessionResult)
async def get_results(session_id: str):
    """
    Retrieve the full analysis result for a completed session.
    Returns 404 if session not found, 202 if still processing.
    """
    session = get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if session.status == SessionStatus.processing:
        raise HTTPException(
            status_code=202,
            detail="Processing in progress. Poll /ws/{session_id} for updates.",
        )

    if session.result is None:
        raise HTTPException(status_code=404, detail="No result available yet")

    return session.result


@router.get("/results/{session_id}/video/{cam_id}")
async def stream_annotated_video(session_id: str, cam_id: str):
    """
    Stream the annotated MP4 video for a specific camera.
    """
    # Validate cam_id format (e.g. cam1, cam2, etc.)
    if not cam_id.startswith("cam") or not cam_id[3:].isdigit():
        raise HTTPException(status_code=400, detail="Invalid cam_id format")

    video_path = settings.OUTPUT_DIR / session_id / f"{cam_id}_annotated.mp4"
    if not video_path.exists():
        raise HTTPException(status_code=404, detail=f"Annotated video not found for {cam_id}")

    return FileResponse(
        path=str(video_path),
        media_type="video/mp4",
        filename=f"{session_id}_{cam_id}_annotated.mp4",
    )


@router.get("/thumbnails/{session_id}/{cam_id}/{filename}")
async def get_thumbnail(session_id: str, cam_id: str, filename: str):
    """Serve a saved crop thumbnail."""
    thumb_path = settings.OUTPUT_DIR / session_id / "thumbnails" / cam_id / filename
    if not thumb_path.exists():
        raise HTTPException(status_code=404, detail="Thumbnail not found")
    return FileResponse(str(thumb_path), media_type="image/jpeg")


@router.put("/results/{session_id}/identities/{global_id}")
async def update_identity_description(session_id: str, global_id: int, description: str):
    """Update the visual description for a global identity."""
    session = get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Update gallery
    entry = session.gallery.get_entry(global_id)
    if not entry:
        raise HTTPException(status_code=404, detail="Identity not found")
    
    entry.description = description
    
    # Update session result if it exists
    if session.result:
        for ident in session.result.global_identities:
            if ident.global_id == global_id:
                ident.description = description
                break
                
    return {"status": "ok", "message": "Description updated"}
