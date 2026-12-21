import json
import time
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

import api
from api import app


def test_health_reports_processor_status(tmp_path, monkeypatch):
    monkeypatch.setattr(api.settings, "OUTPUT_DIR", str(tmp_path))
    with TestClient(app) as client:
        response = client.get("/health")
        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "healthy"
        assert "freemocap_available" in payload
        assert payload["import_formats"] == [".json", ".csv", ".npy"]
        assert payload["multi_camera_ready"] is True


def test_import_npy_and_fetch_results(tmp_path, monkeypatch):
    monkeypatch.setattr(api.settings, "OUTPUT_DIR", str(tmp_path))
    npy_path = tmp_path / "mediapipe_body_3d_xyz.npy"
    array = np.zeros((5, 33, 3), dtype=float)
    array[:, 23] = [0.1, 0.9, 0.0]
    array[:, 24] = [-0.1, 0.9, 0.0]
    np.save(npy_path, array)

    with TestClient(app) as client:
        with npy_path.open("rb") as handle:
            response = client.post(
                "/api/v1/import",
                files={"files": ("mediapipe_body_3d_xyz.npy", handle, "application/octet-stream")},
            )
        assert response.status_code == 200
        session_id = response.json()["session_id"]

        status = None
        for _ in range(40):
            status = client.get(f"/api/v1/status/{session_id}").json()
            if status["status"] in {"completed", "failed"}:
                break
            time.sleep(0.05)

        assert status is not None
        assert status["status"] == "completed", status
        results = client.get(f"/api/v1/results/{session_id}")
        assert results.status_code == 200
        payload = results.json()
        assert payload["frame_count"] == 5
        assert payload["frames"][0]["joints"]["left_hip"]["y"] == 0.9
        assert "gait_metrics" in payload["metadata"]


def test_rejects_unsupported_import(tmp_path, monkeypatch):
    monkeypatch.setattr(api.settings, "OUTPUT_DIR", str(tmp_path))
    bogus = tmp_path / "notes.txt"
    bogus.write_text("not mocap")
    with TestClient(app) as client:
        with bogus.open("rb") as handle:
            response = client.post(
                "/api/v1/import",
                files={"files": ("notes.txt", handle, "text/plain")},
            )
        assert response.status_code == 400
