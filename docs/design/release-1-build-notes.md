# Release 1 build notes: defaults chosen and open questions

Written while building the foundation overnight on 9 to 10 Dec 2026, so nothing waited on an answer. Each default below is in the code and has a test; changing one is a small edit. Terms are from [GLOSSARY.md](../../GLOSSARY.md).

## What exists

| Part | Where | Tested by |
| --- | --- | --- |
| Domain modules: pricing, region-ownership, ledger, fuel-request, shift-close, corrections, carrier-performance | `packages/domain` | Vitest at each module's interface |
| Command and payload schemas | `packages/contracts` | Vitest |
| Command gateway: fuel-request commands, GoLive, CloseShift; in-memory and Postgres stores; actor resolver | `supabase/functions/commands/src` | Vitest with the in-memory store; `supabase/tests` on Postgres |
| Edge Function entry (Deno) | `supabase/functions/commands/index.ts` | `deno check` and a local run |
| Schema, constraints, row-level security, seed | `supabase/migrations`, `supabase/seed.sql` | `supabase/tests` (Postgres 16, also in CI) |

Not built yet: the web app, saving open shift drafts, Correction and Day lock commands in the gateway, issuing Job links, the daily sheet and report views, storage buckets for photos.

## Defaults chosen

### Fuel requests

1. **Capacity check per load.** For each product line, the station's typed balance plus one load must fit the product's tanks (capacities summed) plus the tolerance. A line asking for two loads is checked one load at a time, on the reading that loads arrive one after another. The balance typed on the form is what is checked, not the ledger's stock.
2. **Management may act as any Request owner**: approve, reject, cancel, book, swap carrier, re-book, close a variance. Management cannot Take, create a request for a station, or book an External delivery; those stay with movement supervisors.
3. **Cancelling** needs a reason from the owner or Management; the station cancelling its own New request does not.
4. **A carrier rejection** returns the request to Approved with no carrier; the owner books again (the booking form is re-entered) to assign the next carrier.
5. **Swapping the carrier** restarts the Due time: swap time + 14 hours.
6. **Not delivered** can be recorded from Accepted (for example an Aramco loading delay) as well as In transit, by the carrier (dispatcher or driver) or the owner.
7. **Closing a variance** keeps the status Variance and adds the review note, so reports still count it as a variance.
8. **Changing the Delivery station** (allowed users only) also moves the request to that station, as the brief says; the capacity check is not repeated at the new station.
9. **Receipt checks**: each tank must be one of the delivery station's tanks of the product, the dip after unloading may not exceed the tank's capacity, and the dip time may not be in the future. Received litres are not checked against dip after minus dip before, and a receipt far below the delivered litres is accepted as a Variance.
10. **External deliveries** skip the station QR check and close at Delivered.
11. **Movement supervisors read every request**; showing their own regions first is a screen filter, as "own regions by default, all regions on demand" reads.

### Shifts, stock and corrections

12. **Stock variance with nothing dispensed** is red when the gap is above 50 L (there is no percentage to compare).
13. **Shift movements** (one sale and one adjustment per tank) are stamped at the shift's last instant, so a Night shift's movements stay in the Business day it started. Their ids derive from the shift id, so a retried close writes the same rows.
14. **Corrections** record a pair of correction movements per tank and shift (the change in sales and the change in the variance adjustment), which net to zero for a reading correction. A dip correction changes stock by the difference when the next shift is still open.
15. **Closing a shift** needs at least one attendant name, the station to have gone live, and the shift before it to be closed (unless that one started before go-live). It may be closed any time after it starts. A nozzle with neither an earlier reading nor an opening reading blocks the close.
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

## Questions for Hamed

1. **Several loads of one product**: should the capacity check use one load (built) or all loads together?
2. **Management**: should Management also be able to Take requests and create them for stations?
3. **Receipt sanity check**: should a receipt be refused when the received litres differ a lot from dip after minus dip before, or from the delivered litres? Today it becomes a Variance.
4. **Open shift drafts**: an open shift is a draft the station edits freely. Recommended: save the draft through a `SaveShiftDraft` command so it survives switching phones and photos upload as they are taken. The alternative is keeping it in the browser until Close.
5. **Issuing Job links**: recommended that the dispatcher gets the link once, in the answer to Accept, with a "new link" action that revokes the old one. Only a hash is stored, so the link cannot be shown again.
6. **Supabase project**: the gateway bundles code from `packages/` outside `supabase/functions`. This works in a local Deno run; it needs one deploy to a real Supabase project to confirm. Can you create the project (nearest region to Riyadh) and add the repo's migrations?
7. **Closing early**: may a shift be closed before its end time (built: yes, any time after it starts)? A load received after an early close but inside the shift's hours would then miss that shift's figures.
8. **Change order**: the client had not signed the v2 change order when this was built. You chose to go ahead; this note is only a reminder before any of it is shown to the client.
