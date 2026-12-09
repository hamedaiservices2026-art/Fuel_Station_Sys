# Okten Fuel Operations

Fuel request tracking (Aramco booking to station receipt) and shift close (nozzle readings, dips, takings) for Okten's stations.

- Domain language: [GLOSSARY.md](GLOSSARY.md)
- Decisions: [docs/adr](docs/adr)
- Module map: [docs/design/module-structure.md](docs/design/module-structure.md)

## Layout

```
packages/
  domain/      business rules as pure TypeScript (no I/O); tested with Vitest
  contracts/   command and event shapes shared by web, gateway and mobile
supabase/
  migrations/  tables, constraints, row-level security, views
  seed.sql     demo data: 3 stations in 2 regions, 2 carriers, 1 terminal, a user per role
  tests/       migration, constraint and row-level security tests (Vitest + pg)
```

`apps/web`, `apps/mobile` and `powersync/` are added in later steps (see the module map's build order).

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

### Database tests

`supabase/tests` applies a small Supabase stand-in (`supabase-shim.sql`), every migration and the seed to a fresh database, then checks constraints and row-level security per role. They run when `DATABASE_URL` points at a Postgres 16 server (an admin connection; the tests create their own database), and are skipped otherwise:

```sh
docker run -d --name okten-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres pnpm test
```

With the Supabase CLI, `supabase start` then `supabase db reset` applies the migrations and seed to the local stack. Seeded users sign in with `<code>@okten.local` (for example `st-001@okten.local`) and the password `okten-demo`.
