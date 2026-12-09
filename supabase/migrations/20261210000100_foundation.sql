-- Okten fuel operations: tables, constraints and row-level security for release 1.
-- Terms follow GLOSSARY.md. Litres are whole numbers; money is integer halalas.
-- Operational tables are written only by the Command gateway (service role, ADR 0009);
-- settings tables are written by Management under row-level security.

create extension if not exists pgcrypto;
create schema if not exists app;

-- ---------------------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------------------
create type app.role as enum ('management', 'movement_supervisor', 'station_supervisor', 'dispatcher');
create type app.request_status as enum (
  'new', 'taken', 'approved', 'rejected', 'assigned', 'accepted', 'in_transit',
  'delivered', 'not_delivered', 'completed', 'variance', 'cancelled'
);
create type app.request_kind as enum ('station', 'external');
create type app.shift_kind as enum ('morning', 'night');
create type app.movement_type as enum ('delivery_in', 'sale', 'adjustment', 'correction');
create type app.not_delivered_reason as enum (
  'station_closed', 'no_tank_capacity', 'truck_breakdown', 'aramco_loading_delay', 'station_refused', 'other'
);

create or replace function app.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function app.refuse_change() returns trigger language plpgsql as $$
begin
  raise exception '% rows are append-only', tg_table_name using errcode = 'insufficient_privilege';
end $$;

-- ---------------------------------------------------------------------------------------
-- Organization, people and settings
-- ---------------------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text not null,
  created_at timestamptz not null default now()
);

create table public.regions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  code text not null,
  name_ar text not null,
  name_en text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);

create table public.terminals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  code text not null,
  name_ar text not null,
  name_en text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);

create table public.stations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  code text not null,
  name_ar text not null,
  name_en text not null,
  region_id uuid not null references public.regions,
  city text,
  address text,
  qr_code text not null,
  terminal_id uuid not null references public.terminals,
  -- Shift hours in Riyadh time; a Night shift belongs to the Business day it starts (ADR 0007).
  morning_start time not null default '06:00',
  night_start time not null default '18:00',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code),
  unique (org_id, qr_code)
);

create table public.carriers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  code text not null,
  name_ar text not null,
  name_en text not null,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  org_id uuid not null references public.organizations,
  -- Employee or station code used to sign in (no SMS, no self sign-up).
  code text not null,
  full_name text not null,
  role app.role not null,
  station_id uuid references public.stations,
  carrier_id uuid references public.carriers,
  phone text,
  language text not null default 'ar' check (language in ('ar', 'en')),
  can_change_delivery_station boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code),
  check ((role = 'station_supervisor') = (station_id is not null)),
  check ((role = 'dispatcher') = (carrier_id is not null))
);

create table public.region_owners (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  region_id uuid not null references public.regions,
  profile_id uuid not null references public.profiles,
  from_date date not null,
  to_date date,
  is_cover boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_date is null or to_date >= from_date),
  check (not is_cover or to_date is not null)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  code text not null,
  name_ar text not null,
  name_en text not null,
  default_load_litres integer not null check (default_load_litres > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);

-- Pump prices are VAT-inclusive halalas per litre, in force from valid_from.
create table public.product_prices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  product_id uuid not null references public.products,
  price_halalas integer not null check (price_halalas > 0),
  valid_from timestamptz not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles,
  unique (product_id, valid_from)
);

create table public.tanks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  station_id uuid not null references public.stations,
  product_id uuid not null references public.products,
  code text not null,
  capacity_litres integer not null check (capacity_litres > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (station_id, code),
  unique (id, station_id)
);

create table public.nozzles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  station_id uuid not null references public.stations,
  tank_id uuid not null,
  pump_no integer not null check (pump_no > 0),
  nozzle_no integer not null check (nozzle_no > 0),
  serial_no text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (station_id, pump_no, nozzle_no),
  -- A Nozzle draws from a Tank of its own Station.
  foreign key (tank_id, station_id) references public.tanks (id, station_id)
);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  code text not null,
  name_ar text not null,
  name_en text not null,
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, code)
);

-- Limits and switches, e.g. delivery_variance_bp, tank_variance_bp, tank_variance_min_litres,
-- capacity_tolerance_litres, due_hours, missing_shift_hours, unusual_reading_litres, auto_lock_hours.
create table public.settings (
  org_id uuid not null references public.organizations,
  key text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (org_id, key)
);

-- ---------------------------------------------------------------------------------------
-- Fuel requests (written only by the Command gateway; status is a projection, ADR 0010)
-- ---------------------------------------------------------------------------------------
create table public.fuel_requests (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  no bigint generated always as identity unique,
  kind app.request_kind not null,
  station_id uuid references public.stations,
  delivery_station_id uuid references public.stations,
  customer_name text,
  product_id uuid not null references public.products,
  requested_litres integer not null check (requested_litres > 0),
  needed_by timestamptz,
  notes text,
  status app.request_status not null,
  owner_id uuid references public.profiles,
  carrier_id uuid references public.carriers,
  assigned_at timestamptz,
  due_at timestamptz,
  delivered_at timestamptz,
  reason text,
  review_note text,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles,
  check (
    (kind = 'station' and station_id is not null and delivery_station_id is not null and customer_name is null)
    or (kind = 'external' and station_id is null and delivery_station_id is null and customer_name is not null)
  )
);
create index on public.fuel_requests (org_id, status);
create index on public.fuel_requests (delivery_station_id, status);

create table public.aramco_bookings (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  request_id uuid not null references public.fuel_requests,
  booking_no text not null check (btrim(booking_no) <> ''),
  rad_no text,
  terminal_id uuid not null references public.terminals,
  slot_at timestamptz,
  booked_litres integer not null check (booked_litres > 0),
  proof_path text,
  -- Set when a re-book replaces this booking; the current booking has none.
  superseded_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles
);
create unique index aramco_bookings_one_current on public.aramco_bookings (request_id) where superseded_at is null;

create table public.carrier_jobs (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  request_id uuid not null references public.fuel_requests,
  carrier_id uuid not null references public.carriers,
  assigned_at timestamptz not null,
  due_at timestamptz not null,
  responded_at timestamptz,
  response text check (response in ('accepted', 'rejected')),
  driver_name text,
  plate text,
  driver_mobile text,
  loaded_litres integer check (loaded_litres > 0),
  delivered_litres integer check (delivered_litres > 0),
  delivered_at timestamptz,
  delivery_note_path text,
  qr text check (qr in ('checked', 'skipped')),
  not_delivered_reason app.not_delivered_reason,
  not_delivered_note text,
  -- Why the job ended for this carrier: swapped, rejected, rebooked, cancelled, delivered, not_delivered.
  ended text,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index carrier_jobs_one_open on public.carrier_jobs (request_id) where ended_at is null;
create index on public.carrier_jobs (carrier_id, assigned_at);

-- A Job link is a bearer secret for one job (ADR 0005); only its hash is stored.
create table public.job_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  carrier_job_id uuid not null references public.carrier_jobs,
  token_hash text not null unique,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.receipts (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  request_id uuid not null unique references public.fuel_requests,
  received_litres integer not null check (received_litres > 0),
  delivery_variance integer not null,
  dip_after_at timestamptz not null,
  confirmed_at timestamptz not null,
  confirmed_by uuid not null references public.profiles
);

create table public.receipt_tanks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  receipt_id uuid not null references public.receipts,
  tank_id uuid not null references public.tanks,
  dip_before integer not null check (dip_before >= 0),
  dip_after integer not null check (dip_after >= 0),
  received_litres integer not null check (received_litres > 0),
  unique (receipt_id, tank_id)
);

-- The audit trail of a request, and the source its row is projected from.
create table public.request_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  request_id uuid not null references public.fuel_requests,
  seq integer not null,
  type text not null,
  at timestamptz not null,
  by_kind text not null,
  by_profile_id uuid references public.profiles,
  data jsonb not null default '{}',
  command_id uuid not null,
  unique (request_id, seq)
);
create trigger request_events_append_only before update or delete on public.request_events
  for each row execute function app.refuse_change();

-- ---------------------------------------------------------------------------------------
-- Shifts and stock
-- ---------------------------------------------------------------------------------------
create table public.shifts (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  station_id uuid not null references public.stations,
  business_date date not null,
  shift app.shift_kind not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  attendant_names text[] not null default '{}',
  supervisor_id uuid references public.profiles,
  closed_at timestamptz not null,
  closed_by uuid not null references public.profiles,
  flags jsonb not null default '{}',
  -- One closed shift per station per shift.
  unique (station_id, business_date, shift)
);

create table public.nozzle_readings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  shift_id uuid not null references public.shifts,
  nozzle_id uuid not null references public.nozzles,
  previous integer not null check (previous >= 0),
  current integer not null check (current >= previous),
  litres integer generated always as (current - previous) stored,
  photo_path text not null,
  unusual boolean not null default false,
  unique (shift_id, nozzle_id)
);

create table public.tank_shift_balances (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  shift_id uuid not null references public.shifts,
  tank_id uuid not null references public.tanks,
  opening integer not null,
  received integer not null,
  dispensed integer not null,
  book integer not null,
  dip integer not null check (dip >= 0),
  variance integer not null,
  variance_bp integer,
  red boolean not null,
  unique (shift_id, tank_id)
);

-- Money of a closed shift. Hidden from Station supervisors (they see SAR only while closing).
create table public.shift_money (
  shift_id uuid primary key references public.shifts,
  org_id uuid not null references public.organizations,
  nozzle_sales_halalas bigint not null,
  net_halalas bigint not null,
  vat_halalas bigint not null,
  takings_halalas bigint not null,
  cash_gap_halalas bigint not null
);

create table public.shift_prices (
  shift_id uuid not null references public.shifts,
  product_id uuid not null references public.products,
  org_id uuid not null references public.organizations,
  price_halalas integer not null check (price_halalas > 0),
  primary key (shift_id, product_id)
);

create table public.shift_takings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  shift_id uuid not null references public.shifts,
  method_id uuid not null references public.payment_methods,
  amount_halalas bigint not null check (amount_halalas >= 0),
  unique (shift_id, method_id)
);

-- Stock is the sum of these rows (ADR 0002). Signed litres: + into the tank, − out.
create table public.stock_movements (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  station_id uuid not null references public.stations,
  tank_id uuid not null,
  type app.movement_type not null,
  litres integer not null,
  at timestamptz not null,
  business_date date not null,
  -- The day it is reported in: business_date, or the next open day after a Day lock.
  posted_date date not null check (posted_date >= business_date),
  source_table text not null,
  source_id uuid not null,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles,
  device_id text,
  foreign key (tank_id, station_id) references public.tanks (id, station_id),
  check (
    (type = 'delivery_in' and litres > 0)
    or (type = 'sale' and litres < 0)
    or type in ('adjustment', 'correction')
  )
);
create index on public.stock_movements (tank_id, at);
create index on public.stock_movements (station_id, posted_date);
create trigger stock_movements_append_only before update or delete on public.stock_movements
  for each row execute function app.refuse_change();

create table public.corrections (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  shift_id uuid not null references public.shifts,
  next_shift_id uuid references public.shifts,
  change jsonb not null,
  reason text not null check (btrim(reason) <> ''),
  figures jsonb not null,
  at timestamptz not null,
  by uuid not null references public.profiles
);

-- Days Management locked by hand, sooner than the automatic 48 hours. Null station = every station.
create table public.day_locks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  station_id uuid references public.stations,
  business_date date not null,
  locked_at timestamptz not null default now(),
  locked_by uuid references public.profiles
);
create unique index day_locks_once on public.day_locks (org_id, coalesce(station_id, '00000000-0000-0000-0000-000000000000'::uuid), business_date);

-- ---------------------------------------------------------------------------------------
-- Notifications, audit and command idempotency
-- ---------------------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  profile_id uuid not null references public.profiles,
  kind text not null,
  ref uuid,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index on public.notifications (profile_id, read_at);

create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid,
  table_name text not null,
  row_id text not null,
  action text not null,
  before jsonb,
  after jsonb,
  user_id uuid,
  at timestamptz not null default now()
);

-- A repeated command_id returns the first answer, so a retry never writes twice.
create table public.command_log (
  command_id uuid primary key,
  org_id uuid not null references public.organizations,
  type text not null,
  actor jsonb not null,
  issued_at timestamptz not null,
  device_id text,
  received_at timestamptz not null default now(),
  outcome jsonb not null
);

-- updated_at upkeep
do $$
declare t text;
begin
  foreach t in array array['regions', 'terminals', 'stations', 'carriers', 'profiles', 'region_owners',
    'products', 'tanks', 'nozzles', 'payment_methods', 'settings', 'fuel_requests', 'carrier_jobs'] loop
    execute format('create trigger %I before update on public.%I for each row execute function app.touch_updated_at()',
      t || '_touch', t);
  end loop;
end $$;

-- Audit trail of settings edits (operational writes are audited by request_events and command_log).
create or replace function app.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  row_before jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  row_after jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  r jsonb := coalesce(row_after, row_before);
begin
  insert into public.audit_log (org_id, table_name, row_id, action, before, after, user_id)
  values ((r ->> 'org_id')::uuid, tg_table_name, coalesce(r ->> 'id', r ->> 'key'), lower(tg_op), row_before, row_after, auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['regions', 'terminals', 'stations', 'carriers', 'profiles', 'region_owners',
    'products', 'product_prices', 'tanks', 'nozzles', 'payment_methods', 'settings', 'day_locks'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function app.audit()',
      t || '_audit', t);
  end loop;
end $$;
