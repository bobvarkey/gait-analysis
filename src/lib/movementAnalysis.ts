import { HandFrame, calculateDistance } from './poseDetection';

export interface MovementMetrics {
  leftHandAmplitude: number; // pixels
  rightHandAmplitude: number;
  leftHandFrequency: number; // Hz
  rightHandFrequency: number;
  overallAmplitude: number;
  overallFrequency: number;
  smoothnessScore: number; // 0-100, higher = smoother
  cogwheelingDetected: boolean;
  cogwheelingIntensity: 'none' | 'mild' | 'moderate' | 'severe';
  movementPattern: 'smooth' | 'irregular' | 'jerky';
  velocityProfile: number[];
  accelerationProfile: number[];
}

export const MOVEMENT_REFERENCE_RANGES = {
  amplitude: { min: 5, max: 20, unit: 'cm', label: 'Movement Amplitude' },
  frequency: { min: 0.5, max: 8, unit: 'Hz', label: 'Movement Frequency' },
  smoothness: { min: 70, max: 100, unit: '%', label: 'Smoothness Score' },
};

const IRIS_DIAMETER_MM = 11.7;
const IRIS_DIAMETER_M = 0.0117;

export function analyzeMovement(
  frames: HandFrame[],
  videoDuration: number,
  irisDiameterPx: number = 0 // If 0, amplitude remains in pixels
): MovementMetrics {
  if (frames.length < 10) {
    return getDefaultMovementMetrics();
  }

  // Analyze left hand movement
  const leftWristPositions = frames
    .filter(f => f.leftWrist)
    .map(f => ({ ...f.leftWrist!, timestamp: f.timestamp }));

  const rightWristPositions = frames
    .filter(f => f.rightWrist)
    .map(f => ({ ...f.rightWrist!, timestamp: f.timestamp }));

  const pixelsPerMeter = irisDiameterPx > 0 ? irisDiameterPx / IRIS_DIAMETER_M : 1;
  const leftAnalysis = analyzeHandMovement(leftWristPositions, pixelsPerMeter);
  const rightAnalysis = analyzeHandMovement(rightWristPositions, pixelsPerMeter);

  // Combine velocities for overall analysis
  const allVelocities = [...leftAnalysis.velocities, ...rightAnalysis.velocities];
  const smoothnessResult = calculateSmoothness(allVelocities);

  // Detect cogwheeling
  const cogwheelingResult = detectCogwheeling(allVelocities);

  return {
    leftHandAmplitude: Math.round(leftAnalysis.amplitude * (irisDiameterPx > 0 ? 100 : 1)), // cm if scaled
    rightHandAmplitude: Math.round(rightAnalysis.amplitude * (irisDiameterPx > 0 ? 100 : 1)),
    leftHandFrequency: Math.round(leftAnalysis.frequency * 100) / 100,
    rightHandFrequency: Math.round(rightAnalysis.frequency * 100) / 100,
    overallAmplitude: Math.round(((leftAnalysis.amplitude + rightAnalysis.amplitude) / 2) * (irisDiameterPx > 0 ? 100 : 1)),
    overallFrequency: Math.round(((leftAnalysis.frequency + rightAnalysis.frequency) / 2) * 100) / 100,
    smoothnessScore: Math.round(smoothnessResult.score),
    cogwheelingDetected: cogwheelingResult.detected,
    cogwheelingIntensity: cogwheelingResult.intensity,
    movementPattern: smoothnessResult.pattern,
    velocityProfile: leftAnalysis.velocities.slice(0, 50),
    accelerationProfile: leftAnalysis.accelerations.slice(0, 50),
  };
}

interface HandAnalysis {
  amplitude: number;
  frequency: number;
  velocities: number[];
  accelerations: number[];
}

function analyzeHandMovement(
  positions: Array<{ x: number; y: number; timestamp: number }>,
  pixelsPerMeter: number = 1
): HandAnalysis {
  if (positions.length < 5) {
    return { amplitude: 0, frequency: 0, velocities: [], accelerations: [] };
  }

  // Calculate velocities
  const velocities: number[] = [];
  for (let i = 1; i < positions.length; i++) {
    const distance = calculateDistance(positions[i - 1], positions[i]) / pixelsPerMeter;
    const timeDelta = positions[i].timestamp - positions[i - 1].timestamp;
    if (timeDelta > 0) {
      velocities.push(distance / timeDelta);
    }
  }

  // Calculate accelerations
  const accelerations: number[] = [];
  for (let i = 1; i < velocities.length; i++) {
    const timeDelta = positions[i + 1].timestamp - positions[i].timestamp;
    if (timeDelta > 0) {
      accelerations.push((velocities[i] - velocities[i - 1]) / timeDelta);
    }
  }

  // Calculate amplitude (max displacement from mean position)
  const avgX = positions.reduce((sum, p) => sum + p.x, 0) / positions.length;
  const avgY = positions.reduce((sum, p) => sum + p.y, 0) / positions.length;
  const displacements = positions.map(p => 
    (Math.sqrt(Math.pow(p.x - avgX, 2) + Math.pow(p.y - avgY, 2))) / pixelsPerMeter
  );
  const amplitude = Math.max(...displacements);

  // Calculate frequency using zero-crossing method
  const frequency = calculateFrequency(positions);

  return { amplitude, frequency, velocities, accelerations };
}

function calculateFrequency(
  positions: Array<{ x: number; y: number; timestamp: number }>
): number {
  if (positions.length < 10) return 0;

  // Use x-position for frequency detection
  const xPositions = positions.map(p => p.x);
  const avgX = xPositions.reduce((a, b) => a + b, 0) / xPositions.length;
  
  // Count zero crossings
  let crossings = 0;
  for (let i = 1; i < xPositions.length; i++) {
    if ((xPositions[i - 1] < avgX && xPositions[i] >= avgX) ||
        (xPositions[i - 1] >= avgX && xPositions[i] < avgX)) {
      crossings++;
    }
  }

  // Calculate total duration
  const duration = (positions[positions.length - 1].timestamp - positions[0].timestamp) / 1000;
  
  // Frequency = crossings / 2 (full cycles) / duration
  return duration > 0 ? (crossings / 2) / duration : 0;
}

function calculateSmoothness(velocities: number[]): {
  score: number;
  pattern: 'smooth' | 'irregular' | 'jerky';
} {
  if (velocities.length < 5) {
    return { score: 75, pattern: 'smooth' };
  }

  // Calculate velocity variance
  const avgVelocity = velocities.reduce((a, b) => a + b, 0) / velocities.length;
  const variance = velocities.reduce((sum, v) => sum + Math.pow(v - avgVelocity, 2), 0) / velocities.length;
  const coefficientOfVariation = Math.sqrt(variance) / (avgVelocity || 1);

  // Calculate jerk (rate of change of acceleration)
  let jerkSum = 0;
  for (let i = 2; i < velocities.length; i++) {
    const accel1 = velocities[i - 1] - velocities[i - 2];
    const accel2 = velocities[i] - velocities[i - 1];
    jerkSum += Math.abs(accel2 - accel1);
  }
  const avgJerk = jerkSum / (velocities.length - 2);

  // Calculate smoothness score (inverse of jerk normalized)
  const maxJerk = 100;
  const jerkScore = Math.max(0, 100 - (avgJerk / maxJerk) * 100);
  const cvScore = Math.max(0, 100 - coefficientOfVariation * 50);
  const score = (jerkScore + cvScore) / 2;

  let pattern: 'smooth' | 'irregular' | 'jerky';
  if (score >= 70) {
    pattern = 'smooth';
  } else if (score >= 40) {
    pattern = 'irregular';
  } else {
    pattern = 'jerky';
  }

  return { score, pattern };
}

function detectCogwheeling(velocities: number[]): {
  detected: boolean;
  intensity: 'none' | 'mild' | 'moderate' | 'severe';
} {
  if (velocities.length < 10) {
    return { detected: false, intensity: 'none' };
  }

  // Look for regular oscillations in velocity (characteristic of cogwheeling)
  const velocityDiffs: number[] = [];
  for (let i = 1; i < velocities.length; i++) {
    velocityDiffs.push(velocities[i] - velocities[i - 1]);
  }

  // Count sign changes (oscillations)
  let signChanges = 0;
  for (let i = 1; i < velocityDiffs.length; i++) {
    if ((velocityDiffs[i - 1] > 0 && velocityDiffs[i] < 0) ||
        (velocityDiffs[i - 1] < 0 && velocityDiffs[i] > 0)) {
      signChanges++;
    }
  }

  // Calculate oscillation ratio
  const oscillationRatio = signChanges / velocityDiffs.length;

  // High oscillation ratio with regular pattern indicates cogwheeling
  // Also check for magnitude of oscillations
  const absVelocityDiffs = velocityDiffs.map(Math.abs);
  const avgOscillation = absVelocityDiffs.reduce((a, b) => a + b, 0) / absVelocityDiffs.length;

  let detected = false;
  let intensity: 'none' | 'mild' | 'moderate' | 'severe' = 'none';

  if (oscillationRatio > 0.6 && avgOscillation > 5) {
    detected = true;
    if (avgOscillation > 30) {
      intensity = 'severe';
    } else if (avgOscillation > 15) {
      intensity = 'moderate';
    } else {
      intensity = 'mild';
    }
  }

  return { detected, intensity };
}

function getDefaultMovementMetrics(): MovementMetrics {
  return {
    leftHandAmplitude: 0,
    rightHandAmplitude: 0,
    leftHandFrequency: 0,
    rightHandFrequency: 0,
    overallAmplitude: 0,
    overallFrequency: 0,
    smoothnessScore: 0,
    cogwheelingDetected: false,
    cogwheelingIntensity: 'none',
    movementPattern: 'smooth',
    velocityProfile: [],
    accelerationProfile: [],
  };
}

export function getMovementInterpretation(metrics: MovementMetrics): {
  status: 'normal' | 'attention' | 'concern';
  summary: string;
  recommendations: string[];
} {
  const recommendations: string[] = [];
  let status: 'normal' | 'attention' | 'concern' = 'normal';

  if (metrics.cogwheelingDetected) {
    if (metrics.cogwheelingIntensity === 'severe') {
      status = 'concern';
      recommendations.push('Significant cogwheeling detected - neurological consultation recommended');
    } else if (metrics.cogwheelingIntensity === 'moderate') {
      status = 'attention';
      recommendations.push('Moderate cogwheeling detected - monitor and consider clinical evaluation');
    } else {
      status = 'attention';
      recommendations.push('Mild cogwheeling detected - continue monitoring');
    }
  }

  if (metrics.smoothnessScore < 50) {
    status = status === 'normal' ? 'attention' : status;
    recommendations.push('Movement smoothness is below normal range');
  }

  if (metrics.overallFrequency > 12) {
    status = status === 'normal' ? 'concern' : status;
    recommendations.push('High frequency tremor detected (12Hz+) - urgent neurological consultation recommended');
  } else if (metrics.overallFrequency > 4) {
    status = status === 'normal' ? 'attention' : status;
    recommendations.push('Elevated movement frequency detected - potential physiological or pathological tremor');
  }

  let summary = '';
  if (status === 'normal') {
    summary = 'Movement patterns appear within normal parameters';
  } else if (status === 'attention') {
    summary = 'Some movement irregularities detected - consider monitoring';
  } else {
    summary = 'Movement analysis indicates potential concerns - clinical evaluation recommended';
  }

  if (recommendations.length === 0) {
    recommendations.push('Continue regular movement exercises');
    recommendations.push('Maintain consistent monitoring schedule');
  }

  return { status, summary, recommendations };
}
