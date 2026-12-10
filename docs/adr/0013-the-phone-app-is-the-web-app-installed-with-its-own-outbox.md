# The phone app is the web app, installed, with its own outbox

> The native Expo app for drivers and station staff is in ADR 0014. This ADR still holds: the installable web app stays.

Release 2's offline phone app is the release 1 web app made installable (a progressive web app: manifest, icons, a service worker that keeps the app's files on the phone). Writes go through an insert-only outbox of command envelopes kept on the phone in IndexedDB, sent to the Command gateway in order when there is a signal; reads show the last answers the phone loaded. This replaces the Expo app with PowerSync that ADR 0012 planned for release 2. We chose it because Okten has no Apple or Google developer account, so a store app cannot reach iPhones, and PowerSync's free plan caps the organization at 50 phones online at once, well below 100 stations plus carriers and office (Hamed, 10 Dec 2026).

## Considered Options

- **Expo app with PowerSync (ADR 0012)**: a full local copy queried live and background sync, but the screens written again in React Native, a paid sync service, and iPhone installs only after store accounts exist.

## Consequences

- The command envelope does not change: ids are chosen on the phone and a repeated `commandId` gets the first answer (ADR 0009, ADR 0012), so the outbox can retry safely, and PowerSync or Expo can still be added later behind the same outbox.
- Offline, a screen runs the domain's `decide` on the phone first: a step the rules refuse is refused at once and never queued. The gateway decides again when the step arrives; if it refuses (for example a second phone closed the same shift first), the phone shows the refusal and holds back later steps of the same request or shift.
- iPhones send the outbox only while the app is open (no background sync), and may delete a site's stored data after about a week unused unless the app is installed to the home screen. Staff install the app; the outbox shows what is still waiting.
- Photos taken offline wait in the outbox with the step that names them and are uploaded first.
