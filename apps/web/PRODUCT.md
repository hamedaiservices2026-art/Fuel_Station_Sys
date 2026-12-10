# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Inferred from the repository and project decisions (Dec 2026), not from an interview round.

- **Station supervisors** at Okten's petrol stations in Saudi Arabia. On a phone, on the forecourt, often in strong daylight or under canopy lights at night, sometimes with no signal. They close two 12-hour shifts a day (nozzle meter readings with photos, tank dips, takings), raise fuel requests and confirm receipts.
- **Movement supervisors**: regional dispatchers at Okten who take, approve and book requests at the Aramco terminal and assign them to outside carriers. Mostly desktop, in an office.
- **Carrier dispatchers and drivers** at outside transport companies. Drivers use phones in the truck cab; dispatchers assign drivers.
- **Management**: dashboard, reports, settings, users. Desktop and phone.

## Product Purpose

Track every truckload of fuel from Aramco booking to station receipt, and reconcile each station's sales, stock and takings shift by shift, replacing paper and WhatsApp. Success: every shift closed on time with no missing reading, every delivery confirmed against its dip, and management seeing stock and variance across the network without phoning stations.

## Positioning

Built around Okten's own flow: one request per truckload per product, carrier steps recorded by the carrier, closed shifts that change only by correction, and an offline outbox on the phone so a forecourt without signal still closes its shift.

## Operating Context

Forecourts (outdoor, bright, noisy, one-handed use, gloves), truck cabs, regional offices, and printed daily sheets. Installed to the phone's home screen as a PWA. Works offline with a visible outbox of unsent steps.

## Capabilities and Constraints

- Three UI languages, all required: Arabic (RTL, default), English (LTR), Urdu (RTL). Numbers stay Western digits in all three, as on the pump meters.
- Roles: station_supervisor, movement_supervisor, management, dispatcher, driver.
- Offline PWA (ADR 0013) must keep working: app shell cached, outbox in IndexedDB.
- React 19 + Vite, plain CSS, own hash router. Demo backend runs in the browser.
- Printable daily sheet and Excel export.

## Brand Commitments

- Client: **Okten / اوكتين** (oktenco.com), "Fast fueling solutions", 85+ stations in 6 regions of Saudi Arabia.
- Logo: a gauge (open ring in teal with an indigo needle) beside the bilingual wordmark "اوكتين / OKTEN" in deep indigo, crossed by a teal diagonal slash.
- Brand colors from the logo and site theme: teal `#45C2B1`, deep indigo `#33255A`. Station canopies: white fascia with indigo and teal stripes, teal pump-number boxes, indigo columns.
- Site type: Noto Kufi Arabic for headings, Noto Sans Arabic for body.
- Use the brand to inspire the app; do not copy the marketing site.
- Nothing is shown to the client until the v2 change order is signed.

## Evidence on Hand

- Logo files from oktenco.com (wordmark PNG, gauge mark PNG). No vector logo supplied; the app draws its own gauge mark in SVG.
- Demo data is synthetic (3 stations, 2 regions, 2 carriers).

## Product Principles

1. The forecourt phone is the hardest case; design for it first.
2. Never lose a step: offline state is always visible and honest.
3. Every figure is checkable: readings, dips and money show their source and difference.
4. Arabic, English and Urdu are equal; no layout may only work in one direction.

## Accessibility & Inclusion

Outdoor glare and gloves: high contrast, large touch targets (44px+), no meaning by color alone. Urdu needs native review.
