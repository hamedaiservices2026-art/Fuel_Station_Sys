-- Demo data for local development (brief: 3 stations in 2 regions, 2 carriers, 1 terminal,
-- users per role). Every user's password is "okten-demo". Sign-in uses the user's code as
-- the email local part: e.g. code ST-001 signs in as st-001@okten.local.

insert into public.organizations (id, name_ar, name_en)
values ('00000000-0000-0000-0000-000000000001', 'أوكتن', 'Okten');

insert into public.regions (id, org_id, code, name_ar, name_en) values
  ('00000000-0000-0000-0001-000000000001', '00000000-0000-0000-0000-000000000001', 'EAST', 'المنطقة الشرقية', 'Eastern'),
  ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0000-000000000001', 'CENT', 'المنطقة الوسطى', 'Central');

insert into public.terminals (id, org_id, code, name_ar, name_en) values
  ('00000000-0000-0000-0002-000000000001', '00000000-0000-0000-0000-000000000001', 'DMM', 'معمل الدمام', 'Dammam terminal');

insert into public.stations (id, org_id, code, name_ar, name_en, region_id, city, qr_code, terminal_id) values
  ('00000000-0000-0000-0003-000000000001', '00000000-0000-0000-0000-000000000001', 'OKT-001', 'محطة الدمام 1', 'Dammam 1',
   '00000000-0000-0000-0001-000000000001', 'Dammam', 'QR-OKT-001', '00000000-0000-0000-0002-000000000001'),
  ('00000000-0000-0000-0003-000000000002', '00000000-0000-0000-0000-000000000001', 'OKT-002', 'محطة الخبر', 'Khobar',
   '00000000-0000-0000-0001-000000000001', 'Khobar', 'QR-OKT-002', '00000000-0000-0000-0002-000000000001'),
  ('00000000-0000-0000-0003-000000000003', '00000000-0000-0000-0000-000000000001', 'OKT-003', 'محطة الرياض', 'Riyadh 1',
   '00000000-0000-0000-0001-000000000002', 'Riyadh', 'QR-OKT-003', '00000000-0000-0000-0002-000000000001');

insert into public.carriers (id, org_id, code, name_ar, name_en, phone) values
  ('00000000-0000-0000-0004-000000000001', '00000000-0000-0000-0000-000000000001', 'CAR-A', 'شركة النقل أ', 'Carrier A', '0130000001'),
  ('00000000-0000-0000-0004-000000000002', '00000000-0000-0000-0000-000000000001', 'CAR-B', 'شركة النقل ب', 'Carrier B', '0130000002');

insert into public.products (id, org_id, code, name_ar, name_en, default_load_litres) values
  ('00000000-0000-0000-0005-000000000091', '00000000-0000-0000-0000-000000000001', '91', 'بنزين 91', 'Gasoline 91', 32000),
  ('00000000-0000-0000-0005-000000000095', '00000000-0000-0000-0000-000000000001', '95', 'بنزين 95', 'Gasoline 95', 32000),
  ('00000000-0000-0000-0005-000000000098', '00000000-0000-0000-0000-000000000001', '98', 'بنزين 98', 'Gasoline 98', 32000),
  ('00000000-0000-0000-0005-000000000099', '00000000-0000-0000-0000-000000000001', 'DSL', 'ديزل', 'Diesel', 36000);

insert into public.product_prices (org_id, product_id, price_halalas, valid_from) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0005-000000000091', 218, '2026-01-01T00:00:00+03:00'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0005-000000000095', 233, '2026-01-01T00:00:00+03:00'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0005-000000000098', 262, '2026-01-01T00:00:00+03:00'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0005-000000000099', 166, '2026-01-01T00:00:00+03:00');

-- OKT-001 has two 95 tanks; OKT-003 is the only one selling 98.
insert into public.tanks (id, org_id, station_id, product_id, code, capacity_litres) values
  ('00000000-0000-0000-0006-000000000011', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000001', '00000000-0000-0000-0005-000000000091', 'T1', 40000),
  ('00000000-0000-0000-0006-000000000012', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000001', '00000000-0000-0000-0005-000000000095', 'T2', 40000),
  ('00000000-0000-0000-0006-000000000013', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000001', '00000000-0000-0000-0005-000000000095', 'T3', 20000),
  ('00000000-0000-0000-0006-000000000014', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000001', '00000000-0000-0000-0005-000000000099', 'T4', 50000),
  ('00000000-0000-0000-0006-000000000021', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000002', '00000000-0000-0000-0005-000000000091', 'T1', 40000),
  ('00000000-0000-0000-0006-000000000022', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000002', '00000000-0000-0000-0005-000000000095', 'T2', 40000),
  ('00000000-0000-0000-0006-000000000031', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000003', '00000000-0000-0000-0005-000000000091', 'T1', 40000),
  ('00000000-0000-0000-0006-000000000032', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000003', '00000000-0000-0000-0005-000000000095', 'T2', 40000),
  ('00000000-0000-0000-0006-000000000033', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0003-000000000003', '00000000-0000-0000-0005-000000000098', 'T3', 30000);

-- Two nozzles per tank, one pump per product line.
insert into public.nozzles (org_id, station_id, tank_id, pump_no, nozzle_no, serial_no)
select t.org_id, t.station_id, t.id, row_number() over (partition by t.station_id order by t.code), n, t.code || '-N' || n
from public.tanks t cross join generate_series(1, 2) n;

insert into public.payment_methods (org_id, code, name_ar, name_en, sort) values
  ('00000000-0000-0000-0000-000000000001', 'cash', 'نقدًا', 'Cash', 1),
  ('00000000-0000-0000-0000-000000000001', 'pos', 'شبكة', 'POS', 2),
  ('00000000-0000-0000-0000-000000000001', 'bank_transfer', 'تحويل بنكي', 'Bank transfer', 3),
  ('00000000-0000-0000-0000-000000000001', 'fuel_card', 'بطاقة وقود الشركات', 'Company fuel card', 4);

insert into public.settings (org_id, key, value) values
  ('00000000-0000-0000-0000-000000000001', 'capacity_tolerance_litres', '100'),
  ('00000000-0000-0000-0000-000000000001', 'delivery_variance_bp', '30'),
  ('00000000-0000-0000-0000-000000000001', 'tank_variance_bp', '50'),
  ('00000000-0000-0000-0000-000000000001', 'tank_variance_min_litres', '50'),
  ('00000000-0000-0000-0000-000000000001', 'unusual_reading_litres', '20000'),
  ('00000000-0000-0000-0000-000000000001', 'due_hours', '14'),
  ('00000000-0000-0000-0000-000000000001', 'missing_shift_hours', '2'),
  ('00000000-0000-0000-0000-000000000001', 'auto_lock_hours', '48');

-- Users: one per role, plus a second station supervisor and dispatcher to test isolation.
with users (id, code, full_name, role, station_id, carrier_id, can_change) as (values
  ('00000000-0000-0000-0007-000000000001'::uuid, 'ADM-1', 'Okten Admin', 'management'::app.role, null::uuid, null::uuid, true),
  ('00000000-0000-0000-0007-000000000002'::uuid, 'MS-EAST', 'Ahmed (East)', 'movement_supervisor', null, null, true),
  ('00000000-0000-0000-0007-000000000003'::uuid, 'MS-CENT', 'Omar (Central)', 'movement_supervisor', null, null, false),
  ('00000000-0000-0000-0007-000000000004'::uuid, 'ST-001', 'Supervisor OKT-001', 'station_supervisor', '00000000-0000-0000-0003-000000000001'::uuid, null, false),
  ('00000000-0000-0000-0007-000000000005'::uuid, 'ST-002', 'Supervisor OKT-002', 'station_supervisor', '00000000-0000-0000-0003-000000000002'::uuid, null, false),
  ('00000000-0000-0000-0007-000000000006'::uuid, 'ST-003', 'Supervisor OKT-003', 'station_supervisor', '00000000-0000-0000-0003-000000000003'::uuid, null, false),
  ('00000000-0000-0000-0007-000000000007'::uuid, 'CAR-A', 'Dispatcher Carrier A', 'dispatcher', null, '00000000-0000-0000-0004-000000000001'::uuid, false),
  ('00000000-0000-0000-0007-000000000008'::uuid, 'CAR-B', 'Dispatcher Carrier B', 'dispatcher', null, '00000000-0000-0000-0004-000000000002'::uuid, false),
  -- Driver accounts (release 2): two of carrier A, one of carrier B.
  ('00000000-0000-0000-0007-000000000009'::uuid, 'DRV-A1', 'Saleh (Carrier A)', 'driver', null, '00000000-0000-0000-0004-000000000001'::uuid, false),
  ('00000000-0000-0000-0007-000000000010'::uuid, 'DRV-A2', 'Fahad (Carrier A)', 'driver', null, '00000000-0000-0000-0004-000000000001'::uuid, false),
  ('00000000-0000-0000-0007-000000000011'::uuid, 'DRV-B1', 'Badr (Carrier B)', 'driver', null, '00000000-0000-0000-0004-000000000002'::uuid, false)
), auth_rows as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', lower(code) || '@okten.local',
         crypt('okten-demo', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()
  from users
  returning id
)
insert into public.profiles (id, org_id, code, full_name, role, station_id, carrier_id, can_change_delivery_station)
select u.id, '00000000-0000-0000-0000-000000000001', u.code, u.full_name, u.role, u.station_id, u.carrier_id, u.can_change
from users u join auth_rows a on a.id = u.id;

insert into public.region_owners (org_id, region_id, profile_id, from_date) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0001-000000000001', '00000000-0000-0000-0007-000000000002', '2026-01-01'),
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0007-000000000003', '2026-01-01');

-- Go-live on 1 Dec 2026: opening readings and dips, and the adjustments that set stock to the
-- dips (in production the gateway's GoLive command writes these).
insert into public.station_go_live (station_id, org_id, at)
select id, org_id, '2026-12-01T06:00:00+03:00' from public.stations;

insert into public.opening_readings (station_id, nozzle_id, org_id, reading)
select station_id, id, org_id, 100000 * pump_no + 10000 * nozzle_no from public.nozzles;

insert into public.opening_dips (station_id, tank_id, org_id, dip)
select station_id, id, org_id, capacity_litres / 2 from public.tanks;

insert into public.stock_movements (id, org_id, station_id, tank_id, type, litres, at, business_date, posted_date, source_table, source_id)
select gen_random_uuid(), t.org_id, t.station_id, t.id, 'adjustment', t.capacity_litres / 2,
       '2026-12-01T06:00:00+03:00', '2026-12-01', '2026-12-01', 'station_go_live', t.station_id
from public.tanks t;
