-- Synthetic offline schema only. NOT a production migration.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE TABLE workers(id uuid PRIMARY KEY,user_id text,deleted_at timestamptz,full_name text,phone text,upi_id text,photo_url text,
 is_active boolean DEFAULT true,is_blocked boolean DEFAULT false,is_available boolean DEFAULT true,is_busy boolean DEFAULT false,
 service_types text[] DEFAULT ARRAY['maid'],communities text[] DEFAULT ARRAY['test'],community text DEFAULT 'test',updated_at timestamptz);
CREATE TABLE bookings(id uuid PRIMARY KEY,worker_id uuid,worker_name text,worker_phone text,worker_upi text,worker_photo_url text,
 status text DEFAULT 'pending',dispatch_status text,assigned_at timestamptz,accepted_at timestamptz,confirmed_at timestamptz,
 manual_assignment_required boolean DEFAULT false,updated_at timestamptz,preferred_worker_id uuid,service_type text DEFAULT 'maid',community text DEFAULT 'test',booking_type text DEFAULT 'instant');
CREATE TABLE booking_requests(id uuid PRIMARY KEY,booking_id uuid,worker_id uuid,status text DEFAULT 'pending',offer_generation integer DEFAULT 1,timeout_at timestamptz,offered_at timestamptz,responded_at timestamptz);
CREATE TABLE booking_events(id uuid DEFAULT gen_random_uuid(),booking_id uuid,type text,meta jsonb,created_at timestamptz DEFAULT now());
CREATE TABLE booking_status_history(booking_id uuid,from_status text,to_status text,note text);
CREATE TABLE ops_alerts(status text,resolved_at timestamptz,updated_at timestamptz,entity_type text,entity_id uuid,alert_type text);
CREATE FUNCTION worker_id_for_login() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM workers WHERE user_id=auth.uid()::text AND deleted_at IS NULL $$;
CREATE FUNCTION offer_generation_check_on() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
