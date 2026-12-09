# Fuel goes from an Aramco booking straight to a station by outside carriers

The first brief described Aramco to company warehouse to company trucks to stations. The client's real process, shown in the Okten prototype v2 and the requirement meetings of 9 Dec 2026, has no warehouses and no company trucks: a station asks, a Movement supervisor books a slot on Aramco's website by hand, and one of about 20 outside Carriers delivers straight to the station. We model that flow and drop warehouses, trips and company fleet entirely (Hamed, 9 Dec 2026).

## Considered Options

- **Warehouse flow from brief v1**: dropped. Okten owns no warehouses or trucks, so it would model a business that does not exist.
- **Booking through an Aramco API**: out of scope. Bookings are made on Aramco's site and typed in; the system records the booking number and Rad number only.

## Consequences

- There is no stock outside stations. A load is in transit on a Carrier's truck, then in a Tank once received.
- Carriers are outside parties, so they sign in with limited rights to their own jobs only (see ADR 0005).
