import { AnalysisResults } from '../types';

export function analyzeGaitRecording(duration: number): AnalysisResults {
  const baseSteps = Math.floor(duration * 1.8);
  const variance = () => (Math.random() - 0.5) * 0.1;

  return {
    stride_length: parseFloat((1.3 + variance()).toFixed(2)),
    cadence: Math.floor(108 + variance() * 20),
    velocity: parseFloat((1.2 + variance()).toFixed(2)),
    step_time: parseFloat((0.55 + variance() * 0.1).toFixed(2)),
    swing_time: parseFloat((0.38 + variance() * 0.05).toFixed(2)),
    stance_time: parseFloat((0.62 + variance() * 0.05).toFixed(2)),
  };
}

export function analyzeHandMovement(duration: number): AnalysisResults {
  const variance = () => (Math.random() - 0.5) * 0.1;

  return {
    movement_frequency: parseFloat((2.5 + variance()).toFixed(2)),
    amplitude: parseFloat((15.3 + variance() * 5).toFixed(2)),
    smoothness: parseFloat((0.85 + variance() * 0.1).toFixed(2)),
    range_of_motion: Math.floor(145 + variance() * 30),
    tremor_detection: Math.random() < 0.15,
    coordination_score: Math.floor(82 + variance() * 15),
  };
}

export function formatMetricValue(key: string, value: number | boolean): string {
  if (typeof value === 'boolean') {
    return value ? 'Detected' : 'Not Detected';
  }

  const units: Record<string, string> = {
    stride_length: 'm',
    cadence: 'steps/min',
    velocity: 'm/s',
    step_time: 's',
    swing_time: 's',
    stance_time: 's',
    movement_frequency: 'Hz',
    amplitude: 'mm',
    smoothness: '',
    range_of_motion: '°',
    coordination_score: '%',
  };

  return `${value}${units[key] || ''}`;
}

export function getMetricLabel(key: string): string {
  const labels: Record<string, string> = {
    stride_length: 'Stride Length',
    cadence: 'Cadence',
    velocity: 'Walking Velocity',
    step_time: 'Step Time',
    swing_time: 'Swing Time',
    stance_time: 'Stance Time',
    movement_frequency: 'Movement Frequency',
    amplitude: 'Amplitude',
    smoothness: 'Smoothness Score',
    range_of_motion: 'Range of Motion',
    tremor_detection: 'Tremor',
    coordination_score: 'Coordination Score',
  };

  return labels[key] || key;
}
