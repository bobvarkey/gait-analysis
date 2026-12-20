"""Multi-camera triangulation helpers for markerless 3D reconstruction."""

from __future__ import annotations

from typing import List, Sequence, Tuple

import numpy as np


def default_camera_matrices(
    camera_count: int,
    image_size: Tuple[int, int],
    radius: float = 3.0,
    height: float = 1.0,
) -> List[np.ndarray]:
    """
    Build approximate projection matrices for uncalibrated webcams placed
    around the capture volume. Research-grade metric scale still benefits
    from a Charuco calibration TOML when the official FreeMoCap library runs.
    """
    width, height_px = image_size
    focal = 0.9 * max(width, height_px)
    cx, cy = width / 2.0, height_px / 2.0
    intrinsic = np.array(
        [[focal, 0.0, cx], [0.0, focal, cy], [0.0, 0.0, 1.0]],
        dtype=float,
    )

    matrices: List[np.ndarray] = []
    for index in range(camera_count):
        angle = (2.0 * np.pi * index) / max(camera_count, 1)
        camera_center = np.array(
            [radius * np.sin(angle), height, radius * np.cos(angle)],
            dtype=float,
        )
        target = np.array([0.0, height, 0.0], dtype=float)
        forward = target - camera_center
        forward /= np.linalg.norm(forward) + 1e-9
        up = np.array([0.0, 1.0, 0.0], dtype=float)
        right = np.cross(forward, up)
        if np.linalg.norm(right) < 1e-6:
            right = np.array([1.0, 0.0, 0.0], dtype=float)
        right /= np.linalg.norm(right) + 1e-9
        true_up = np.cross(right, forward)
        rotation = np.stack([right, true_up, forward], axis=0)
        translation = -rotation @ camera_center
        extrinsic = np.concatenate([rotation, translation.reshape(3, 1)], axis=1)
        matrices.append(intrinsic @ extrinsic)
    return matrices


def triangulate_point(
    observations: Sequence[Tuple[float, float, float]],
    projection_matrices: Sequence[np.ndarray],
) -> Tuple[np.ndarray, float]:
    """
    Triangulate one landmark from multi-view observations.

    Each observation is (x_px, y_px, confidence). Views with confidence <= 0
    are ignored. Returns (xyz, mean confidence).
    """
    rows = []
    confidences = []
    for (x, y, confidence), projection in zip(observations, projection_matrices):
        if confidence <= 0.05:
            continue
        rows.append(x * projection[2] - projection[0])
        rows.append(y * projection[2] - projection[1])
        confidences.append(confidence)

    if len(confidences) < 2:
        return np.array([np.nan, np.nan, np.nan], dtype=float), 0.0

    _, _, vh = np.linalg.svd(np.asarray(rows, dtype=float))
    homogeneous = vh[-1]
    if abs(homogeneous[3]) < 1e-9:
        return np.array([np.nan, np.nan, np.nan], dtype=float), 0.0
    point = homogeneous[:3] / homogeneous[3]
    return point, float(np.mean(confidences))


def triangulate_frame(
    per_camera_landmarks: Sequence[np.ndarray],
    projection_matrices: Sequence[np.ndarray],
) -> np.ndarray:
    """
    Triangulate one frame.

    ``per_camera_landmarks`` is a sequence of arrays shaped (markers, 3)
    with columns x_px, y_px, confidence.
    Returns an array shaped (markers, 4) with columns x, y, z, confidence.
    """
    marker_count = per_camera_landmarks[0].shape[0]
    output = np.full((marker_count, 4), np.nan, dtype=float)
    for marker_idx in range(marker_count):
        observations = [
            (
                float(camera[marker_idx, 0]),
                float(camera[marker_idx, 1]),
                float(camera[marker_idx, 2]),
            )
            for camera in per_camera_landmarks
        ]
        point, confidence = triangulate_point(observations, projection_matrices)
        output[marker_idx, :3] = point
        output[marker_idx, 3] = confidence
    return output


def scale_skeleton_to_metres(
    frames_markers_xyz: np.ndarray,
    left_shoulder_idx: int = 11,
    right_shoulder_idx: int = 12,
    target_shoulder_width_m: float = 0.40,
) -> np.ndarray:
    """Apply a uniform scale so median shoulder width matches a typical adult."""
    scaled = frames_markers_xyz.copy()
    widths = []
    for frame in scaled:
        left = frame[left_shoulder_idx]
        right = frame[right_shoulder_idx]
        if np.isfinite(left).all() and np.isfinite(right).all():
            widths.append(float(np.linalg.norm(left - right)))
    if not widths:
        return scaled
    median_width = float(np.median(widths))
    if median_width <= 1e-6:
        return scaled
    scale = target_shoulder_width_m / median_width
    scaled *= scale
    return scaled
