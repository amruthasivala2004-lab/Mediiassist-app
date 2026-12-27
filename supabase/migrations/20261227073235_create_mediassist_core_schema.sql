/*
# MediAssist core schema

1. New Tables
- `profiles` — one row per app user. Links to the Supabase auth user, stores name,
  phone, city, blood group, donor flag, availability flag, admin flag, and GPS
  coordinates so donor matching can compute distance.
- `medicines` — the medicine catalogue: name, aliases (alternate brand names used for
  matching), composition, strength, form, manufacturer, price, prescription flag,
  description.
- `pharmacies` — pharmacy partners with name, address, city, phone, lat/lng, hours.
- `pharmacy_stock` — one row per pharmacy x medicine; `quantity` is the live stock
  count and `updated_at` powers real-time availability.
- `blood_requests` — emergency blood requests (requester, blood group, units, hospital,
  city, lat/lng, urgency, status, notes, deadline).
- `donor_responses` — a donor's answer to a request (interested/declined/confirmed).
- `notifications` — private in-app notifications per user.

2. Security
- RLS enabled on every table; policies scoped TO authenticated (the app has sign-up).
- Shared reference data (medicines, pharmacies, stock) is readable by all signed-in
  users and writable only by admins (via the is_current_admin() helper, defined after
  the tables it reads).
- Blood requests: readable by all signed-in users for donor discovery; writable only
  by the requester. Donor responses readable by all, writable only by that donor.
- Notifications strictly private per user. Explicit grants for every verb the app uses.

3. Important notes
- Fresh schema, idempotent (IF NOT EXISTS / drop-first policies), no destructive ops.
*/

-- profiles -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  blood_group text NOT NULL DEFAULT '',
  is_donor boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  is_admin boolean NOT NULL DEFAULT false,
  last_donation_date date,
  latitude double precision,
  longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION is_current_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, auth AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid() AND p.is_admin
  );
$$;

-- medicines ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medicines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  composition text NOT NULL DEFAULT '',
  strength text NOT NULL DEFAULT '',
  form text NOT NULL DEFAULT '',
  manufacturer text NOT NULL DEFAULT '',
  price numeric(10,2) NOT NULL DEFAULT 0,
  prescription_required boolean NOT NULL DEFAULT false,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_medicines_name ON medicines (lower(name));
CREATE INDEX IF NOT EXISTS idx_medicines_composition ON medicines (lower(composition));

-- pharmacies ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pharmacies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  opens_at text NOT NULL DEFAULT '08:00',
  closes_at text NOT NULL DEFAULT '22:00',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pharmacies_city ON pharmacies (city);

-- pharmacy_stock -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS pharmacy_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  medicine_id uuid NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pharmacy_id, medicine_id)
);
CREATE INDEX IF NOT EXISTS idx_stock_medicine ON pharmacy_stock (medicine_id);
CREATE INDEX IF NOT EXISTS idx_stock_pharmacy ON pharmacy_stock (pharmacy_id);

-- blood_requests -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS blood_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_name text NOT NULL DEFAULT '',
  blood_group text NOT NULL,
  units_needed integer NOT NULL DEFAULT 1,
  hospital text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  latitude double precision,
  longitude double precision,
  urgency text NOT NULL DEFAULT 'urgent',
  status text NOT NULL DEFAULT 'open',
  notes text NOT NULL DEFAULT '',
  deadline timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_requests_blood_group ON blood_requests (blood_group);
CREATE INDEX IF NOT EXISTS idx_requests_status ON blood_requests (status);

-- donor_responses ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS donor_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES blood_requests(id) ON DELETE CASCADE,
  donor_user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'interested',
  message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, donor_user_id)
);
CREATE INDEX IF NOT EXISTS idx_responses_request ON donor_responses (request_id);

-- notifications ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'info',
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  request_id uuid REFERENCES blood_requests(id) ON DELETE SET NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id);

-- RLS ----------------------------------------------------------------------
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE pharmacies ENABLE ROW LEVEL SECURITY;
ALTER TABLE pharmacy_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE blood_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE donor_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- profiles: users manage their own row; admins can read all profiles.
DROP POLICY IF EXISTS "select own profile" ON profiles;
CREATE POLICY "select own profile" ON profiles FOR SELECT
TO authenticated USING (auth.uid() = user_id OR is_current_admin());

DROP POLICY IF EXISTS "insert own profile" ON profiles;
CREATE POLICY "insert own profile" ON profiles FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update own profile" ON profiles;
CREATE POLICY "update own profile" ON profiles FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- medicines / pharmacies / pharmacy_stock: shared reference data, admin-managed.
DROP POLICY IF EXISTS "authenticated read medicines" ON medicines;
CREATE POLICY "authenticated read medicines" ON medicines FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "admin write medicines" ON medicines;
CREATE POLICY "admin write medicines" ON medicines FOR ALL
TO authenticated USING (is_current_admin()) WITH CHECK (is_current_admin());

DROP POLICY IF EXISTS "authenticated read pharmacies" ON pharmacies;
CREATE POLICY "authenticated read pharmacies" ON pharmacies FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "admin write pharmacies" ON pharmacies;
CREATE POLICY "admin write pharmacies" ON pharmacies FOR ALL
TO authenticated USING (is_current_admin()) WITH CHECK (is_current_admin());

DROP POLICY IF EXISTS "authenticated read stock" ON pharmacy_stock;
CREATE POLICY "authenticated read stock" ON pharmacy_stock FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "admin write stock" ON pharmacy_stock;
CREATE POLICY "admin write stock" ON pharmacy_stock FOR ALL
TO authenticated USING (is_current_admin()) WITH CHECK (is_current_admin());

-- blood requests: everyone signed in can read (donor discovery), requester manages own.
DROP POLICY IF EXISTS "authenticated read requests" ON blood_requests;
CREATE POLICY "authenticated read requests" ON blood_requests FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert own requests" ON blood_requests;
CREATE POLICY "insert own requests" ON blood_requests FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update own requests" ON blood_requests;
CREATE POLICY "update own requests" ON blood_requests FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete own requests" ON blood_requests;
CREATE POLICY "delete own requests" ON blood_requests FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- donor responses: readable by all signed-in users, writable only by that donor.
DROP POLICY IF EXISTS "authenticated read responses" ON donor_responses;
CREATE POLICY "authenticated read responses" ON donor_responses FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert own responses" ON donor_responses;
CREATE POLICY "insert own responses" ON donor_responses FOR INSERT
TO authenticated WITH CHECK (auth.uid() = donor_user_id);

DROP POLICY IF EXISTS "update own responses" ON donor_responses;
CREATE POLICY "update own responses" ON donor_responses FOR UPDATE
TO authenticated USING (auth.uid() = donor_user_id) WITH CHECK (auth.uid() = donor_user_id);

DROP POLICY IF EXISTS "delete own responses" ON donor_responses;
CREATE POLICY "delete own responses" ON donor_responses FOR DELETE
TO authenticated USING (auth.uid() = donor_user_id);

-- notifications: strictly private per user.
DROP POLICY IF EXISTS "select own notifications" ON notifications;
CREATE POLICY "select own notifications" ON notifications FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert own notifications" ON notifications;
CREATE POLICY "insert own notifications" ON notifications FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update own notifications" ON notifications;
CREATE POLICY "update own notifications" ON notifications FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete own notifications" ON notifications;
CREATE POLICY "delete own notifications" ON notifications FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- grants -------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON profiles TO authenticated;
GRANT SELECT ON medicines TO authenticated;
GRANT SELECT ON pharmacies TO authenticated;
GRANT SELECT ON pharmacy_stock TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON blood_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON donor_responses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON medicines TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON pharmacies TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON pharmacy_stock TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON blood_requests TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON donor_responses TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications TO service_role;