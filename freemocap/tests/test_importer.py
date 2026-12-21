import json
from pathlib import Path

import numpy as np

from importer import import_motion_files, load_csv, load_json, load_npy
from landmarks import BODY_LANDMARK_NAMES


def test_load_npy_converts_millimetres(tmp_path: Path):
    array = np.zeros((4, 33, 3), dtype=float)
    array[:, 11] = [400.0, 1400.0, 0.0]
    array[:, 12] = [0.0, 1400.0, 0.0]
    path = tmp_path / "mediapipe_body_3d_xyz.npy"
    np.save(path, array)

    loaded = load_npy(path, fps=30.0)
    assert loaded["unit_note"].startswith("millimetres")
    assert len(loaded["frames"]) == 4
    left = loaded["frames"][0]["joints"]["left_shoulder"]
    assert abs(left["x"] - 0.4) < 1e-6


def test_load_wide_csv(tmp_path: Path):
    path = tmp_path / "session.csv"
    headers = ["timestamp"]
    for name in ("left_hip", "right_hip"):
        headers.extend([f"{name}_x", f"{name}_y", f"{name}_z", f"{name}_confidence"])
    path.write_text(
        ",".join(headers)
        + "\n"
        + "0.0,0.1,0.9,0.0,1.0,0.2,0.9,0.0,1.0\n"
        + "0.033,0.11,0.91,0.01,1.0,0.21,0.91,0.01,1.0\n"
    )
    loaded = load_csv(path)
    assert len(loaded["frames"]) == 2
    assert "left_hip" in loaded["frames"][0]["joints"]


def test_load_json_session(tmp_path: Path):
    payload = {
        "session_id": "abc",
        "fps": 25,
        "frames": [
            {
                "frame_number": 0,
                "timestamp": 0,
                "joints": {"nose": {"x": 0.1, "y": 0.2, "z": 0.3, "confidence": 0.9}},
            }
        ],
    }
    path = tmp_path / "motion_capture.json"
    path.write_text(json.dumps(payload))
    loaded = load_json(path)
    assert loaded["fps"] == 25
    assert loaded["frames"][0]["joints"]["nose"]["z"] == 0.3


def test_import_motion_files_builds_session(tmp_path: Path):
    array = np.zeros((3, len(BODY_LANDMARK_NAMES), 3), dtype=float)
    path = tmp_path / "mediapipe_skeleton_3d.npy"
    np.save(path, array)
    session = import_motion_files([path], session_id="session-1", fps=30.0)
    assert session["session_id"] == "session-1"
    assert session["frame_count"] == 3
    assert session["metadata"]["imported"] is True
