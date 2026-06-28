/*
  # Create Gait and Hand Movement Analysis Tables

  1. New Tables
    - `patients`
      - `id` (uuid, primary key)
      - `name` (text, required)
      - `date_of_birth` (date)
      - `medical_record_number` (text, unique)
      - `notes` (text)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)
      - `user_id` (uuid, references auth.users)
    
    - `gait_analyses`
      - `id` (uuid, primary key)
      - `patient_id` (uuid, references patients)
      - `recording_duration` (integer, seconds)
      - `analysis_results` (jsonb, stores metrics)
      - `video_url` (text)
      - `notes` (text)
      - `created_at` (timestamptz)
      - `user_id` (uuid, references auth.users)
    
    - `hand_analyses`
      - `id` (uuid, primary key)
      - `patient_id` (uuid, references patients)
      - `recording_duration` (integer, seconds)
      - `analysis_results` (jsonb, stores metrics)
      - `video_url` (text)
      - `hand_type` (text, 'left' or 'right')
      - `notes` (text)
      - `created_at` (timestamptz)
      - `user_id` (uuid, references auth.users)

  2. Security
    - Enable RLS on all tables
    - Add policies for authenticated users to manage their own data
*/

-- Create patients table
CREATE TABLE IF NOT EXISTS patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  date_of_birth date,
  medical_record_number text UNIQUE,
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  user_id uuid REFERENCES auth.users(id) NOT NULL
);

-- Create gait_analyses table
CREATE TABLE IF NOT EXISTS gait_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE NOT NULL,
  recording_duration integer DEFAULT 0,
  analysis_results jsonb DEFAULT '{}'::jsonb,
  video_url text DEFAULT '',
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  user_id uuid REFERENCES auth.users(id) NOT NULL
);

-- Create hand_analyses table
CREATE TABLE IF NOT EXISTS hand_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE NOT NULL,
  recording_duration integer DEFAULT 0,
  analysis_results jsonb DEFAULT '{}'::jsonb,
  video_url text DEFAULT '',
  hand_type text CHECK (hand_type IN ('left', 'right')) NOT NULL,
  notes text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  user_id uuid REFERENCES auth.users(id) NOT NULL
);

-- Enable RLS
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE gait_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE hand_analyses ENABLE ROW LEVEL SECURITY;

-- Policies for patients table
CREATE POLICY "Users can view own patients"
  ON patients FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own patients"
  ON patients FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own patients"
  ON patients FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own patients"
  ON patients FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Policies for gait_analyses table
CREATE POLICY "Users can view own gait analyses"
  ON gait_analyses FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own gait analyses"
  ON gait_analyses FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own gait analyses"
  ON gait_analyses FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own gait analyses"
  ON gait_analyses FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Policies for hand_analyses table
CREATE POLICY "Users can view own hand analyses"
  ON hand_analyses FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own hand analyses"
  ON hand_analyses FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own hand analyses"
  ON hand_analyses FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own hand analyses"
  ON hand_analyses FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);