/**
 * Sample Motion Data Generator
 * 
 * Generates realistic-looking motion data for testing the 3D viewer
 * without needing to record actual video.
 */

import { MotionCaptureResult } from '../services/mediapipeProcessor';

// Joint names from MediaPipe
const JOINT_NAMES = [
  'nose', 'left_eye_inner', 'left_eye', 'left_eye_outer',
  'right_eye_inner', 'right_eye', 'right_eye_outer',
  'left_ear', 'right_ear', 'mouth_left', 'mouth_right',
  'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
  'left_wrist', 'right_wrist', 'left_pinky', 'right_pinky',
  'left_index', 'right_index', 'left_thumb', 'right_thumb',
  'left_hip', 'right_hip', 'left_knee', 'right_knee',
  'left_ankle', 'right_ankle', 'left_heel', 'right_heel',
  'left_foot_index', 'right_foot_index'
];

interface GaitPattern {
  baseHeight: number;
  strideAmplitude: number;
  cadence: number; // steps per second
  swayAmplitude: number;
  armSwing: number;
}

/**
 * Generate a walking motion pattern
 */
export function generateGaitMotion(
  durationSeconds: number = 5,
  fps: number = 30,
  pattern: Partial<GaitPattern> = {}
): MotionCaptureResult {
  const config: GaitPattern = {
    baseHeight: 0.5,
    strideAmplitude: 0.15,
    cadence: 1.5, // ~90 steps per minute
    swayAmplitude: 0.02,
    armSwing: 0.1,
    ...pattern,
  };

  const totalFrames = Math.floor(durationSeconds * fps);
  const frames: MotionCaptureResult['frames'] = [];

  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    const phase = (t * config.cadence * 2 * Math.PI) % (2 * Math.PI);

    // Base joint positions with gait motion
    const joints: MotionCaptureResult['frames'][0]['joints'] = {};

    // Calculate leg motion (alternating stride)
    const leftLegPhase = Math.sin(phase);
    const rightLegPhase = Math.sin(phase + Math.PI);

    // Head and torso (minimal movement, slight sway)
    joints.nose = {
      x: 0.5 + Math.sin(phase * 2) * config.swayAmplitude,
      y: config.baseHeight + Math.abs(Math.sin(phase)) * 0.01,
      z: Math.sin(phase * 2) * 0.02,
      visibility: 0.99,
    };

    // Shoulders (counter-rotation with hips)
    joints.left_shoulder = {
      x: 0.35 + Math.sin(phase * 2) * config.swayAmplitude,
      y: config.baseHeight - 0.05,
      z: Math.sin(phase) * 0.03,
      visibility: 0.98,
    };
    joints.right_shoulder = {
      x: 0.65 + Math.sin(phase * 2) * config.swayAmplitude,
      y: config.baseHeight - 0.05,
      z: -Math.sin(phase) * 0.03,
      visibility: 0.98,
    };

    // Arms (swinging opposite to legs)
    joints.left_elbow = {
      x: 0.30,
      y: config.baseHeight - 0.15 + rightLegPhase * config.armSwing,
      z: rightLegPhase * 0.05,
      visibility: 0.97,
    };
    joints.right_elbow = {
      x: 0.70,
      y: config.baseHeight - 0.15 + leftLegPhase * config.armSwing,
      z: leftLegPhase * 0.05,
      visibility: 0.97,
    };

    joints.left_wrist = {
      x: 0.28,
      y: config.baseHeight - 0.25 + rightLegPhase * config.armSwing * 1.5,
      z: rightLegPhase * 0.08,
      visibility: 0.96,
    };
    joints.right_wrist = {
      x: 0.72,
      y: config.baseHeight - 0.25 + leftLegPhase * config.armSwing * 1.5,
      z: leftLegPhase * 0.08,
      visibility: 0.96,
    };

    // Hips (counter-rotation)
    joints.left_hip = {
      x: 0.42 + Math.sin(phase * 2) * config.swayAmplitude,
      y: config.baseHeight - 0.15,
      z: Math.sin(phase + Math.PI) * 0.02,
      visibility: 0.99,
    };
    joints.right_hip = {
      x: 0.58 + Math.sin(phase * 2) * config.swayAmplitude,
      y: config.baseHeight - 0.15,
      z: Math.sin(phase) * 0.02,
      visibility: 0.99,
    };

    // Knees (flexion during stride)
    joints.left_knee = {
      x: 0.42 + leftLegPhase * config.strideAmplitude * 0.3,
      y: config.baseHeight - 0.35 - Math.max(0, leftLegPhase) * 0.05,
      z: leftLegPhase * config.strideAmplitude,
      visibility: 0.98,
    };
    joints.right_knee = {
      x: 0.58 + rightLegPhase * config.strideAmplitude * 0.3,
      y: config.baseHeight - 0.35 - Math.max(0, rightLegPhase) * 0.05,
      z: rightLegPhase * config.strideAmplitude,
      visibility: 0.98,
    };

    // Ankles
    joints.left_ankle = {
      x: 0.42 + leftLegPhase * config.strideAmplitude * 0.6,
      y: config.baseHeight - 0.55 + Math.max(0, leftLegPhase) * 0.08,
      z: leftLegPhase * config.strideAmplitude * 1.2,
      visibility: 0.97,
    };
    joints.right_ankle = {
      x: 0.58 + rightLegPhase * config.strideAmplitude * 0.6,
      y: config.baseHeight - 0.55 + Math.max(0, rightLegPhase) * 0.08,
      z: rightLegPhase * config.strideAmplitude * 1.2,
      visibility: 0.97,
    };

    // Heels and foot indices
    joints.left_heel = {
      x: joints.left_ankle.x,
      y: joints.left_ankle.y,
      z: joints.left_ankle.z - 0.02,
      visibility: 0.95,
    };
    joints.right_heel = {
      x: joints.right_ankle.x,
      y: joints.right_ankle.y,
      z: joints.right_ankle.z - 0.02,
      visibility: 0.95,
    };

    joints.left_foot_index = {
      x: joints.left_ankle.x,
      y: joints.left_ankle.y - 0.02,
      z: joints.left_ankle.z + 0.05,
      visibility: 0.94,
    };
    joints.right_foot_index = {
      x: joints.right_ankle.x,
      y: joints.right_ankle.y - 0.02,
      z: joints.right_ankle.z + 0.05,
      visibility: 0.94,
    };

    // Fill remaining joints with reasonable values
    const remainingJoints = [
      'left_eye_inner', 'left_eye', 'left_eye_outer',
      'right_eye_inner', 'right_eye', 'right_eye_outer',
      'left_ear', 'right_ear', 'mouth_left', 'mouth_right',
      'left_pinky', 'right_pinky', 'left_index', 'right_index',
      'left_thumb', 'right_thumb',
    ];

    remainingJoints.forEach(name => {
      joints[name] = {
        x: joints.nose.x + (Math.random() - 0.5) * 0.1,
        y: joints.nose.y + (Math.random() - 0.5) * 0.05,
        z: joints.nose.z + (Math.random() - 0.5) * 0.02,
        visibility: 0.7 + Math.random() * 0.2,
      };
    });

    frames.push({
      frameNumber: i,
      timestamp: t,
      joints,
    });
  }

  return {
    frames,
    fps,
    durationSeconds,
    frameCount: frames.length,
    sessionId: `sample_${Date.now()}`,
    jointNames: JOINT_NAMES,
    metadata: {
      source: 'sample',
      modelComplexity: 2,
      processingPipeline: 'synthetic-gait-generator',
    },
  };
}

/**
 * Generate a hand motion pattern (finger tapping)
 */
export function generateHandMotion(
  durationSeconds: number = 5,
  fps: number = 30
): MotionCaptureResult {
  const totalFrames = Math.floor(durationSeconds * fps);
  const frames: MotionCaptureResult['frames'] = [];

  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    const phase = (t * 3) % 1; // 3 taps per second
    const tapHeight = Math.sin(phase * Math.PI) * 0.1;

    const joints: MotionCaptureResult['frames'][0]['joints'] = {};

    // Left arm (stationary)
    joints.left_shoulder = { x: 0.3, y: 0.6, z: 0, visibility: 0.99 };
    joints.left_elbow = { x: 0.35, y: 0.45, z: 0.1, visibility: 0.98 };
    joints.left_wrist = { x: 0.38, y: 0.3, z: 0.2, visibility: 0.97 };

    // Right arm with tapping motion
    joints.right_shoulder = { x: 0.7, y: 0.6, z: 0, visibility: 0.99 };
    joints.right_elbow = { x: 0.65, y: 0.45, z: 0.1, visibility: 0.98 };
    joints.right_wrist = {
      x: 0.62,
      y: 0.3,
      z: 0.2 + tapHeight,
      visibility: 0.97,
    };

    // Fingers
    ['left_pinky', 'left_index', 'left_thumb', 'right_pinky', 'right_index', 'right_thumb'].forEach(name => {
      const isRight = name.startsWith('right');
      const base = isRight ? joints.right_wrist : joints.left_wrist;
      joints[name] = {
        x: base.x + (Math.random() - 0.5) * 0.05,
        y: base.y - 0.05,
        z: base.z + 0.02,
        visibility: 0.9 + Math.random() * 0.08,
      };
    });

    // Fill remaining joints
    JOINT_NAMES.forEach(name => {
      if (!joints[name]) {
        joints[name] = {
          x: 0.5 + (Math.random() - 0.5) * 0.2,
          y: 0.5 + (Math.random() - 0.5) * 0.2,
          z: (Math.random() - 0.5) * 0.1,
          visibility: 0.7 + Math.random() * 0.2,
        };
      }
    });

    frames.push({
      frameNumber: i,
      timestamp: t,
      joints,
    });
  }

  return {
    frames,
    fps,
    durationSeconds,
    frameCount: frames.length,
    sessionId: `hand_sample_${Date.now()}`,
    jointNames: JOINT_NAMES,
    metadata: {
      source: 'sample',
      modelComplexity: 2,
      processingPipeline: 'synthetic-hand-generator',
    },
  };
}

/**
 * Parse uploaded motion data file (JSON or CSV)
 */
export function parseMotionDataFile(file: File): Promise<MotionCaptureResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;

        if (file.name.endsWith('.json')) {
          const data = JSON.parse(content);
          // Validate structure
          if (!data.frames || !Array.isArray(data.frames)) {
            throw new Error('Invalid JSON: missing frames array');
          }
          resolve(data as MotionCaptureResult);
        } else if (file.name.endsWith('.csv')) {
          const result = parseCSV(content);
          resolve(result);
        } else {
          reject(new Error('Unsupported file format. Use JSON or CSV.'));
        }
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

/**
 * Parse CSV motion data
 */
function parseCSV(csv: string): MotionCaptureResult {
  const lines = csv.trim().split('\n');
  const headers = lines[0].split(',');

  // Find joint names from headers (format: joint_x, joint_y, joint_z, joint_confidence)
  const jointSet = new Set<string>();
  headers.forEach(h => {
    const match = h.match(/^(.+?)_(x|y|z|confidence)$/);
    if (match) jointSet.add(match[1]);
  });
  const jointNames = Array.from(jointSet);

  const frames: MotionCaptureResult['frames'] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',');
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = values[idx];
    });

    const joints: MotionCaptureResult['frames'][0]['joints'] = {};

    jointNames.forEach(name => {
      const x = parseFloat(row[`${name}_x`] || '0');
      const y = parseFloat(row[`${name}_y`] || '0');
      const z = parseFloat(row[`${name}_z`] || '0');
      const confidence = parseFloat(row[`${name}_confidence`] || '0.5');

      joints[name] = { x, y, z, visibility: confidence };
    });

    frames.push({
      frameNumber: i - 1,
      timestamp: parseFloat(row['timestamp'] || `${i / 30}`),
      joints,
    });
  }

  return {
    frames,
    fps: 30, // Default
    durationSeconds: frames.length / 30,
    frameCount: frames.length,
    sessionId: `uploaded_${Date.now()}`,
    jointNames,
    metadata: {
      source: 'upload',
      modelComplexity: 2,
      processingPipeline: 'csv-parser',
    },
  };
}