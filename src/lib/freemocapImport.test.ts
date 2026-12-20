import { describe, expect, it } from 'vitest';
import { motionCaptureFromUnknown, parseMotionCsv } from './freemocapImport';
import { toDisplayGaitMetrics } from './freemocapMetrics';

describe('freemocapImport', () => {
  it('parses a JSON session with frames', () => {
    const data = motionCaptureFromUnknown({
      session_id: 'json-1',
      fps: 30,
      frames: [
        {
          frame_number: 0,
          timestamp: 0,
          joints: { left_hip: { x: 0.1, y: 0.9, z: 0.0, confidence: 0.8 } },
        },
      ],
    });
    expect(data.session_id).toBe('json-1');
    expect(data.frames[0].joints.left_hip.y).toBe(0.9);
  });

  it('parses a wide CSV export', () => {
    const csv = [
      'timestamp,left_ankle_x,left_ankle_y,left_ankle_z,left_ankle_confidence',
      '0,0.1,0.2,0.3,0.9',
      '0.033,0.11,0.21,0.31,0.8',
    ].join('\n');
    const data = parseMotionCsv(csv);
    expect(data.frame_count).toBe(2);
    expect(data.frames[1].joints.left_ankle.z).toBeCloseTo(0.31);
  });
});

describe('freemocapMetrics', () => {
  it('maps research metrics onto the gait summary without clinical scoring', () => {
    const display = toDisplayGaitMetrics({
      stride_length: { left: 1.2, right: 1.0, average: 1.1, unit: 'meters' },
      step_width: { average: 0.12, min: 0.1, max: 0.14, std: 0.01, unit: 'meters' },
      step_height: { left: { max: 0.1, mean: 0.05 }, right: { max: 0.1, mean: 0.05 }, unit: 'meters' },
      foot_clearance: { max: 0.08, mean: 0.04, unit: 'meters' },
      cadence: { spm: 110, estimated_steps: 20, duration_minutes: 0.18 },
      joint_angles: { left_knee: [], right_knee: [], left_hip: [], right_hip: [], left_ankle: [], right_ankle: [] },
      sway: { lateral: 0.02, anteroposterior: 0.03, lateral_range: 0.04, ap_range: 0.05, unit: 'meters' },
    });
    expect(display?.cadence).toBe(110);
    expect(display?.strideLength).toBe(1.1);
    expect(display?.symmetry).toBeGreaterThan(80);
  });
});
