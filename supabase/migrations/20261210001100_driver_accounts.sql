-- Release 2: driver accounts. A driver belongs to one carrier, like a dispatcher, and sees
-- only the carrier jobs given to them. Writes still go through the Command gateway only.

-- A dispatcher or a driver has a carrier; nobody else does.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%dispatcher%carrier_id%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.profiles add constraint profiles_carrier_role_check
  check ((role in ('dispatcher', 'driver')) = (carrier_id is not null));

-- The driver account a job was given to; null when the dispatcher typed the driver (Job link).
alter table public.carrier_jobs add column driver_id uuid references public.profiles;
create index on public.carrier_jobs (driver_id) where driver_id is not null;

-- A driver sees the requests of the jobs given to them.
create or replace function app.can_see_request(p_request_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.fuel_requests r
    where r.id = p_request_id
      and r.org_id = app.org()
      and (
        app.is_okten_office()
        or (app.role() = 'station_supervisor' and app.station() in (r.station_id, r.delivery_station_id))
        or (app.role() = 'dispatcher' and exists (
          select 1 from public.carrier_jobs j where j.request_id = r.id and j.carrier_id = app.carrier()))
        or (app.role() = 'driver' and exists (
          select 1 from public.carrier_jobs j where j.request_id = r.id and j.driver_id = auth.uid()))
      )
  )
$$;

-- A carrier sees only its own jobs; a driver only the ones given to them.
drop policy visible on public.carrier_jobs;
create policy visible on public.carrier_jobs for select to authenticated using (
  app.can_see_request(request_id)
  and (app.role() not in ('dispatcher', 'driver') or carrier_id = app.carrier())
  and (app.role() <> 'driver' or driver_id = auth.uid()));

-- A dispatcher reads its carrier's drivers, for the Drivers panel and the driver picker.
create policy carrier_drivers_read on public.profiles for select to authenticated using (
  org_id = app.org() and app.role() = 'dispatcher' and role = 'driver' and carrier_id = app.carrier());
