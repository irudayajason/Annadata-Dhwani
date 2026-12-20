-- Buyer warehouse and freight settings, FPO-verified local drivers, and the driver a buyer asks for on a lot. Additive only.

CREATE TABLE IF NOT EXISTS buyer_logistics (
  buyer_id uuid PRIMARY KEY REFERENCES buyers(id) ON DELETE CASCADE,
  warehouse_name text NOT NULL,
  warehouse_lat double precision NOT NULL CHECK (warehouse_lat BETWEEN -90 AND 90),
  warehouse_lng double precision NOT NULL CHECK (warehouse_lng BETWEEN -180 AND 180),
  own_cost_per_km numeric(8,2) NOT NULL DEFAULT 28 CHECK (own_cost_per_km > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS local_drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL UNIQUE,
  vehicle_type text NOT NULL,
  capacity_quintals numeric(8,2) NOT NULL CHECK (capacity_quintals > 0),
  base_district text NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  rate_per_km numeric(8,2) NOT NULL CHECK (rate_per_km > 0),
  fpo_verified boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS driver_requests (
  cluster_id uuid NOT NULL REFERENCES clusters(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES buyers(id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES local_drivers(id) ON DELETE CASCADE,
  distance_km numeric(8,1) NOT NULL,
  rate_per_km numeric(8,2) NOT NULL,          -- the rate when the buyer asked
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cluster_id, buyer_id)
);

-- Sample drivers for the evaluation server (made-up names and numbers), so the comparison works on first load.
INSERT INTO local_drivers (name, phone, vehicle_type, capacity_quintals, base_district, lat, lng, rate_per_km, fpo_verified) VALUES
  ('Demo driver Manjunath', '+919800000201', 'Tata Ace',        7.5,  'Mandya',          12.5242, 76.8958, 16, true),
  ('Demo driver Shivanna',  '+919800000202', 'Bolero Pickup',   17,   'Mandya',          12.5840, 76.8800, 18, true),
  ('Demo driver Basavaraju','+919800000203', '407 Truck',       40,   'Mandya',          12.6300, 76.9200, 20, true),
  ('Demo driver Nagaraj',   '+919800000204', '10-Ton Truck',    100,  'Mandya',          12.5180, 76.9100, 21, true),
  ('Demo driver Prakash',   '+919800000205', 'Bolero Pickup',   17,   'Mysuru',          12.2958, 76.6394, 17, true),
  ('Demo driver Ravi',      '+919800000206', '407 Truck',       40,   'Tumakuru',        13.3379, 77.1173, 19, true),
  ('Demo driver Lokesh',    '+919800000207', 'Tata Ace',        7.5,  'Bengaluru Rural', 13.2257, 77.5750, 17, true),
  ('Demo driver Suresh',    '+919800000208', '10-Ton Truck',    100,  'Hassan',          13.0033, 76.1004, 21, true)
ON CONFLICT (phone) DO NOTHING;
