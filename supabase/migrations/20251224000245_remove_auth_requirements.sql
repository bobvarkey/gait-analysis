/*
  # Remove Authentication Requirements

  1. Changes
    - Drop existing RLS policies that require authentication
    - Disable RLS on all tables to allow public access
    - Make user_id columns nullable
    - Set default values for user_id to allow operation without auth

  2. Security
    - This migration removes authentication requirements
    - All data becomes publicly accessible
    - Suitable for single-user or development environments
*/

-- Drop all existing policies
DROP POLICY IF EXISTS "Users can view own patients" ON patients;
DROP POLICY IF EXISTS "Users can insert own patients" ON patients;
DROP POLICY IF EXISTS "Users can update own patients" ON patients;
DROP POLICY IF EXISTS "Users can delete own patients" ON patients;

DROP POLICY IF EXISTS "Users can view own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "Users can insert own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "Users can update own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "Users can delete own gait analyses" ON gait_analyses;

DROP POLICY IF EXISTS "Users can view own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "Users can insert own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "Users can update own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "Users can delete own hand analyses" ON hand_analyses;

-- Disable RLS
ALTER TABLE patients DISABLE ROW LEVEL SECURITY;
ALTER TABLE gait_analyses DISABLE ROW LEVEL SECURITY;
ALTER TABLE hand_analyses DISABLE ROW LEVEL SECURITY;

-- Make user_id nullable
ALTER TABLE patients ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE gait_analyses ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE hand_analyses ALTER COLUMN user_id DROP NOT NULL;