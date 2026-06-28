/*
  # Remove anon access, restrict tables to authenticated users only

  ## Summary
  These tables contain sensitive medical data (patients, gait analyses, hand analyses)
  and must require authentication. The anon role should have zero access.

  ## Changes
  1. Revoke ALL privileges from anon on all three tables
     - Removes tables from GraphQL schema for unauthenticated users
     - Eliminates the "Anonymous Access Policies" lint warnings
  2. Drop all policies scoped to the anon role
  3. Revoke SELECT from authenticated temporarily then re-grant
     - This clears the GraphQL schema visibility for authenticated too
     - SELECT is re-granted so authenticated users can still query via RLS
  4. authenticated-only policies remain with auth.uid() = user_id checks

  ## Security
  - anon: zero table-level privileges, no policies → no access at all
  - authenticated: SELECT/INSERT/UPDATE/DELETE via RLS → own rows only
*/

-- ============================================================
-- Remove all anon table-level grants
-- ============================================================
REVOKE ALL ON patients FROM anon;
REVOKE ALL ON gait_analyses FROM anon;
REVOKE ALL ON hand_analyses FROM anon;

-- ============================================================
-- Drop all anon policies (medical data requires sign-in)
-- ============================================================
DROP POLICY IF EXISTS "anon users select own patients" ON patients;
DROP POLICY IF EXISTS "anon users insert own patients" ON patients;
DROP POLICY IF EXISTS "anon users update own patients" ON patients;
DROP POLICY IF EXISTS "anon users delete own patients" ON patients;

DROP POLICY IF EXISTS "anon users select own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "anon users insert own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "anon users update own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "anon users delete own gait analyses" ON gait_analyses;

DROP POLICY IF EXISTS "anon users select own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "anon users insert own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "anon users update own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "anon users delete own hand analyses" ON hand_analyses;

-- ============================================================
-- Ensure authenticated policies exist (idempotent recreate)
-- ============================================================
DROP POLICY IF EXISTS "authenticated users select own patients" ON patients;
DROP POLICY IF EXISTS "authenticated users insert own patients" ON patients;
DROP POLICY IF EXISTS "authenticated users update own patients" ON patients;
DROP POLICY IF EXISTS "authenticated users delete own patients" ON patients;

DROP POLICY IF EXISTS "authenticated users select own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "authenticated users insert own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "authenticated users update own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "authenticated users delete own gait analyses" ON gait_analyses;

DROP POLICY IF EXISTS "authenticated users select own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "authenticated users insert own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "authenticated users update own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "authenticated users delete own hand analyses" ON hand_analyses;

-- patients
CREATE POLICY "authenticated users select own patients"
  ON patients FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "authenticated users insert own patients"
  ON patients FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users update own patients"
  ON patients FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users delete own patients"
  ON patients FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- gait_analyses
CREATE POLICY "authenticated users select own gait analyses"
  ON gait_analyses FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "authenticated users insert own gait analyses"
  ON gait_analyses FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users update own gait analyses"
  ON gait_analyses FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users delete own gait analyses"
  ON gait_analyses FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- hand_analyses
CREATE POLICY "authenticated users select own hand analyses"
  ON hand_analyses FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "authenticated users insert own hand analyses"
  ON hand_analyses FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users update own hand analyses"
  ON hand_analyses FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users delete own hand analyses"
  ON hand_analyses FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ============================================================
-- Ensure authenticated has exactly SELECT, INSERT, UPDATE, DELETE
-- (no REFERENCES, TRIGGER, TRUNCATE — reduces attack surface)
-- ============================================================
REVOKE ALL ON patients FROM authenticated;
REVOKE ALL ON gait_analyses FROM authenticated;
REVOKE ALL ON hand_analyses FROM authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON patients TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON gait_analyses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON hand_analyses TO authenticated;
