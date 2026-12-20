"""
Import existing FreeMoCap / motion-capture output files.

Supports:
- FreeMoCap ``*_3d_xyz.npy`` arrays shaped (frames, markers, 3)
- FreeMoCap wide CSV (``nose_x, nose_y, nose_z, ...``)
- Tidy CSV (``frame, keypoint, x, y, z``)
- Session JSON produced by this backend or the 3D viewer
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np

try:
    from .landmarks import BODY_LANDMARK_NAMES, SKELETON_CONNECTIONS
except ImportError:
    from landmarks import BODY_LANDMARK_NAMES, SKELETON_CONNECTIONS

JSON_EXTENSIONS = {".json"}
CSV_EXTENSIONS = {".csv"}
NPY_EXTENSIONS = {".npy"}
SUPPORTED_IMPORT_EXTENSIONS = JSON_EXTENSIONS | CSV_EXTENSIONS | NPY_EXTENSIONS


def _as_float(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    if np.isnan(number):
        return default
    return number


def _maybe_convert_millimetres(points: np.ndarray) -> Tuple[np.ndarray, str]:
    """FreeMoCap often stores millimetres. Convert to metres when values look large."""
    finite = np.abs(points[np.isfinite(points)])
    nonzero = finite[finite > 1e-6]
    sample = nonzero if nonzero.size else finite
    if sample.size == 0:
        return points, "unknown"
    median_abs = float(np.median(sample))
    if median_abs > 20:
        return points / 1000.0, "millimetres_converted_to_metres"
    return points, "metres_or_normalised"


def _frames_from_array(
    array: np.ndarray,
    landmark_names: Sequence[str],
    fps: float,
) -> List[Dict[str, Any]]:
    frames: List[Dict[str, Any]] = []
    n_frames, n_markers, _ = array.shape
    names = list(landmark_names)
    if len(names) < n_markers:
        names.extend(f"marker_{i}" for i in range(len(names), n_markers))

    for frame_idx in range(n_frames):
        joints: Dict[str, Dict[str, float]] = {}
        for marker_idx in range(n_markers):
            x, y, z = array[frame_idx, marker_idx]
            if not np.isfinite([x, y, z]).all():
                continue
            joints[names[marker_idx]] = {
                "x": float(x),
                "y": float(y),
                "z": float(z),
                "confidence": 1.0,
            }
        frames.append(
            {
                "frame_number": frame_idx,
                "timestamp": frame_idx / fps if fps else 0.0,
                "joints": joints,
            }
        )
    return frames


def _session_payload(
    session_id: str,
    frames: List[Dict[str, Any]],
    fps: float,
    source: str,
    extra_metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    joint_names = sorted({name for frame in frames for name in frame["joints"].keys()})
    duration = (len(frames) / fps) if fps else 0.0
    metadata = {
        "source": source,
        "version": "0.3.0",
        "processing_pipeline": "imported_output",
        "imported": True,
    }
    if extra_metadata:
        metadata.update(extra_metadata)
    return {
        "session_id": session_id,
        "duration_seconds": duration,
        "frame_count": len(frames),
        "fps": fps,
        "joint_names": joint_names,
        "skeleton_connections": SKELETON_CONNECTIONS,
        "camera_parameters": {
            "estimated_from_single_camera": False,
            "camera_count": extra_metadata.get("camera_count", 0) if extra_metadata else 0,
        },
        "metadata": metadata,
        "frames": frames,
    }


def load_npy(path: Path, fps: float = 30.0) -> Dict[str, Any]:
    array = np.load(path, allow_pickle=False)
    array = np.asarray(array, dtype=float)
    if array.ndim == 2 and array.shape[1] % 3 == 0:
        array = array.reshape(array.shape[0], array.shape[1] // 3, 3)
    if array.ndim != 3 or array.shape[2] < 3:
        raise ValueError(
            f"NPY file must be shaped (frames, markers, 3); got {array.shape}"
        )
    array = array[:, :, :3]
    array, unit_note = _maybe_convert_millimetres(array)
    names = BODY_LANDMARK_NAMES if array.shape[1] == len(BODY_LANDMARK_NAMES) else [
        f"marker_{i}" for i in range(array.shape[1])
    ]
    frames = _frames_from_array(array, names, fps)
    return {"frames": frames, "fps": fps, "unit_note": unit_note, "source": "npy"}


def _parse_wide_csv(rows: List[Dict[str, str]], fps: float) -> List[Dict[str, Any]]:
    if not rows:
        return []
    headers = list(rows[0].keys())
    joint_names: List[str] = []
    for header in headers:
        for suffix in ("_x", "_y", "_z"):
            if header.endswith(suffix):
                name = header[: -len(suffix)]
                if name not in joint_names:
                    joint_names.append(name)
                break

    # FreeMoCap wide CSV often uses repeating x,y,z columns named like "nose_x".
    if not joint_names:
        xyz_headers = [h for h in headers if h.lower() not in {"frame", "timestamp", "time"}]
        if len(xyz_headers) % 3 == 0 and xyz_headers:
            for i in range(0, len(xyz_headers), 3):
                base = xyz_headers[i]
                name = base[:-2] if base.endswith(("_x", "_y", "_z")) else f"marker_{i // 3}"
                if name not in joint_names:
                    joint_names.append(name)

    frames: List[Dict[str, Any]] = []
    for idx, row in enumerate(rows):
        joints: Dict[str, Dict[str, float]] = {}
        if joint_names and any(f"{name}_x" in row for name in joint_names):
            for name in joint_names:
                if f"{name}_x" not in row:
                    continue
                joints[name] = {
                    "x": _as_float(row.get(f"{name}_x")),
                    "y": _as_float(row.get(f"{name}_y")),
                    "z": _as_float(row.get(f"{name}_z")),
                    "confidence": _as_float(row.get(f"{name}_confidence"), 1.0),
                }
        else:
            values = [
                _as_float(row[h])
                for h in headers
                if h.lower() not in {"frame", "timestamp", "time"}
            ]
            names = BODY_LANDMARK_NAMES if len(values) // 3 == len(BODY_LANDMARK_NAMES) else [
                f"marker_{i}" for i in range(len(values) // 3)
            ]
            for marker_idx, name in enumerate(names):
                base = marker_idx * 3
                if base + 2 >= len(values):
                    break
                joints[name] = {
                    "x": values[base],
                    "y": values[base + 1],
                    "z": values[base + 2],
                    "confidence": 1.0,
                }
        timestamp = _as_float(row.get("timestamp", row.get("time", idx / fps if fps else 0.0)))
        frames.append({"frame_number": idx, "timestamp": timestamp, "joints": joints})
    return frames


def _parse_tidy_csv(rows: List[Dict[str, str]], fps: float) -> List[Dict[str, Any]]:
    grouped: Dict[int, Dict[str, Dict[str, float]]] = {}
    timestamps: Dict[int, float] = {}
    for row in rows:
        frame_idx = int(_as_float(row.get("frame", row.get("frame_number", 0))))
        keypoint = row.get("keypoint") or row.get("landmark") or row.get("joint")
        if not keypoint:
            continue
        grouped.setdefault(frame_idx, {})[keypoint] = {
            "x": _as_float(row.get("x")),
            "y": _as_float(row.get("y")),
            "z": _as_float(row.get("z")),
            "confidence": _as_float(row.get("confidence", row.get("visibility", 1.0)), 1.0),
        }
        timestamps[frame_idx] = _as_float(row.get("timestamp", frame_idx / fps if fps else 0.0))

    frames = []
    for frame_idx in sorted(grouped):
        frames.append(
            {
                "frame_number": frame_idx,
                "timestamp": timestamps.get(frame_idx, frame_idx / fps if fps else 0.0),
                "joints": grouped[frame_idx],
            }
        )
    return frames


def load_csv(path: Path, fps: float = 30.0) -> Dict[str, Any]:
    with path.open("r", newline="") as handle:
        reader = csv.DictReader(handle)
        rows = list(reader)
        fieldnames = [name.lower() for name in (reader.fieldnames or [])]

    if {"keypoint", "x", "y", "z"}.issubset(set(fieldnames)) or {
        "landmark",
        "x",
        "y",
        "z",
    }.issubset(set(fieldnames)):
        frames = _parse_tidy_csv(rows, fps)
    else:
        frames = _parse_wide_csv(rows, fps)

    # Convert millimetres if needed.
    coords = []
    for frame in frames:
        for joint in frame["joints"].values():
            coords.extend([joint["x"], joint["y"], joint["z"]])
    unit_note = "metres_or_normalised"
    if coords:
        converted, unit_note = _maybe_convert_millimetres(np.asarray(coords, dtype=float))
        if unit_note.startswith("millimetres"):
            cursor = 0
            for frame in frames:
                for joint in frame["joints"].values():
                    joint["x"] = float(converted[cursor])
                    joint["y"] = float(converted[cursor + 1])
                    joint["z"] = float(converted[cursor + 2])
                    cursor += 3

    return {"frames": frames, "fps": fps, "unit_note": unit_note, "source": "csv"}


def load_json(path: Path, fps: float = 30.0) -> Dict[str, Any]:
    with path.open("r") as handle:
        data = json.load(handle)

    if isinstance(data, dict) and isinstance(data.get("frames"), list):
        frames = []
        for idx, frame in enumerate(data["frames"]):
            joints_in = frame.get("joints") or {}
            joints = {}
            for name, joint in joints_in.items():
                if isinstance(joint, dict):
                    joints[name] = {
                        "x": _as_float(joint.get("x")),
                        "y": _as_float(joint.get("y")),
                        "z": _as_float(joint.get("z")),
                        "confidence": _as_float(
                            joint.get("confidence", joint.get("visibility", 1.0)), 1.0
                        ),
                    }
            frames.append(
                {
                    "frame_number": int(frame.get("frame_number", frame.get("frameNumber", idx))),
                    "timestamp": _as_float(
                        frame.get("timestamp", idx / (data.get("fps") or fps))
                    ),
                    "joints": joints,
                }
            )
        resolved_fps = float(data.get("fps") or fps)
        return {
            "frames": frames,
            "fps": resolved_fps,
            "unit_note": "json",
            "source": "json",
            "original": data,
        }

    raise ValueError("JSON file must contain a frames array of 3D joints")


def load_motion_file(path: Path, fps: float = 30.0) -> Dict[str, Any]:
    suffix = path.suffix.lower()
    if suffix in NPY_EXTENSIONS:
        return load_npy(path, fps=fps)
    if suffix in CSV_EXTENSIONS:
        return load_csv(path, fps=fps)
    if suffix in JSON_EXTENSIONS:
        return load_json(path, fps=fps)
    raise ValueError(f"Unsupported import type: {suffix}")


def import_motion_files(
    paths: Iterable[Path],
    session_id: str,
    fps: float = 30.0,
) -> Dict[str, Any]:
    paths = [Path(p) for p in paths]
    if not paths:
        raise ValueError("No motion files provided")

    loaded = [load_motion_file(path, fps=fps) for path in paths]
    primary = max(loaded, key=lambda item: len(item["frames"]))
    extra = {
        "imported_files": [path.name for path in paths],
        "unit_note": primary.get("unit_note"),
        "camera_count": 0,
    }
    payload = _session_payload(
        session_id=session_id,
        frames=primary["frames"],
        fps=float(primary.get("fps") or fps),
        source=f"imported_{primary.get('source', 'file')}",
        extra_metadata=extra,
    )
    original = primary.get("original")
    if isinstance(original, dict):
        if original.get("joint_names"):
            payload["joint_names"] = original["joint_names"]
        if original.get("skeleton_connections"):
            payload["skeleton_connections"] = original["skeleton_connections"]
        if original.get("camera_parameters"):
            payload["camera_parameters"] = original["camera_parameters"]
        if original.get("metadata"):
            payload["metadata"].update(
                {k: v for k, v in original["metadata"].items() if k != "gait_metrics"}
            )
            if original["metadata"].get("gait_metrics"):
                payload["metadata"]["gait_metrics"] = original["metadata"]["gait_metrics"]
    return payload
