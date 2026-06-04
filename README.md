# MultiCam ReID Tracker

> **AI-powered multi-camera object detection, tracking and cross-camera re-identification**
> Built with YOLO26 · OSNet ReID · FastAPI · React

---

## System Overview

Upload recordings from up to **3 cameras**. The pipeline:

1. **Cam 1** — YOLO26 detects + tracks every object frame-by-frame using BoT-SORT. Each unique track gets a **local track ID**.
2. **ReID** — For each local track, an OSNet embedding (512-dim feature vector) is extracted from the object crop and stored in the **Global Identity Gallery**.
3. **Cam 2 & 3** — Run the same detection pipeline; each track's embedding is compared (cosine similarity) against the gallery.  
   - If similarity ≥ threshold → **same global identity** → `✓ Confirmed`  
   - Otherwise → **new identity** registered

The frontend shows each **Global ID** as a card listing which cameras confirmed it, along with similarity scores, thumbnails, and annotated output videos.

---

## Project Structure

```
Multicam_Tracking/
├── backend/
│   ├── main.py               ← FastAPI entrypoint
│   ├── config.py             ← All tuneable settings
│   ├── requirements.txt
│   ├── .env
│   ├── models/
│   │   └── weights/          ← ⬅ Place yolo26n.pt / yolo26s.pt / yolo26m.pt here
│   ├── api/
│   │   ├── routes/
│   │   │   ├── upload.py     ← POST /api/upload/{cam_id}
│   │   │   ├── process.py    ← POST /api/process/session
│   │   │   ├── results.py    ← GET  /api/results/{session_id}
│   │   │   └── health.py     ← GET  /api/health
│   │   └── websocket.py      ← WS connection manager
│   ├── core/
│   │   ├── detector.py       ← YOLO26 + BoT-SORT wrapper
│   │   ├── reid_extractor.py ← OSNet feature extractor (torchreid)
│   │   ├── gallery.py        ← Global identity gallery (cosine matching)
│   │   ├── pipeline.py       ← Full processing orchestrator
│   │   └── annotator.py      ← Frame annotation + video writer
│   ├── schemas/
│   │   └── models.py         ← Pydantic schemas
│   └── utils/
│       └── video_utils.py    ← Video helpers
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── App.jsx
        ├── index.css
        ├── components/
        │   ├── Header.jsx
        │   ├── CameraUploadCard.jsx
        │   ├── ProcessingControls.jsx
        │   ├── ProgressTracker.jsx
        │   ├── ResultsDashboard.jsx
        │   ├── IdentityCard.jsx
        │   └── ValidationBadge.jsx
        ├── hooks/
        │   ├── useWebSocket.js
        │   └── useSession.js
        └── services/
            └── api.js
```

---

## Quick Start

### 1. Place YOLO Model Weights

Copy your YOLO26 `.pt` files into:
```
backend/models/weights/yolo26n.pt
backend/models/weights/yolo26s.pt
backend/models/weights/yolo26m.pt
```

### 2. Backend Setup

```powershell
cd backend

# Create & activate virtual environment
python -m venv venv
.\venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Start the server
python main.py
# → http://localhost:8000
# → Swagger docs: http://localhost:8000/docs
```

### 3. Frontend Setup

```powershell
cd frontend

# Install node packages
npm install

# Start dev server
npm run dev
# → http://localhost:5173
```

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET`  | `/api/health` | Health check |
| `POST` | `/api/upload/{cam_id}` | Upload video (cam1/cam2/cam3) |
| `POST` | `/api/process/session` | Start multi-camera analysis |
| `GET`  | `/api/process/session/{id}/status` | Poll session status |
| `GET`  | `/api/results/{session_id}` | Fetch complete results |
| `GET`  | `/api/results/{id}/video/{cam_id}` | Stream annotated video |
| `WS`   | `/ws/{session_id}` | Live progress WebSocket |
| `DELETE` | `/api/session/{session_id}` | Cleanup session files |

---

## Configuration (`backend/config.py`)

| Setting | Default | Description |
|---------|---------|-------------|
| `YOLO_CONF_THRESHOLD` | `0.40` | Minimum detection confidence |
| `REID_SIMILARITY_THRESHOLD` | `0.55` | Cosine similarity cutoff for cross-cam match |
| `TARGET_CLASSES` | `[0]` | COCO class IDs to track (0=person, 2=car, 7=truck) |
| `PROCESS_EVERY_N_FRAMES` | `1` | Frame sampling rate (2 = every other frame) |
| `REID_GALLERY_MAX_PER_ID` | `8` | Rolling gallery size per global ID |
| `TRACKER_CONFIG` | `botsort.yaml` | Ultralytics tracker config |

---

## Notes

- **torchreid** is downloaded automatically on first run. It requires a network connection.
- If `torchreid` fails to install, the system falls back to a **color histogram embedding** — cross-camera matching will still work but with reduced accuracy.
- The OSNet model (`osnet_x1_0`) pre-trained weights (~5 MB) are auto-downloaded from the torchreid model zoo on first use.
- Set `PROCESS_EVERY_N_FRAMES=2` or higher to speed up processing on long videos.
