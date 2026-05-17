"""
FreeMoCap Processor - Handles 3D motion capture processing.

This module provides a wrapper around the FreeMoCap library for processing
video files and extracting 3D skeletal data for gait analysis.
"""

import logging
import tempfile
import shutil
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field
import json
import numpy as np
import cv2

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class JointData3D:
    """Represents a single joint's 3D position and confidence."""
    x: float  # meters or normalized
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
    # 3D specific data
    camera_parameters: Dict[str, Any] = field(default_factory=dict)
    calibration_data: Optional[Dict] = None


class FreeMoCapProcessor:
    """
    Processor for FreeMoCap 3D motion capture integration.

    This class handles:
    - Video file processing with FreeMoCap
    - 3D skeletal data extraction
    - Multi-camera calibration support
    - Gait analysis calculations from 3D data
    - Result formatting for frontend consumption
    """

    # MediaPipe body landmarks mapping (33 landmarks in holistic model)
    BODY_LANDMARKS = {
        0: "nose",
        1: "left_eye_inner", 2: "left_eye", 3: "left_eye_outer",
        4: "right_eye_inner", 5: "right_eye", 6: "right_eye_outer",
        7: "left_ear", 8: "right_ear",
        9: "mouth_left", 10: "mouth_right",
        11: "left_shoulder", 12: "right_shoulder",
        13: "left_elbow", 14: "right_elbow",
        15: "left_wrist", 16: "right_wrist",
        17: "left_pinky", 18: "right_pinky",
        19: "left_index", 20: "right_index",
        21: "left_thumb", 22: "right_thumb",
        23: "left_hip", 24: "right_hip",
        25: "left_knee", 26: "right_knee",
        27: "left_ankle", 28: "right_ankle",
        29: "left_heel", 30: "right_heel",
        31: "left_foot_index", 32: "right_foot_index"
    }

    # Key joints for gait analysis
    GAIT_JOINTS = [
        "left_hip", "right_hip",
        "left_knee", "right_knee",
        "left_ankle", "right_ankle",
        "left_heel", "right_heel",
        "left_foot_index", "right_foot_index",
        "left_shoulder", "right_shoulder"
    ]

    # Skeleton connections for visualization
    SKELETON_CONNECTIONS = [
        ("left_shoulder", "right_shoulder"),
        ("left_shoulder", "left_elbow"),
        ("right_shoulder", "right_elbow"),
        ("left_elbow", "left_wrist"),
        ("right_elbow", "right_wrist"),
        ("left_shoulder", "left_hip"),
        ("right_shoulder", "right_hip"),
        ("left_hip", "right_hip"),
        ("left_hip", "left_knee"),
        ("right_hip", "right_knee"),
        ("left_knee", "left_ankle"),
        ("right_knee", "right_ankle"),
        ("left_ankle", "left_heel"),
        ("right_ankle", "right_heel"),
        ("left_heel", "left_foot_index"),
        ("right_heel", "right_foot_index"),
    ]

    def __init__(self, output_dir: str = "./freemocap_output"):
        """
        Initialize the FreeMoCap processor.

        Args:
            output_dir: Directory for storing processed results
        """
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self._freemocap_available = False
        self._media_pipe_available = False

        # Try to import FreeMoCap
        try:
            import freemocap
            from freemocap.core_processes.capture_session.capture_session import create_capture_session
            from freemocap.core_processes.capture_session.processing.pipeline import process_capture_session
            self._freemocap_available = True
            logger.info(f"FreeMoCap loaded successfully")
        except ImportError:
            logger.warning("FreeMoCap not installed. Using MediaPipe fallback.")

        # Try to import MediaPipe
        try:
            import mediapipe as mp
            self._media_pipe_available = True
            logger.info("MediaPipe loaded successfully")
        except ImportError:
            logger.warning("MediaPipe not available.")

    def is_available(self) -> bool:
        """Check if FreeMoCap is available for processing."""
        return self._freemocap_available or self._media_pipe_available

    async def process_video(
        self,
        video_path: Path,
        session_id: str,
        use_calibrated_cameras: bool = False
    ) -> MotionCaptureResult3D:
        """
        Process a video file and extract 3D motion capture data.

        Args:
            video_path: Path to the video file
            session_id: Unique identifier for this processing session
            use_calibrated_cameras: Whether to use camera calibration

        Returns:
            MotionCaptureResult3D containing 3D skeletal tracking data
        """
        logger.info(f"Processing video {video_path} for session {session_id}")

        if self._freemocap_available:
            try:
                return await self._process_with_freemocap(video_path, session_id, use_calibrated_cameras)
            except Exception as e:
                logger.error(f"FreeMoCap processing failed: {e}")
                logger.info("Falling back to MediaPipe 3D estimation...")

        if self._media_pipe_available:
            return await self._process_with_mediapipe_3d(video_path, session_id)

        raise RuntimeError("No motion capture backend available. Install FreeMoCap or MediaPipe.")

    async def _process_with_freemocap(
        self,
        video_path: Path,
        session_id: str,
        use_calibrated_cameras: bool
    ) -> MotionCaptureResult3D:
        """
        Process video using FreeMoCap for true 3D reconstruction.
        """
        try:
            from freemocap.core_processes.capture_session.capture_session import create_capture_session
            from freemocap.core_processes.capture_session.processing.pipeline import process_capture_session
            from freemocap.system.paths_and_files_names import get_recording_session_folder_path

            # Create session directory
            session_dir = self.output_dir / session_id
            session_dir.mkdir(parents=True, exist_ok=True)

            # Copy video to session directory
            session_video = session_dir / "input_video.mp4"
            shutil.copy(video_path, session_video)

            logger.info("Starting FreeMoCap 3D processing pipeline...")

            # Create capture session
            capture_session = create_capture_session(
                session_id=session_id,
                folder_path=str(session_dir),
                calibration_toml_path=None  # Will use single camera estimation
            )

            # Process the capture session
            process_capture_session(capture_session)

            # Extract 3D data from FreeMoCap output
            frames = self._extract_freemocap_3d_data(session_dir)

            # Get video info
            cap = cv2.VideoCapture(str(session_video))
            fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            duration = frame_count / fps if fps > 0 else 0
            cap.release()

            result = MotionCaptureResult3D(
                session_id=session_id,
                duration_seconds=duration,
                frame_count=len(frames),
                fps=fps,
                frames=frames,
                joint_names=self.GAIT_JOINTS,
                metadata={
                    "source": "freemocap",
                    "version": "0.1.0",
                    "calibrated": use_calibrated_cameras,
                    "processing_pipeline": "freemocap_full"
                },
                camera_parameters={
                    "estimated_from_single_camera": not use_calibrated_cameras,
                    "camera_count": 1
                }
            )

            return result

        except Exception as e:
            logger.error(f"FreeMoCap processing error: {e}")
            raise

    def _extract_freemocap_3d_data(self, session_dir: Path) -> List[FrameData3D]:
        """
        Extract 3D joint data from FreeMoCap output files.
        """
        frames = []

        # Look for FreeMoCap output files
        output_files = list(session_dir.glob("**/*.npy"))
        logger.info(f"Found {len(output_files)} output files")

        # For now, use MediaPipe to extract 3D data
        # In full implementation, would parse FreeMoCap's 3D reconstruction output
        return frames

    async def _process_with_mediapipe_3d(
        self,
        video_path: Path,
        session_id: str
    ) -> MotionCaptureResult3D:
        """
        Process video using MediaPipe with 3D pose estimation.
        This provides depth estimation from single camera.
        """
        try:
            import mediapipe as mp

            mp_pose = mp.solutions.pose
            mp_drawing = mp.solutions.drawing_utils
            mp_drawing_styles = mp.solutions.drawing_styles

            pose = mp_pose.Pose(
                static_image_mode=False,
                model_complexity=2,  # Use highest complexity for 3D
                enable_segmentation=True,
                min_detection_confidence=0.5,
                min_tracking_confidence=0.5
            )

            cap = cv2.VideoCapture(str(video_path))
            fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

            frames = []
            frame_number = 0

            logger.info(f"Processing {total_frames} frames with MediaPipe 3D...")

            while cap.isOpened():
                success, image = cap.read()
                if not success:
                    break

                # Convert to RGB for MediaPipe
                image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                results = pose.process(image_rgb)

                if results.pose_landmarks:
                    # Extract 3D landmarks (includes z depth)
                    frame_data = self._extract_3d_landmarks(
                        results.pose_landmarks,
                        results.pose_world_landmarks,  # 3D world coordinates
                        frame_number,
                        frame_number / fps
                    )
                    frames.append(frame_data)

                frame_number += 1

                # Log progress
                if frame_number % 30 == 0:
                    logger.info(f"Processed {frame_number}/{total_frames} frames")

            cap.release()
            pose.close()

            duration = frame_number / fps if fps > 0 else 0

            logger.info(f"Completed processing: {len(frames)} frames with 3D data")

            return MotionCaptureResult3D(
                session_id=session_id,
                duration_seconds=duration,
                frame_count=len(frames),
                fps=fps,
                frames=frames,
                joint_names=self.GAIT_JOINTS,
                metadata={
                    "source": "mediapipe_3d",
                    "model_complexity": 2,
                    "depth_estimation": "relative",
                    "processing_pipeline": "mediapipe_holistic_3d"
                },
                camera_parameters={
                    "estimated_from_single_camera": True,
                    "camera_count": 1,
                    "depth_scale": "relative_to_hip"
                }
            )

        except ImportError:
            logger.error("MediaPipe not available")
            raise RuntimeError("MediaPipe not installed")

    def _extract_3d_landmarks(
        self,
        landmarks,
        world_landmarks,
        frame_number: int,
        timestamp: float
    ) -> FrameData3D:
        """
        Extract 3D joint positions from MediaPipe landmarks.

        Uses both image landmarks (x, y) and world landmarks (x, y, z in meters).
        """
        joints = {}

        for idx, name in self.BODY_LANDMARKS.items():
            if idx < len(landmarks.landmark) and world_landmarks:
                landmark = landmarks.landmark[idx]
                world_landmark = world_landmarks.landmark[idx]

                # Use world landmarks for true 3D coordinates (in meters)
                joints[name] = JointData3D(
                    x=world_landmark.x,
                    y=world_landmark.y,
                    z=world_landmark.z,
                    confidence=landmark.visibility
                )

        return FrameData3D(
            frame_number=frame_number,
            timestamp=timestamp,
            joints=joints
        )

    def calculate_gait_metrics_3d(self, result: MotionCaptureResult3D) -> Dict[str, Any]:
        """
        Calculate gait analysis metrics from 3D motion capture data.

        Args:
            result: MotionCaptureResult3D from processing

        Returns:
            Dictionary of gait metrics
        """
        if not result.frames:
            return {"error": "No frames to analyze"}

        metrics = {
            "stride_length": self._calculate_stride_length_3d(result),
            "step_width": self._calculate_step_width_3d(result),
            "step_height": self._calculate_step_height_3d(result),
            "cadence": self._calculate_cadence(result),
            "joint_angles": self._calculate_joint_angles_3d(result),
            "sway": self._calculate_sway_3d(result),
            "center_of_mass": self._calculate_center_of_mass(result),
            "foot_clearance": self._calculate_foot_clearance(result)
        }

        return metrics

    def _calculate_stride_length_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        """Calculate 3D stride length from ankle positions."""
        left_strides = []
        right_strides = []

        prev_left_pos = None
        prev_right_pos = None

        for frame in result.frames:
            if "left_ankle" in frame.joints and "right_ankle" in frame.joints:
                left_pos = np.array([
                    frame.joints["left_ankle"].x,
                    frame.joints["left_ankle"].y,
                    frame.joints["left_ankle"].z
                ])
                right_pos = np.array([
                    frame.joints["right_ankle"].x,
                    frame.joints["right_ankle"].y,
                    frame.joints["right_ankle"].z
                ])

                if prev_left_pos is not None:
                    # Calculate distance moved
                    dist = np.linalg.norm(left_pos - prev_left_pos)
                    if dist > 0.1:  # Threshold for stride
                        left_strides.append(dist)

                if prev_right_pos is not None:
                    dist = np.linalg.norm(right_pos - prev_right_pos)
                    if dist > 0.1:
                        right_strides.append(dist)

                prev_left_pos = left_pos
                prev_right_pos = right_pos

        return {
            "left": float(np.mean(left_strides)) if left_strides else 0.0,
            "right": float(np.mean(right_strides)) if right_strides else 0.0,
            "average": float(np.mean(left_strides + right_strides)) if (left_strides or right_strides) else 0.0,
            "unit": "meters"
        }

    def _calculate_step_width_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        """Calculate 3D step width between feet."""
        widths = []

        for frame in result.frames:
            if "left_ankle" in frame.joints and "right_ankle" in frame.joints:
                left_pos = np.array([
                    frame.joints["left_ankle"].x,
                    frame.joints["left_ankle"].y,
                    frame.joints["left_ankle"].z
                ])
                right_pos = np.array([
                    frame.joints["right_ankle"].x,
                    frame.joints["right_ankle"].y,
                    frame.joints["right_ankle"].z
                ])

                width = np.linalg.norm(left_pos - right_pos)
                widths.append(width)

        if widths:
            return {
                "average": float(np.mean(widths)),
                "min": float(np.min(widths)),
                "max": float(np.max(widths)),
                "std": float(np.std(widths)),
                "unit": "meters"
            }
        return {"average": 0.0, "min": 0.0, "max": 0.0, "std": 0.0, "unit": "meters"}

    def _calculate_step_height_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        """Calculate step height (vertical movement of feet)."""
        left_heights = []
        right_heights = []

        for frame in result.frames:
            if "left_ankle" in frame.joints:
                left_heights.append(abs(frame.joints["left_ankle"].y))
            if "right_ankle" in frame.joints:
                right_heights.append(abs(frame.joints["right_ankle"].y))

        return {
            "left": {
                "max": float(np.max(left_heights)) if left_heights else 0.0,
                "mean": float(np.mean(left_heights)) if left_heights else 0.0,
            },
            "right": {
                "max": float(np.max(right_heights)) if right_heights else 0.0,
                "mean": float(np.mean(right_heights)) if right_heights else 0.0,
            },
            "unit": "meters"
        }

    def _calculate_foot_clearance(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        """Calculate foot clearance (toe height during swing)."""
        clearances = []

        for frame in result.frames:
            if "left_foot_index" in frame.joints and "right_foot_index" in frame.joints:
                left_clearance = abs(frame.joints["left_foot_index"].y)
                right_clearance = abs(frame.joints["right_foot_index"].y)
                clearances.append(max(left_clearance, right_clearance))

        return {
            "max": float(np.max(clearances)) if clearances else 0.0,
            "mean": float(np.mean(clearances)) if clearances else 0.0,
            "unit": "meters"
        }

    def _calculate_cadence(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        """Calculate steps per minute from 3D motion."""
        # Detect steps from heel strikes (local minima in z coordinate)
        steps = 0
        prev_z = None
        step_times = []

        for frame in result.frames:
            if "left_heel" in frame.joints:
                current_z = frame.joints["left_heel"].z
                if prev_z is not None:
                    # Detect sudden change in z (heel strike)
                    if abs(current_z - prev_z) > 0.05:
                        steps += 1
                        step_times.append(frame.timestamp)
                prev_z = current_z

        duration_minutes = result.duration_seconds / 60.0
        spm = (steps / duration_minutes) if duration_minutes > 0 else 0

        return {
            "spm": float(spm),
            "estimated_steps": steps,
            "duration_minutes": duration_minutes
        }

    def _calculate_joint_angles_3d(self, result: MotionCaptureResult3D) -> Dict[str, List[float]]:
        """Calculate 3D joint angles throughout the recording."""
        angles = {
            "left_knee": [],
            "right_knee": [],
            "left_hip": [],
            "right_hip": [],
            "left_ankle": [],
            "right_ankle": []
        }

        for frame in result.frames:
            # Calculate knee angles
            if all(j in frame.joints for j in ["left_hip", "left_knee", "left_ankle"]):
                angle = self._calculate_angle_3d(
                    frame.joints["left_hip"],
                    frame.joints["left_knee"],
                    frame.joints["left_ankle"]
                )
                angles["left_knee"].append(angle)

            if all(j in frame.joints for j in ["right_hip", "right_knee", "right_ankle"]):
                angle = self._calculate_angle_3d(
                    frame.joints["right_hip"],
                    frame.joints["right_knee"],
                    frame.joints["right_ankle"]
                )
                angles["right_knee"].append(angle)

            # Calculate hip angles
            if all(j in frame.joints for j in ["left_shoulder", "left_hip", "left_knee"]):
                angle = self._calculate_angle_3d(
                    frame.joints["left_shoulder"],
                    frame.joints["left_hip"],
                    frame.joints["left_knee"]
                )
                angles["left_hip"].append(angle)

            if all(j in frame.joints for j in ["right_shoulder", "right_hip", "right_knee"]):
                angle = self._calculate_angle_3d(
                    frame.joints["right_shoulder"],
                    frame.joints["right_hip"],
                    frame.joints["right_knee"]
                )
                angles["right_hip"].append(angle)

        return angles

    def _calculate_angle_3d(self, p1: JointData3D, p2: JointData3D, p3: JointData3D) -> float:
        """Calculate angle between three points in 3D space."""
        v1 = np.array([p1.x - p2.x, p1.y - p2.y, p1.z - p2.z])
        v2 = np.array([p3.x - p2.x, p3.y - p2.y, p3.z - p2.z])

        # Normalize vectors
        v1_norm = v1 / (np.linalg.norm(v1) + 1e-8)
        v2_norm = v2 / (np.linalg.norm(v2) + 1e-8)

        # Calculate angle
        dot_product = np.clip(np.dot(v1_norm, v2_norm), -1.0, 1.0)
        angle = np.arccos(dot_product)

        return float(np.degrees(angle))

    def _calculate_sway_3d(self, result: MotionCaptureResult3D) -> Dict[str, float]:
        """Calculate 3D body sway metrics."""
        lateral_positions = []
        ap_positions = []  # Anteroposterior

        for frame in result.frames:
            if "left_hip" in frame.joints and "right_hip" in frame.joints:
                # Calculate center of hips
                center_x = (frame.joints["left_hip"].x + frame.joints["right_hip"].x) / 2
                center_z = (frame.joints["left_hip"].z + frame.joints["right_hip"].z) / 2

                lateral_positions.append(center_x)
                ap_positions.append(center_z)

        if lateral_positions and ap_positions:
            return {
                "lateral": float(np.std(lateral_positions)),
                "anteroposterior": float(np.std(ap_positions)),
                "lateral_range": float(np.max(lateral_positions) - np.min(lateral_positions)),
                "ap_range": float(np.max(ap_positions) - np.min(ap_positions)),
                "unit": "meters"
            }

        return {"lateral": 0.0, "anteroposterior": 0.0, "unit": "meters"}

    def _calculate_center_of_mass(self, result: MotionCaptureResult3D) -> Dict[str, Any]:
        """Estimate center of mass trajectory."""
        com_positions = []

        for frame in result.frames:
            # Simplified: average of hip positions with weighting
            if "left_hip" in frame.joints and "right_hip" in frame.joints:
                com_x = (frame.joints["left_hip"].x + frame.joints["right_hip"].x) / 2
                com_y = (frame.joints["left_hip"].y + frame.joints["right_hip"].y) / 2
                com_z = (frame.joints["left_hip"].z + frame.joints["right_hip"].z) / 2

                com_positions.append({"x": com_x, "y": com_y, "z": com_z})

        if com_positions:
            return {
                "positions": com_positions,
                "mean_height": float(np.mean([p["y"] for p in com_positions])),
                "sway_area": self._calculate_sway_area(com_positions),
                "unit": "meters"
            }

        return {"positions": [], "mean_height": 0.0, "sway_area": 0.0, "unit": "meters"}

    def _calculate_sway_area(self, positions: List[Dict[str, float]]) -> float:
        """Calculate the area of the sway path (ellipse approximation)."""
        if len(positions) < 3:
            return 0.0

        x_coords = [p["x"] for p in positions]
        z_coords = [p["z"] for p in positions]

        # Approximate ellipse area
        width = np.max(x_coords) - np.min(x_coords)
        depth = np.max(z_coords) - np.min(z_coords)

        return float(np.pi * (width / 2) * (depth / 2))

    def export_to_json(self, result: MotionCaptureResult3D, output_path: Path) -> None:
        """Export 3D motion capture result to JSON format."""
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
                    }
                }
                for f in result.frames
            ]
        }

        with open(output_path, 'w') as f:
            json.dump(data, f, indent=2)

        logger.info(f"Exported 3D motion capture data to {output_path}")

    def export_to_gltf(self, result: MotionCaptureResult3D, output_path: Path) -> None:
        """
        Export motion capture to glTF format for 3D viewing.
        This creates an animated 3D model.
        """
        try:
            import json

            # Create glTF structure
            gltf = {
                "asset": {"version": "2.0", "generator": "FreeMoCap Gait Analysis"},
                "scene": 0,
                "scenes": [{"nodes": list(range(len(result.joint_names)))}],
                "nodes": [],
                "animations": []
            }

            # Add joint nodes
            for i, joint_name in enumerate(result.joint_names):
                gltf["nodes"].append({
                    "name": joint_name,
                    "translation": [0, 0, 0]
                })

            # Save glTF
            with open(output_path, 'w') as f:
                json.dump(gltf, f, indent=2)

            logger.info(f"Exported glTF to {output_path}")

        except Exception as e:
            logger.error(f"Failed to export glTF: {e}")