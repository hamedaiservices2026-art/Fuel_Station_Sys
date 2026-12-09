# Module structure

How the Okten fuel system's code is split into modules, where each module's interface sits, and how each is tested. Terms in **bold** are from [GLOSSARY.md](../../GLOSSARY.md). Design words (module, interface, seam, adapter, depth) are used in the sense of the codebase-design vocabulary: a deep module hides a lot of behaviour behind a small interface, and its interface is also its test surface.

No application code exists yet. This is the map the first milestones build against.

## The shape in one picture

```
 apps/web (R1)            apps/mobile (R2)
   screens ──┐              screens ──┐
             │ preview()               │ preview() + local apply
             ▼                         ▼
        packages/domain  ◄────────────────────── same code on device and server
   fuel-request · shift-close · ledger · corrections
   carrier-performance · region-ownership · pricing
             ▲
             │ decide()
   supabase/functions/commands   ◄── the one write seam (Command gateway)
     resolve actor ─ load state ─ decide ─ write rows + events (one transaction)
             │
         Postgres (constraints, RLS for reads)  ── SQL views ──► reports, Daily sheet
```

Three rules carry the design:

1. **Rules live once.** Every business rule (request state machine, capacity check, shift maths, correction ripple, day lock, carrier score) is a pure TypeScript function in `packages/domain`. The phone runs it to show results offline; the server runs it again to decide for real ([ADR 0008](../adr/0008-business-rules-live-once-in-pure-typescript.md)).
2. **One write seam.** Every change to operational data is a command sent to one Edge Function, the **Command gateway**. Settings are the exception: they are plain admin edits guarded by row-level security ([ADR 0009](../adr/0009-one-command-endpoint-for-every-operational-write.md)).
3. **Reads are SQL.** Lists, dashboards, reports and the **Daily sheet** read Postgres views through row-level security. Only formulas with a business threshold are TypeScript ([ADR 0011](../adr/0011-reports-are-sql-views-formulas-are-typescript.md)).

## Repo layout

```
apps/
  web/                 React + Vite, every role, release 1
    src/features/      one folder per area below (requests, carrier-jobs, shift-close, ...)
  mobile/              Expo, release 2
packages/
  domain/              the deep modules below; no I/O, no Supabase, no React
  contracts/           command and event types, Zod schemas, i18n strings
supabase/
  migrations/          tables, constraints, RLS, views
  functions/commands/  the Command gateway
  functions/notify/    push delivery (release 2)
powersync/             sync rules (release 2)
```

The brief's single `packages/shared` is split in two so the dependency direction is visible: `contracts` (shapes everyone may import, including the web forms) and `domain` (rules, imported by the gateway and by apps only through `preview` and `decide`).

## Domain modules (`packages/domain`)

Each module is pure: its dependencies are passed in, and it returns results instead of writing anything. All of them are tested with Vitest directly at the interface, with no database.

### 1. Fuel request (`fuel-request`)

Owns the whole life of a **Fuel request**, including the **Carrier job**, **Job link** steps, **QR skipped**, **Receipt** and **External delivery**. The **Carrier job** is the request as the **Carrier** sees it, so it is not a separate module: splitting it would put half the state machine on each side of a seam that nothing varies across.

```ts
decide(request: FuelRequest | null, command: RequestCommand, ctx: RequestContext)
  : Result<RequestEvent[], Refusal>
evolve(request: FuelRequest | null, event: RequestEvent): FuelRequest
```

- `RequestCommand` is one of: RaiseRequests (the multi-product form), CreateForStation, Take, Approve, Reject, Cancel, Book (Aramco booking, Carrier, optional Delivery station), SwapCarrier, CarrierAccept, CarrierReject, RecordLoaded, CheckQr, SkipQr, RecordDelivered, RecordNotDelivered, Rebook, ConfirmReceipt, CloseVariance, BookExternalDelivery.
- `RequestContext` carries the actor, `now`, limits (capacity tolerance, delivery variance limit, due-time hours), the station's tanks and current **Stock**, and the region owners.
- Hidden inside: the status graph of the glossary, who may act at each status (station only while New, owner up to Accepted, swap before In transit, only Not delivered after loading), the capacity check summed across a product's **Tanks**, splitting one form into one request per product per load (ADR 0003), **Due time**, the QR comparison, **Delivery variance** and the Completed/Variance choice, and the external variant that closes at Delivered (ADR 0004).
- A confirmed Receipt emits a `delivery_in` **Stock movement** stamped with the time of the **Dip** after unloading, so **Shift close** can pick it up (ADR 0007).
- Tests: a table of every status × command × actor, allowed or refused, which is the brief's definition of done for the state machine.

The request's current status is a projection of its events, written by the gateway in the same transaction ([ADR 0010](../adr/0010-request-status-is-a-projection-of-its-events.md)).

### 2. Shift close (`shift-close`)

Turns a **Shift** draft into its figures, and decides whether it may close.

```ts
evaluateShift(draft: ShiftDraft, ctx: ShiftContext): ShiftEvaluation
closeShift(draft: ShiftDraft, ctx: ShiftContext): Result<ClosedShift, Blocker[]>
```

- `ShiftContext`: previous **Meter readings** handed over, opening **Dips**, the receipts whose after-unloading dip falls inside the shift's hours, the **Pump price** in force at shift start, nozzle-to-tank map, capacities, limits.
- `ShiftEvaluation` is what the screen shows while typing: per **Nozzle** **Dispensed litres** and **Nozzle sales**; per **Tank** opening, received, dispensed, **Book balance**, **Stock variance** in litres and percent with its red flag; **Takings**, **Cash gap**, VAT split; unusual readings; and the list of blockers (missing reading or **Counter photo**, current below previous, missing dip, dip above capacity, already closed).
- `closeShift` returns the same figures plus the **Stock movements** to append: one `sale` per tank and one `adjustment` equal to the **Stock variance**, so stock after close equals the dip (ADR 0002).
- One function serves the live preview and the real close, so the screen can never disagree with the server.

### 3. Stock ledger (`ledger`)

```ts
post(movements: StockMovement[], calendar: DayCalendar): PostedMovement[]
stockOf(movements: PostedMovement[], tankId, asOf?): Litres
daysOfCover(stock: Litres, lastSevenDaysSales: Litres[]): DaysOfCover
```

- Hidden inside: the movement types and signs, which **Business day** a movement posts to (a Night **Shift** belongs to the day it starts; after a **Day lock**, posting moves to the next open day), and the cover thresholds (prompt below 2, low-stock below 1.2).
- `DayCalendar` comes from the station's shift hours and the locks, so the ledger never reads the clock or the database.

### 4. Corrections and day lock (`corrections`)

```ts
correct(target: ClosedShift, change: CorrectionChange, ctx: CorrectionContext)
  : Result<CorrectionRecord, Refusal>
isLocked(day: BusinessDay, now: Instant, manualLocks: DayLock[]): boolean
```

- Hidden inside: only **Management** may correct; a closed shift is never edited, the **Correction** sits beside it with a reason; correcting a closing reading also corrects the next shift's previous reading so both shifts' litres and SAR change and stock nets to zero; after the lock the correcting movements post to the next open day (ADR 0006).
- It reuses `shift-close` internally to recompute both shifts, so the maths exists once.

### 5. Carrier performance (`carrier-performance`)

```ts
scoreCarrier(jobs: CarrierJobFacts[], period: Period): CarrierPerformance
```

Assigned, accepted, rejected, delivered, not delivered, average response and delivery time, **On time** %, litres (including **External deliveries**), QR skipped count, and the **Carrier score** (40/30/30). The facts come from a SQL view; the formula stays here.

### 6. Region ownership (`region-ownership`)

```ts
ownerOf(regionId, at: Instant, assignments: RegionOwnerRow[]): ProfileId
regionsOwnedBy(profileId, at: Instant, assignments): RegionId[]
```

Hides **Vacation cover** overlapping the normal assignment. Used by `fuel-request` (who may Take) and mirrored by one SQL function that row-level security calls, with a shared test table so both agree.

### 7. Pricing (`pricing`)

```ts
priceAt(productId, at: Instant, prices: PriceRow[]): PumpPrice
splitVat(grossSar: Sar): { net: Sar; vat: Sar }
```

Small, but used by shift close, corrections and reports. Money is held in halalas (integers) to avoid float drift.

## The Command gateway (`supabase/functions/commands`)

The only write path for operational data. Its interface is one call:

```ts
handle(envelope: CommandEnvelope): Promise<Accepted | Refused>
// envelope: { commandId, type, payload, issuedAt, deviceId }  plus the caller's credentials
```

Inside, in order: resolve the actor; load the state the command needs; run the domain module's `decide`; write the new rows, events and projections in one transaction; queue notifications. Hidden from callers: idempotency (a repeated `commandId` returns the first answer, so an offline retry never duplicates), optimistic concurrency (two supervisors taking the same request: the second is refused), and translating a refusal into a reason the phone can show.

Its internal seams, each with two adapters so they are real seams:

| Seam | Production adapter | Test adapter |
| --- | --- | --- |
| `Store` (load state, write in one transaction) | Postgres | in-memory |
| `ActorResolver` (Supabase session or **Job link** token) | Supabase Auth + hashed link tokens | fixed actors |
| `Clock` | system time | fixed time |
| `Notifier` | `notifications` table, Expo push in release 2 | recording fake |
| `FileStore` (counter photos, delivery notes, booking PDF) | Supabase Storage | in-memory |

Gateway tests run whole commands against the in-memory adapters. One extra suite runs the Postgres `Store` against a local Supabase to prove constraints (one closed shift per station per shift, unique `commandId`) and the transaction.

A **Driver** with a **Job link** reaches the same endpoint; `ActorResolver` turns the token into an actor allowed only that job's carrier steps, and refuses it once the job closes (ADR 0005).

## Settings and admin

Regions, stations, tanks, pumps and nozzles, products and **Pump prices**, terminals, **Carriers**, **Payment methods**, limits, users, region ownership and **Vacation cover** are written straight to their tables by **Management**, guarded by row-level security and database constraints. A command layer here would be a pass-through, so there is none. Two exceptions go through the gateway because they touch stock or readings: setting a station's opening meter readings and dips at go-live, and changing a nozzle's tank.

## Reads, reports and the Daily sheet

- Screens read Postgres views through row-level security: a station sees its station, a **Carrier** its jobs, a **Movement supervisor** its regions (by `region-ownership`'s SQL twin).
- SAR is hidden from the **Station supervisor** outside the shift being closed by the views themselves, not by the screen.
- Reports and the dashboard are SQL views and RPCs that aggregate; they call no TypeScript. Where a threshold applies (carrier score, days of cover, variance flag), the view returns the inputs and the web app applies the `domain` formula.
- The **Daily sheet** is one view per station per **Business day** plus a print-only page.
- Excel export runs in the browser from the same view rows.

## Web app (`apps/web`)

Feature folders follow the glossary: `requests`, `carrier-jobs`, `job-link`, `receipt`, `shift-close`, `shift-history`, `daily-sheet`, `external-deliveries`, `settings`, `dashboard`, `reports`. Each feature uses two hooks and nothing lower:

- `useView(name, filters)` for reads (TanStack Query over the views);
- `useCommand(type)` for writes, which also runs the domain `preview` so errors show before sending.

Screens never compute stock, variance or money themselves.

## Mobile app, release 2 (`apps/mobile`)

The phone applies the same `decide` locally to update its SQLite copy at once, and queues the command envelope in an insert-only `outbox` table that PowerSync uploads to the gateway. Because every new row's ID is chosen on the device and travels in the command, the server writes the same IDs and the synced rows simply replace the local ones. Release 2 therefore adds an adapter, not a new write path.

## Build order against the plan

| Milestone | Modules first built |
| --- | --- |
| 1 Foundation | `contracts`, gateway skeleton with in-memory and Postgres `Store`, `ActorResolver`, migrations and RLS |
| 2 Settings | admin tables and screens, `region-ownership`, `pricing` |
| 3 Fuel requests | `fuel-request`, job links, notifications |
| 4 Shift close | `shift-close`, `ledger`, `corrections` |
| 5 Dashboard and reports | views, `carrier-performance`, Daily sheet |

## Open questions

- **Receipt with several tanks of one product.** A station may have two 95 tanks. The design assumes a **Receipt** names each tank it unloaded into, with a dip before and after and litres per tank, and the `delivery_in` movements split the same way. To confirm with the client.
- **Shift tank boxes.** The brief shows one box per product; stock variance is per **Tank**. The design computes per tank and the screen groups by product.
- **Release 1 web data path.** This design has the web app call the gateway online and adds PowerSync only with the mobile app. The alternative is PowerSync on the web from day one. Waiting on Hamed; the server rule check (one TypeScript command endpoint) is decided.
