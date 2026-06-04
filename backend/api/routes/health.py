"""
Health check routes.
"""
from fastapi import APIRouter
from datetime import datetime

router = APIRouter(prefix="/api", tags=["Health"])


@router.get("/health")
async def health():
    return {
        "status": "ok",
        "service": "MultiCam ReID Tracker",
        "timestamp": datetime.utcnow().isoformat(),
    }
