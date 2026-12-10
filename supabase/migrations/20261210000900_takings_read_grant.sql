-- office_shift_takings is a security-invoker view over effective_shift_takings, so a signed-in user
-- needs select on the inner view too. The amounts stay office-only: both sources of money in it
-- (shift_takings and takings correction_values) hide their rows from everyone else.
grant select on public.effective_shift_takings to authenticated;
