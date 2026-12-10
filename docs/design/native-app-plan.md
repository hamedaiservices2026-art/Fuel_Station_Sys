# Native app plan: an Expo app for drivers and station staff

Written 10 Dec 2026, after release 2 (driver logins and the installable web app) went live. Hamed asked for a native mobile app and chose Expo (React Native) over wrapping the web app ([ADR 0014](../adr/0014-a-native-expo-app-for-drivers-and-station-staff.md)). Terms in **bold** are from [GLOSSARY.md](../../GLOSSARY.md). Defaults are numbered on from the [release 2 plan](release-2-plan.md), which ends at 64.

The client has not signed the v2 change order. As with releases 1 and 2, nothing is shown to the client before it is signed.

## What the native app does

The app is for the people who work on a phone, often without a signal:

- **Drivers**: My jobs, with the steps of each job (loaded litres, the station QR, delivered litres with the delivery note photo, Not delivered).
- **Station supervisors**: the station's stock, raising a request, confirming a receipt, and closing a shift with nozzle readings, dips and photos.

Every step works offline in the same way as the installable web app: it is checked on the phone with the domain rules, kept in an outbox, and sent to the **Command gateway** when the signal is back (ADR 0013). Arabic, English and Urdu are on every screen.

The app changes no business rule, no database table and no gateway command. Office work (settings, reports, Aramco booking, dispatching, shift corrections) stays in the web app.

## Defaults chosen

65. **Who signs in.** Drivers and station supervisors. Any other role sees a short page that says the work is in the web app, with its link.
66. **Station supervisor screens**: Station (stock, raise a request, the station's open requests with Confirm receipt) and Shift (close the shift). Shift history and reports stay on the web.
67. **Job links** still open in a browser, as today. The native app is for drivers with an account.
68. **Shared code.** The backend port, the Supabase and demo adapters, the outbox and the on-phone checks move from the web app into a new `packages/client`; the three dictionaries move into `packages/i18n`. The web app uses them from there and behaves the same.
69. **Storage on the phone.** The outbox and the last answers are kept in SQLite (expo-sqlite's key-value store). The sign-in session is kept there too, encrypted with a key held in the phone's secure store (expo-secure-store).
70. **Photos.** Taken with the camera or picked from the gallery, made smaller (longest side 1600 px, JPEG), copied into the app's own folder, and uploaded just before the step that names them, as on the web.
71. **Signal.** The app watches the network (NetInfo) and sends the outbox at start, when the signal comes back, when the app comes to the front, and every 20 seconds while open.
72. **Languages.** The same words as the web app. The phone's language is used at first start. Switching between English and Arabic or Urdu restarts the app, because React Native sets the layout direction at start.
73. **Demo mode.** A build without Supabase settings runs the demo backend on the phone, with the same seed and password as the web demo, so Hamed can try it with no account.
74. **Builds.** A GitHub Actions workflow builds an Android APK (Expo prebuild and Gradle) when run by hand and on merges that touch the app, and keeps the APK as a download. It is signed with a key from the repository's secrets when they are set, otherwise with a test key, which is enough to install it for testing. No Expo account is needed.
75. **iPhone** builds, the App Store, TestFlight and Google Play wait for Okten's developer accounts (Apple needs a D-U-N-S number).
76. **Push messages** wait for the same accounts (Firebase for Android, Apple push keys for iPhone). Until then the bell shows notifications while the app is open, as on the web.
77. **Updates** come as a new APK. Over-the-air updates (EAS Update) need an Expo account and are left for later.
78. **Name and id.** "Okten Fuel", app id `com.okten.fuel`, with the web app's icon.
79. **Tests.** Shared logic runs under Vitest as today. Screens are tested with jest-expo and React Native Testing Library against the demo backend, in CI.

80. **The station QR** is read with the phone's camera. Typing the code stays, for a damaged QR or a refused camera.
81. **Phones.** Android 7 and newer (what Expo SDK 58 supports). The language, direction and numbers follow the web app: Western digits in every language.

## Built test-first, in this order

1. **Move the shared code** into `packages/client` and `packages/i18n`. The web app's tests must pass unchanged.
2. **The app's frame**: `apps/mobile` with Expo SDK 58 and Expo Router, sign-in by code and password, the three languages with right to left, the demo backend, and the phone's outbox store.
3. **Driver screens**: My jobs and the job steps, with photos, online and offline.
4. **Station supervisor screens**: Station, Raise request, Confirm receipt, and Shift close.
5. **The Android build** in GitHub Actions, and a check on an Android emulator where the container allows it.

## Answers (Hamed, 10 Dec 2026)

1. **Store accounts**: Okten starts on the Apple (D-U-N-S) and Google Play accounts now. Until they exist, the app is tested on Android with the APK.
2. **Name**: "Okten Fuel" (default 78 stands).
3. **Past shifts** stay on the web; the phone closes today's shift (default 66 stands). A read-only list can come after the pilot if supervisors ask.
4. **Job links** stay as the fallback for stand-in drivers without an account (release 2 question 2).
5. **Push messages** wait for the store accounts, then one setup covers the web app and both native apps (release 2 default 61, default 76). Until then the in-app bell is enough for a pilot.
