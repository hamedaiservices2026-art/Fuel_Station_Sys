# Reports, dashboards and the daily sheet are SQL views; threshold formulas stay in TypeScript

Reports aggregate thousands of shifts and requests across 100 stations, which Postgres does well and TypeScript would do by pulling every row. So lists, reports, the dashboard and the Daily sheet are SQL views and functions read through row-level security, which also hides SAR from the Station supervisor outside the shift being closed. Where a business threshold applies (Carrier score, Days of cover, the stock variance red flag), the view returns the inputs and the app applies the formula from `packages/domain`, so each formula still exists once (ADR 0008).

## Considered Options

- **Reports computed in TypeScript in an Edge Function**: one language, but slow and costly at 100 stations over a year.
- **Formulas in SQL too**: simpler queries, but the score and cover thresholds would exist twice.
