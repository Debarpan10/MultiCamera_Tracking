"""
ReID Feature Extractor — wraps OSNet via torchreid for embedding extraction.
"""
from __future__ import annotations
import numpy as np
import cv2
import torch
from typing import List, Optional
from loguru import logger
import threading

from config import settings


class ReIDExtractor:
    """
    Extracts 512-dim normalized feature vectors from person/object crops
    using OSNet (osnet_x1_0) pretrained on MSMT17.
    """

    _instance: Optional["ReIDExtractor"] = None   # shared singleton

    def __init__(self):
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        logger.info(f"Initializing ReID extractor on device: {self.device}")
        self._lock = threading.Lock()

        try:
            from torchreid.utils import FeatureExtractor
            self.extractor = FeatureExtractor(
                model_name=settings.REID_MODEL_NAME,
                model_path="",           # empty = use pretrained from model zoo
                device=self.device,
            )
            logger.success("OSNet ReID extractor ready.")
        except ImportError:
            logger.error(
                "torchreid not installed. Install with: "
                "pip install torchreid  (or pip install git+https://github.com/KaiyangZhou/deep-person-reid.git)"
            )
            self.extractor = None
        except Exception as e:
            logger.error(f"Failed to initialize ReID extractor: {e}")
            self.extractor = None

    @classmethod
    def get_instance(cls) -> "ReIDExtractor":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    @property
    def is_fallback(self) -> bool:
        """Returns True if the system is running on the crude histogram model."""
        return self.extractor is None

    def extract(self, crop_bgr: np.ndarray) -> Optional[np.ndarray]:
        """
        Extract a normalized feature vector from a BGR image crop.
        Returns a 1-D numpy array of shape (512,), or None on failure.
        """
        with self._lock:
            if self.is_fallback:
                return self._fallback_embedding(crop_bgr)

            try:
                # Resize to OSNet expected input size (H=256, W=128)
                h_t, w_t = settings.REID_INPUT_SIZE
                resized = cv2.resize(crop_bgr, (w_t, h_t), interpolation=cv2.INTER_LINEAR)
                rgb     = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB)

                # torchreid FeatureExtractor accepts numpy arrays (H,W,C) in uint8
                features = self.extractor([rgb])     # returns Tensor (1, feat_dim)
                feat_np  = features[0].cpu().numpy() # shape: (feat_dim,)

                # L2-normalize
                norm = np.linalg.norm(feat_np)
                if norm > 0:
                    feat_np = feat_np / norm

                return feat_np

            except Exception as e:
                logger.warning(f"ReID extraction failed: {e}")
                return self._fallback_embedding(crop_bgr)

    def extract_batch(self, crops: List[np.ndarray]) -> List[Optional[np.ndarray]]:
        """Extract embeddings for a batch of crops."""
        return [self.extract(c) for c in crops]

    def _fallback_embedding(self, crop_bgr: np.ndarray) -> np.ndarray:
        """
        Fallback: use a 2-Zone spatial color histogram (Top/Bottom).
        This distinguishes between people with different colored shirts/pants
        much better than a global histogram.
        """
        # 1. Resize and split into Top (shirt) and Bottom (pants)
        h, w = crop_bgr.shape[:2]
        mid = h // 2
        top_half = crop_bgr[0:mid, :]
        bot_half = crop_bgr[mid:h, :]

        # 2. Extract 32-bin histograms for each half manually (3 colors each)
        def get_hist(img):
            resized = cv2.resize(img, (64, 64))
            hists = []
            for i in range(3): # B, G, R
                h = cv2.calcHist([resized], [i], None, [32], [0, 256]).flatten()
                hists.append(h)
            return np.concatenate(hists)

        feat_top = get_hist(top_half)
        feat_bot = get_hist(bot_half)

        # 3. Concatenate and normalize
        feat = np.concatenate([feat_top, feat_bot])
        norm = np.linalg.norm(feat)
        return feat / norm if norm > 0 else feat
