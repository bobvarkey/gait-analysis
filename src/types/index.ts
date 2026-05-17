export interface Patient {
  id: string;
  name: string;
  date_of_birth?: string;
  medical_record_number?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  user_id: string;
}

export interface GaitAnalysis {
  id: string;
  patient_id: string;
  recording_duration: number;
  analysis_results: AnalysisResults;
  video_url?: string;
  notes?: string;
  created_at: string;
  user_id: string;
}

export interface HandAnalysis {
  id: string;
  patient_id: string;
  recording_duration: number;
  analysis_results: AnalysisResults;
  video_url?: string;
  hand_type: 'left' | 'right';
  notes?: string;
  created_at: string;
  user_id: string;
}

export interface AnalysisResults {
  stride_length?: number;
  cadence?: number;
  velocity?: number;
  step_time?: number;
  swing_time?: number;
  stance_time?: number;
  movement_frequency?: number;
  amplitude?: number;
  smoothness?: number;
  range_of_motion?: number;
  tremor_detection?: boolean;
  coordination_score?: number;
}
