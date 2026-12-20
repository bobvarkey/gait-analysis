/**
 * FreeMoCap API Service
 *
 * Communicates with the local FreeMoCap Python backend for multi-camera
 * 3D reconstruction, session polling, and importing existing outputs.
 */

import { supabase } from '../lib/supabase';

const API_BASE_URL = import.meta.env.VITE_FREEMOCAP_API_URL || 'http://127.0.0.1:8765';

export interface FreeMoCapHealth {
  status: string;
  freemocap_available: boolean;
  version: string;
  processor_ready?: boolean;
  freemocap_library_available?: boolean;
  freemocap_library_version?: string | null;
  mediapipe_available?: boolean;
  multi_camera_ready?: boolean;
  import_formats?: string[];
}

export interface FreeMoCapSession {
  session_id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  duration_seconds?: number;
  frame_count?: number;
  fps?: number;
  joint_count?: number;
  is_3d?: boolean;
  camera_count?: number;
  camera_parameters?: {
    estimated_from_single_camera: boolean;
    camera_count: number;
    depth_scale?: string;
  };
  status_url?: string;
  results_url?: string;
  download_url?: string;
  progress?: number;
  stage?: string;
  error?: string;
  pipeline?: string;
}

export interface JointData3D {
  x: number;
  y: number;
  z: number;
  confidence: number;
}

export interface FrameData3D {
  frame_number: number;
  timestamp: number;
  joints: Record<string, JointData3D>;
}

export interface MotionCaptureData {
  session_id: string;
  duration_seconds: number;
  frame_count: number;
  fps: number;
  joint_names: string[];
  skeleton_connections: Array<[string, string]>;
  camera_parameters: {
    estimated_from_single_camera: boolean;
    camera_count: number;
    depth_scale?: string;
  };
  metadata: {
    gait_metrics?: GaitMetrics3D;
    source: string;
    version?: string;
    processing_pipeline: string;
    [key: string]: unknown;
  };
  frames: FrameData3D[];
}

export interface GaitMetrics3D {
  stride_length: {
    left: number;
    right: number;
    average: number;
    unit: string;
  };
  step_width: {
    average: number;
    min: number;
    max: number;
    std: number;
    unit: string;
  };
  step_height: {
    left: { max: number; mean: number };
    right: { max: number; mean: number };
    unit: string;
  };
  foot_clearance: {
    max: number;
    mean: number;
    unit: string;
  };
  cadence: {
    spm: number;
    estimated_steps: number;
    duration_minutes: number;
  };
  joint_angles: {
    left_knee: number[];
    right_knee: number[];
    left_hip: number[];
    right_hip: number[];
    left_ankle: number[];
    right_ankle: number[];
  };
  sway: {
    lateral: number;
    anteroposterior: number;
    lateral_range: number;
    ap_range: number;
    unit: string;
  };
  center_of_mass?: {
    positions: Array<{ x: number; y: number; z: number }>;
    mean_height: number;
    sway_area: number;
    unit: string;
  };
}

export interface ProcessingOptions {
  useCalibration?: boolean;
  extractGaitMetrics?: boolean;
  exportFormat?: 'json' | 'gltf';
  calibrationFile?: File | null;
}

class FreeMoCapApiService {
  readonly baseUrl: string;

  constructor() {
    this.baseUrl = API_BASE_URL;
  }

  async checkHealth(): Promise<FreeMoCapHealth> {
    try {
      const response = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`FreeMoCap API unavailable: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async processVideo(
    videoBlob: Blob,
    filename: string,
    options: ProcessingOptions = {},
  ): Promise<FreeMoCapSession> {
    return this.processMultiCamera([{ blob: videoBlob, filename }], options);
  }

  async processMultiCamera(
    videos: Array<{ blob: Blob; filename: string }>,
    options: ProcessingOptions = {},
  ): Promise<FreeMoCapSession> {
    const formData = new FormData();
    videos.forEach((video) => {
      formData.append('files', video.blob, video.filename);
    });
    if (options.calibrationFile) {
      formData.append('calibration', options.calibrationFile, options.calibrationFile.name);
    }

    const params = new URLSearchParams();
    if (options.useCalibration) params.append('use_calibration', 'true');
    if (options.extractGaitMetrics !== false) params.append('extract_gait_metrics', 'true');
    if (options.exportFormat) params.append('export_format', options.exportFormat);

    const endpoint = videos.length > 1 ? '/api/v1/process-multicam' : '/api/v1/process-multicam';
    const response = await fetch(`${this.baseUrl}${endpoint}?${params.toString()}`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Processing failed: ${response.statusText}`);
    }

    return await response.json();
  }

  async importOutputs(files: File[], extractGaitMetrics = true): Promise<FreeMoCapSession> {
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file, file.name));
    const params = new URLSearchParams();
    if (extractGaitMetrics) params.append('extract_gait_metrics', 'true');

    const response = await fetch(`${this.baseUrl}/api/v1/import?${params.toString()}`, {
      method: 'POST',
      body: formData,
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Import failed: ${response.statusText}`);
    }
    return await response.json();
  }

  async getStatus(sessionId: string): Promise<FreeMoCapSession> {
    const response = await fetch(`${this.baseUrl}/api/v1/status/${sessionId}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Failed to get status: ${response.statusText}`);
    }
    return await response.json();
  }

  async waitForSession(
    sessionId: string,
    onProgress?: (status: FreeMoCapSession) => void,
    timeoutMs = 10 * 60 * 1000,
  ): Promise<FreeMoCapSession> {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const status = await this.getStatus(sessionId);
      onProgress?.(status);
      if (status.status === 'completed') return status;
      if (status.status === 'failed') {
        throw new Error(status.error || 'Processing failed');
      }
      await new Promise((resolve) => setTimeout(resolve, 750));
    }
    throw new Error('Timed out waiting for FreeMoCap processing');
  }

  async getResults(sessionId: string): Promise<MotionCaptureData> {
    const response = await fetch(`${this.baseUrl}/api/v1/results/${sessionId}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('Session not found');
      }
      throw new Error(`Failed to get results: ${response.statusText}`);
    }

    return await response.json();
  }

  async getVisualizationData(sessionId: string): Promise<MotionCaptureData> {
    const response = await fetch(`${this.baseUrl}/api/v1/visualization/${sessionId}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Failed to get visualization data: ${response.statusText}`);
    }

    return await response.json();
  }

  async downloadResults(sessionId: string, format: 'json' | 'gltf' = 'json'): Promise<Blob> {
    const response = await fetch(`${this.baseUrl}/api/v1/download/${sessionId}?format=${format}`);
    if (!response.ok) {
      throw new Error(`Failed to download: ${response.statusText}`);
    }
    return await response.blob();
  }

  async listSessions(): Promise<{
    sessions: Array<{
      session_id: string;
      created: number;
      results_url: string;
      visualization_url: string;
    }>;
  }> {
    const response = await fetch(`${this.baseUrl}/api/v1/sessions`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Failed to list sessions: ${response.statusText}`);
    }
    return await response.json();
  }

  async deleteSession(sessionId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/api/v1/sessions/${sessionId}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      throw new Error(`Failed to delete session: ${response.statusText}`);
    }
  }

  async saveToPatientRecord(
    patientId: string,
    motionData: MotionCaptureData,
    recordingDuration: number,
  ): Promise<void> {
    const { error } = await supabase.from('motion_capture_analyses').insert({
      patient_id: patientId,
      session_id: motionData.session_id,
      recording_duration: recordingDuration,
      frame_count: motionData.frame_count,
      fps: motionData.fps,
      joint_data: motionData.frames,
      gait_metrics: motionData.metadata?.gait_metrics || null,
      camera_parameters: motionData.camera_parameters,
      raw_data: motionData,
      is_3d: true,
    });

    if (error) throw error;
  }
}

export const freemocapApi = new FreeMoCapApiService();
export default freemocapApi;
