# Release 1 build notes: defaults chosen and open questions

Written while building the foundation overnight on 9 to 10 Dec 2026, so nothing waited on an answer. Each default below is in the code and has a test; changing one is a small edit. Terms are from [GLOSSARY.md](../../GLOSSARY.md).

## What exists

| Part | Where | Tested by |
| --- | --- | --- |
| Domain modules: pricing, region-ownership, ledger, fuel-request, shift-close, corrections, carrier-performance | `packages/domain` | Vitest at each module's interface |
| Command and payload schemas | `packages/contracts` | Vitest |
| Command gateway: fuel-request commands, GoLive, CloseShift, CorrectShift, RequestCorrection, SaveShiftDraft, IssueJobLink; in-memory and Postgres stores; actor resolver | `supabase/functions/commands/src` | Vitest with the in-memory store; `supabase/tests` on Postgres |
| Edge Function entry (Deno) | `supabase/functions/commands/index.ts` | `deno check` and a local run |
| Schema, constraints, row-level security, seed | `supabase/migrations`, `supabase/seed.sql` | `supabase/tests` (Postgres 16, also in CI) |
| Web app for every role, with a built-in demo | `apps/web` | Vitest with jsdom on the demo backend; a Playwright click-through of the whole request flow and a shift close |

Not built yet: Day lock commands, the correction screen for Management, settings screens (Management edits tables directly, ADR 0011), notifications list, the daily sheet and report views, the dashboard, a storage bucket for photos, Excel export, Create for station and External delivery forms (the gateway already takes both commands).

## Defaults chosen

### Fuel requests

1. **Capacity check per load, warning for all loads.** For each product line, the station's typed balance plus one load must fit the product's tanks (capacities summed) plus the tolerance; that is the refusal. When all the loads together would not fit, the station's form and the movement supervisor's request card show a warning (stock plus every load of the product still on its way), from `fuelRequest.loadsFitTogether` (decided by Hamed, 10 Dec).
2. **Management may act as any Request owner**: approve, reject, cancel, book, swap carrier, re-book, close a variance. Management cannot Take, create a request for a station, or book an External delivery; those stay with movement supervisors.
3. **Cancelling** needs a reason from the owner or Management; the station cancelling its own New request does not.
4. **A carrier rejection** returns the request to Approved with no carrier; the owner books again (the booking form is re-entered) to assign the next carrier.
5. **Swapping the carrier** restarts the Due time: swap time + 14 hours.
6. **Not delivered** can be recorded from Accepted (for example an Aramco loading delay) as well as In transit, by the carrier (dispatcher or driver) or the owner.
7. **Closing a variance** keeps the status Variance and adds the review note, so reports still count it as a variance.
8. **Changing the Delivery station** (allowed users only) also moves the request to that station, as the brief says; the capacity check is not repeated at the new station.
9. **Receipt checks**: each tank must be one of the delivery station's tanks of the product, the dip after unloading must be above the dip before and within the tank's capacity, and the dip time may not be in the future. Received litres per tank are worked out as dip after minus dip before, never typed; a receipt far from the delivered litres is accepted as a Variance (decided by Hamed, 10 Dec).
10. **External deliveries** skip the station QR check and close at Delivered.
11. **Movement supervisors read every request**; showing their own regions first is a screen filter, as "own regions by default, all regions on demand" reads.

### Shifts, stock and corrections

12. **Stock variance with nothing dispensed** is red when the gap is above 50 L (there is no percentage to compare).
13. **Shift movements** (one sale and one adjustment per tank) are stamped at the shift's last instant, so a Night shift's movements stay in the Business day it started. Their ids derive from the shift id, so a retried close writes the same rows.
14. **Corrections** record a pair of correction movements per tank and shift (the change in sales and the change in the variance adjustment), which net to zero for a reading correction. A dip correction changes stock by the difference when the next shift is still open.
15. **Closing a shift** needs at least one attendant name, the station to have gone live, and the shift before it to be closed (unless that one started before go-live). It may be closed from 30 minutes before its end. A receipt confirmed after its shift closed early counts in the next open shift (`uncounted_receipt_tanks`). A nozzle with neither an earlier reading nor an opening reading blocks the close (decided by Hamed, 10 Dec).
16. **Go-live** (opening readings and dips) is typed by Management or the station's supervisor, once per station.
17. **Day lock** is computed as "every day up to `lockedThrough`" plus days Management locked by hand.
18. **Days of cover** averages over the days passed in (the caller passes seven, with zeros for days without sales).

### Carriers and people

19. **Carrier score** stays empty until on-time, acceptance and delivery success can all be measured. Delivery time is measured from assignment, the same clock as the Due time. A swapped job counts for each carrier it was assigned to.
20. **Region ownership** uses Riyadh calendar dates, both ends inclusive; a cover beats the normal assignment.
21. **Sign-in**: Supabase Auth needs an email, so a user's code is used as `<code>@okten.local` (for example `st-001@okten.local`). Users still type only their code and password.

### Engineering

22. **One pull request, one commit per module.** This session can push only to its own branch, so instead of several stacked PRs there is one PR whose commits each hold one step. Review it commit by commit.
23. **TypeScript 5.9**, not 7: the editor and lint tooling still expect 5.x.
24. **Money in halalas and litres as whole numbers** everywhere, as integers.
25. **Station supervisors never read a closed shift's money**: it lives in office-only tables (`shift_money`, `shift_prices`, `shift_takings`), so row-level security hides it, not the screen.

### Added on the second night

26. **Corrections live beside the closed shift.** A correction writes `correction_values` (current reading, previous reading, dip, opening dip, takings) and the `effective_*` views take the latest value over what was closed. The next shift's previous reading or opening dip is corrected the same way when that shift is closed too; when it is still open it simply reads the corrected value. Reports must read the `effective_*` views, not the raw shift tables.
27. **Open shift drafts** are saved with `SaveShiftDraft` (question 4 below, as recommended); a draft is refused once the shift is closed and deleted when it closes.
28. **Job links**: the dispatcher's browser makes a random token and sends it once in `IssueJobLink`; the server keeps only its SHA-256 hash and revokes the job's earlier links. A link can be sent once the job is Accepted, and stops working when the job ends. The Driver's page reads its job through `job_for_link(token)`, which needs no account.
29. **Web app stack**: React 19 + Vite, TanStack Query, plain CSS taken from the prototype's look, a small hash router (so the build runs from any folder), and an Arabic/English dictionary in the app (Arabic and right-to-left by default). No component library and no router library; both are easy to add later.
30. **Demo mode**: with no `VITE_SUPABASE_URL`, the web app runs the real gateway and domain code in the browser over in-memory data seeded like `supabase/seed.sql`, so screens can be tried and tested before a Supabase project exists. Nothing is saved; a reload starts again. Stations go live at the start of the shift before the current one.
31. **Station screen**: the request form pre-fills each product's current balance from the ledger's stock, and the station supervisor can overwrite it, since the capacity check uses the typed balance (default 1).
32. **Photos** (meter readings, delivery notes) upload to a private Supabase Storage bucket named `photos` (migration `..0700`). Signed-in users upload and view; a Driver without an account may only add files under `delivery-notes/`. A signed upload URL issued by the gateway would be tighter; it can replace the anonymous upload later.
33. **Deploys** run from GitHub Actions (`deploy-supabase.yml`) on merges to `main`, with the token, database password and project ref as repository secrets, because this build session cannot reach supabase.co. The demo seed never goes to the real project; `supabase/bootstrap/first-admin.sql` creates the organization and the first Management user.

## Questions answered (Hamed, 10 Dec 2026)

All eight were answered "yes" to the suggested answer:

1. Several loads of one product: keep the per-load check, add a warning when all loads together do not fit (default 1).
2. Management does not Take or create requests for stations; Vacation cover handles absence (default 2 stands).
3. Received litres come from the dips; a large gap from delivered litres stays a Delivery variance (default 9).
4. Open shift drafts are saved on the server with `SaveShiftDraft` (default 27).
5. Job links are a separate "send job link" action after Accept (default 28).
6. Supabase project: created by Hamed. Check whether Okten needs data kept inside Saudi Arabia (PDPL) before real data goes in. Deploys run from GitHub Actions with repository secrets.
7. A shift closes from 30 minutes before its end; late receipts count in the next open shift (default 15).
8. The client sees nothing until the v2 change order is signed; the demo screenshots go with the change order.

## Settings, accounts and languages (10 Dec 2026, afternoon)

- **Three languages.** Hamed asked for Arabic, English and Urdu. Urdu reads right to left like Arabic. Its words are in `apps/web/src/app/i18n-ur.ts`, and the compiler refuses a missing key. A native speaker should review them before go-live. This is new scope and counts toward the v2 change order.
- Settings rows have Arabic and English names only. In Urdu, screens show the English name (default 34).
- Settings screens for Management, in setup order:
  1. Regions and owners
  2. Aramco terminals
  3. Products and prices
  4. Stations, with go-live
  5. Tanks and nozzles
  6. Payment methods
  7. Carriers
  8. Users
- Settings are plain table writes under row-level security, which lets only Management write them and audits every change. Rows are never deleted: switching Active off retires one (default 35).
- Prices are append-only. A new price takes effect from its "in force from" time (default 36).
- Accounts go through the gateway (`CreateUser`, `ResetPassword`), because only the service role may create Supabase Auth users. The code is upper-cased. The account email is `<code>@okten.local`, and the profile is written in the same command. If the profile write fails, the new account is deleted (default 37).
- Go-live can be done by Management (Settings, Stations) or by the station's supervisor. Before the station is live, the supervisor's Shift close tab shows the go-live form (default 38).
- The station QR code defaults to `QR-<station code>` when left empty (default 39).

## Plan for the rest of release 1 (10 Dec 2026, from 13:00 Riyadh)

Hamed asked for the rest of release 1 to be planned and built without check-ins. Every new screen comes in Arabic, English and Urdu. The order:

1. **Office forms for requests.** "Create for station" (Management or the region's movement supervisor raises a request for a station) and "External delivery" (a bulk sale to an outside customer, booked straight onto a carrier). Both commands exist in the gateway; these are their screens.
2. **Notifications list.** The gateway already writes notifications. The bell shows unread ones, and opening the list marks them read (a row-level-security update of `read_at` only).
3. **Corrections and Day lock.** Management opens a closed shift, changes a reading, dip or takings amount with a reason (`CorrectShift`), and sees correction requests from stations. Management locks a Business day by hand (a `day_locks` row under row-level security); days lock themselves 48 hours after they end.
4. **Daily sheet, reports and dashboard.** A per-station, per-Business-day sheet that prints on A4. Reports read the `effective_*` views, so corrections show. The dashboard covers stock against capacity, open requests by status, and yesterday's sales.
5. **Excel export.** Reports download as `.xlsx`, made in the browser.

Photos already have their storage bucket (migration `..0700`), so they are not on this list.

### Defaults chosen while building the plan

40. **Who sees what.** Office forms sit on the Requests tab of the movement supervisor. Closed shifts and Reports are open to station supervisors (their own station only), movement supervisors and Management. The dashboard is for Management only and is its first tab.
41. **Corrections.** Only Management corrects, and only while the day is open. A station supervisor asks for a correction with a note. Management sees open requests at the top of Closed shifts, and a correction made from a request closes it.
42. **Day lock.** Management locks one station's day or all stations' day. There is no unlock screen; an unlock is a row delete in the database by an admin.
43. **Money on reports.** Sales, VAT, takings and cash gap show to the Okten office (Management and movement supervisors), as on closed shifts. Station supervisors see litres only.
44. **Report figures.** Reports recompute each shift from its effective readings, dips and takings with the same domain code as the shift close, so a correction shows everywhere at once. Nothing is stored twice.
45. **Daily sheet.** One station and one Business day: each closed shift's nozzle, tank and money tables, then the day's totals. Print uses the browser's print dialog, with the menus hidden.
46. **Period report.** One row per station per Business day with closed shifts, then a total row. It defaults to the current month and to all stations.
47. **Excel.** The export holds the same rows as the screen, with headers in the screen's language and the sheet right to left in Arabic and Urdu. It is made in the browser, so no data leaves the app.
48. **Dashboard.** A tank counts as low stock under 25% of capacity. "Open requests" counts every request that is not completed, rejected, cancelled, not delivered or in variance. "Yesterday" is the Business day before today's.
49. **Fix found while testing the reads.** Reading takings as a signed-in user failed with "permission denied for view effective_shift_takings", because the office view sits on top of it. Migration `..0900` grants the read; the money stays office-only through the row policies underneath, and a database test checks both.
