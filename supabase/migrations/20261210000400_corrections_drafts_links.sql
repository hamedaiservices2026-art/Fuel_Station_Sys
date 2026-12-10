-- Corrections take effect through correction_values: the closed shift's rows are never edited;
-- readers take the latest correction value for a shift and item when there is one (ADR 0006).
-- Also: correction requests from stations, open shift drafts. Written only by the Command gateway.

create table public.correction_values (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  correction_id uuid not null references public.corrections,
  shift_id uuid not null references public.shifts,
  -- current/previous: a nozzle's reading; dip/opening: a tank's dip; takings: a payment method's amount.
  kind text not null check (kind in ('current', 'previous', 'dip', 'opening', 'takings')),
  ref_id uuid not null,
  value bigint not null,
  at timestamptz not null
);
create index on public.correction_values (shift_id, kind, ref_id, at desc);

-- The effective figures of closed shifts: the latest correction wins over what was closed.
create view public.effective_nozzle_readings with (security_invoker = true) as
  select nr.shift_id, nr.nozzle_id,
    coalesce((select cv.value from public.correction_values cv where cv.shift_id = nr.shift_id and cv.kind = 'previous'
              and cv.ref_id = nr.nozzle_id order by cv.at desc limit 1), nr.previous)::integer as previous,
    coalesce((select cv.value from public.correction_values cv where cv.shift_id = nr.shift_id and cv.kind = 'current'
              and cv.ref_id = nr.nozzle_id order by cv.at desc limit 1), nr.current)::integer as current,
    nr.photo_path
  from public.nozzle_readings nr;

create view public.effective_tank_dips with (security_invoker = true) as
  select b.shift_id, b.tank_id,
    coalesce((select cv.value from public.correction_values cv where cv.shift_id = b.shift_id and cv.kind = 'opening'
              and cv.ref_id = b.tank_id order by cv.at desc limit 1), b.opening)::integer as opening,
    b.received,
    coalesce((select cv.value from public.correction_values cv where cv.shift_id = b.shift_id and cv.kind = 'dip'
              and cv.ref_id = b.tank_id order by cv.at desc limit 1), b.dip)::integer as dip
  from public.tank_shift_balances b;

create view public.effective_shift_takings with (security_invoker = true) as
  select s.id as shift_id, m.id as method_id,
    coalesce((select cv.value from public.correction_values cv where cv.shift_id = s.id and cv.kind = 'takings'
              and cv.ref_id = m.id order by cv.at desc limit 1),
             (select t.amount_halalas from public.shift_takings t where t.shift_id = s.id and t.method_id = m.id)) as amount_halalas
  from public.shifts s join public.payment_methods m on m.org_id = s.org_id;

create table public.correction_requests (
  id uuid primary key,
  org_id uuid not null references public.organizations,
  shift_id uuid not null references public.shifts,
  note text not null check (btrim(note) <> ''),
  requested_by uuid not null references public.profiles,
  requested_at timestamptz not null,
  correction_id uuid references public.corrections
);

-- An open Shift is a draft the station edits freely; the latest save wins. Removed when the shift closes.
create table public.shift_drafts (
  station_id uuid not null references public.stations,
  business_date date not null,
  shift app.shift_kind not null,
  org_id uuid not null references public.organizations,
  draft jsonb not null,
  saved_at timestamptz not null,
  saved_by uuid not null references public.profiles,
  primary key (station_id, business_date, shift)
);

alter table public.correction_values enable row level security;
alter table public.correction_requests enable row level security;
alter table public.shift_drafts enable row level security;

-- Stations see corrected litres of their own shifts, never corrected money.
create policy visible on public.correction_values for select to authenticated using (
  org_id = app.org() and (app.is_okten_office() or (kind <> 'takings' and exists (
    select 1 from public.shifts s where s.id = shift_id and app.can_see_station(s.station_id)))));
create policy visible on public.correction_requests for select to authenticated using (
  org_id = app.org() and exists (select 1 from public.shifts s where s.id = shift_id and app.can_see_station(s.station_id)));
create policy visible on public.shift_drafts for select to authenticated
  using (org_id = app.org() and app.can_see_station(station_id));

revoke all on public.correction_values, public.correction_requests, public.shift_drafts from anon;
revoke all on public.effective_nozzle_readings, public.effective_tank_dips, public.effective_shift_takings from anon;
grant select on public.correction_values, public.correction_requests, public.shift_drafts,
  public.effective_nozzle_readings, public.effective_tank_dips to authenticated;
grant all on public.correction_values, public.correction_requests, public.shift_drafts to service_role;
grant select on public.effective_nozzle_readings, public.effective_tank_dips, public.effective_shift_takings to service_role;
-- effective_shift_takings is money: office only, through shift_takings' own policy plus this check.
create view public.office_shift_takings with (security_invoker = true) as
  select * from public.effective_shift_takings where app.is_okten_office();
grant select on public.office_shift_takings to authenticated;
