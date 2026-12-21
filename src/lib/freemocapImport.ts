/**
 * Client-side import of FreeMoCap / motion-capture output files.
 * JSON and CSV can be parsed in the browser. NPY files are sent to the Python backend.
 */

import type { FrameData3D, JointData3D, MotionCaptureData } from '@/services/freemocapApi';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object');

const toNumber = (value: unknown, fallback = 0): number => {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
};

const normalizeJoint = (joint: unknown): JointData3D | null => {
  if (!isRecord(joint)) return null;
  return {
    x: toNumber(joint.x),
    y: toNumber(joint.y),
    z: toNumber(joint.z),
    confidence: toNumber(joint.confidence ?? joint.visibility, 1),
  };
};

export function motionCaptureFromUnknown(data: unknown, sessionId = `import_${Date.now()}`): MotionCaptureData {
  if (!isRecord(data) || !Array.isArray(data.frames)) {
    throw new Error('Motion file must contain a frames array');
  }

  const fps = toNumber(data.fps, 30) || 30;
  const frames: FrameData3D[] = data.frames.map((frame, index) => {
    const record = isRecord(frame) ? frame : {};
    const jointsIn = isRecord(record.joints) ? record.joints : {};
    const joints: Record<string, JointData3D> = {};
    Object.entries(jointsIn).forEach(([name, value]) => {
      const joint = normalizeJoint(value);
      if (joint) joints[name] = joint;
    });
    return {
      frame_number: toNumber(record.frame_number ?? record.frameNumber, index),
      timestamp: toNumber(record.timestamp, index / fps),
      joints,
    };
  });

  const jointNames = Array.isArray(data.joint_names)
    ? (data.joint_names as string[])
    : Array.isArray(data.jointNames)
      ? (data.jointNames as string[])
      : Object.keys(frames[0]?.joints ?? {});

  return {
    session_id: String(data.session_id ?? data.sessionId ?? sessionId),
    duration_seconds: toNumber(data.duration_seconds ?? data.durationSeconds, frames.length / fps),
    frame_count: frames.length,
    fps,
    joint_names: jointNames,
    skeleton_connections: Array.isArray(data.skeleton_connections)
      ? (data.skeleton_connections as Array<[string, string]>)
      : [],
    camera_parameters: isRecord(data.camera_parameters)
      ? {
          estimated_from_single_camera: Boolean(data.camera_parameters.estimated_from_single_camera),
          camera_count: toNumber(data.camera_parameters.camera_count, 0),
        }
      : { estimated_from_single_camera: false, camera_count: 0 },
    metadata: {
      source: 'imported_json',
      version: '0.3.0',
      processing_pipeline: 'client_import',
      ...(isRecord(data.metadata) ? data.metadata : {}),
    },
    frames,
  };
}

export function parseMotionCsv(csv: string, fps = 30): MotionCaptureData {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV file is empty');
  }
  const headers = lines[0].split(',').map((header) => header.trim());
  const lower = headers.map((header) => header.toLowerCase());
  const tidy = lower.includes('keypoint') && lower.includes('x') && lower.includes('y') && lower.includes('z');

  const frames: FrameData3D[] = [];

  if (tidy) {
    const grouped = new Map<number, Record<string, JointData3D>>();
    for (let i = 1; i < lines.length; i += 1) {
      const values = lines[i].split(',');
      const row: Record<string, string> = {};
      headers.forEach((header, idx) => {
        row[header.toLowerCase()] = values[idx];
      });
      const frameIdx = Math.round(toNumber(row.frame ?? row.frame_number, 0));
      const keypoint = row.keypoint || row.landmark || row.joint;
      if (!keypoint) continue;
      const joints = grouped.get(frameIdx) ?? {};
      joints[keypoint] = {
        x: toNumber(row.x),
        y: toNumber(row.y),
        z: toNumber(row.z),
        confidence: toNumber(row.confidence ?? row.visibility, 1),
      };
      grouped.set(frameIdx, joints);
    }
    Array.from(grouped.keys())
      .sort((a, b) => a - b)
      .forEach((frameIdx) => {
        frames.push({
          frame_number: frameIdx,
          timestamp: frameIdx / fps,
          joints: grouped.get(frameIdx) ?? {},
        });
      });
  } else {
    const jointNames: string[] = [];
    headers.forEach((header) => {
      const match = header.match(/^(.+?)_(x|y|z|confidence)$/);
      if (match && !jointNames.includes(match[1])) jointNames.push(match[1]);
    });

    for (let i = 1; i < lines.length; i += 1) {
      const values = lines[i].split(',');
      const row: Record<string, string> = {};
      headers.forEach((header, idx) => {
        row[header] = values[idx];
      });
      const joints: Record<string, JointData3D> = {};
      jointNames.forEach((name) => {
        joints[name] = {
          x: toNumber(row[`${name}_x`]),
          y: toNumber(row[`${name}_y`]),
          z: toNumber(row[`${name}_z`]),
          confidence: toNumber(row[`${name}_confidence`], 1),
        };
      });
      frames.push({
        frame_number: i - 1,
        timestamp: toNumber(row.timestamp, (i - 1) / fps),
        joints,
      });
    }
  }

  return motionCaptureFromUnknown(
    {
      session_id: `csv_${Date.now()}`,
      fps,
      frames,
      metadata: { source: 'imported_csv', processing_pipeline: 'client_import' },
    },
    `csv_${Date.now()}`,
  );
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

export async function parseMotionFileInBrowser(file: File): Promise<MotionCaptureData> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.json')) {
    const text = await readFileText(file);
    return motionCaptureFromUnknown(JSON.parse(text));
  }
  if (name.endsWith('.csv')) {
    return parseMotionCsv(await readFileText(file));
  }
  throw new Error('Browser import supports JSON and CSV. Use the backend to import NPY files.');
}

export function isBackendImportRequired(file: File): boolean {
  return file.name.toLowerCase().endsWith('.npy');
}
