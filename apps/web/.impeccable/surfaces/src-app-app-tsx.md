---
version: 1
slug: "src-app-app-tsx"
primary_target: "src/app/App.tsx"
related_targets: []
---

# Surface brief: Okten app shell and all role screens

Scope: replacement visual world for the whole web app (sign-in, shell, station, shift close, requests, shifts, reports, settings, drivers, job link). Mode: operate.
Audience and job: see PRODUCT.md. Phone-first for station supervisors and drivers; desktop for office roles.
Constraints: Arabic/English/Urdu with RTL; offline PWA; print sheet; tests keep passing.
Open decisions: Hamed is choosing between Highway sign (building), Station canopy, The usual.

## Direction contract

THESIS: A fuel app read like a Saudi highway sign: big, bold, white-on-indigo plates that read at a glance in sunlight. It refuses the grey admin dashboard with one orange accent.

OWN-WORLD: Okten deep indigo #2E2156 shell and sign plates with a thin inset white keyline; teal #45C2B1 means go, current and primary; white ground with cool indigo-tinted neutrals; amber and red only for warnings and errors. Noto Kufi Arabic headings, Noto Sans Arabic body, Lexend Deca for Latin and numerals, tabular. Rounded 10px plates, full borders, no shadows beyond one soft lift.

STORY: A supervisor opens the app on the forecourt, sees tank levels as gauges and today's shift status, closes the shift row by row with big inputs, and watches each delivery travel its route from booking to receipt.

FIRST VIEWPORT: Phone: indigo top bar with gauge mark, page title and outbox/bell; content in white plates; fixed indigo bottom tab bar with icons and labels, active tab in teal. Desktop: indigo side rail with logo, nav and user plate; content max 1200px.

FORM: Highway sign, grounded list position 4 of 7 (canopy, gauge, price pylon, highway sign, delivery note, Sadu, meter), seed:6c6cd7fc9f904b42 (degraded roll, no challengers). Signature move: each request's lifecycle drawn as a route strip with stop markers, current stop as a teal sign marker; nozzle and tank IDs as teal pump-number plates.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
