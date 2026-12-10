-- Reads for the web app that a plain table read cannot give: what the next shift starts from,
-- and the one job a Driver's Job link opens (the Driver has no account, so no row-level security).

-- The Meter reading each nozzle hands to the next shift: the latest closed shift's effective
-- current reading, or the opening reading when no shift has closed since go-live.
create view public.nozzle_handover with (security_invoker = true) as
  select n.id as nozzle_id, n.station_id,
    coalesce(
      (select r.current from public.effective_nozzle_readings r join public.shifts s on s.id = r.shift_id
        where r.nozzle_id = n.id order by s.ends_at desc limit 1),
      (select o.reading from public.opening_readings o where o.nozzle_id = n.id)) as previous
  from public.nozzles n where n.active;

-- The opening Dip of each tank's next shift, the same way.
create view public.tank_handover with (security_invoker = true) as
  select t.id as tank_id, t.station_id,
    coalesce(
      (select b.dip from public.effective_tank_dips b join public.shifts s on s.id = b.shift_id
        where b.tank_id = t.id order by s.ends_at desc limit 1),
      (select o.dip from public.opening_dips o where o.tank_id = t.id)) as opening
  from public.tanks t where t.active;

grant select on public.nozzle_handover, public.tank_handover to authenticated, service_role;

-- The job a Job link opens, while the link is current and the job open (ADR 0005). Only the
-- token's hash is stored; the function hashes what the Driver's link carries.
create function public.job_for_link(token text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'requestId', r.id, 'no', r.no, 'status', r.status, 'productCode', p.code,
    'requestedLitres', r.requested_litres,
    'station', case when s.id is null then null else
      jsonb_build_object('code', s.code, 'nameAr', s.name_ar, 'nameEn', s.name_en) end,
    'customerName', r.customer_name,
    'bookingNo', b.booking_no, 'bookedLitres', b.booked_litres,
    'driverName', j.driver_name, 'plate', j.plate,
    'loadedLitres', j.loaded_litres, 'deliveredLitres', j.delivered_litres, 'qr', j.qr)
  from public.job_links l
    join public.carrier_jobs j on j.id = l.carrier_job_id
    join public.fuel_requests r on r.id = j.request_id
    join public.products p on p.id = r.product_id
    left join public.stations s on s.id = r.delivery_station_id
    left join public.aramco_bookings b on b.request_id = r.id and b.superseded_at is null
  where l.token_hash = encode(digest(token, 'sha256'), 'hex')
    and l.revoked_at is null and j.ended_at is null
$$;
revoke all on function public.job_for_link(text) from public;
grant execute on function public.job_for_link(text) to anon, authenticated, service_role;
