-- =============================================================================
-- KPKT International Government Delegation, Cultural Exchange,
-- Technical Visit & Gala Dinner Programme (4–6 Jan 2027, Imperial Hotel Bintulu)
-- Migration: supabase/migrations/kpkt_2027.sql
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.kpkt_vehicles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    label text NOT NULL,
    category text NOT NULL CHECK (category IN ('vip', 'ajk', 'bus', 'crew')),
    plate_number text,
    driver_name text NOT NULL DEFAULT 'TBD',
    driver_phone text NOT NULL DEFAULT '',
    provider text NOT NULL DEFAULT '',
    capacity int NOT NULL DEFAULT 4 CHECK (capacity > 0),
    visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'crew_only')),
    status text NOT NULL DEFAULT 'standby' CHECK (status IN ('standby', 'boarding', 'departed', 'arrived')),
    sort_order int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpkt_rooms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_code text NOT NULL UNIQUE, -- Internal slot identifier (e.g., K-01..K-26, T-01..T-12)
    room_number text UNIQUE,        -- Actual Imperial Hotel room number (nullable until assigned)
    room_type text NOT NULL CHECK (room_type IN ('Superior King', 'Superior Twin')),
    floor text,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'assigned', 'checked_in')),
    notes text,
    sort_order int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpkt_delegates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    title_role text,
    organization text,
    phone text,
    phone_last4 text GENERATED ALWAYS AS (
        CASE
            WHEN phone IS NOT NULL AND length(regexp_replace(phone, '\D', '', 'g')) >= 4
                THEN right(regexp_replace(phone, '\D', '', 'g'), 4)
            ELSE NULL
        END
    ) STORED,
    group_type text NOT NULL DEFAULT 'delegate' CHECK (group_type IN ('vip', 'ajk', 'delegate', 'crew')),
    room_id uuid REFERENCES public.kpkt_rooms(id) ON DELETE SET NULL,
    vehicle_id uuid REFERENCES public.kpkt_vehicles(id) ON DELETE SET NULL,
    dietary_notes text DEFAULT 'Halal',
    boarded_status boolean NOT NULL DEFAULT false,
    checked_in_status boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpkt_itinerary (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    day_number int NOT NULL CHECK (day_number IN (1, 2, 3)),
    event_date date NOT NULL,
    start_time text NOT NULL,
    end_time text NOT NULL,
    title text NOT NULL,
    venue text NOT NULL,
    dress_code text,
    description text,
    sort_order int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpkt_announcements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    message text NOT NULL,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpkt_contacts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    role_title text NOT NULL,
    name text NOT NULL,
    phone text NOT NULL,
    category text NOT NULL CHECK (category IN ('command', 'hotel', 'transport', 'emergency')),
    sort_order int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kpkt_settings (
    id text PRIMARY KEY DEFAULT 'default',
    booklet_url text,
    booklet_title text NOT NULL DEFAULT 'KPKT Bintulu 2027 Digital Booklet (PDF)',
    crew_pin text NOT NULL DEFAULT '2027',
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_kpkt_delegates_phone_last4 ON public.kpkt_delegates (phone_last4);
CREATE INDEX IF NOT EXISTS idx_kpkt_delegates_name_lower ON public.kpkt_delegates (lower(full_name));
CREATE INDEX IF NOT EXISTS idx_kpkt_delegates_room_id ON public.kpkt_delegates (room_id);
CREATE INDEX IF NOT EXISTS idx_kpkt_delegates_vehicle_id ON public.kpkt_delegates (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_kpkt_itinerary_day_sort ON public.kpkt_itinerary (day_number, sort_order);

-- -----------------------------------------------------------------------------
-- 2. ADMIN HELPER & ROW LEVEL SECURITY (RLS)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_kpkt_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND lower(role::text) IN ('admin', 'super_admin')
    );
$$;

ALTER TABLE public.kpkt_vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpkt_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpkt_delegates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpkt_itinerary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpkt_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpkt_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpkt_settings ENABLE ROW LEVEL SECURITY;

-- Public read policies (safe, non-PII tables only)
DROP POLICY IF EXISTS "kpkt_vehicles_public_read" ON public.kpkt_vehicles;
CREATE POLICY "kpkt_vehicles_public_read"
    ON public.kpkt_vehicles FOR SELECT
    USING (visibility = 'public' OR public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_itinerary_public_read" ON public.kpkt_itinerary;
CREATE POLICY "kpkt_itinerary_public_read"
    ON public.kpkt_itinerary FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "kpkt_announcements_public_read" ON public.kpkt_announcements;
CREATE POLICY "kpkt_announcements_public_read"
    ON public.kpkt_announcements FOR SELECT
    USING (is_active = true OR public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_contacts_public_read" ON public.kpkt_contacts;
CREATE POLICY "kpkt_contacts_public_read"
    ON public.kpkt_contacts FOR SELECT
    USING (true);

-- Admin full access policies
DROP POLICY IF EXISTS "kpkt_vehicles_admin_all" ON public.kpkt_vehicles;
CREATE POLICY "kpkt_vehicles_admin_all"
    ON public.kpkt_vehicles FOR ALL
    USING (public.is_kpkt_admin())
    WITH CHECK (public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_rooms_admin_all" ON public.kpkt_rooms;
CREATE POLICY "kpkt_rooms_admin_all"
    ON public.kpkt_rooms FOR ALL
    USING (public.is_kpkt_admin())
    WITH CHECK (public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_delegates_admin_all" ON public.kpkt_delegates;
CREATE POLICY "kpkt_delegates_admin_all"
    ON public.kpkt_delegates FOR ALL
    USING (public.is_kpkt_admin())
    WITH CHECK (public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_itinerary_admin_all" ON public.kpkt_itinerary;
CREATE POLICY "kpkt_itinerary_admin_all"
    ON public.kpkt_itinerary FOR ALL
    USING (public.is_kpkt_admin())
    WITH CHECK (public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_announcements_admin_all" ON public.kpkt_announcements;
CREATE POLICY "kpkt_announcements_admin_all"
    ON public.kpkt_announcements FOR ALL
    USING (public.is_kpkt_admin())
    WITH CHECK (public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_contacts_admin_all" ON public.kpkt_contacts;
CREATE POLICY "kpkt_contacts_admin_all"
    ON public.kpkt_contacts FOR ALL
    USING (public.is_kpkt_admin())
    WITH CHECK (public.is_kpkt_admin());

DROP POLICY IF EXISTS "kpkt_settings_admin_all" ON public.kpkt_settings;
CREATE POLICY "kpkt_settings_admin_all"
    ON public.kpkt_settings FOR ALL
    USING (public.is_kpkt_admin())
    WITH CHECK (public.is_kpkt_admin());

-- -----------------------------------------------------------------------------
-- 3. PUBLIC & CREW SECURITY DEFINER RPCs
-- -----------------------------------------------------------------------------

-- Public settings (excludes crew_pin)
CREATE OR REPLACE FUNCTION public.kpkt_get_public_settings()
RETURNS TABLE (booklet_url text, booklet_title text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT s.booklet_url, s.booklet_title
    FROM public.kpkt_settings s
    WHERE s.id = 'default'
    LIMIT 1;
$$;

-- Public delegate lookup by full name fragment OR last 4 phone digits
CREATE OR REPLACE FUNCTION public.kpkt_lookup_delegate(query_text text)
RETURNS TABLE (
    id uuid,
    full_name text,
    title_role text,
    organization text,
    group_type text,
    dietary_notes text,
    checked_in_status boolean,
    boarded_status boolean,
    room_code text,
    room_number text,
    room_type text,
    room_floor text,
    room_status text,
    roommate_name text,
    vehicle_code text,
    vehicle_label text,
    vehicle_plate text,
    vehicle_driver_name text,
    vehicle_driver_phone text,
    vehicle_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    cleaned text := trim(coalesce(query_text, ''));
    digits  text := regexp_replace(cleaned, '\D', '', 'g');
BEGIN
    IF length(cleaned) < 2 THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT
        d.id,
        d.full_name,
        d.title_role,
        d.organization,
        d.group_type,
        d.dietary_notes,
        d.checked_in_status,
        d.boarded_status,
        r.room_code,
        r.room_number,
        r.room_type,
        r.floor AS room_floor,
        r.status AS room_status,
        (
            SELECT rm.full_name
            FROM public.kpkt_delegates rm
            WHERE rm.room_id = d.room_id
              AND d.room_id IS NOT NULL
              AND rm.id <> d.id
            LIMIT 1
        ) AS roommate_name,
        CASE WHEN v.visibility = 'public' THEN v.code ELSE NULL END AS vehicle_code,
        CASE WHEN v.visibility = 'public' THEN v.label ELSE NULL END AS vehicle_label,
        CASE WHEN v.visibility = 'public' THEN v.plate_number ELSE NULL END AS vehicle_plate,
        CASE WHEN v.visibility = 'public' THEN v.driver_name ELSE NULL END AS vehicle_driver_name,
        CASE WHEN v.visibility = 'public' THEN v.driver_phone ELSE NULL END AS vehicle_driver_phone,
        CASE WHEN v.visibility = 'public' THEN v.status ELSE NULL END AS vehicle_status
    FROM public.kpkt_delegates d
    LEFT JOIN public.kpkt_rooms r ON r.id = d.room_id
    LEFT JOIN public.kpkt_vehicles v ON v.id = d.vehicle_id
    WHERE (
        (length(digits) = 4 AND d.phone_last4 = digits)
        OR lower(d.full_name) LIKE '%' || lower(cleaned) || '%'
    )
    ORDER BY d.full_name ASC
    LIMIT 10;
END;
$$;

-- Verify crew PIN
CREATE OR REPLACE FUNCTION public.kpkt_verify_crew_pin(input_pin text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.kpkt_settings s
        WHERE s.id = 'default'
          AND s.crew_pin = trim(coalesce(input_pin, ''))
    );
$$;

-- Crew snapshot fetch (PIN-protected)
CREATE OR REPLACE FUNCTION public.kpkt_crew_get_ops(input_pin text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.kpkt_verify_crew_pin(input_pin) AND NOT public.is_kpkt_admin() THEN
        RAISE EXCEPTION 'Invalid crew PIN';
    END IF;

    RETURN jsonb_build_object(
        'vehicles', coalesce((
            SELECT jsonb_agg(v ORDER BY v.sort_order ASC, v.code ASC)
            FROM public.kpkt_vehicles v
        ), '[]'::jsonb),
        'rooms', coalesce((
            SELECT jsonb_agg(r ORDER BY r.sort_order ASC, r.room_code ASC)
            FROM public.kpkt_rooms r
        ), '[]'::jsonb),
        'delegates', coalesce((
            SELECT jsonb_agg(d ORDER BY d.full_name ASC)
            FROM public.kpkt_delegates d
        ), '[]'::jsonb)
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.kpkt_crew_toggle_boarded(input_pin text, delegate_id uuid, new_status boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.kpkt_verify_crew_pin(input_pin) AND NOT public.is_kpkt_admin() THEN
        RAISE EXCEPTION 'Invalid crew PIN';
    END IF;

    UPDATE public.kpkt_delegates
    SET boarded_status = new_status, updated_at = now()
    WHERE id = delegate_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.kpkt_crew_toggle_checkin(input_pin text, delegate_id uuid, new_status boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    target_room uuid;
BEGIN
    IF NOT public.kpkt_verify_crew_pin(input_pin) AND NOT public.is_kpkt_admin() THEN
        RAISE EXCEPTION 'Invalid crew PIN';
    END IF;

    UPDATE public.kpkt_delegates
    SET checked_in_status = new_status, updated_at = now()
    WHERE id = delegate_id
    RETURNING room_id INTO target_room;

    IF target_room IS NOT NULL AND new_status = true THEN
        UPDATE public.kpkt_rooms
        SET status = 'checked_in', updated_at = now()
        WHERE id = target_room;
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.kpkt_crew_set_vehicle_status(input_pin text, vehicle_id uuid, new_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.kpkt_verify_crew_pin(input_pin) AND NOT public.is_kpkt_admin() THEN
        RAISE EXCEPTION 'Invalid crew PIN';
    END IF;

    IF new_status NOT IN ('standby', 'boarding', 'departed', 'arrived') THEN
        RAISE EXCEPTION 'Invalid vehicle status';
    END IF;

    UPDATE public.kpkt_vehicles
    SET status = new_status, updated_at = now()
    WHERE id = vehicle_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.kpkt_get_public_settings() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kpkt_lookup_delegate(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kpkt_verify_crew_pin(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kpkt_crew_get_ops(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kpkt_crew_toggle_boarded(text, uuid, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kpkt_crew_toggle_checkin(text, uuid, boolean) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kpkt_crew_set_vehicle_status(text, uuid, text) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. SEED DATA (IDEMPOTENT)
-- -----------------------------------------------------------------------------

-- Settings
INSERT INTO public.kpkt_settings (id, booklet_url, booklet_title, crew_pin)
VALUES ('default', NULL, 'KPKT Bintulu 2027 Digital Booklet (PDF)', '2027')
ON CONFLICT (id) DO NOTHING;

-- Vehicles (8 units)
INSERT INTO public.kpkt_vehicles (code, label, category, plate_number, driver_name, driver_phone, provider, capacity, visibility, status, sort_order)
VALUES
    ('VVIP-1',    'GWM MPV #1',        'vip',  NULL, 'TBD',         '',           'GWM Bintulu',                          6,  'public',    'standby', 1),
    ('VVIP-2',    'GWM MPV #2',        'vip',  NULL, 'TBD',         '',           'GWM Bintulu',                          6,  'public',    'standby', 2),
    ('VVIP-3',    'Toyota Alphard',    'vip',  NULL, 'TBD',         '',           'Borneo Car Rental (car + driver)',     6,  'public',    'standby', 3),
    ('AJK-VAN',   'Toyota Hiace Van',  'ajk',  NULL, 'TBD',         '',           'Borneo Car Rental (car + driver)',     10, 'public',    'standby', 4),
    ('AJK-TANK',  'GWM Tank 300',      'ajk',  NULL, 'Tony Wong',   '0105029356', 'Internal (Tony Wong)',                 4,  'public',    'standby', 5),
    ('BUS-A',     '40-Seater Bus A',   'bus',  NULL, 'TBD',         '',           'Bus Vendor',                           40, 'public',    'standby', 6),
    ('BUS-B',     '40-Seater Bus B',   'bus',  NULL, 'TBD',         '',           'Bus Vendor',                           40, 'public',    'standby', 7),
    ('CREW-DMAX', 'Isuzu D-Max',       'crew', NULL, 'Connie Wong', '',           'Internal (Connie Wong)',               4,  'crew_only', 'standby', 8)
ON CONFLICT (code) DO NOTHING;

-- Rooms: 26 Superior King (K-01..K-26) + 12 Superior Twin (T-01..T-12)
INSERT INTO public.kpkt_rooms (room_code, room_number, room_type, status, sort_order)
SELECT
    'K-' || lpad(gs::text, 2, '0'),
    NULL,
    'Superior King',
    'pending',
    gs
FROM generate_series(1, 26) AS gs
ON CONFLICT (room_code) DO NOTHING;

INSERT INTO public.kpkt_rooms (room_code, room_number, room_type, status, sort_order)
SELECT
    'T-' || lpad(gs::text, 2, '0'),
    NULL,
    'Superior Twin',
    'pending',
    26 + gs
FROM generate_series(1, 12) AS gs
ON CONFLICT (room_code) DO NOTHING;

-- Itinerary (4–6 Jan 2027, Imperial Hotel Bintulu)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.kpkt_itinerary) THEN
        INSERT INTO public.kpkt_itinerary (day_number, event_date, start_time, end_time, title, venue, dress_code, description, sort_order)
        VALUES
            -- DAY 1: 4 Jan 2027
            (1, '2027-01-04', '14:00', '15:00', 'Ketibaan Delegasi & Daftar Masuk Hotel / Delegate Arrival & Check-In', 'Imperial Hotel Bintulu Lobby', 'Smart Casual', 'Reception counter, key card collection, and luggage assistance.', 1),
            (1, '2027-01-04', '15:00', '16:00', 'Sesi Taklimat & Aluan Selamat Datang / Welcome Briefing', 'Function Room, Imperial Hotel Bintulu', 'Smart Casual', 'Programme overview, safety briefing, and delegation introductions.', 2),
            (1, '2027-01-04', '16:00', '17:00', 'Minum Petang / Afternoon Tea Break', 'Imperial Hotel Bintulu', 'Smart Casual', 'Halal refreshments and networking.', 3),
            (1, '2027-01-04', '19:00', '21:30', 'Makan Malam Bufet / Welcome Buffet Dinner', 'Ballroom, Imperial Hotel Bintulu', 'Smart Casual', 'Welcome buffet dinner with Sarawak cultural hospitality.', 4),

            -- DAY 2: 5 Jan 2027
            (2, '2027-01-05', '07:00', '08:00', 'Sarapan Pagi / Breakfast', 'Café, Imperial Hotel Bintulu', 'Office / Smart Casual', 'Hotel buffet breakfast prior to boarding.', 1),
            (2, '2027-01-05', '08:30', '12:00', 'Lawatan Teknikal & Pertukaran Budaya / Technical Visit & Cultural Exchange', 'Bintulu Technical Visit Site', 'Smart Casual / Field Ready', 'Boarding begins at 08:15 at Imperial Hotel lobby. Assigned buses & VVIP MPVs.', 2),
            (2, '2027-01-05', '12:30', '14:00', 'Makan Tengah Hari / Networking Lunch', 'Imperial Hotel Bintulu', 'Smart Casual', 'Halal lunch served upon return.', 3),
            (2, '2027-01-05', '15:30', '16:30', 'Minum Petang / Afternoon Tea Break', 'Imperial Hotel Bintulu', 'Smart Casual', 'Refreshments before evening preparation.', 4),
            (2, '2027-01-05', '18:30', '19:15', 'Sesi Ketibaan & Minuman Pra-Majlis / Pre-Dinner Cocktail Reception', 'Grand Ballroom Foyer, Imperial Hotel Bintulu', 'Formal / Batik Malaysia', 'Registration, photo wall, and VVIP holding room.', 5),
            (2, '2027-01-05', '19:30', '22:30', 'Majlis Makan Malam Gala / Gala Dinner', 'Grand Ballroom, Imperial Hotel Bintulu', 'Formal / Batik Malaysia', 'Official speeches, cultural performances, token presentation, and banquet.', 6),

            -- DAY 3: 6 Jan 2027
            (3, '2027-01-06', '07:00', '09:00', 'Sarapan Pagi / Breakfast', 'Café, Imperial Hotel Bintulu', 'Smart Casual / Travel Attire', 'Hotel buffet breakfast.', 1),
            (3, '2027-01-06', '09:30', '11:30', 'Sesi Penutup & Daftar Keluar / Closing Session & Hotel Check-Out', 'Imperial Hotel Bintulu', 'Smart Casual / Travel Attire', 'Room key return and luggage consolidation at lobby.', 2),
            (3, '2027-01-06', '12:00', '13:30', 'Makan Tengah Hari Perpisahan / Farewell Lunch', 'Imperial Hotel Bintulu', 'Smart Casual / Travel Attire', 'Final lunch prior to airport transfer.', 3),
            (3, '2027-01-06', '14:00', '16:00', 'Peberangkatan Delegasi / Departure Transfers', 'Imperial Hotel → Bintulu Airport (BTU)', 'Travel Attire', 'Scheduled transfers via VVIP vehicles and 40-seater buses.', 4);
    END IF;
END $$;

-- Initial Announcement
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.kpkt_announcements) THEN
        INSERT INTO public.kpkt_announcements (message, is_active)
        VALUES (
            'Selamat datang ke Program Delegasi Antarabangsa KPKT (4–6 Jan 2027) di Imperial Hotel Bintulu. Sila semak nombor bilik & kenderaan anda di ruangan carian di bawah.',
            true
        );
    END IF;
END $$;

-- Quick Contacts
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.kpkt_contacts) THEN
        INSERT INTO public.kpkt_contacts (role_title, name, phone, category, sort_order)
        VALUES
            ('Event Director / Pengarah Acara', 'Tony Wong', '0105029356', 'command', 1),
            ('Crew Lead / Ketua Krew', 'Connie Wong', '', 'command', 2),
            ('Hotel Front Desk / Meja Hadapan', 'Imperial Hotel Bintulu', '086331333', 'hotel', 3),
            ('Emergency / Kecemasan (Malaysia)', 'MERS 999', '999', 'emergency', 4);
    END IF;
END $$;
