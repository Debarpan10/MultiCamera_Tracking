"""
Application configuration — all tuneable parameters live here.
"""
from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # ── Paths ──────────────────────────────────────────────────────────────
    BASE_DIR: Path = Path(__file__).parent
    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    OUTPUT_DIR: Path = BASE_DIR / "outputs"
    WEIGHTS_DIR: Path = BASE_DIR / "models" / "weights"
    ONNX_DIR: Path = WEIGHTS_DIR / "onnx"

    # ── YOLO ───────────────────────────────────────────────────────────────
    YOLO_MODEL_MAP: dict = {
        "n": "yolo26n.onnx",
        "s": "yolo26s.onnx",
        "m": "yolo26m.onnx",
    }
    YOLO_CONF_THRESHOLD: float = 0.40
    YOLO_IOU_THRESHOLD: float = 0.45
    YOLO_MAX_DET: int = 100

    # ── Tracking ───────────────────────────────────────────────────────────
    # COCO class IDs to track. 0=person, 2=car, 7=truck, 15=cat, 16=dog
    TARGET_CLASSES: list = [0]          # person-only by default
    TRACKER_CONFIG: str = "botsort.yaml"  # ultralytics built-in tracker

    # ── ReID ───────────────────────────────────────────────────────────────
    REID_MODEL_NAME: str = "osnet_x1_0"
    REID_PRETRAINED_DATASET: str = "msmt17"
    REID_INPUT_SIZE: tuple = (256, 128)   # (H, W) expected by OSNet
    REID_FEATURE_DIM: int = 512
    REID_SIMILARITY_THRESHOLD: float = 0.55  # cosine similarity cutoff
    REID_GALLERY_MAX_PER_ID: int = 8         # rolling gallery size per global ID
    REID_MIN_CROP_SIZE: int = 32             # skip crops smaller than this (px)

    # ── API ────────────────────────────────────────────────────────────────
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000
    CORS_ORIGINS: list = ["http://localhost:5173", "http://localhost:3000"]
    MAX_UPLOAD_SIZE_MB: int = 500

    # ── Video Processing ───────────────────────────────────────────────────
    PROCESS_EVERY_N_FRAMES: int = 3      # 1 = every frame, 2 = every other, etc.
    OUTPUT_FPS: int = 25

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()

# Ensure directories exist
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
settings.WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
settings.ONNX_DIR.mkdir(parents=True, exist_ok=True)
