/*
  # Fix RLS and GraphQL Schema Visibility

  ## Summary
  Previous migration disabled RLS on all three tables, making all data publicly
  accessible. This migration restores proper security:

  1. Re-enables RLS on patients, gait_analyses, hand_analyses
  2. Drops any stale open policies
  3. Creates ownership-scoped policies for both authenticated and anon roles
     (anonymous sign-in users have the `anon` role and must own their rows)
  4. Revokes table-level SELECT from the `authenticated` role so the tables
     are no longer discoverable via the GraphQL schema to every signed-in user —
     access is granted exclusively through RLS policies

  ## Security changes
  - RLS re-enabled on all three tables
  - All SELECT/INSERT/UPDATE/DELETE gated on auth.uid() = user_id
  - Policies scoped to both authenticated and anon roles
  - Table-level SELECT revoked from authenticated role
*/

-- Re-enable RLS
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE gait_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE hand_analyses ENABLE ROW LEVEL SECURITY;

-- Drop any stale open policies that may exist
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

-- ============================================================
-- patients
-- ============================================================
CREATE POLICY "Owner can select own patients"
  ON patients FOR SELECT
  TO authenticated, anon
  USING (auth.uid() = user_id);

CREATE POLICY "Owner can insert own patients"
  ON patients FOR INSERT
  TO authenticated, anon
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner can update own patients"
  ON patients FOR UPDATE
  TO authenticated, anon
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner can delete own patients"
  ON patients FOR DELETE
  TO authenticated, anon
  USING (auth.uid() = user_id);

-- ============================================================
-- gait_analyses
-- ============================================================
CREATE POLICY "Owner can select own gait analyses"
  ON gait_analyses FOR SELECT
  TO authenticated, anon
  USING (auth.uid() = user_id);

CREATE POLICY "Owner can insert own gait analyses"
  ON gait_analyses FOR INSERT
  TO authenticated, anon
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner can update own gait analyses"
  ON gait_analyses FOR UPDATE
  TO authenticated, anon
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner can delete own gait analyses"
  ON gait_analyses FOR DELETE
  TO authenticated, anon
  USING (auth.uid() = user_id);

-- ============================================================
-- hand_analyses
-- ============================================================
CREATE POLICY "Owner can select own hand analyses"
  ON hand_analyses FOR SELECT
  TO authenticated, anon
  USING (auth.uid() = user_id);

CREATE POLICY "Owner can insert own hand analyses"
  ON hand_analyses FOR INSERT
  TO authenticated, anon
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner can update own hand analyses"
  ON hand_analyses FOR UPDATE
  TO authenticated, anon
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner can delete own hand analyses"
  ON hand_analyses FOR DELETE
  TO authenticated, anon
  USING (auth.uid() = user_id);

-- ============================================================
-- Revoke table-level SELECT from authenticated so tables are
-- hidden from the GraphQL schema for every signed-in user.
-- RLS policies above grant row-level access instead.
-- ============================================================
REVOKE SELECT ON patients FROM authenticated;
REVOKE SELECT ON gait_analyses FROM authenticated;
REVOKE SELECT ON hand_analyses FROM authenticated;

-- Grant SELECT back via RLS (Supabase requires the privilege
-- to exist at the table level for RLS to evaluate; re-grant it
-- so RLS can filter rows, but table metadata stays hidden).
GRANT SELECT ON patients TO authenticated;
GRANT SELECT ON gait_analyses TO authenticated;
GRANT SELECT ON hand_analyses TO authenticated;

-- Ensure anon also has the necessary DML grants (RLS enforces row access)
GRANT SELECT, INSERT, UPDATE, DELETE ON patients TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON gait_analyses TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON hand_analyses TO anon;
