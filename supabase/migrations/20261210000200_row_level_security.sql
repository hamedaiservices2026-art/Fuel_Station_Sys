-- Row-level security: who reads what. Every table has RLS on.
-- Settings are written by Management; operational tables have no write policies, because
-- only the Command gateway (service role, which bypasses RLS) writes them (ADR 0009).

-- ---------------------------------------------------------------------------------------
-- Who is calling
-- ---------------------------------------------------------------------------------------
create or replace function app.me() returns public.profiles
language sql stable security definer set search_path = '' as $$
  select p.* from public.profiles p where p.id = auth.uid() and p.active
$$;

create or replace function app.org() returns uuid language sql stable as $$ select (app.me()).org_id $$;
create or replace function app.role() returns app.role language sql stable as $$ select (app.me()).role $$;
create or replace function app.station() returns uuid language sql stable as $$ select (app.me()).station_id $$;
create or replace function app.carrier() returns uuid language sql stable as $$ select (app.me()).carrier_id $$;
create or replace function app.is_management() returns boolean language sql stable as $$
  select coalesce(app.role() = 'management', false)
$$;
-- Okten staff who see every station's operations: Management and Movement supervisors
-- (supervisors work their own regions by default and see all regions on demand).
create or replace function app.is_okten_office() returns boolean language sql stable as $$
  select coalesce(app.role() in ('management', 'movement_supervisor'), false)
$$;

-- The Region owner at a moment: an active Vacation cover wins over the assignment, then the
-- later start. SQL twin of packages/domain region-ownership ownerOf; both share one test table.
create or replace function app.region_owner(p_region_id uuid, p_at timestamptz default now()) returns uuid
language sql stable security definer set search_path = '' as $$
  select ro.profile_id
  from public.region_owners ro
  where ro.region_id = p_region_id
    and ro.from_date <= (p_at at time zone 'Asia/Riyadh')::date
    and (ro.to_date is null or (p_at at time zone 'Asia/Riyadh')::date <= ro.to_date)
  order by ro.is_cover desc, ro.from_date desc
  limit 1
$$;

-- Whether the caller may see a fuel request (and its booking, job, receipt and events).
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
      )
  )
$$;

create or replace function app.can_see_station(p_station_id uuid) returns boolean language sql stable as $$
  select app.is_okten_office() or (app.role() = 'station_supervisor' and app.station() = p_station_id)
$$;

grant usage on schema app to authenticated, service_role;
grant execute on all functions in schema app to authenticated, service_role;

-- ---------------------------------------------------------------------------------------
-- Grants: RLS decides rows; anon gets nothing.
-- ---------------------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

do $$
declare t text;
begin
  foreach t in array array['organizations', 'regions', 'terminals', 'stations', 'carriers', 'profiles', 'region_owners',
    'products', 'product_prices', 'tanks', 'nozzles', 'payment_methods', 'settings', 'fuel_requests', 'aramco_bookings',
    'carrier_jobs', 'job_links', 'receipts', 'receipt_tanks', 'request_events', 'shifts', 'nozzle_readings',
    'tank_shift_balances', 'shift_money', 'shift_prices', 'shift_takings', 'stock_movements', 'corrections',
    'day_locks', 'notifications', 'audit_log', 'command_log'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------
-- Settings: everyone in the org reads; Management writes.
-- ---------------------------------------------------------------------------------------
create policy org_read on public.organizations for select to authenticated using (id = app.org());

do $$
declare t text;
begin
  foreach t in array array['regions', 'terminals', 'stations', 'carriers', 'region_owners', 'products',
    'product_prices', 'tanks', 'nozzles', 'payment_methods', 'settings', 'day_locks'] loop
    execute format('create policy org_read on public.%I for select to authenticated using (org_id = app.org())', t);
    execute format('create policy management_write on public.%I for all to authenticated
      using (org_id = app.org() and app.is_management()) with check (org_id = app.org() and app.is_management())', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Profiles: yourself; Okten office staff see everyone in the org; Management edits.
create policy self_or_office_read on public.profiles for select to authenticated
  using (id = auth.uid() or (org_id = app.org() and app.is_okten_office()));
create policy management_write on public.profiles for all to authenticated
  using (org_id = app.org() and app.is_management()) with check (org_id = app.org() and app.is_management());
grant insert, update, delete on public.profiles to authenticated;

-- ---------------------------------------------------------------------------------------
-- Fuel requests: office sees all; a station its own; a carrier the requests it was given.
-- ---------------------------------------------------------------------------------------
create policy visible on public.fuel_requests for select to authenticated using (app.can_see_request(id));
create policy visible on public.aramco_bookings for select to authenticated using (app.can_see_request(request_id));
create policy visible on public.receipts for select to authenticated using (app.can_see_request(request_id));
create policy visible on public.request_events for select to authenticated using (app.can_see_request(request_id));
create policy visible on public.receipt_tanks for select to authenticated using (
  exists (select 1 from public.receipts r where r.id = receipt_id and app.can_see_request(r.request_id)));
-- A carrier sees only its own jobs, not another carrier's earlier job on the same request.
create policy visible on public.carrier_jobs for select to authenticated using (
  app.can_see_request(request_id) and (app.role() <> 'dispatcher' or carrier_id = app.carrier()));
-- job_links: no policy, so nobody but the gateway reads token hashes.

-- ---------------------------------------------------------------------------------------
-- Shifts and stock: office sees all; a station its own. Money is office only.
-- ---------------------------------------------------------------------------------------
create policy visible on public.shifts for select to authenticated
  using (org_id = app.org() and app.can_see_station(station_id));
create policy visible on public.nozzle_readings for select to authenticated using (
  exists (select 1 from public.shifts s where s.id = shift_id and s.org_id = app.org() and app.can_see_station(s.station_id)));
create policy visible on public.tank_shift_balances for select to authenticated using (
  exists (select 1 from public.shifts s where s.id = shift_id and s.org_id = app.org() and app.can_see_station(s.station_id)));
create policy visible on public.stock_movements for select to authenticated
  using (org_id = app.org() and app.can_see_station(station_id));

create policy office_only on public.shift_money for select to authenticated using (org_id = app.org() and app.is_okten_office());
create policy office_only on public.shift_prices for select to authenticated using (org_id = app.org() and app.is_okten_office());
create policy office_only on public.shift_takings for select to authenticated using (org_id = app.org() and app.is_okten_office());
create policy office_only on public.corrections for select to authenticated using (org_id = app.org() and app.is_okten_office());

-- ---------------------------------------------------------------------------------------
-- Notifications: your own, and you may mark them read. Audit: Management.
-- ---------------------------------------------------------------------------------------
create policy own on public.notifications for select to authenticated using (profile_id = auth.uid());
create policy mark_read on public.notifications for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());
grant update (read_at) on public.notifications to authenticated;

create policy management_read on public.audit_log for select to authenticated using (org_id = app.org() and app.is_management());
-- command_log: no policy, gateway only.

-- ---------------------------------------------------------------------------------------
-- Read views (security_invoker, so the caller's RLS applies)
-- ---------------------------------------------------------------------------------------
create view public.tank_stock with (security_invoker = true) as
  select t.id as tank_id, t.station_id, t.product_id, t.capacity_litres,
         coalesce(sum(m.litres), 0)::integer as stock_litres
  from public.tanks t
  left join public.stock_movements m on m.tank_id = t.id
  where app.can_see_station(t.station_id)
  group by t.id;

grant select on public.tank_stock to authenticated;
