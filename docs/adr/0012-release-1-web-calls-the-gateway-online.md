# Release 1 web calls the command gateway online; PowerSync arrives with the mobile app

> The release 2 half of this decision (Expo and PowerSync) is replaced by [ADR 0013](0013-the-phone-app-is-the-web-app-installed-with-its-own-outbox.md).

Release 1 is a web app used online, in a phone browser where needed. It reads Postgres views with TanStack Query and sends commands straight to the Command gateway (ADR 0009). PowerSync and the on-device SQLite copy arrive in release 2 with the Expo app, which applies the same domain decide function locally and queues the same command envelopes in an insert-only outbox that PowerSync uploads to the gateway. We chose this because release 1 needs no offline mode, and the command seam already makes release 2 an added adapter rather than a new write path (Hamed, 9 Dec 2026).

## Considered Options

- **PowerSync on the web from day one**: one data path for web and mobile and the offline path tested early, but more setup in weeks 1 to 2 of a fixed-price build, and browsers would count toward PowerSync's device limit.

## Consequences

- Commands carry the IDs of the rows they create from release 1 on, so the mobile outbox needs no change to the gateway.
- The offline definition-of-done tests (flight mode, two phones on one tank) run only in release 2.
