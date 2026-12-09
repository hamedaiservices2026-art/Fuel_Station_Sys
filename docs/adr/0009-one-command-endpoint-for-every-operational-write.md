# One command endpoint takes every operational write; settings are plain admin edits

Every change to operational data (fuel requests, carrier steps, receipts, shift close, corrections, external deliveries, go-live opening readings) is a command sent to one Supabase Edge Function, the Command gateway. It resolves the actor (a signed-in user or a Driver's job link), loads the state, runs the domain module's decide function (ADR 0008), and writes the new rows, events and projections in one transaction. A command carries its own ID and the IDs of the rows it creates, so a retried command returns its first answer and never duplicates. Settings (regions, stations, tanks, nozzles, products and prices, terminals, carriers, payment methods, limits, users, region ownership) have no state machine, so Management writes them straight to their tables under row-level security; a command layer there would only pass values through (Hamed, 9 Dec 2026).

## Considered Options

- **Clients write table rows directly, checked by triggers**: no extra service, but the rules end up in SQL (rejected in ADR 0008) and a refusal is hard to explain to the phone.
- **Every write through commands, settings included**: one uniform path, at the cost of a pass-through layer for plain CRUD.

## Consequences

- The gateway's store, clock, actor resolver, notifier and file store are injected, each with a production and an in-memory adapter, so whole commands are tested without a database.
- The mobile app in release 2 queues the same command envelopes and adds no new write path.
