import * as tf from '@tensorflow/tfjs';
import * as poseDetection from '@tensorflow-models/pose-detection';

let detector: poseDetection.PoseDetector | null = null;

export async function initializePoseDetector(): Promise<poseDetection.PoseDetector> {
  await tf.ready();
  
  if (detector) return detector;

  const detectorConfig: poseDetection.MoveNetModelConfig = {
    modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
    enableSmoothing: true,
    minPoseScore: 0.3,
  };

  detector = await poseDetection.createDetector(
    poseDetection.SupportedModels.MoveNet,
    detectorConfig
  );

  return detector;
}

export async function detectPose(
  video: HTMLVideoElement | HTMLCanvasElement
): Promise<poseDetection.Pose[]> {
  if (!detector) {
    detector = await initializePoseDetector();
  }

  const poses = await detector.estimatePoses(video);
  return poses;
}

export function getKeypoint(
  pose: poseDetection.Pose,
  name: string
): poseDetection.Keypoint | undefined {
  return pose.keypoints.find((kp) => kp.name === name);
}

export function calculateDistance(
  point1: { x: number; y: number },
  point2: { x: number; y: number }
): number {
  return Math.sqrt(
    Math.pow(point2.x - point1.x, 2) + Math.pow(point2.y - point1.y, 2)
  );
}

export function calculateAngle(
  point1: { x: number; y: number },
  point2: { x: number; y: number },
  point3: { x: number; y: number }
): number {
  const radians =
    Math.atan2(point3.y - point2.y, point3.x - point2.x) -
    Math.atan2(point1.y - point2.y, point1.x - point2.x);
  let angle = Math.abs((radians * 180) / Math.PI);
  if (angle > 180) angle = 360 - angle;
  return angle;
}

export interface GaitFrame {
  timestamp: number;
  leftAnkle: { x: number; y: number } | null;
  rightAnkle: { x: number; y: number } | null;
  leftKnee: { x: number; y: number } | null;
  rightKnee: { x: number; y: number } | null;
  leftHip: { x: number; y: number } | null;
  rightHip: { x: number; y: number } | null;
  nose: { x: number; y: number } | null;
}

export interface HandFrame {
  timestamp: number;
  leftWrist: { x: number; y: number } | null;
  rightWrist: { x: number; y: number } | null;
  leftElbow: { x: number; y: number } | null;
  rightElbow: { x: number; y: number } | null;
  leftShoulder: { x: number; y: number } | null;
  rightShoulder: { x: number; y: number } | null;
}

export function extractGaitFrame(
  pose: poseDetection.Pose,
  timestamp: number
): GaitFrame {
  const leftAnkle = getKeypoint(pose, 'left_ankle');
  const rightAnkle = getKeypoint(pose, 'right_ankle');
  const leftKnee = getKeypoint(pose, 'left_knee');
  const rightKnee = getKeypoint(pose, 'right_knee');
  const leftHip = getKeypoint(pose, 'left_hip');
  const rightHip = getKeypoint(pose, 'right_hip');
  const nose = getKeypoint(pose, 'nose');

  return {
    timestamp,
    leftAnkle: leftAnkle && leftAnkle.score! > 0.3 ? { x: leftAnkle.x, y: leftAnkle.y } : null,
    rightAnkle: rightAnkle && rightAnkle.score! > 0.3 ? { x: rightAnkle.x, y: rightAnkle.y } : null,
    leftKnee: leftKnee && leftKnee.score! > 0.3 ? { x: leftKnee.x, y: leftKnee.y } : null,
    rightKnee: rightKnee && rightKnee.score! > 0.3 ? { x: rightKnee.x, y: rightKnee.y } : null,
    leftHip: leftHip && leftHip.score! > 0.3 ? { x: leftHip.x, y: leftHip.y } : null,
    rightHip: rightHip && rightHip.score! > 0.3 ? { x: rightHip.x, y: rightHip.y } : null,
    nose: nose && nose.score! > 0.3 ? { x: nose.x, y: nose.y } : null,
  };
}

export function extractHandFrame(
  pose: poseDetection.Pose,
  timestamp: number
): HandFrame {
  const leftWrist = getKeypoint(pose, 'left_wrist');
  const rightWrist = getKeypoint(pose, 'right_wrist');
  const leftElbow = getKeypoint(pose, 'left_elbow');
  const rightElbow = getKeypoint(pose, 'right_elbow');
  const leftShoulder = getKeypoint(pose, 'left_shoulder');
  const rightShoulder = getKeypoint(pose, 'right_shoulder');

  return {
    timestamp,
    leftWrist: leftWrist && leftWrist.score! > 0.3 ? { x: leftWrist.x, y: leftWrist.y } : null,
    rightWrist: rightWrist && rightWrist.score! > 0.3 ? { x: rightWrist.x, y: rightWrist.y } : null,
    leftElbow: leftElbow && leftElbow.score! > 0.3 ? { x: leftElbow.x, y: leftElbow.y } : null,
    rightElbow: rightElbow && rightElbow.score! > 0.3 ? { x: rightElbow.x, y: rightElbow.y } : null,
    leftShoulder: leftShoulder && leftShoulder.score! > 0.3 ? { x: leftShoulder.x, y: leftShoulder.y } : null,
    rightShoulder: rightShoulder && rightShoulder.score! > 0.3 ? { x: rightShoulder.x, y: rightShoulder.y } : null,
  };
}
