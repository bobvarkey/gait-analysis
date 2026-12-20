from pathlib import Path

import numpy as np

from processor import FreeMoCapProcessor


def test_import_outputs_and_metrics(tmp_path: Path):
    processor = FreeMoCapProcessor(output_dir=str(tmp_path / "out"))
    npy_path = tmp_path / "mediapipe_skeleton_3d.npy"
    frames = 12
    array = np.zeros((frames, 33, 3), dtype=float)
    for i in range(frames):
        phase = i / frames * 2 * np.pi
        array[i, 23] = [0.1, 0.9 + 0.01 * np.sin(phase), 0.0]
        array[i, 24] = [-0.1, 0.9 + 0.01 * np.sin(phase), 0.0]
        array[i, 25] = [0.12, 0.5, 0.05 * np.sin(phase)]
        array[i, 26] = [-0.12, 0.5, -0.05 * np.sin(phase)]
        array[i, 27] = [0.12, 0.1 + 0.04 * max(0, np.sin(phase)), 0.1 * np.sin(phase)]
        array[i, 28] = [-0.12, 0.1 + 0.04 * max(0, np.sin(phase + np.pi)), 0.1 * np.sin(phase + np.pi)]
        array[i, 29] = array[i, 27]
        array[i, 30] = array[i, 28]
        array[i, 31] = array[i, 27] + [0, 0, 0.05]
        array[i, 32] = array[i, 28] + [0, 0, 0.05]
        array[i, 11] = [0.2, 1.4, 0.0]
        array[i, 12] = [-0.2, 1.4, 0.0]

    np.save(npy_path, array)
    result = processor.import_outputs([npy_path], session_id="proc-1", fps=30.0)
    assert result.frame_count == frames
    metrics = processor.calculate_gait_metrics_3d(result)
    assert "stride_length" in metrics
    assert metrics["step_width"]["average"] > 0
    json_path = tmp_path / "out.json"
    processor.export_to_json(result, json_path)
    assert json_path.exists()


def test_processor_health_includes_import_formats(tmp_path: Path):
    processor = FreeMoCapProcessor(output_dir=str(tmp_path))
    health = processor.health()
    assert health["import_formats"] == [".json", ".csv", ".npy"]
    assert "multi_camera_ready" in health
