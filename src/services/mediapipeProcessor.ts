/**
 * MediaPipe JavaScript Processor
 *
 * Pure client-side 3D motion capture processing using MediaPipe.
 * Runs entirely on iPhone/browser without any backend server.
 */

import { Pose, Results, POSE_CONNECTIONS } from '@mediapipe/pose';
import { Camera } from '@mediapipe/camera_utils';
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils';

export interface JointData3D {
  x: number;  // Normalized [0, 1]
  y: number;  // Normalized [0, 1]
  z: number;  // Depth in meters (relative to hip)
  visibility: number;
}

export interface FrameData3D {
  frameNumber: number;
  timestamp: number;
  joints: Record<string, JointData3D>;
}

export interface MotionCaptureResult {
  sessionId: string;
  durationSeconds: number;
  frameCount: number;
  fps: number;
  jointNames: string[];
  frames: FrameData3D[];
  metadata: {
    source: string;
    modelComplexity: number;
    processingPipeline: string;
  };
}

export interface GaitMetrics3D {
  strideLength: { left: number; right: number; average: number; unit: string };
  stepWidth: { average: number; min: number; max: number; unit: string };
  stepHeight: { average: number; unit: string };
  cadence: { spm: number; estimatedSteps: number };
  gaitSpeed: { average: number; unit: string }; // m/s
  jointAngles: { leftKnee: number[]; rightKnee: number[]; leftHip: number[]; rightHip: number[] };
  sway: { lateral: number; anteroposterior: number; unit: string };
  stepEvents: {
    left: Array<{ frame: number; timestamp: number; type: 'heelStrike' | 'toeOff' }>;
    right: Array<{ frame: number; timestamp: number; type: 'heelStrike' | 'toeOff' }>;
  };
  calibration: {
    pixelToMeterRatio: number;
    referenceLength: number; // meters
    referenceType: 'tibia' | 'femur' | 'bodyHeight' | 'custom';
  };
}

// Landmark names from MediaPipe
const LANDMARK_NAMES = [
  'nose',
  'leftEyeInner', 'leftEye', 'leftEyeOuter',
  'rightEyeInner', 'rightEye', 'rightEyeOuter',
  'leftEar', 'rightEar',
  'mouthLeft', 'mouthRight',
  'leftShoulder', 'rightShoulder',
  'leftElbow', 'rightElbow',
  'leftWrist', 'rightWrist',
  'leftPinky', 'rightPinky',
  'leftIndex', 'rightIndex',
  'leftThumb', 'rightThumb',
  'leftHip', 'rightHip',
  'leftKnee', 'rightKnee',
  'leftAnkle', 'rightAnkle',
  'leftHeel', 'rightHeel',
  'leftFootIndex', 'rightFootIndex'
];

class MediaPipeProcessor {
  private pose: Pose | null = null;
  private camera: Camera | null = null;
  private isProcessing: boolean = false;
  private frames: FrameData3D[] = [];
  private frameCount: number = 0;
  private startTime: number = 0;
  private fps: number = 30;
  private onFrameCallback: ((frame: FrameData3D) => void) | null = null;
  private onCompleteCallback: ((result: MotionCaptureResult) => void) | null = null;

  constructor() {
    this.initializePose();
  }

  /**
   * Initialize MediaPipe Pose
   */
  private initializePose() {
    this.pose = new Pose({
      locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`;
      }
    });

    this.pose.setOptions({
      modelComplexity: 2,  // 0, 1, or 2 (2 is most accurate, best for 3D)
      smoothLandmarks: true,
      enableSegmentation: false,
      smoothSegmentation: false,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });

    this.pose.onResults(this.onResults.bind(this));
  }

  /**
   * Handle MediaPipe results
   */
  private onResults(results: Results) {
    if (!this.isProcessing || !results.poseLandmarks) return;

    const timestamp = (Date.now() - this.startTime) / 1000;
    const frame: FrameData3D = {
      frameNumber: this.frameCount++,
      timestamp,
      joints: {}
    };

    // Extract 3D landmarks
    results.poseLandmarks.forEach((landmark, index) => {
      const name = LANDMARK_NAMES[index];
      if (name) {
        frame.joints[name] = {
          x: landmark.x,
          y: landmark.y,
          z: landmark.z,
          visibility: landmark.visibility || 0
        };
      }
    });

    this.frames.push(frame);

    if (this.onFrameCallback) {
      this.onFrameCallback(frame);
    }
  }

  /**
   * Start real-time processing from camera
   */
  async startCameraProcessing(
    videoElement: HTMLVideoElement,
    onFrame: (frame: FrameData3D) => void,
    onComplete: (result: MotionCaptureResult) => void
  ): Promise<void> {
    if (!this.pose) {
      throw new Error('MediaPipe not initialized');
    }

    this.onFrameCallback = onFrame;
    this.onCompleteCallback = onComplete;
    this.frames = [];
    this.frameCount = 0;
    this.startTime = Date.now();
    this.isProcessing = true;

    // Setup camera
    this.camera = new Camera(videoElement, {
      onFrame: async () => {
        await this.pose!.send({ image: videoElement });
      },
      width: 1280,
      height: 720
    });

    await this.camera.start();
  }

  /**
   * Stop processing
   */
  stopProcessing(): MotionCaptureResult {
    this.isProcessing = false;

    if (this.camera) {
      this.camera.stop();
      this.camera = null;
    }

    const duration = (Date.now() - this.startTime) / 1000;
    this.fps = this.frameCount / duration;

    const result: MotionCaptureResult = {
      sessionId: `session_${Date.now()}`,
      durationSeconds: duration,
      frameCount: this.frameCount,
      fps: this.fps,
      jointNames: LANDMARK_NAMES,
      frames: this.frames,
      metadata: {
        source: 'mediapipe_javascript',
        modelComplexity: 2,
        processingPipeline: 'client_side_3d'
      }
    };

    if (this.onCompleteCallback) {
      this.onCompleteCallback(result);
    }

    return result;
  }

  /**
   * Process a recorded video file
   */
  async processVideoFile(
    videoFile: File,
    onProgress: (progress: number) => void
  ): Promise<MotionCaptureResult> {
    if (!this.pose) {
      throw new Error('MediaPipe not initialized');
    }

    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.src = URL.createObjectURL(videoFile);
      video.muted = true;
      video.playsInline = true;

      const frames: FrameData3D[] = [];
      let frameCount = 0;
      const startTime = Date.now();

      video.onloadedmetadata = async () => {
        const duration = video.duration;
        const fps = 30; // Assume 30fps
        const totalFrames = Math.floor(duration * fps);

        video.play();

        const processFrame = async () => {
          if (video.paused || video.ended) {
            // Processing complete
            const result: MotionCaptureResult = {
              sessionId: `session_${Date.now()}`,
              durationSeconds: duration,
              frameCount: frames.length,
              fps: frames.length / duration,
              jointNames: LANDMARK_NAMES,
              frames,
              metadata: {
                source: 'mediapipe_javascript_file',
                modelComplexity: 2,
                processingPipeline: 'client_side_3d'
              }
            };
            resolve(result);
            return;
          }

          // Send frame to MediaPipe
          await this.pose!.send({ image: video });

          // Get results
          if (this.pose) {
            // Frame processed via onResults callback
          }

          frameCount++;
          const progress = Math.min((frameCount / totalFrames) * 100, 100);
          onProgress(progress);

          // Continue to next frame
          requestAnimationFrame(processFrame);
        };

        // Override onResults for file processing
        this.pose!.onResults((results: Results) => {
          if (results.poseLandmarks) {
            const frame: FrameData3D = {
              frameNumber: frameCount,
              timestamp: video.currentTime,
              joints: {}
            };

            results.poseLandmarks.forEach((landmark, index) => {
              const name = LANDMARK_NAMES[index];
              if (name) {
                frame.joints[name] = {
                  x: landmark.x,
                  y: landmark.y,
                  z: landmark.z,
                  visibility: landmark.visibility || 0
                };
              }
            });

            frames.push(frame);
          }
        });

        processFrame();
      };

      video.onerror = () => {
        reject(new Error('Failed to load video'));
      };
    });
  }

  /**
   * Apply Savitzky-Golay filter for smoothing joint angles
   * Preserves peak values while reducing noise
   */
  private applySavitzkyGolayFilter(data: number[], windowSize: number = 7, polynomialOrder: number = 3): number[] {
    if (data.length < windowSize) return data;

    const halfWindow = Math.floor(windowSize / 2);
    const coefficients = this.calculateSGCoefficients(windowSize, polynomialOrder);
    const smoothed: number[] = [];

    for (let i = 0; i < data.length; i++) {
      let sum = 0;
      let norm = 0;

      for (let j = -halfWindow; j <= halfWindow; j++) {
        const idx = i + j;
        if (idx >= 0 && idx < data.length) {
          const coef = coefficients[j + halfWindow];
          sum += data[idx] * coef;
          norm += coef;
        }
      }

      smoothed.push(norm !== 0 ? sum / norm : data[i]);
    }

    return smoothed;
  }

  /**
   * Calculate Savitzky-Golay filter coefficients
   */
  private calculateSGCoefficients(windowSize: number, polynomialOrder: number): number[] {
    // Pre-computed coefficients for window size 7, order 3
    if (windowSize === 7 && polynomialOrder === 3) {
      return [-0.095, 0.143, 0.286, 0.333, 0.286, 0.143, -0.095];
    }
    // Simple moving average as fallback
    return new Array(windowSize).fill(1 / windowSize);
  }

  /**
   * Detect step events (heel strike and toe off) from foot trajectory
   */
  private detectStepEvents(frames: FrameData3D[]): {
    left: Array<{ frame: number; timestamp: number; type: 'heelStrike' | 'toeOff' }>;
    right: Array<{ frame: number; timestamp: number; type: 'heelStrike' | 'toeOff' }>;
  } {
    const leftEvents: Array<{ frame: number; timestamp: number; type: 'heelStrike' | 'toeOff' }> = [];
    const rightEvents: Array<{ frame: number; timestamp: number; type: 'heelStrike' | 'toeOff' }> = [];

    // Extract heel and toe positions
    const leftHeelY = frames.map(f => f.joints.leftHeel?.y ?? 0);
    const leftToeY = frames.map(f => f.joints.leftFootIndex?.y ?? 0);
    const rightHeelY = frames.map(f => f.joints.rightHeel?.y ?? 0);
    const rightToeY = frames.map(f => f.joints.rightFootIndex?.y ?? 0);

    // Smooth trajectories
    const smoothLeftHeel = this.applyMovingAverage(leftHeelY, 5);
    const smoothLeftToe = this.applyMovingAverage(leftToeY, 5);
    const smoothRightHeel = this.applyMovingAverage(rightHeelY, 5);
    const smoothRightToe = this.applyMovingAverage(rightToeY, 5);

    // Detect minima (highest point in image = lowest Y value)
    const detectMinima = (data: number[], threshold: number = 0.01) => {
      const minima: number[] = [];
      for (let i = 2; i < data.length - 2; i++) {
        if (data[i] < data[i - 1] && data[i] < data[i + 1] &&
            data[i] < data[i - 2] && data[i] < data[i + 2]) {
          // Check if it's a significant minimum
          const localRange = Math.max(...data.slice(i - 5, i + 5)) - Math.min(...data.slice(i - 5, i + 5));
          if (localRange > threshold) {
            minima.push(i);
          }
        }
      }
      return minima;
    };

    // Detect heel strikes (heel minimum when toe is higher)
    const leftHeelMinima = detectMinima(smoothLeftHeel);
    const rightHeelMinima = detectMinima(smoothRightHeel);

    leftHeelMinima.forEach(idx => {
      // Heel strike: heel is low, toe is relatively high
      if (smoothLeftHeel[idx] < smoothLeftToe[idx] - 0.05) {
        leftEvents.push({ frame: idx, timestamp: frames[idx].timestamp, type: 'heelStrike' });
      }
    });

    rightHeelMinima.forEach(idx => {
      if (smoothRightHeel[idx] < smoothRightToe[idx] - 0.05) {
        rightEvents.push({ frame: idx, timestamp: frames[idx].timestamp, type: 'heelStrike' });
      }
    });

    // Detect toe off (toe minimum, heel rising)
    const leftToeMinima = detectMinima(smoothLeftToe);
    const rightToeMinima = detectMinima(smoothRightToe);

    leftToeMinima.forEach(idx => {
      // Toe off: toe is low, heel is rising
      if (smoothLeftToe[idx] < smoothLeftHeel[idx] &&
          (idx === 0 || smoothLeftHeel[idx] > smoothLeftHeel[idx - 1])) {
        leftEvents.push({ frame: idx, timestamp: frames[idx].timestamp, type: 'toeOff' });
      }
    });

    rightToeMinima.forEach(idx => {
      if (smoothRightToe[idx] < smoothRightHeel[idx] &&
          (idx === 0 || smoothRightHeel[idx] > smoothRightHeel[idx - 1])) {
        rightEvents.push({ frame: idx, timestamp: frames[idx].timestamp, type: 'toeOff' });
      }
    });

    // Sort by frame
    leftEvents.sort((a, b) => a.frame - b.frame);
    rightEvents.sort((a, b) => a.frame - b.frame);

    return { left: leftEvents, right: rightEvents };
  }

  /**
   * Simple moving average filter
   */
  private applyMovingAverage(data: number[], windowSize: number): number[] {
    const result: number[] = [];
    const halfWindow = Math.floor(windowSize / 2);

    for (let i = 0; i < data.length; i++) {
      let sum = 0;
      let count = 0;
      for (let j = -halfWindow; j <= halfWindow; j++) {
        const idx = i + j;
        if (idx >= 0 && idx < data.length) {
          sum += data[idx];
          count++;
        }
      }
      result.push(count > 0 ? sum / count : data[i]);
    }

    return result;
  }

  /**
   * Estimate calibration from known body segment lengths
   * Uses tibia length as reference (approx 0.25-0.30m for adults)
   */
  private estimateCalibration(frames: FrameData3D[]): {
    pixelToMeterRatio: number;
    referenceLength: number;
    referenceType: 'tibia' | 'femur' | 'bodyHeight' | 'custom';
  } {
    // Calculate average tibia length in normalized coordinates
    let totalTibiaLength = 0;
    let count = 0;

    frames.forEach(frame => {
      if (frame.joints.leftKnee && frame.joints.leftAnkle) {
        const dx = frame.joints.leftKnee.x - frame.joints.leftAnkle.x;
        const dy = frame.joints.leftKnee.y - frame.joints.leftAnkle.y;
        const dz = frame.joints.leftKnee.z - frame.joints.leftAnkle.z;
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
        totalTibiaLength += length;
        count++;
      }
      if (frame.joints.rightKnee && frame.joints.rightAnkle) {
        const dx = frame.joints.rightKnee.x - frame.joints.rightAnkle.x;
        const dy = frame.joints.rightKnee.y - frame.joints.rightAnkle.y;
        const dz = frame.joints.rightKnee.z - frame.joints.rightAnkle.z;
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
        totalTibiaLength += length;
        count++;
      }
    });

    const avgTibiaLength = count > 0 ? totalTibiaLength / count : 0.3; // fallback

    // Assume average adult tibia is ~0.28m (can be adjusted based on patient height)
    const assumedTibiaLengthMeters = 0.28;
    const pixelToMeterRatio = avgTibiaLength > 0 ? assumedTibiaLengthMeters / avgTibiaLength : 1;

    return {
      pixelToMeterRatio,
      referenceLength: assumedTibiaLengthMeters,
      referenceType: 'tibia'
    };
  }

  /**
   * Calculate 3D gait metrics with enhanced step detection and calibration
   */
  calculateGaitMetrics(result: MotionCaptureResult): GaitMetrics3D {
    if (!result.frames.length) {
      return {
        strideLength: { left: 0, right: 0, average: 0, unit: 'm' },
        stepWidth: { average: 0, min: 0, max: 0, unit: 'm' },
        stepHeight: { average: 0, unit: 'm' },
        cadence: { spm: 0, estimatedSteps: 0 },
        gaitSpeed: { average: 0, unit: 'm/s' },
        jointAngles: { leftKnee: [], rightKnee: [], leftHip: [], rightHip: [] },
        sway: { lateral: 0, anteroposterior: 0, unit: 'm' },
        stepEvents: { left: [], right: [] },
        calibration: { pixelToMeterRatio: 1, referenceLength: 1, referenceType: 'custom' }
      };
    }

    const frames = result.frames;

    // Estimate calibration from body proportions
    const calibration = this.estimateCalibration(frames);
    const pxToM = calibration.pixelToMeterRatio;

    // Detect step events
    const stepEvents = this.detectStepEvents(frames);

    // Calculate step width with calibration
    const stepWidths: number[] = [];
    frames.forEach(frame => {
      if (frame.joints.leftAnkle && frame.joints.rightAnkle) {
        const dx = (frame.joints.leftAnkle.x - frame.joints.rightAnkle.x) * pxToM;
        const dz = (frame.joints.leftAnkle.z - frame.joints.rightAnkle.z) * pxToM;
        const width = Math.sqrt(dx * dx + dz * dz);
        stepWidths.push(width);
      }
    });

    // Calculate raw joint angles then apply temporal filtering
    const rawLeftKneeAngles: number[] = [];
    const rawRightKneeAngles: number[] = [];
    const rawLeftHipAngles: number[] = [];
    const rawRightHipAngles: number[] = [];

    frames.forEach(frame => {
      // Knee angles
      if (frame.joints.leftHip && frame.joints.leftKnee && frame.joints.leftAnkle) {
        rawLeftKneeAngles.push(this.calculateAngle3D(
          frame.joints.leftHip,
          frame.joints.leftKnee,
          frame.joints.leftAnkle
        ));
      }
      if (frame.joints.rightHip && frame.joints.rightKnee && frame.joints.rightAnkle) {
        rawRightKneeAngles.push(this.calculateAngle3D(
          frame.joints.rightHip,
          frame.joints.rightKnee,
          frame.joints.rightAnkle
        ));
      }

      // Hip angles (relative to vertical)
      if (frame.joints.leftShoulder && frame.joints.leftHip && frame.joints.leftKnee) {
        rawLeftHipAngles.push(this.calculateAngle3D(
          frame.joints.leftShoulder,
          frame.joints.leftHip,
          frame.joints.leftKnee
        ));
      }
      if (frame.joints.rightShoulder && frame.joints.rightHip && frame.joints.rightKnee) {
        rawRightHipAngles.push(this.calculateAngle3D(
          frame.joints.rightShoulder,
          frame.joints.rightHip,
          frame.joints.rightKnee
        ));
      }
    });

    // Apply Savitzky-Golay filtering for smooth joint angles
    const leftKneeAngles = this.applySavitzkyGolayFilter(rawLeftKneeAngles, 7, 3);
    const rightKneeAngles = this.applySavitzkyGolayFilter(rawRightKneeAngles, 7, 3);
    const leftHipAngles = this.applySavitzkyGolayFilter(rawLeftHipAngles, 7, 3);
    const rightHipAngles = this.applySavitzkyGolayFilter(rawRightHipAngles, 7, 3);

    // Calculate stride length from step events
    let leftStrideTotal = 0;
    let rightStrideTotal = 0;
    let leftStrideCount = 0;
    let rightStrideCount = 0;

    // Calculate stride from consecutive heel strikes on same foot
    for (let i = 1; i < stepEvents.left.length; i++) {
      const prevEvent = stepEvents.left[i - 1];
      const currEvent = stepEvents.left[i];
      if (prevEvent.type === 'heelStrike' && currEvent.type === 'heelStrike') {
        const prevFrame = frames[prevEvent.frame];
        const currFrame = frames[currEvent.frame];
        if (prevFrame.joints.leftHeel && currFrame.joints.leftHeel) {
          const dx = (currFrame.joints.leftHeel.x - prevFrame.joints.leftHeel.x) * pxToM;
          const dz = (currFrame.joints.leftHeel.z - prevFrame.joints.leftHeel.z) * pxToM;
          const stride = Math.sqrt(dx * dx + dz * dz);
          if (stride > 0.5 && stride < 2.0) { // Filter unrealistic strides
            leftStrideTotal += stride;
            leftStrideCount++;
          }
        }
      }
    }

    for (let i = 1; i < stepEvents.right.length; i++) {
      const prevEvent = stepEvents.right[i - 1];
      const currEvent = stepEvents.right[i];
      if (prevEvent.type === 'heelStrike' && currEvent.type === 'heelStrike') {
        const prevFrame = frames[prevEvent.frame];
        const currFrame = frames[currEvent.frame];
        if (prevFrame.joints.rightHeel && currFrame.joints.rightHeel) {
          const dx = (currFrame.joints.rightHeel.x - prevFrame.joints.rightHeel.x) * pxToM;
          const dz = (currFrame.joints.rightHeel.z - prevFrame.joints.rightHeel.z) * pxToM;
          const stride = Math.sqrt(dx * dx + dz * dz);
          if (stride > 0.5 && stride < 2.0) {
            rightStrideTotal += stride;
            rightStrideCount++;
          }
        }
      }
    }

    const leftStride = leftStrideCount > 0 ? leftStrideTotal / leftStrideCount : 0;
    const rightStride = rightStrideCount > 0 ? rightStrideTotal / rightStrideCount : 0;

    // Calculate step height from maximum foot elevation
    const stepHeights: number[] = [];
    frames.forEach(frame => {
      if (frame.joints.leftAnkle && frame.joints.rightAnkle) {
        const leftHipY = frame.joints.leftHip?.y ?? 0.5;
        const rightHipY = frame.joints.rightHip?.y ?? 0.5;
        const hipY = (leftHipY + rightHipY) / 2;
        const leftFootHeight = Math.abs(hipY - frame.joints.leftAnkle.y) * pxToM;
        const rightFootHeight = Math.abs(hipY - frame.joints.rightAnkle.y) * pxToM;
        stepHeights.push(Math.max(leftFootHeight, rightFootHeight));
      }
    });

    // Calculate cadence from step events
    const totalSteps = stepEvents.left.length + stepEvents.right.length;
    const durationMinutes = result.durationSeconds / 60;
    const cadence = durationMinutes > 0 ? (totalSteps / 2) / durationMinutes : 0;

    // Calculate gait speed: stride length * cadence / 60 (convert to m/s)
    const avgStride = (leftStride + rightStride) / 2;
    const gaitSpeed = avgStride * cadence / 60;

    // Calculate sway with calibration
    const lateralPositions: number[] = [];
    const apPositions: number[] = [];
    frames.forEach(frame => {
      if (frame.joints.leftHip && frame.joints.rightHip) {
        const centerX = ((frame.joints.leftHip.x + frame.joints.rightHip.x) / 2) * pxToM;
        const centerZ = ((frame.joints.leftHip.z + frame.joints.rightHip.z) / 2) * pxToM;
        lateralPositions.push(centerX);
        apPositions.push(centerZ);
      }
    });

    return {
      strideLength: {
        left: leftStride,
        right: rightStride,
        average: avgStride,
        unit: 'm'
      },
      stepWidth: {
        average: stepWidths.length ? stepWidths.reduce((a, b) => a + b) / stepWidths.length : 0,
        min: stepWidths.length ? Math.min(...stepWidths) : 0,
        max: stepWidths.length ? Math.max(...stepWidths) : 0,
        unit: 'm'
      },
      stepHeight: {
        average: stepHeights.length ? stepHeights.reduce((a, b) => a + b) / stepHeights.length : 0,
        unit: 'm'
      },
      cadence: {
        spm: cadence,
        estimatedSteps: Math.round(totalSteps / 2)
      },
      gaitSpeed: {
        average: gaitSpeed,
        unit: 'm/s'
      },
      jointAngles: {
        leftKnee: leftKneeAngles,
        rightKnee: rightKneeAngles,
        leftHip: leftHipAngles,
        rightHip: rightHipAngles
      },
      sway: {
        lateral: lateralPositions.length ? this.calculateStd(lateralPositions) : 0,
        anteroposterior: apPositions.length ? this.calculateStd(apPositions) : 0,
        unit: 'm'
      },
      stepEvents,
      calibration
    };
  }

  /**
   * Calculate angle between three 3D points
   */
  private calculateAngle3D(p1: JointData3D, p2: JointData3D, p3: JointData3D): number {
    const v1 = { x: p1.x - p2.x, y: p1.y - p2.y, z: p1.z - p2.z };
    const v2 = { x: p3.x - p2.x, y: p3.y - p2.y, z: p3.z - p2.z };

    const v1Mag = Math.sqrt(v1.x * v1.x + v1.y * v1.y + v1.z * v1.z);
    const v2Mag = Math.sqrt(v2.x * v2.x + v2.y * v2.y + v2.z * v2.z);

    if (v1Mag === 0 || v2Mag === 0) return 0;

    const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
    const cos = dot / (v1Mag * v2Mag);

    return Math.acos(Math.max(-1, Math.min(1, cos))) * (180 / Math.PI);
  }

  /**
   * Calculate standard deviation
   */
  private calculateStd(values: number[]): number {
    const mean = values.reduce((a, b) => a + b) / values.length;
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    return Math.sqrt(squaredDiffs.reduce((a, b) => a + b) / values.length);
  }

  /**
   * Export to JSON
   */
  exportToJSON(result: MotionCaptureResult): string {
    return JSON.stringify({
      sessionId: result.sessionId,
      durationSeconds: result.durationSeconds,
      frameCount: result.frameCount,
      fps: result.fps,
      jointNames: result.jointNames,
      skeletonConnections: POSE_CONNECTIONS,
      frames: result.frames
    }, null, 2);
  }

  /**
   * Draw landmarks on canvas
   */
  drawLandmarks(
    canvasElement: HTMLCanvasElement,
    frame: FrameData3D
  ) {
    const canvasCtx = canvasElement.getContext('2d');
    if (!canvasCtx) return;

    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    // Convert joints back to MediaPipe format
    const landmarks = LANDMARK_NAMES.map(name => {
      const joint = frame.joints[name];
      return joint ? { x: joint.x, y: joint.y, z: joint.z, visibility: joint.visibility } : { x: 0, y: 0, z: 0, visibility: 0 };
    });

    // Draw connectors
    drawConnectors(canvasCtx, landmarks, POSE_CONNECTIONS,
      { color: '#00FF00', lineWidth: 4 });

    // Draw landmarks
    drawLandmarks(canvasCtx, landmarks,
      { color: '#FF0000', lineWidth: 2, radius: 6 });

    canvasCtx.restore();
  }
}

// Export singleton
export const mediaPipeProcessor = new MediaPipeProcessor();
export default mediaPipeProcessor;