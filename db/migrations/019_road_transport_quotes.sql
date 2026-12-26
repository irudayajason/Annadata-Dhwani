-- Warehouse address and trip type, fuller driver records, and the exact quote a buyer locked in. Additive only.

ALTER TABLE buyer_logistics ADD COLUMN IF NOT EXISTS warehouse_address text;
ALTER TABLE buyer_logistics ADD COLUMN IF NOT EXISTS warehouse_district text;
ALTER TABLE buyer_logistics ADD COLUMN IF NOT EXISTS default_trip_type text NOT NULL DEFAULT 'ONE_WAY'
  CHECK (default_trip_type IN ('ONE_WAY', 'ROUND_TRIP'));

ALTER TABLE local_drivers ADD COLUMN IF NOT EXISTS base_village text;
ALTER TABLE local_drivers ADD COLUMN IF NOT EXISTS includes_loaders boolean NOT NULL DEFAULT false;
ALTER TABLE local_drivers ADD COLUMN IF NOT EXISTS loader_fee_flat numeric(8,2) NOT NULL DEFAULT 0 CHECK (loader_fee_flat >= 0);
ALTER TABLE local_drivers ADD COLUMN IF NOT EXISTS fpo_name text;
ALTER TABLE local_drivers ADD COLUMN IF NOT EXISTS rating numeric(2,1) CHECK (rating BETWEEN 0 AND 5);
ALTER TABLE local_drivers ADD COLUMN IF NOT EXISTS completed_trips integer NOT NULL DEFAULT 0 CHECK (completed_trips >= 0);
ALTER TABLE local_drivers ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;   -- made-up person: never call the number

-- what the buyer agreed to when they chose the driver; later rate changes do not alter it
ALTER TABLE driver_requests ADD COLUMN IF NOT EXISTS trip_type text NOT NULL DEFAULT 'ONE_WAY' CHECK (trip_type IN ('ONE_WAY', 'ROUND_TRIP'));
ALTER TABLE driver_requests ADD COLUMN IF NOT EXISTS trips integer NOT NULL DEFAULT 1;
ALTER TABLE driver_requests ADD COLUMN IF NOT EXISTS loader_fee numeric(8,2) NOT NULL DEFAULT 0;
ALTER TABLE driver_requests ADD COLUMN IF NOT EXISTS total_cost numeric(12,2);
ALTER TABLE driver_requests ADD COLUMN IF NOT EXISTS own_fleet_cost numeric(12,2);
ALTER TABLE driver_requests ADD COLUMN IF NOT EXISTS distance_source text;
ALTER TABLE driver_requests ADD COLUMN IF NOT EXISTS warehouse_name text;

-- the sample drivers of migration 018 get the new details (rates an FPO has changed since are kept)
UPDATE local_drivers d SET base_village = s.village, includes_loaders = s.crew, loader_fee_flat = s.fee, fpo_name = s.fpo,
       rating = s.rating, completed_trips = s.trips, is_sample = true
FROM (VALUES
  ('+919800000201', 'Mandya town',   false, 300, 'Keregodu Farmer Producer Company', 4.6, 84),
  ('+919800000202', 'Hosahalli',     true,    0, 'Keregodu Farmer Producer Company', 4.8, 132),
  ('+919800000203', 'Keregodu',      true,    0, 'Keregodu Farmer Producer Company', 4.7, 97),
  ('+919800000204', 'Mandya town',   false, 500, 'Keregodu Farmer Producer Company', 4.5, 61),
  ('+919800000205', 'Mysuru',        false, 300, 'Sample Mysuru FPO',                4.4, 58),
  ('+919800000206', 'Tumakuru',      true,    0, 'Sample Tumakuru FPO',              4.6, 73),
  ('+919800000207', 'Doddaballapura',false, 300, 'Sample Bengaluru Rural FPO',       4.3, 40),
  ('+919800000208', 'Hassan',        false, 500, 'Sample Hassan FPO',                4.5, 66)
) AS s(phone, village, crew, fee, fpo, rating, trips)
WHERE d.phone = s.phone AND d.name LIKE 'Demo driver%';

INSERT INTO local_drivers (name, phone, vehicle_type, capacity_quintals, base_village, base_district, lat, lng, rate_per_km,
                           includes_loaders, loader_fee_flat, fpo_verified, fpo_name, rating, completed_trips, is_sample) VALUES
  ('Demo driver Mahesh',  '+919800000209', 'Eicher 407', 40, 'Keregodu', 'Mandya', 12.6368, 76.9144, 19, false, 400, true,
   'Keregodu Farmer Producer Company', 4.7, 110, true),
  ('Demo driver Yogesh',  '+919800000210', 'Eicher 407', 40, 'Maddur',   'Mandya', 12.5849, 77.0449, 18, true,    0, true,
   'Keregodu Farmer Producer Company', 4.5, 52, true)
ON CONFLICT (phone) DO NOTHING;
