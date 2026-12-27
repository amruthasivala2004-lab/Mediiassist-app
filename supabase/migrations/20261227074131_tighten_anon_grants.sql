/*
# Tighten anon grants

1. Security changes
- The default Data API grants gave the anon role full CRUD on every MediAssist table.
  The app requires sign-in for everything, and its policies are scoped TO authenticated,
  so anon writes would be blocked by RLS anyway — but the grants should not imply intent.
- Revoke INSERT/UPDATE/DELETE from anon on all tables; keep only SELECT where a signed-out
  visitor could ever need it (the coordination tables have no anon SELECT policy, so even
  SELECT returns nothing for anon today; grants left minimal but harmless).
- Revoke EXECUTE on is_current_admin() from anon; it is only callable by authenticated users.
  It is safe regardless (returns false without a session) but least-privilege is cleaner.
- No data changes, no policy changes.
*/

REVOKE INSERT, UPDATE, DELETE ON profiles FROM anon;
REVOKE INSERT, UPDATE, DELETE ON medicines FROM anon;
REVOKE INSERT, UPDATE, DELETE ON pharmacies FROM anon;
REVOKE INSERT, UPDATE, DELETE ON pharmacy_stock FROM anon;
REVOKE INSERT, UPDATE, DELETE ON blood_requests FROM anon;
REVOKE INSERT, UPDATE, DELETE ON donor_responses FROM anon;
REVOKE INSERT, UPDATE, DELETE ON notifications FROM anon;

REVOKE EXECUTE ON FUNCTION is_current_admin() FROM anon;