/**
 * Map FreeMoCap 3D research metrics onto the existing gait summary display.
 * This adapter does not change clinical DGI formulas or thresholds.
 */

import type { GaitMetrics3D } from '@/services/freemocapApi';

export interface DisplayGaitMetrics {
  cadence?: number;
  stepCount?: number;
  strideLength?: number;
  stepWidth?: number;
  velocity?: number;
  symmetry?: number;
}

export function toDisplayGaitMetrics(metrics: GaitMetrics3D | null | undefined): DisplayGaitMetrics | null {
  if (!metrics) return null;

  const left = metrics.stride_length?.left ?? 0;
  const right = metrics.stride_length?.right ?? 0;
  const average = metrics.stride_length?.average ?? 0;
  const denom = (left + right) / 2;
  const symmetry = denom > 0 ? Math.max(0, 100 - (Math.abs(left - right) / denom) * 100) : undefined;
  const duration = metrics.cadence?.duration_minutes ?? 0;
  const stride = average || denom;
  const velocity = duration > 0 && stride > 0 && metrics.cadence?.spm
    ? (stride * (metrics.cadence.spm / 2)) / 60
    : undefined;

  return {
    cadence: metrics.cadence?.spm,
    stepCount: metrics.cadence?.estimated_steps,
    strideLength: stride || undefined,
    stepWidth: metrics.step_width?.average,
    velocity,
    symmetry,
  };
}
