import cv2
import numpy as np

def extract_visual_description(crop_bgr: np.ndarray, class_name: str) -> str:
    """
    Extract a heuristic visual description from a BGR crop.
    Focuses on the center area to ignore background.
    """
    if crop_bgr is None or crop_bgr.size == 0:
        return f"Unknown appearance {class_name}"

    h_c, w_c = crop_bgr.shape[:2]
    # Crop the center to isolate the object/person from background
    # Take middle 50% width and middle 60% height for vehicle/person
    cy, cx = h_c // 2, w_c // 2
    dh, dw = int(h_c * 0.3), int(w_c * 0.25)
    
    center_crop = crop_bgr[max(0, cy-dh):min(h_c, cy+dh), max(0, cx-dw):min(w_c, cx+dw)]
    
    if center_crop.size == 0:
        center_crop = crop_bgr
        
    # Resize for fast processing
    resized = cv2.resize(center_crop, (32, 32))
    
    # We want to find the dominant color. Let's use K-Means with K=2 
    # to account for some remaining background or skin color, then take 
    # the most saturated one, or the largest cluster.
    pixels_np = np.float32(resized.reshape(-1, 3))
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 10, 1.0)
    K = 2
    _, labels, centers = cv2.kmeans(pixels_np, K, None, criteria, 10, cv2.KMEANS_RANDOM_CENTERS)
    
    # Count cluster sizes
    counts = np.bincount(labels.flatten())
    # Choose dominant cluster, or if one is much more saturated, pick that.
    # To keep it simple, pick the largest cluster
    dom_idx = np.argmax(counts)
    dom_bgr = centers[dom_idx]
    
    dom_hsv = cv2.cvtColor(np.uint8([[dom_bgr]]), cv2.COLOR_BGR2HSV)[0][0]
    color_name = _hsv_to_color_name(dom_hsv)
    
    return f"{color_name.title()} {class_name.capitalize()}"


def _hsv_to_color_name(hsv_val: np.ndarray) -> str:
    """Opencv HSV ranges: H: 0-179, S: 0-255, V: 0-255"""
    h, s, v = hsv_val
    if v < 45: return "black/dark"
    if v > 200 and s < 35: return "white/light"
    if s < 45: return "grey"
    
    if h < 10 or h >= 165: return "red"
    if h < 22: return "orange"
    if h < 35: return "yellow"
    if h < 85: return "green"
    if h < 130: return "blue"
    if h < 145: return "purple"
    if h < 165: return "pink"
    return "colored"
