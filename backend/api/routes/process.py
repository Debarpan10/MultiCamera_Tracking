"""
Process routes — trigger the multi-camera analysis pipeline.
"""
import asyncio
from fastapi import APIRouter, HTTPException, BackgroundTasks

from schemas.models import ProcessRequest, ProcessResponse, SessionStatus
from core.pipeline import ProcessingSession
from api.websocket import manager
from loguru import logger

router = APIRouter(prefix="/api", tags=["Process"])

# In-memory session registry: session_id → ProcessingSession
_sessions: dict[str, ProcessingSession] = {}


def get_session(session_id: str) -> ProcessingSession | None:
    return _sessions.get(session_id)


async def _run_pipeline(session: ProcessingSession):
    await session.run()


@router.post("/process/session", response_model=ProcessResponse)
async def start_processing(request: ProcessRequest, background_tasks: BackgroundTasks):
    """
    Start the multi-camera ReID pipeline for the given session.
    Returns immediately; progress is broadcast over WebSocket /ws/{session_id}.
    """
    session_id = request.session_id

    # Prevent re-running an active session
    existing = _sessions.get(session_id)
    if existing and existing.status == SessionStatus.processing:
        raise HTTPException(
            status_code=409,
            detail="Session is already being processed.",
        )

    session = ProcessingSession(
        session_id=session_id,
        model_size=request.model_size.value,
        conf_threshold=request.conf_threshold,
        target_classes=request.target_classes,
        reid_threshold=request.reid_threshold,
        cam_ids=request.cam_ids,
        broadcast=manager.broadcast,
    )
    _sessions[session_id] = session

    background_tasks.add_task(_run_pipeline, session)

    logger.info(f"Pipeline started for session {session_id} (model={request.model_size.value})")
    return ProcessResponse(
        session_id=session_id,
        status=SessionStatus.processing,
        message="Pipeline started. Connect to /ws/{session_id} for live updates.",
    )


@router.get("/process/session/{session_id}/status")
async def get_session_status(session_id: str):
    """Get current status of a processing session."""
    session = _sessions.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return {
        "session_id": session_id,
        "status": session.status,
        "gallery_summary": session.gallery.summary() if session.gallery else {},
    }
