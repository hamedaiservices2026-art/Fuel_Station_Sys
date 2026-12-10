-- Go-live: the opening Meter readings and Dips a station types once, before its first Shift.
-- The first shift's previous readings and opening dips come from here; later shifts take them
-- from the shift before. Written only by the Command gateway.

create table public.station_go_live (
  station_id uuid primary key references public.stations,
  org_id uuid not null references public.organizations,
  at timestamptz not null,
  by uuid references public.profiles
);

create table public.opening_readings (
  station_id uuid not null references public.station_go_live,
  nozzle_id uuid not null references public.nozzles,
  org_id uuid not null references public.organizations,
  reading integer not null check (reading >= 0),
  primary key (station_id, nozzle_id)
);

create table public.opening_dips (
  station_id uuid not null references public.station_go_live,
  tank_id uuid not null references public.tanks,
  org_id uuid not null references public.organizations,
  dip integer not null check (dip >= 0),
  primary key (station_id, tank_id)
);

alter table public.station_go_live enable row level security;
alter table public.opening_readings enable row level security;
alter table public.opening_dips enable row level security;

create policy visible on public.station_go_live for select to authenticated
  using (org_id = app.org() and app.can_see_station(station_id));
create policy visible on public.opening_readings for select to authenticated
  using (org_id = app.org() and app.can_see_station(station_id));
create policy visible on public.opening_dips for select to authenticated
  using (org_id = app.org() and app.can_see_station(station_id));

revoke all on public.station_go_live, public.opening_readings, public.opening_dips from anon;
grant select on public.station_go_live, public.opening_readings, public.opening_dips to authenticated;
grant all on public.station_go_live, public.opening_readings, public.opening_dips to service_role;
