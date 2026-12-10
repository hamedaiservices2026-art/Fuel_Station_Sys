# Okten Fuel Operations

Fuel request tracking (Aramco booking to station receipt) and shift close (nozzle readings, dips, takings) for Okten's stations.

- Domain language: [GLOSSARY.md](GLOSSARY.md)
- Decisions: [docs/adr](docs/adr)
- Module map: [docs/design/module-structure.md](docs/design/module-structure.md)

## Layout

```
apps/
  web/         React + Vite web app for every role; runs as an in-browser demo without Supabase
  mobile/      Expo (React Native) app for drivers and station supervisors; Android APK from CI
packages/
  domain/      business rules as pure TypeScript (no I/O); tested with Vitest
  contracts/   command and event shapes shared by web, gateway and mobile
  client/      the apps' side of the gateway: backend port, Supabase and demo adapters, outbox
  i18n/        the Arabic, English and Urdu words of both apps
supabase/
  migrations/  tables, constraints, row-level security, views
  seed.sql     demo data: 3 stations in 2 regions, 2 carriers, 1 terminal, a user per role
  tests/       migration, constraint and row-level security tests (Vitest + pg)
  functions/commands/  the Command gateway Edge Function (the one write path)
```

Release 2 makes `apps/web` the phone app too: it installs from the browser ("Add to Home Screen") and works offline with its own outbox ([ADR 0013](docs/adr/0013-the-phone-app-is-the-web-app-installed-with-its-own-outbox.md), [release 2 plan](docs/design/release-2-plan.md)).

The native app ([ADR 0014](docs/adr/0014-a-native-expo-app-for-drivers-and-station-staff.md), [plan](docs/design/native-app-plan.md)) is for the people who work on a phone: drivers and station supervisors. It shares the rules, the words and the outbox with the web app.

## Run

Needs Node 22+ and pnpm 10 (`corepack enable`).

```sh
pnpm install
pnpm test          # all Vitest suites
pnpm typecheck     # tsc --noEmit in every package
pnpm lint
pnpm format:check
```

Run one package's tests with `pnpm --filter @okten/domain test`.

### Web app

```sh
pnpm --filter @okten/web dev     # http://localhost:5173
```

Without settings it runs the demo: data lives in the browser, every seeded account is a button on the sign-in page, and the password is `okten-demo`. To use a Supabase project, copy `apps/web/.env.example` to `apps/web/.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. A Driver's Job link opens `#/j/<token>`.

### Offline checks on a phone

`apps/web/e2e/offline-check.mjs` runs the brief's offline checks on the built app in an emulated iPhone: install manifest and service worker, a request raised without a signal is kept and then sent, and the app opens in flight mode. It uses the Playwright installed on the machine:

```sh
pnpm --filter @okten/web build
cd apps/web && node e2e/offline-check.mjs [folder-for-screenshots]
```

### Native app

```sh
pnpm --filter @okten/mobile test      # screen tests (jest-expo) against the demo
cd apps/mobile && npx expo start      # needs a development build or an Android emulator
```

Without `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` the app runs the demo on the phone, with the same accounts and password as the web demo. The **Android APK** workflow builds an installable APK on every pull request and merge that touches the app, and by hand (Actions, Android APK, Run workflow; tick "demo" for the demo build). Download it from the run's Artifacts, unzip, copy it to an Android phone and open it ("install unknown apps" must be allowed for the file manager). iPhone builds need Okten's Apple developer account.

### Database tests

`supabase/tests` applies a small Supabase stand-in (`supabase-shim.sql`), every migration and the seed to a fresh database, then checks constraints and row-level security per role. They run when `DATABASE_URL` points at a Postgres 16 server (an admin connection; the tests create their own database), and are skipped otherwise:

```sh
docker run -d --name okten-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm test
```

With the Supabase CLI, `supabase start` then `supabase db reset` applies the migrations and seed to the local stack. Seeded users sign in with `<code>@okten.local` (for example `st-001@okten.local`) and the password `okten-demo`.
