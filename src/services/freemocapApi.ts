/**
 * FreeMoCap API Service
 *
 * Provides methods for communicating with the FreeMoCap Python backend.
 * Handles video uploads, 3D result retrieval, and session management.
 */

import { supabase } from '../lib/supabase';

const API_BASE_URL = import.meta.env.VITE_FREEMOCAP_API_URL || 'http://127.0.0.1:8765';

export interface FreeMoCapSession {
  session_id: string;
  status: 'processing' | 'completed' | 'failed';
  duration_seconds: number;
  frame_count: number;
  fps: number;
  joint_count: number;
  is_3d: boolean;
  camera_parameters: {
    estimated_from_single_camera: boolean;
    camera_count: number;
    depth_scale?: string;
  };
}

export interface JointData3D {
  x: number;  // meters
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
    version: string;
    processing_pipeline: string;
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
}

class FreeMoCapApiService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = API_BASE_URL;
  }

  /**
   * Check if the FreeMoCap API is available
   */
  async checkHealth(): Promise<{ status: string; freemocap_available: boolean; version: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`FreeMoCap API unavailable: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Upload a video file for 3D motion capture processing
   */
  async processVideo(
    videoBlob: Blob,
    filename: string,
    options: ProcessingOptions = {}
  ): Promise<FreeMoCapSession> {
    const formData = new FormData();
    formData.append('file', videoBlob, filename);

    const params = new URLSearchParams();
    if (options.useCalibration) {
      params.append('use_calibration', 'true');
    }
    if (options.extractGaitMetrics !== false) {
      params.append('extract_gait_metrics', 'true');
    }
    if (options.exportFormat) {
      params.append('export_format', options.exportFormat);
    }

    const url = `${this.baseUrl}/api/v1/process?${params.toString()}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Processing failed: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to process video: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get 3D motion capture results for a session
   */
  async getResults(sessionId: string): Promise<MotionCaptureData> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/results/${sessionId}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Session not found');
        }
        throw new Error(`Failed to get results: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to retrieve results: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get optimized visualization data (sampled frames for real-time playback)
   */
  async getVisualizationData(sessionId: string): Promise<MotionCaptureData> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/visualization/${sessionId}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`Failed to get visualization data: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to retrieve visualization data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Download 3D motion capture results (JSON or glTF)
   */
  async downloadResults(sessionId: string, format: 'json' | 'gltf' = 'json'): Promise<Blob> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/download/${sessionId}?format=${format}`, {
        method: 'GET',
      });

      if (!response.ok) {
        throw new Error(`Failed to download: ${response.statusText}`);
      }

      return await response.blob();
    } catch (error) {
      throw new Error(`Failed to download results: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * List all available sessions
   */
  async listSessions(): Promise<{
    sessions: Array<{
      session_id: string;
      created: number;
      results_url: string;
      visualization_url: string;
    }>;
  }> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/sessions`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`Failed to list sessions: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to list sessions: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Delete a session
   */
  async deleteSession(sessionId: string): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/v1/sessions/${sessionId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(`Failed to delete session: ${response.statusText}`);
      }
    } catch (error) {
      throw new Error(`Failed to delete session: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Save 3D motion capture results to Supabase for a patient
   */
  async saveToPatientRecord(
    patientId: string,
    motionData: MotionCaptureData,
    recordingDuration: number
  ): Promise<void> {
    try {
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
    } catch (error) {
      throw new Error(`Failed to save to patient record: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

// Export singleton instance
export const freemocapApi = new FreeMoCapApiService();
export default freemocapApi;