// Browser-only — never import from server code paths.
import * as tf from "@tensorflow/tfjs";
import * as poseDetection from "@tensorflow-models/pose-detection";

let detector: poseDetection.PoseDetector | null = null;
let initPromise: Promise<poseDetection.PoseDetector> | null = null;

export async function initializePoseDetector(): Promise<poseDetection.PoseDetector> {
  if (detector) return detector;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await tf.ready();
    const d = await poseDetection.createDetector(
      poseDetection.SupportedModels.MoveNet,
      {
        modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
        enableSmoothing: true,
        minPoseScore: 0.3,
      },
    );
    detector = d;
    return d;
  })();
  return initPromise;
}

export async function detectPose(
  source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement,
): Promise<poseDetection.Pose[]> {
  const d = detector ?? (await initializePoseDetector());
  return d.estimatePoses(source);
}

export function getKeypoint(pose: poseDetection.Pose, name: string) {
  return pose.keypoints.find((kp) => kp.name === name);
}

export function calculateDistance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function calculateAngle(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
) {
  const rad = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((rad * 180) / Math.PI);
  if (angle > 180) angle = 360 - angle;
  return angle;
}

export interface MotionJoint { x: number; y: number; z: number; confidence: number }
export interface MotionFrame { timestamp: number; joints: Record<string, MotionJoint> }
export interface MotionData {
  frames: MotionFrame[];
  fps: number;
  durationSeconds: number;
  sessionId?: string;
  width: number;
  height: number;
}

const TRACKED = [
  "nose",
  "left_shoulder", "right_shoulder",
  "left_elbow", "right_elbow",
  "left_wrist", "right_wrist",
  "left_hip", "right_hip",
  "left_knee", "right_knee",
  "left_ankle", "right_ankle",
];

export function poseToFrame(pose: poseDetection.Pose, timestamp: number, w: number, h: number): MotionFrame {
  const joints: Record<string, MotionJoint> = {};
  for (const name of TRACKED) {
    const kp = getKeypoint(pose, name);
    if (!kp) continue;
    // Normalize to [-0.5, 0.5] roughly; viewer scales it.
    joints[name] = {
      x: (kp.x / w) - 0.5,
      y: (kp.y / h) - 0.5,
      z: 0,
      confidence: kp.score ?? 0,
    };
  }
  return { timestamp, joints };
}

/** Extract pose frames from a video element by seeking at a target fps. */
export async function extractMotionFromVideo(
  videoUrl: string,
  opts: { targetFps?: number; onProgress?: (p: number) => void; sessionId?: string } = {},
): Promise<MotionData> {
  const targetFps = opts.targetFps ?? 10;
  const video = document.createElement("video");
  video.src = videoUrl;
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Failed to load video"));
  });

  const duration = video.duration;
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!isFinite(duration) || duration <= 0) throw new Error("Video duration unavailable");

  await initializePoseDetector();

  const frames: MotionFrame[] = [];
  const step = 1 / targetFps;
  const total = Math.max(1, Math.floor(duration / step));

  for (let i = 0; i < total; i++) {
    const t = i * step;
    await new Promise<void>((resolve, reject) => {
      const onSeeked = () => { video.removeEventListener("seeked", onSeeked); resolve(); };
      const onErr = () => { video.removeEventListener("error", onErr); reject(new Error("Seek failed")); };
      video.addEventListener("seeked", onSeeked);
      video.addEventListener("error", onErr);
      video.currentTime = Math.min(t, Math.max(0, duration - 0.001));
    });
    const poses = await detectPose(video);
    if (poses[0]) frames.push(poseToFrame(poses[0], t, width, height));
    opts.onProgress?.((i + 1) / total);
  }

  return {
    frames,
    fps: targetFps,
    durationSeconds: duration,
    sessionId: opts.sessionId,
    width,
    height,
  };
}
