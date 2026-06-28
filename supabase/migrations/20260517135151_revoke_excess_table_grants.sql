/*
  # Revoke Excess Table Grants

  ## Summary
  The anon role retains DELETE, INSERT, UPDATE, REFERENCES, TRIGGER, and TRUNCATE
  grants on all three tables. While RLS blocks actual data access, these grants
  make the tables discoverable in the GraphQL schema and represent unnecessary
  attack surface. This migration revokes all anon grants and restricts the
  authenticated role to only the privileges it actually needs.

  ## Changes
  - Revoke ALL privileges from anon on patients, gait_analyses, hand_analyses
  - Revoke excess privileges from authenticated (REFERENCES, TRIGGER, TRUNCATE)
  - authenticated retains only SELECT, INSERT, UPDATE, DELETE — enforced by RLS

  ## Notes
  1. No data is deleted by this migration
  2. RLS policies remain in place and continue to restrict row-level access
  3. Revoking table-level grants from anon removes tables from the GraphQL schema
     for unauthenticated users
*/

-- Revoke all grants from anon
REVOKE ALL ON patients FROM anon;
REVOKE ALL ON gait_analyses FROM anon;
REVOKE ALL ON hand_analyses FROM anon;

-- Revoke excess grants from authenticated (keep only SELECT, INSERT, UPDATE, DELETE)
REVOKE REFERENCES, TRIGGER, TRUNCATE ON patients FROM authenticated;
REVOKE REFERENCES, TRIGGER, TRUNCATE ON gait_analyses FROM authenticated;
REVOKE REFERENCES, TRIGGER, TRUNCATE ON hand_analyses FROM authenticated;
