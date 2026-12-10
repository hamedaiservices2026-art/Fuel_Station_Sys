-- A shift may close up to 30 minutes early (Hamed, 10 Dec 2026). A receipt whose dip after
-- unloading falls in a shift that was already closed when the receipt was confirmed counts in the
-- next open shift instead, so no litres go missing from the shift figures (ADR 0007 amended).

-- Receipt litres per tank that no closed shift has counted yet: the open shift takes those whose
-- dip after unloading is before its end. A closed shift counted a receipt when the shift ends after
-- the dip and was closed after the receipt was confirmed.
create view public.uncounted_receipt_tanks with (security_invoker = true) as
  select rt.tank_id, t.station_id, rt.received_litres, r.dip_after_at, r.confirmed_at
  from public.receipt_tanks rt
    join public.receipts r on r.id = rt.receipt_id
    join public.tanks t on t.id = rt.tank_id
  where r.dip_after_at >= (select g.at from public.station_go_live g where g.station_id = t.station_id)
    and not exists (
      select 1 from public.shifts s
      where s.station_id = t.station_id and s.ends_at > r.dip_after_at and s.closed_at >= r.confirmed_at);

grant select on public.uncounted_receipt_tanks to authenticated, service_role;
