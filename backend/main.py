"""
FastAPI Application — main entrypoint.
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from loguru import logger
import sys

from config import settings
from api.routes.health  import router as health_router
from api.routes.upload  import router as upload_router
from api.routes.process import router as process_router
from api.routes.results import router as results_router
from api.websocket      import manager

# ── Logging setup ──────────────────────────────────────────────────────────
logger.remove()
logger.add(
    sys.stdout,
    format="<green>{time:HH:mm:ss}</green> | <level>{level: <8}</level> | {message}",
    level="INFO",
    colorize=True,
)
logger.add("logs/app.log", rotation="10 MB", retention="7 days", level="DEBUG")

# ── App ────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="MultiCam ReID Tracker API",
    description="Multi-camera object detection, tracking, and cross-camera re-identification.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# ── CORS ───────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────────
app.include_router(health_router)
app.include_router(upload_router)
app.include_router(process_router)
app.include_router(results_router)

# ── WebSocket endpoint ─────────────────────────────────────────────────────
@app.websocket("/ws/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
    await manager.connect(websocket, session_id)
    logger.info(f"Client connected to session: {session_id}")
    try:
        while True:
            # Keep connection alive; client can send "ping"
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text('{"type":"pong"}')
    except WebSocketDisconnect:
        manager.disconnect(websocket, session_id)
        logger.info(f"Client disconnected from session: {session_id}")


# ── Startup ────────────────────────────────────────────────────────────────
@app.on_event("startup")
async def startup():
    import os
    os.makedirs("logs", exist_ok=True)
    logger.success("MultiCam ReID Tracker API started.")
    logger.info(f"Upload dir : {settings.UPLOAD_DIR}")
    logger.info(f"Output dir : {settings.OUTPUT_DIR}")
    logger.info(f"Weights dir: {settings.WEIGHTS_DIR}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.API_HOST,
        port=settings.API_PORT,
        reload=True,
        log_level="info",
    )
