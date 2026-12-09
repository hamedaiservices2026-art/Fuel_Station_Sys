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
```

`apps/web`, `apps/mobile`, `supabase/` and `powersync/` are added in later steps (see the module map's build order).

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
