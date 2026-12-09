# Business rules live once, in pure TypeScript run on the device and the server

The phone app must show a closed shift, a receipt or a carrier step while offline, and the server must still refuse anything that breaks a rule when it arrives. Rather than write each rule twice (TypeScript for the phone and SQL for the server), every business rule lives once in `packages/domain` as a pure function: the request state machine, capacity check, shift maths, stock variance, correction ripple, day lock and carrier score. The device runs it to show results at once; the Command gateway (ADR 0009) runs the same code to decide for real. The database keeps only what it must: constraints that catch races (one closed shift per station per shift, unique command IDs) and row-level security for reads (Hamed, 9 Dec 2026).

## Considered Options

- **Rules as Postgres functions in SQL**: checks run inside the database transaction with no extra hop, but the phone still needs the rules offline, so each rule would exist twice and drift.
- **Rules only in row-level security and triggers**: cannot express the state machine or the shift maths readably, and is hard to test beyond pgTAP.

## Consequences

- Domain modules take every dependency as an argument and return results; they never read the clock, the database or Supabase. They are tested with Vitest at their interface, with no database.
- Screens never compute stock, variance or money themselves; they call the module's preview.
