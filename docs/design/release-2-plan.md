# Release 2 plan: driver logins and the offline phone app

Written 10 Dec 2026, when release 1 was live on GitHub Pages and Supabase. Terms in **bold** are from [GLOSSARY.md](../../GLOSSARY.md). Defaults are numbered on from the [release 1 build notes](release-1-build-notes.md) (which end at 49), so a later answer can name them.

The client has not signed the v2 change order yet. Release 2 is built now because Hamed asked for it, and, like release 1, nothing is shown to the client before the change order is signed (release 1 answer 8).

## What release 2 adds

1. **Driver logins.** A **Dispatcher** creates light accounts for the **Carrier's** drivers. The dispatcher picks one of them when accepting a **Carrier job**, and the **Driver** signs in to see and work the jobs given to them (grilling decision 4).
2. **A phone app that works offline.** **Station supervisors** close shifts, confirm receipts and raise requests, and drivers record loading, the QR check and delivery, while the phone has no signal. The phone checks each step with the same domain rules, keeps it in an outbox, and sends it to the **Command gateway** when the signal comes back (ADR 0012).
3. **Arabic, English and Urdu on every new screen**, as in release 1.

Release 2 changes no business rule of release 1. Everything below is a new actor, a new adapter, or a new screen.

## Part 1: driver logins

### How it works

- **Accounts.** A dispatcher adds a driver with a code, a full name, a mobile number and a password, and can reset the password or retire the driver. Sign-in is the same code-and-password page as everyone else (`<code>@okten.local`, default 21). Management sees drivers in Settings, Users, like any other account.
- **Assigning.** When accepting a job, the dispatcher picks a driver from the carrier's active drivers. The driver's name and mobile come from the account; the dispatcher types the plate, because drivers change trucks. A dispatcher can change the driver (and plate) until the truck is loaded.
- **The driver's screen.** One tab, "My jobs": the open jobs given to them, newest first, each with the steps of today's Job link page (loaded litres, station QR, delivered litres and the delivery note photo, Not delivered). The page is built for a phone.
- **Job links stay as a fallback.** A dispatcher can still send a one-job link, for a driver who has no account yet (for example a stand-in for one day). The link and the account both reach the same steps.

### Defaults chosen

50. **New role `driver`.** A driver belongs to exactly one carrier, like a dispatcher. A driver may act only on jobs whose assigned driver is them, and only on the carrier steps a Job link allows (load, QR, deliver, not delivered). Drivers never accept or reject jobs.
51. **Only the carrier's dispatcher manages its drivers** (create, reset password, retire). Management may also reset a driver's password and retire one through Settings, but does not create drivers: that is the carrier's job (decision 4 says "created by their dispatcher").
52. **Driver codes** follow the same rule as other codes (letters, digits, dashes) and are unique in the organization. The form suggests the driver's mobile number as the code, since drivers know it by heart.
53. **Accepting with a driver.** `CarrierAccept` takes an optional `driverId`. With one, the name and mobile are taken from the driver's account and must not be typed. Without one, the dispatcher types name and mobile as in release 1 (the link fallback). The plate is always typed.
54. **Changing the driver** is a new command, `AssignDriver`, allowed to the job's dispatcher while the job is Accepted (before Loaded). It revokes any Job link of the job, because the old driver should not keep acting on it.
55. **A retired driver** keeps their name on past jobs. Retiring one who has an open job is refused until the dispatcher gives that job to someone else.
56. **The driver is told** about a new job through the notifications bell (a notification row, as in release 1). Push messages come with part 2.

### Built test-first, in this order

1. Domain: the driver-account actor, `AssignDriver`, and `CarrierAccept` with a driver, in the status × command × actor table.
2. Contracts: `CreateDriver`, `ResetDriverPassword`, `RetireDriver`, `AssignDriver`, and the new `CarrierAccept` field.
3. Database: the `driver` role, `carrier_jobs.driver_id`, row-level security so a driver reads only their jobs, and a database test per rule.
4. Gateway: the actor resolver for driver sessions and the driver commands, on the in-memory store and on Postgres.
5. Web: the dispatcher's Drivers panel, the driver picker on Accept, and the driver's My jobs tab, in the demo and against Supabase.

## Part 2: the offline phone app

### The route (question 1, answered by Hamed on 10 Dec 2026: the installable web app, ADR 0013)

ADR 0012 planned an Expo app with PowerSync for release 2. Two facts have changed since:

- Okten has no Apple or Google developer account yet, so an Expo app cannot be put on the stores, and on iPhones cannot be installed at all outside the stores. Android phones could take an installable file sent by hand.
- PowerSync is one more service to run and pay for. Its free plan caps the organization at 50 phones online at once and has no service guarantees; 100 stations, their drivers and the office are well above that.

The recommended route is to **make the existing web app an installable, offline-capable phone app** (a progressive web app), and keep the outbox exactly as ADR 0012 describes, so PowerSync or Expo can still be added later without touching the gateway:

| | Installable web app with its own outbox (recommended) | Expo app with PowerSync (ADR 0012) |
| --- | --- | --- |
| Install on iPhone and Android | Today, from the web address ("Add to Home Screen") | Only after store accounts exist |
| New services | None | PowerSync instance (paid above 50 phones online) |
| Screens | The release 1 screens, made phone-friendly | Written again in React Native |
| Offline reads | The last data the phone loaded | A full local copy, queried live |
| Offline writes | Outbox of command envelopes, sent in order when online | The same outbox, uploaded by PowerSync |
| Push messages | Android, and iPhone once installed (iOS 16.4 and later) | Android and iPhone |
| Weak spots | iPhone deletes stored data of a site not opened for about a week unless it is installed; no sending in the background on iPhone (the outbox sends when the app is opened) | Store review, two code bases for the screens |

### How it works (recommended route)

- **Install.** The web app gets a manifest, icons and a service worker. The app's files are kept on the phone, so it opens without a signal. The same address serves the office's browsers.
- **Reads.** Every list and form keeps the last answer it loaded on the phone. Offline, the screen shows it with a "last updated" time.
- **Writes.** Each screen still builds a command envelope with ids chosen on the phone (ADR 0012). When the phone is offline, or the gateway cannot be reached, the envelope goes into an insert-only outbox on the phone, the same domain `decide` runs locally, and the screen shows the result marked "waiting to send". When the signal comes back, the outbox sends the envelopes one by one in the order they were made. The gateway already returns the first answer to a repeated `commandId`, so a retry never writes twice.
- **Refusals.** If the gateway refuses a queued command (for example, another phone closed the same shift first), the outbox stops for that request or shift, keeps the rest going, and shows the refusal with its reason so the person can redo the step. Nothing is lost silently.
- **Photos.** Counter photos and delivery notes taken offline are kept on the phone and uploaded before the command that names them is sent.

### Defaults chosen

57. **What works offline**: the shift draft and shift close, confirming a receipt, raising a request, and every driver and dispatcher job step. Office work (taking, approving, booking, corrections, settings, reports) needs a signal, since it depends on other people's latest data.
58. **One outbox per signed-in user on a phone.** Signing out with unsent items asks for confirmation and keeps the items until the same user signs in again.
59. **Order.** The outbox sends in the order the person worked. A refusal holds back only later items for the same request or shift.
60. **Two phones on one tank.** The gateway decides: the first close that arrives wins and the second is refused with "already closed", shown on the second phone. This is the definition-of-done test from the brief.
62. **A shift closed offline** shows on the phone as "closed, waiting to send"; the next shift opens once the close has reached the gateway, because its opening readings come from the server.
63. **A refusal the person sees at once** (the phone had a signal) is shown on the form and not kept in the outbox; only refusals that come back for steps sent later are kept, with a Dismiss button.
64. **The demo has a "Pretend there is no signal" switch** in the top bar, so the offline mode can be tried without switching the phone to flight mode.
61. **Push messages** go to installed apps through Web Push, sent by a small `notify` Edge Function when a notification row is written. Push is the last piece of part 2 and is not needed for offline work.

### Built test-first, in this order

1. Outbox: a module with its own tests (queue, order, retry, refusal, photos first), with an in-memory store and an IndexedDB store.
2. The command hook sends through the outbox; screens show "waiting to send" and refusals. Tested in the demo with the network switched off.
3. Kept reads: the query cache is saved on the phone and restored on start.
4. Install: manifest, icons, service worker, and phone layouts for the station, shift close and driver screens.
5. A Playwright test of the brief's offline checks: flight mode during a shift close, and two phones closing the same shift.
6. Push messages.

## Questions for Hamed

1. ~~Phone app route.~~ Answered: the installable web app (ADR 0013).
2. **Job links.** Keep them as a fallback for drivers without an account (default), or retire them once drivers have accounts?
3. **Store accounts.** If Okten still wants store apps later, it should open its own Apple and Google developer accounts (Apple needs a D-U-N-S number) and add Hamed. Proposed in grilling round 3 (Q23) and still open.
