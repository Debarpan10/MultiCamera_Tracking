"""
WebSocket manager — maintains active connections per session_id.
"""
from __future__ import annotations
import asyncio
import json
from typing import Dict, List
from fastapi import WebSocket
from loguru import logger


class ConnectionManager:
    def __init__(self):
        # session_id → list of active WebSocket connections
        self._connections: Dict[str, List[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, session_id: str):
        await websocket.accept()
        if session_id not in self._connections:
            self._connections[session_id] = []
        self._connections[session_id].append(websocket)
        logger.info(f"WS connected for session {session_id}. "
                    f"Total: {len(self._connections[session_id])}")

    def disconnect(self, websocket: WebSocket, session_id: str):
        conns = self._connections.get(session_id, [])
        if websocket in conns:
            conns.remove(websocket)
        logger.info(f"WS disconnected for session {session_id}. "
                    f"Remaining: {len(conns)}")

    async def broadcast(self, session_id: str, data: dict):
        """Send JSON data to all clients subscribed to a session."""
        conns = self._connections.get(session_id, [])
        dead  = []
        for ws in conns:
            try:
                await ws.send_text(json.dumps(data))
            except Exception as e:
                logger.warning(f"WS send failed: {e}")
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws, session_id)


# Shared singleton
manager = ConnectionManager()
