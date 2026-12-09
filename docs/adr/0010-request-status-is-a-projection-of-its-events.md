# A fuel request's status is a projection of its events, and the carrier job is part of it

Every step of a Fuel request (taken, approved, booked, accepted, loaded, QR checked or skipped, delivered, received) is appended to `request_events`, which is also the audit trail the brief asks for. The request row's status and current fields are a projection of those events that the Command gateway writes in the same transaction, so lists and row-level security can filter on status cheaply. The Carrier job is the same request seen by the Carrier, so its steps are commands on the request's one state machine, not a second aggregate with its own statuses.

## Considered Options

- **Status column edited in place, audit as a side log**: the audit and the status could disagree, and offline phones would overwrite each other's edits.
- **Pure event sourcing, status computed on every read**: no projection to keep in step, but every list, report and RLS check would replay events.
- **Carrier job as its own module and state machine**: half the request's rules would sit on each side, and the two statuses would have to be kept in step across a seam nothing varies across.

## Consequences

- Only the gateway writes `fuel_requests`, `aramco_bookings`, `carrier_jobs` and `receipts`; clients read them through views.
- The state machine's tests are one table of status × command × actor.
