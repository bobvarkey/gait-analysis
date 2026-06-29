// Lazy-load TensorFlow to reduce initial bundle size
// This module dynamically imports TensorFlow only when needed

let tfPromise: Promise<typeof import('@tensorflow/tfjs')> | null = null;
let poseDetectionPromise: Promise<typeof import('@tensorflow-models/pose-detection')> | null = null;
let detector: import('@tensorflow-models/pose-detection').PoseDetector | null = null;
let tfLoadError: Error | null = null;

// Check if TensorFlow is supported
export function isTensorFlowSupported(): boolean {
  try {
    // Check for WebGL support
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return gl !== null;
  } catch {
    return false;
  }
}

// Check if TensorFlow is available (loaded successfully)
export function isTensorFlowAvailable(): boolean {
  return detector !== null || tfLoadError === null;
}

// Get any TensorFlow load error
export function getTensorFlowError(): Error | null {
  return tfLoadError;
}

async function loadTensorFlow() {
  if (!tfPromise) {
    tfPromise = import('@tensorflow/tfjs');
  }
  return tfPromise;
}

async function loadPoseDetection() {
  if (!poseDetectionPromise) {
    poseDetectionPromise = import('@tensorflow-models/pose-detection');
  }
  return poseDetectionPromise;
}

export async function initializePoseDetector(): Promise<import('@tensorflow-models/pose-detection').PoseDetector> {
  if (tfLoadError) {
    throw tfLoadError;
  }

  try {
    // Check WebGL support first
    if (!isTensorFlowSupported()) {
      throw new Error('WebGL is not supported in this browser. Pose detection requires WebGL.');
    }

    const [tf, poseDetection] = await Promise.all([
      loadTensorFlow(),
      loadPoseDetection(),
    ]);

    await tf.ready();

    if (detector) return detector;

    const detectorConfig: import('@tensorflow-models/pose-detection').MoveNetModelConfig = {
      modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
      enableSmoothing: true,
      minPoseScore: 0.3,
    };

    detector = await poseDetection.createDetector(
      poseDetection.SupportedModels.MoveNet,
      detectorConfig
    );

    return detector;
  } catch (error) {
    console.error('Failed to initialize pose detector:', error);
    tfLoadError = error instanceof Error ? error : new Error('Failed to load pose detection model');
    throw new Error('Failed to load pose detection model. The app will work with sample data and video recording only.');
  }
}

export async function detectPose(
  video: HTMLVideoElement | HTMLCanvasElement
): Promise<import('@tensorflow-models/pose-detection').Pose[]> {
  try {
    if (!detector) {
      detector = await initializePoseDetector();
    }

    const poses = await detector.estimatePoses(video);
    return poses;
  } catch (error) {
    console.error('Pose detection error:', error);
    throw error;
  }
}

export function getKeypoint(
  pose: import('@tensorflow-models/pose-detection').Pose,
  name: string
): import('@tensorflow-models/pose-detection').Keypoint | undefined {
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

  if (angle > 180) {
    angle = 360 - angle;
  }

  return angle;
}

export interface GaitFrame {
  timestamp: number;
  leftAnkle: { x: number; y: number; score: number };
  rightAnkle: { x: number; y: number; score: number };
  leftKnee: { x: number; y: number; score: number };
  rightKnee: { x: number; y: number; score: number };
  leftHip: { x: number; y: number; score: number };
  rightHip: { x: number; y: number; score: number };
  leftShoulder: { x: number; y: number; score: number };
  rightShoulder: { x: number; y: number; score: number };
}

export interface HandFrame {
  timestamp: number;
  leftWrist: { x: number; y: number; score: number };
  rightWrist: { x: number; y: number; score: number };
  leftElbow: { x: number; y: number; score: number };
  rightElbow: { x: number; y: number; score: number };
  leftShoulder: { x: number; y: number; score: number };
  rightShoulder: { x: number; y: number; score: number };
}

export function extractGaitFrame(
  pose: import('@tensorflow-models/pose-detection').Pose,
  timestamp: number
): GaitFrame {
  const leftAnkle = getKeypoint(pose, 'left_ankle')!;
  const rightAnkle = getKeypoint(pose, 'right_ankle')!;
  const leftKnee = getKeypoint(pose, 'left_knee')!;
  const rightKnee = getKeypoint(pose, 'right_knee')!;
  const leftHip = getKeypoint(pose, 'left_hip')!;
  const rightHip = getKeypoint(pose, 'right_hip')!;
  const leftShoulder = getKeypoint(pose, 'left_shoulder')!;
  const rightShoulder = getKeypoint(pose, 'right_shoulder')!;

  return {
    timestamp,
    leftAnkle: { x: leftAnkle.x, y: leftAnkle.y, score: leftAnkle.score ?? 0 },
    rightAnkle: { x: rightAnkle.x, y: rightAnkle.y, score: rightAnkle.score ?? 0 },
    leftKnee: { x: leftKnee.x, y: leftKnee.y, score: leftKnee.score ?? 0 },
    rightKnee: { x: rightKnee.x, y: rightKnee.y, score: rightKnee.score ?? 0 },
    leftHip: { x: leftHip.x, y: leftHip.y, score: leftHip.score ?? 0 },
    rightHip: { x: rightHip.x, y: rightHip.y, score: rightHip.score ?? 0 },
    leftShoulder: { x: leftShoulder.x, y: leftShoulder.y, score: leftShoulder.score ?? 0 },
    rightShoulder: { x: rightShoulder.x, y: rightShoulder.y, score: rightShoulder.score ?? 0 },
  };
}

export function extractHandFrame(
  pose: import('@tensorflow-models/pose-detection').Pose,
  timestamp: number
): HandFrame {
  const leftWrist = getKeypoint(pose, 'left_wrist')!;
  const rightWrist = getKeypoint(pose, 'right_wrist')!;
  const leftElbow = getKeypoint(pose, 'left_elbow')!;
  const rightElbow = getKeypoint(pose, 'right_elbow')!;
  const leftShoulder = getKeypoint(pose, 'left_shoulder')!;
  const rightShoulder = getKeypoint(pose, 'right_shoulder')!;

  return {
    timestamp,
    leftWrist: { x: leftWrist.x, y: leftWrist.y, score: leftWrist.score ?? 0 },
    rightWrist: { x: rightWrist.x, y: rightWrist.y, score: rightWrist.score ?? 0 },
    leftElbow: { x: leftElbow.x, y: leftElbow.y, score: leftElbow.score ?? 0 },
    rightElbow: { x: rightElbow.x, y: rightElbow.y, score: rightElbow.score ?? 0 },
    leftShoulder: { x: leftShoulder.x, y: leftShoulder.y, score: leftShoulder.score ?? 0 },
    rightShoulder: { x: rightShoulder.x, y: rightShoulder.y, score: rightShoulder.score ?? 0 },
  };
}