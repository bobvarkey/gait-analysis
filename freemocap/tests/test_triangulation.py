import numpy as np

from triangulation import default_camera_matrices, triangulate_point, triangulate_frame


def test_triangulate_point_recovers_known_coordinate():
    projections = default_camera_matrices(2, (1280, 720), radius=3.0, height=1.0)
    point = np.array([0.1, 1.2, 0.05, 1.0])
    observations = []
    for projection in projections:
        projected = projection @ point
        observations.append((projected[0] / projected[2], projected[1] / projected[2], 1.0))

    recovered, confidence = triangulate_point(observations, projections)
    assert confidence > 0.9
    assert np.linalg.norm(recovered - point[:3]) < 1e-5


def test_triangulate_frame_requires_two_views():
    projections = default_camera_matrices(2, (640, 480))
    camera_a = np.array([[100.0, 120.0, 0.9], [110.0, 200.0, 0.8]])
    camera_b = np.array([[140.0, 118.0, 0.95], [150.0, 198.0, 0.85]])
    output = triangulate_frame([camera_a, camera_b], projections)
    assert output.shape == (2, 4)
    assert np.isfinite(output[:, :3]).all()
