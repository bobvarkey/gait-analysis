"""
FreeMoCap Processor - multi-camera 3D motion capture processing.

This module:
- Invokes the official FreeMoCap headless pipeline when the library is installed
- Reconstructs 3D skeletons from multiple webcam videos with MediaPipe + triangulation
- Imports existing FreeMoCap CSV / NPY / JSON outputs
- Calculates research gait metrics from 3D trajectories (separate from clinical DGI scoring)
"""

from __future__ import annotations

import logging
import shutil
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import cv2
import numpy as np

try:
    from .importer import import_motion_files
    from .landmarks import (
        BODY_LANDMARK_NAMES,
        BODY_LANDMARKS,
        DEFAULT_SHOULDER_WIDTH_M,
        GAIT_JOINTS,
        SKELETON_CONNECTIONS,
    )
    from .official import (
        import_official_module,
        official_freemocap_available,
        official_freemocap_version,
    )
    from .triangulation import (
        default_camera_matrices,
        scale_skeleton_to_metres,
        triangulate_frame,
    )
except ImportError:
    from importer import import_motion_files
    from landmarks import (
        BODY_LANDMARK_NAMES,
        BODY_LANDMARKS,
        DEFAULT_SHOULDER_WIDTH_M,
        GAIT_JOINTS,
        SKELETON_CONNECTIONS,
    )
    from official import (
        import_official_module,
        official_freemocap_available,
        official_freemocap_version,
    )
    from triangulation import (
        default_camera_matrices,
        scale_skeleton_to_metres,
        triangulate_frame,
    )

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

ProgressCallback = Optional[Callable[[int, str], None]]


@dataclass
class JointData3D:
    """Represents a single joint's 3D position and confidence."""

    x: float
    y: float
    z: float
    confidence: float = 1.0


@dataclass
class FrameData3D:
    """Represents 3D motion capture data for a single frame."""

    frame_number: int
    timestamp: float
    joints: Dict[str, JointData3D] = field(default_factory=dict)


@dataclass
class MotionCaptureResult3D:
    """Complete 3D motion capture result from FreeMoCap processing."""

    session_id: str
    duration_seconds: float
    frame_count: int
    fps: float
    frames: List[FrameData3D] = field(default_factory=list)
    joint_names: List[str] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)
    camera_parameters: Dict[str, Any] = field(default_factory=dict)
    calibration_data: Optional[Dict] = None


class FreeMoCapProcessor:
    """Processor for FreeMoCap multi-camera 3D motion capture."""

    BODY_LANDMARKS = BODY_LANDMARKS
    GAIT_JOINTS = GAIT_JOINTS
    SKELETON_CONNECTIONS = SKELETON_CONNECTIONS

    def __init__(self, output_dir: str = "./freemocap_output"):
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self._freemocap_available = official_freemocap_available()
        self._media_pipe_available = False
        self._opencv_available = True

        if self._freemocap_available:
            logger.info(
                "Official FreeMoCap library loaded (version %s)",
                official_freemocap_version() or "unknown",
            )
        else:
            logger.warning(
                "Official FreeMoCap library is not installed. "
                "Using the built-in multi-camera reconstruction pipeline."
            )

        try:
            import mediapipe as mp  # noqa: F401

            self._media_pipe_available = hasattr(mp, "solutions")
            if self._media_pipe_available:
                logger.info("MediaPipe loaded successfully")
            else:
                logger.warning("MediaPipe is installed but Pose solutions are unavailable.")
        except ImportError:
            logger.warning("MediaPipe not available.")

    def is_available(self) -> bool:
        """True when at least one 3D processing backend can run."""
        return self._freemocap_available or self._media_pipe_available

    def health(self) -> Dict[str, Any]:
        return {
            "processor_ready": self.is_available(),
            "freemocap_library_available": self._freemocap_available,
            "freemocap_library_version": official_freemocap_version(),
            "mediapipe_available": self._media_pipe_available,
            "opencv_available": self._opencv_available,
            "multi_camera_ready": self.is_available(),
            "import_formats": [".json", ".csv", ".npy"],
        }

    def _report(self, callback: ProgressCallback, progress: int, stage: str) -> None:
        if callback:
            callback(progress, stage)

    def process_videos(
        self,
        video_paths: List[Path],
        session_id: str,
        use_calibrated_cameras: bool = False,
        calibration_toml_path: Optional[Path] = None,
        progress_callback: ProgressCallback = None,
    ) -> MotionCaptureResult3D:
        if not video_paths:
            raise ValueError("At least one video is required")

        session_dir = self.output_dir / session_id
        videos_dir = session_dir / "synchronized_videos"
        videos_dir.mkdir(parents=True, exist_ok=True)

        stored_paths: List[Path] = []
        for index, source in enumerate(video_paths):
            suffix = source.suffix.lower() or ".mp4"
            dest = videos_dir / f"camera_{index}{suffix}"
            if source.resolve() != dest.resolve():
                shutil.copy(source, dest)
            stored_paths.append(dest)

        self._report(progress_callback, 8, "Videos saved")

        if self._freemocap_available and (
            len(stored_paths) == 1 or calibration_toml_path or use_calibrated_cameras
        ):
            try:
                self._report(progress_callback, 15, "Running official FreeMoCap pipeline")
                result = self._process_with_official_freemocap(
                    session_dir=session_dir,
                    session_id=session_id,
                    calibration_toml_path=calibration_toml_path,
                    camera_count=len(stored_paths),
                    progress_callback=progress_callback,
                )
                if result.frames:
                    return result
                logger.warning("Official FreeMoCap produced no frames; using built-in pipeline")
            except Exception as exc:
                logger.error("Official FreeMoCap processing failed: %s", exc)
                logger.info("Falling back to built-in multi-camera reconstruction")

        if not self._media_pipe_available:
            raise RuntimeError(
                "No motion capture backend available. Install FreeMoCap or MediaPipe."
            )

        if len(stored_paths) >= 2:
            return self._process_multicam_builtin(
                stored_paths, session_id, progress_callback
            )
        return self._process_with_mediapipe_3d(
            stored_paths[0], session_id, progress_callback
        )

    async def process_video(
        self,
        video_path: Path,
        session_id: str,
        use_calibrated_cameras: bool = False,
        progress_callback: ProgressCallback = None,
    ) -> MotionCaptureResult3D:
        return self.process_videos(
            [video_path],
            session_id,
            use_calibrated_cameras=use_calibrated_cameras,
            progress_callback=progress_callback,
        )

    def import_outputs(
        self,
        file_paths: List[Path],
        session_id: str,
        fps: float = 30.0,
        progress_callback: ProgressCallback = None,
    ) -> MotionCaptureResult3D:
        self._report(progress_callback, 20, "Reading FreeMoCap output files")
        payload = import_motion_files(file_paths, session_id=session_id, fps=fps)
        result = self.result_from_payload(payload)
        self._report(progress_callback, 90, "Imported skeletal trajectories")
        return result

    def result_from_payload(self, payload: Dict[str, Any]) -> MotionCaptureResult3D:
        frames: List[FrameData3D] = []
        for frame in payload.get("frames", []):
            joints = {
                name: JointData3D(
                    x=float(joint.get("x", 0.0)),
                    y=float(joint.get("y", 0.0)),
                    z=float(joint.get("z", 0.0)),
                    confidence=float(joint.get("confidence", joint.get("visibility", 1.0))),
                )
                for name, joint in (frame.get("joints") or {}).items()
            }
            frames.append(
                FrameData3D(
                    frame_number=int(frame.get("frame_number", len(frames))),
                    timestamp=float(frame.get("timestamp", 0.0)),
                    joints=joints,
                )
            )
        return MotionCaptureResult3D(
            session_id=str(payload.get("session_id", "")),
            duration_seconds=float(payload.get("duration_seconds", 0.0)),
            frame_count=int(payload.get("frame_count", len(frames))),
            fps=float(payload.get("fps", 30.0)),
            frames=frames,
            joint_names=list(payload.get("joint_names") or BODY_LANDMARK_NAMES),
            metadata=dict(payload.get("metadata") or {}),
            camera_parameters=dict(payload.get("camera_parameters") or {}),
        )

    def _process_with_official_freemocap(
        self,
        session_dir: Path,
        session_id: str,
        calibration_toml_path: Optional[Path],
        camera_count: int,
        progress_callback: ProgressCallback,
    ) -> MotionCaptureResult3D:
        headless = import_official_module(
            "freemocap.core_processes.process_motion_capture_videos.process_recording_headless"
        )
        kwargs = {
            "recording_path": session_dir,
            "run_blender": False,
            "make_jupyter_notebook": False,
            "use_tqdm": False,
        }
        if calibration_toml_path:
            kwargs["path_to_camera_calibration_toml"] = calibration_toml_path
        headless.process_recording_headless(**kwargs)
        self._report(progress_callback, 75, "Reading FreeMoCap 3D output")
        frames = self._extract_freemocap_3d_data(session_dir)
        fps, duration = self._video_timing(session_dir / "synchronized_videos")
        return MotionCaptureResult3D(
            session_id=session_id,
            duration_seconds=duration,
            frame_count=len(frames),
            fps=fps,
            frames=frames,
            joint_names=BODY_LANDMARK_NAMES,
            metadata={
                "source": "freemocap",
                "version": official_freemocap_version() or "unknown",
                "calibrated": bool(calibration_toml_path),
                "processing_pipeline": "freemocap_official_headless",
            },
            camera_parameters={
                "estimated_from_single_camera": camera_count < 2,
                "camera_count": camera_count,
            },
        )

    def _extract_freemocap_3d_data(self, session_dir: Path) -> List[FrameData3D]:
        candidates = []
        search_roots = [
            session_dir / "output_data",
            session_dir,
        ]
        patterns = [
            "*skeleton_3d.npy",
            "*body_3d_xyz.npy",
            "*_3d_xyz.npy",
            "*skeleton_3d.csv",
            "*body_3d_xyz.csv",
        ]
        for root in search_roots:
            if not root.exists():
                continue
            for pattern in patterns:
                candidates.extend(sorted(root.glob(pattern)))
                candidates.extend(sorted(root.glob(f"**/{pattern}")))

        unique: List[Path] = []
        for path in candidates:
            if path not in unique:
                unique.append(path)

        if not unique:
            logger.warning("No FreeMoCap 3D output files found in %s", session_dir)
            return []

        payload = import_motion_files(unique[:1], session_id=session_dir.name)
        return self.result_from_payload(payload).frames

    def _video_timing(self, videos_dir: Path) -> tuple[float, float]:
        videos = sorted(videos_dir.glob("*"))
        if not videos:
            return 30.0, 0.0
        cap = cv2.VideoCapture(str(videos[0]))
        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        cap.release()
        duration = frame_count / fps if fps > 0 else 0.0
        return float(fps), float(duration)

    def _detect_video_landmarks(
        self,
        video_path: Path,
        progress_callback: ProgressCallback,
        progress_start: int,
        progress_end: int,
    ) -> tuple[np.ndarray, float, tuple[int, int]]:
        import mediapipe as mp

        pose = mp.solutions.pose.Pose(
            static_image_mode=False,
            model_complexity=1,
            enable_segmentation=False,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        cap = cv2.VideoCapture(str(video_path))
        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1280)
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 720)
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        detections: List[np.ndarray] = []
        frame_number = 0

        while cap.isOpened():
            success, image = cap.read()
            if not success:
                break
            rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            results = pose.process(rgb)
            frame = np.zeros((len(BODY_LANDMARK_NAMES), 3), dtype=float)
            if results.pose_landmarks:
                for idx, landmark in enumerate(results.pose_landmarks.landmark):
                    if idx >= len(BODY_LANDMARK_NAMES):
                        break
                    frame[idx, 0] = landmark.x * width
                    frame[idx, 1] = landmark.y * height
                    frame[idx, 2] = landmark.visibility
            detections.append(frame)
            frame_number += 1
            if total and frame_number % 10 == 0:
                frac = frame_number / total
                progress = int(progress_start + (progress_end - progress_start) * frac)
                self._report(
                    progress_callback,
                    progress,
                    f"Detecting pose in {video_path.name}",
                )

        cap.release()
        pose.close()
        if not detections:
            raise RuntimeError(f"No frames read from {video_path}")
        return np.stack(detections, axis=0), float(fps), (width, height)

    def _process_multicam_builtin(
        self,
        video_paths: List[Path],
        session_id: str,
        progress_callback: ProgressCallback,
    ) -> MotionCaptureResult3D:
        per_camera = []
        fps = 30.0
        image_size = (1280, 720)
        for index, path in enumerate(video_paths):
            start = 15 + int(50 * index / max(len(video_paths), 1))
            end = 15 + int(50 * (index + 1) / max(len(video_paths), 1))
            detections, cam_fps, cam_size = self._detect_video_landmarks(
                path, progress_callback, start, end
            )
            per_camera.append(detections)
            fps = cam_fps or fps
            image_size = cam_size

        frame_count = min(camera.shape[0] for camera in per_camera)
        projections = default_camera_matrices(len(video_paths), image_size)
        reconstructed = np.zeros((frame_count, len(BODY_LANDMARK_NAMES), 3), dtype=float)
        confidences = np.zeros((frame_count, len(BODY_LANDMARK_NAMES)), dtype=float)

        self._report(progress_callback, 70, "Triangulating multi-camera 3D skeleton")
        for frame_idx in range(frame_count):
            observations = [camera[frame_idx] for camera in per_camera]
            triangulated = triangulate_frame(observations, projections)
            reconstructed[frame_idx] = triangulated[:, :3]
            confidences[frame_idx] = np.nan_to_num(triangulated[:, 3], nan=0.0)

        reconstructed = scale_skeleton_to_metres(
            reconstructed, target_shoulder_width_m=DEFAULT_SHOULDER_WIDTH_M
        )
        frames = self._frames_from_arrays(reconstructed, confidences, fps)
        duration = frame_count / fps if fps else 0.0
        self._report(progress_callback, 88, "Multi-camera reconstruction complete")
        return MotionCaptureResult3D(
            session_id=session_id,
            duration_seconds=duration,
            frame_count=len(frames),
            fps=fps,
            frames=frames,
            joint_names=BODY_LANDMARK_NAMES,
            metadata={
                "source": "multicam_triangulation",
                "version": "0.3.0",
                "processing_pipeline": "mediapipe_multicam_triangulation",
                "calibration": "estimated_camera_ring",
                "notes": (
                    "Uncalibrated webcam geometry is estimated. "
                    "For research-grade metric reconstruction, install FreeMoCap "
                    "and supply a Charuco calibration TOML."
                ),
            },
            camera_parameters={
                "estimated_from_single_camera": False,
                "camera_count": len(video_paths),
                "depth_scale": "shoulder_width_prior",
            },
        )

    def _process_with_mediapipe_3d(
        self,
        video_path: Path,
        session_id: str,
        progress_callback: ProgressCallback = None,
    ) -> MotionCaptureResult3D:
        import mediapipe as mp

        pose = mp.solutions.pose.Pose(
            static_image_mode=False,
            model_complexity=1,
            enable_segmentation=False,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        cap = cv2.VideoCapture(str(video_path))
        fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        frames: List[FrameData3D] = []
        frame_number = 0
        self._report(progress_callback, 20, "Running single-camera 3D pose estimation")

        while cap.isOpened():
            success, image = cap.read()
            if not success:
                break
            image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            results = pose.process(image_rgb)
            if results.pose_landmarks:
                frames.append(
                    self._extract_3d_landmarks(
                        results.pose_landmarks,
                        results.pose_world_landmarks,
                        frame_number,
                        frame_number / fps,
                    )
                )
            frame_number += 1
            if total_frames and frame_number % 10 == 0:
                progress = 20 + int(65 * frame_number / total_frames)
                self._report(progress_callback, progress, "Estimating 3D pose")

        cap.release()
        pose.close()
        duration = frame_number / fps if fps > 0 else 0
        self._report(progress_callback, 88, "Single-camera pose estimation complete")
        return MotionCaptureResult3D(
            session_id=session_id,
            duration_seconds=duration,
            frame_count=len(frames),
            fps=fps,
            frames=frames,
            joint_names=BODY_LANDMARK_NAMES,
            metadata={
                "source": "mediapipe_3d",
                "model_complexity": 1,
                "depth_estimation": "relative",
                "processing_pipeline": "mediapipe_holistic_3d",
            },
            camera_parameters={
                "estimated_from_single_camera": True,
                "camera_count": 1,
                "depth_scale": "relative_to_hip",
            },
        )

    def _extract_3d_landmarks(
        self,
        landmarks,
        world_landmarks,
        frame_number: int,
        timestamp: float,
    ) -> FrameData3D:
        joints = {}
        for idx, name in self.BODY_LANDMARKS.items():
            if idx < len(landmarks.landmark) and world_landmarks:
                landmark = landmarks.landmark[idx]
                world_landmark = world_landmarks.landmark[idx]
                joints[name] = JointData3D(
                    x=world_landmark.x,
                    y=world_landmark.y,
                    z=world_landmark.z,
                    confidence=landmark.visibility,
                )
        return FrameData3D(
            frame_number=frame_number,
            timestamp=timestamp,
            joints=joints,
        )

    def _frames_from_arrays(
        self,
        xyz: np.ndarray,
        confidences: np.ndarray,
        fps: float,
    ) -> List[FrameData3D]:
        frames: List[FrameData3D] = []
        for frame_idx in range(xyz.shape[0]):
            joints = {}
            for marker_idx, name in enumerate(BODY_LANDMARK_NAMES):
                point = xyz[frame_idx, marker_idx]
                if not np.isfinite(point).all():
                    continue
                joints[name] = JointData3D(
                    x=float(point[0]),
                    y=float(point[1]),
                    z=float(point[2]),
                    confidence=float(confidences[frame_idx, marker_idx]),
                )
            frames.append(
                FrameData3D(
                    frame_number=frame_idx,
                    timestamp=frame_idx / fps if fps else 0.0,
                    joints=joints,
                )
            )
        return frames

    def calculate_gait_metrics_3d(self, result: MotionCaptureResult3D) -> Dict[str, Any]:
        """
        Calculate research gait metrics from 3D trajectories.

        These metrics are independent of the app's clinical DGI scoring formulas.
        """
        if not result.frames:
            return {"error": "No frames to analyze"}

        return {
            "stride_length": self._calculate_stride_length_3d(result),
            "step_width": self._calculate_step_width_3d(result),
            "step_height": self._calculate_step_height_3d(result),
            "cadence": self._calculate_cadence(result),
            "joint_angles": self._calculate_joint_angles_3d(result),
            "sway": self._calculate_sway_3d(result),
            "center_of_mass": self._calculate_center_of_mass(result),
            "foot_clearance": self._calculate_foot_clearance(result),
        }

    def _joint_array(self, frame: FrameData3D, name: str) -> Optional[np.ndarray]:
        joint = frame.joints.get(name)
        if not joint:
            return None
        return np.array([joint.x, joint.y, joint.z], dtype=float)

    def _calculate_stride_length_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        left_positions = []
        right_positions = []
        for frame in result.frames:
            left = self._joint_array(frame, "left_ankle")
            right = self._joint_array(frame, "right_ankle")
            if left is not None:
                left_positions.append(left)
            if right is not None:
                right_positions.append(right)

        def stride_stats(positions: List[np.ndarray]) -> float:
            if len(positions) < 3:
                return 0.0
            coords = np.stack(positions)
            # Peak-to-peak displacement along the dominant horizontal axis.
            spans = np.ptp(coords[:, [0, 2]], axis=0)
            return float(np.max(spans))

        left = stride_stats(left_positions)
        right = stride_stats(right_positions)
        average = float(np.mean([v for v in (left, right) if v > 0])) if (left or right) else 0.0
        return {"left": left, "right": right, "average": average, "unit": "meters"}

    def _calculate_step_width_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        widths = []
        for frame in result.frames:
            left = self._joint_array(frame, "left_ankle")
            right = self._joint_array(frame, "right_ankle")
            if left is None or right is None:
                continue
            widths.append(float(np.linalg.norm(left - right)))
        if widths:
            return {
                "average": float(np.mean(widths)),
                "min": float(np.min(widths)),
                "max": float(np.max(widths)),
                "std": float(np.std(widths)),
                "unit": "meters",
            }
        return {"average": 0.0, "min": 0.0, "max": 0.0, "std": 0.0, "unit": "meters"}

    def _calculate_step_height_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        left_heights = [
            abs(frame.joints["left_ankle"].y)
            for frame in result.frames
            if "left_ankle" in frame.joints
        ]
        right_heights = [
            abs(frame.joints["right_ankle"].y)
            for frame in result.frames
            if "right_ankle" in frame.joints
        ]
        return {
            "left": {
                "max": float(np.max(left_heights)) if left_heights else 0.0,
                "mean": float(np.mean(left_heights)) if left_heights else 0.0,
            },
            "right": {
                "max": float(np.max(right_heights)) if right_heights else 0.0,
                "mean": float(np.mean(right_heights)) if right_heights else 0.0,
            },
            "unit": "meters",
        }

    def _calculate_foot_clearance(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        clearances = []
        for frame in result.frames:
            values = []
            if "left_foot_index" in frame.joints:
                values.append(abs(frame.joints["left_foot_index"].y))
            if "right_foot_index" in frame.joints:
                values.append(abs(frame.joints["right_foot_index"].y))
            if values:
                clearances.append(max(values))
        return {
            "max": float(np.max(clearances)) if clearances else 0.0,
            "mean": float(np.mean(clearances)) if clearances else 0.0,
            "unit": "meters",
        }

    def _calculate_cadence(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        heights = []
        times = []
        for frame in result.frames:
            heel = frame.joints.get("left_heel") or frame.joints.get("left_ankle")
            if heel:
                heights.append(heel.y)
                times.append(frame.timestamp)
        steps = 0
        if len(heights) >= 3:
            arr = np.asarray(heights)
            for i in range(1, len(arr) - 1):
                if arr[i] < arr[i - 1] and arr[i] <= arr[i + 1]:
                    steps += 1
        duration_minutes = result.duration_seconds / 60.0
        spm = (steps / duration_minutes) if duration_minutes > 0 else 0.0
        return {
            "spm": float(spm),
            "estimated_steps": int(steps),
            "duration_minutes": float(duration_minutes),
        }

    def _calculate_joint_angles_3d(self, result: MotionCaptureResult3D) -> Dict[str, List[float]]:
        angles = {
            "left_knee": [],
            "right_knee": [],
            "left_hip": [],
            "right_hip": [],
            "left_ankle": [],
            "right_ankle": [],
        }
        for frame in result.frames:
            if all(j in frame.joints for j in ["left_hip", "left_knee", "left_ankle"]):
                angles["left_knee"].append(
                    self._calculate_angle_3d(
                        frame.joints["left_hip"],
                        frame.joints["left_knee"],
                        frame.joints["left_ankle"],
                    )
                )
            if all(j in frame.joints for j in ["right_hip", "right_knee", "right_ankle"]):
                angles["right_knee"].append(
                    self._calculate_angle_3d(
                        frame.joints["right_hip"],
                        frame.joints["right_knee"],
                        frame.joints["right_ankle"],
                    )
                )
            if all(j in frame.joints for j in ["left_shoulder", "left_hip", "left_knee"]):
                angles["left_hip"].append(
                    self._calculate_angle_3d(
                        frame.joints["left_shoulder"],
                        frame.joints["left_hip"],
                        frame.joints["left_knee"],
                    )
                )
            if all(j in frame.joints for j in ["right_shoulder", "right_hip", "right_knee"]):
                angles["right_hip"].append(
                    self._calculate_angle_3d(
                        frame.joints["right_shoulder"],
                        frame.joints["right_hip"],
                        frame.joints["right_knee"],
                    )
                )
        return angles

    def _calculate_angle_3d(self, p1: JointData3D, p2: JointData3D, p3: JointData3D) -> float:
        v1 = np.array([p1.x - p2.x, p1.y - p2.y, p1.z - p2.z])
        v2 = np.array([p3.x - p2.x, p3.y - p2.y, p3.z - p2.z])
        v1_norm = v1 / (np.linalg.norm(v1) + 1e-8)
        v2_norm = v2 / (np.linalg.norm(v2) + 1e-8)
        dot_product = np.clip(np.dot(v1_norm, v2_norm), -1.0, 1.0)
        return float(np.degrees(np.arccos(dot_product)))

    def _calculate_sway_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        lateral_positions = []
        ap_positions = []
        for frame in result.frames:
            if "left_hip" in frame.joints and "right_hip" in frame.joints:
                lateral_positions.append(
                    (frame.joints["left_hip"].x + frame.joints["right_hip"].x) / 2
                )
                ap_positions.append(
                    (frame.joints["left_hip"].z + frame.joints["right_hip"].z) / 2
                )
        if lateral_positions and ap_positions:
            return {
                "lateral": float(np.std(lateral_positions)),
                "anteroposterior": float(np.std(ap_positions)),
                "lateral_range": float(np.max(lateral_positions) - np.min(lateral_positions)),
                "ap_range": float(np.max(ap_positions) - np.min(ap_positions)),
                "unit": "meters",
            }
        return {
            "lateral": 0.0,
            "anteroposterior": 0.0,
            "lateral_range": 0.0,
            "ap_range": 0.0,
            "unit": "meters",
        }

    def _calculate_center_of_mass(self, result: MotionCaptureResult3D) -> Dict[str, Any]:
        com_positions = []
        for frame in result.frames:
            if "left_hip" in frame.joints and "right_hip" in frame.joints:
                com_positions.append(
                    {
                        "x": (frame.joints["left_hip"].x + frame.joints["right_hip"].x) / 2,
                        "y": (frame.joints["left_hip"].y + frame.joints["right_hip"].y) / 2,
                        "z": (frame.joints["left_hip"].z + frame.joints["right_hip"].z) / 2,
                    }
                )
        if com_positions:
            return {
                "positions": com_positions,
                "mean_height": float(np.mean([p["y"] for p in com_positions])),
                "sway_area": self._calculate_sway_area(com_positions),
                "unit": "meters",
            }
        return {"positions": [], "mean_height": 0.0, "sway_area": 0.0, "unit": "meters"}

    def _calculate_sway_area(self, positions: List[Dict[str, float]]) -> float:
        if len(positions) < 3:
            return 0.0
        x_coords = [p["x"] for p in positions]
        z_coords = [p["z"] for p in positions]
        width = np.max(x_coords) - np.min(x_coords)
        depth = np.max(z_coords) - np.min(z_coords)
        return float(np.pi * (width / 2) * (depth / 2))

    def export_to_json(self, result: MotionCaptureResult3D, output_path: Path) -> None:
        import json

        data = {
            "session_id": result.session_id,
            "duration_seconds": result.duration_seconds,
            "frame_count": result.frame_count,
            "fps": result.fps,
            "joint_names": result.joint_names,
            "metadata": result.metadata,
            "camera_parameters": result.camera_parameters,
            "skeleton_connections": self.SKELETON_CONNECTIONS,
            "frames": [
                {
                    "frame_number": f.frame_number,
                    "timestamp": f.timestamp,
                    "joints": {
                        name: {"x": j.x, "y": j.y, "z": j.z, "confidence": j.confidence}
                        for name, j in f.joints.items()
                    },
                }
                for f in result.frames
            ],
        }
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w") as handle:
            json.dump(data, handle, indent=2)
        logger.info("Exported 3D motion capture data to %s", output_path)

    def export_to_gltf(self, result: MotionCaptureResult3D, output_path: Path) -> None:
        import json

        gltf = {
            "asset": {"version": "2.0", "generator": "FreeMoCap Gait Analysis"},
            "scene": 0,
            "scenes": [{"nodes": list(range(len(result.joint_names)))}],
            "nodes": [{"name": joint_name, "translation": [0, 0, 0]} for joint_name in result.joint_names],
            "animations": [],
        }
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with open(output_path, "w") as handle:
            json.dump(gltf, handle, indent=2)
        logger.info("Exported glTF to %s", output_path)
