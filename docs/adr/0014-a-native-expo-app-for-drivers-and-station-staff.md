# A native Expo app for drivers and station staff

The phone work (drivers' job steps, station shift close, receipts and raised requests) gets a native app written with Expo (React Native), in `apps/mobile`. It shares the business rules (`packages/domain`), the command payloads (`packages/contracts`), and the outbox from ADR 0013, which moves out of the web app into a new `packages/offline`. The app keeps its outbox and its last answers in SQLite on the phone and talks to the same Command gateway. Office work (settings, reports, Aramco booking, dispatching) stays in the web app. Hamed asked for a native app on 10 Dec 2026, after release 2 shipped the installable web app.

This replaces neither ADR 0013 nor the web app: the installable web app keeps working for anyone without the native app, and both send the same command envelopes.

## Considered Options

- **Wrap the web app in a native shell (Capacitor)**: ready in days with the same screens, but it looks and behaves like the web app, which is what release 2 already gives.
- **PowerSync for the local copy (ADR 0012)**: still not needed. The outbox already covers writes offline, and the free plan caps the organization at 50 phones online at once.

## Consequences

- Rules are written once. A step checked on the phone is checked by the same `decide` as on the web and in the gateway.
- Screens are written twice (React DOM and React Native). The native app has only the phone screens, so the cost is about a third of the web app.
- Android test builds (APK files) install without a Google Play account, built by GitHub Actions. The App Store, TestFlight and Google Play need Okten's own developer accounts; Apple asks for a D-U-N-S number.
- Push messages on the native app need Firebase (Android) and Apple push keys, so they wait for those accounts.
- Switching between Arabic or Urdu (right to left) and English restarts the app, because React Native sets the layout direction at start.
