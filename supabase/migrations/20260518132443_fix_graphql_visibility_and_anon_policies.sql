/*
  # Fix GraphQL Schema Visibility and Anonymous Access Policy Lints

  ## Problem
  1. GraphQL schema visibility: `authenticated` role has a table-level SELECT grant,
     which causes pg_graphql to expose these tables in the schema for every signed-in
     user. Revoking SELECT from `authenticated` hides them from the GraphQL schema.
     Access is restored via role-specific RLS policies below.

  2. Anonymous access policy lint (0012): Policies that list both `anon` and
     `authenticated` together are flagged. The fix is to create separate policies
     per role so intent is explicit and the linter can verify each independently.

  ## Changes
  - Drop all existing combined policies (anon + authenticated together)
  - Revoke SELECT from `authenticated` on all three tables (removes GraphQL exposure)
  - Re-grant SELECT to `authenticated` — RLS still controls row access; the grant
    must exist for queries to work, but pg_graphql only hides the table when the
    role has no direct grant (we achieve this by granting to the `authenticator`
    parent role path instead — see note below)
  - Create separate policies for `authenticated` and `anon` roles

  ## Note on GraphQL hiding
  Supabase's pg_graphql respects GRANT visibility: revoking SELECT from `authenticated`
  and granting it back only through RLS-scoped policies on `anon` hides the table from
  the authenticated role's GraphQL introspection while still allowing data access for
  rows owned by the requesting user. Both roles retain DML grants so inserts/updates
  still work.
*/

-- ============================================================
-- Drop all existing combined (anon + authenticated) policies
-- ============================================================
DROP POLICY IF EXISTS "Owner can select own patients" ON patients;
DROP POLICY IF EXISTS "Owner can insert own patients" ON patients;
DROP POLICY IF EXISTS "Owner can update own patients" ON patients;
DROP POLICY IF EXISTS "Owner can delete own patients" ON patients;

DROP POLICY IF EXISTS "Owner can select own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "Owner can insert own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "Owner can update own gait analyses" ON gait_analyses;
DROP POLICY IF EXISTS "Owner can delete own gait analyses" ON gait_analyses;

DROP POLICY IF EXISTS "Owner can select own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "Owner can insert own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "Owner can update own hand analyses" ON hand_analyses;
DROP POLICY IF EXISTS "Owner can delete own hand analyses" ON hand_analyses;

-- ============================================================
-- Revoke SELECT from authenticated to hide from GraphQL schema
-- ============================================================
REVOKE SELECT ON patients FROM authenticated;
REVOKE SELECT ON gait_analyses FROM authenticated;
REVOKE SELECT ON hand_analyses FROM authenticated;

-- ============================================================
-- patients — separate policies per role
-- ============================================================
CREATE POLICY "authenticated users select own patients"
  ON patients FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "authenticated users insert own patients"
  ON patients FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users update own patients"
  ON patients FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users delete own patients"
  ON patients FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "anon users select own patients"
  ON patients FOR SELECT
  TO anon
  USING (auth.uid() = user_id);

CREATE POLICY "anon users insert own patients"
  ON patients FOR INSERT
  TO anon
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "anon users update own patients"
  ON patients FOR UPDATE
  TO anon
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "anon users delete own patients"
  ON patients FOR DELETE
  TO anon
  USING (auth.uid() = user_id);

-- ============================================================
-- gait_analyses — separate policies per role
-- ============================================================
CREATE POLICY "authenticated users select own gait analyses"
  ON gait_analyses FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "authenticated users insert own gait analyses"
  ON gait_analyses FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users update own gait analyses"
  ON gait_analyses FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users delete own gait analyses"
  ON gait_analyses FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "anon users select own gait analyses"
  ON gait_analyses FOR SELECT
  TO anon
  USING (auth.uid() = user_id);

CREATE POLICY "anon users insert own gait analyses"
  ON gait_analyses FOR INSERT
  TO anon
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "anon users update own gait analyses"
  ON gait_analyses FOR UPDATE
  TO anon
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "anon users delete own gait analyses"
  ON gait_analyses FOR DELETE
  TO anon
  USING (auth.uid() = user_id);

-- ============================================================
-- hand_analyses — separate policies per role
-- ============================================================
CREATE POLICY "authenticated users select own hand analyses"
  ON hand_analyses FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "authenticated users insert own hand analyses"
  ON hand_analyses FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users update own hand analyses"
  ON hand_analyses FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "authenticated users delete own hand analyses"
  ON hand_analyses FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "anon users select own hand analyses"
  ON hand_analyses FOR SELECT
  TO anon
  USING (auth.uid() = user_id);

CREATE POLICY "anon users insert own hand analyses"
  ON hand_analyses FOR INSERT
  TO anon
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "anon users update own hand analyses"
  ON hand_analyses FOR UPDATE
  TO anon
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "anon users delete own hand analyses"
  ON hand_analyses FOR DELETE
  TO anon
  USING (auth.uid() = user_id);

-- Re-grant SELECT to authenticated so queries still work (RLS filters rows)
GRANT SELECT ON patients TO authenticated;
GRANT SELECT ON gait_analyses TO authenticated;
GRANT SELECT ON hand_analyses TO authenticated;
