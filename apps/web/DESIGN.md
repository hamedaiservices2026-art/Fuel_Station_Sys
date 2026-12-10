---
name: Okten Fuel Operations
description: Station, shift and delivery tracking for Okten's forecourts, read like a Saudi highway sign.
colors:
  sign-indigo: "#2e2156"
  sign-indigo-raised: "#3a2c69"
  sign-indigo-edge: "#4b3c82"
  on-indigo: "#ffffff"
  on-indigo-muted: "#c8c2e3"
  go-teal: "#45c2b1"
  go-teal-bright: "#63d0c1"
  teal-ink: "#0d7466"
  teal-wash: "#e2f5f2"
  ground: "#f2f1f7"
  plate-white: "#ffffff"
  well: "#f7f6fb"
  ink: "#1d1838"
  ink-muted: "#5b5775"
  rule: "#dddae8"
  rule-strong: "#c9c5da"
  stop-red: "#b8321f"
  stop-red-wash: "#fcebe8"
  caution-amber-ink: "#8f5200"
  caution-amber-wash: "#fff0d2"
  caution-amber-line: "#f0c46b"
  caution-amber-gauge: "#e7a325"
  info-wash: "#ecebf5"
typography:
  page-title:
    fontFamily: "Lexend Deca, Noto Kufi Arabic, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 700
    lineHeight: 1.25
  sign-band:
    fontFamily: "Lexend Deca, Noto Kufi Arabic, system-ui, sans-serif"
    fontSize: "16.5px"
    fontWeight: 700
  subhead:
    fontFamily: "Lexend Deca, Noto Kufi Arabic, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
  body:
    fontFamily: "Lexend Deca, Noto Sans Arabic, system-ui, Segoe UI, Tahoma, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Lexend Deca, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
  figure:
    fontFamily: "Lexend Deca, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    fontFeature: "tnum"
  plate-number:
    fontFamily: "Lexend Deca, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    letterSpacing: "0.02em"
    fontFeature: "tnum"
  wordmark:
    fontFamily: "Lexend Deca, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    letterSpacing: "0.14em"
rounded:
  plate-sm: "6px"
  r-sm: "8px"
  sign: "10px"
  r: "12px"
  r-phone: "14px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "18px"
  gutter: "28px"
  bar-h: "64px"
  nav-h: "66px"
components:
  button-primary:
    backgroundColor: "{colors.sign-indigo}"
    textColor: "{colors.on-indigo}"
    rounded: "{rounded.r-sm}"
    padding: "10px 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.sign-indigo-edge}"
  button-go:
    backgroundColor: "{colors.go-teal}"
    textColor: "{colors.sign-indigo}"
    rounded: "{rounded.r-sm}"
    padding: "10px 18px"
    height: "44px"
  button-go-hover:
    backgroundColor: "{colors.go-teal-bright}"
  button-ghost:
    backgroundColor: "{colors.plate-white}"
    textColor: "{colors.sign-indigo}"
    rounded: "{rounded.r-sm}"
    padding: "10px 18px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.plate-white}"
    textColor: "{colors.stop-red}"
    rounded: "{rounded.r-sm}"
    padding: "10px 18px"
    height: "44px"
  input:
    backgroundColor: "{colors.plate-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r-sm}"
    padding: "9px 12px"
    height: "44px"
  card:
    backgroundColor: "{colors.plate-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
    padding: "18px"
  sign-band:
    backgroundColor: "{colors.sign-indigo}"
    textColor: "{colors.on-indigo}"
    typography: "{typography.sign-band}"
    rounded: "{rounded.sign}"
    padding: "8px 10px 8px 16px"
    height: "44px"
  pump-plate:
    backgroundColor: "{colors.go-teal}"
    textColor: "{colors.sign-indigo}"
    typography: "{typography.plate-number}"
    rounded: "{rounded.plate-sm}"
    padding: "0 9px"
    height: "30px"
  status-pill:
    backgroundColor: "{colors.info-wash}"
    textColor: "{colors.sign-indigo}"
    rounded: "{rounded.plate-sm}"
    padding: "3px 9px"
  nav-tab-active:
    backgroundColor: "{colors.go-teal}"
    textColor: "{colors.sign-indigo}"
    rounded: "{rounded.r-sm}"
  kpi-sign:
    backgroundColor: "{colors.sign-indigo}"
    textColor: "{colors.go-teal}"
    rounded: "{rounded.r}"
    padding: "12px 20px"
---

# Design System: Okten Fuel Operations

## Overview

**Creative North Star: "The Highway Sign"**

The app reads like a Saudi highway sign: deep indigo plates carrying white words, a thin white keyline inset from the plate's edge, and teal for wherever the road goes next. It is built for the forecourt phone in full sun or under canopy lights, so every important thing is a plate you can read at arm's length, and every figure sits in a tabular Latin face that matches the pump meter.

The ground is white and cool-tinted (indigo-tinged greys, never warm or neutral grey). Indigo carries structure: the shell, the section sign bands, the KPI sign, the primary button. Teal carries motion and the present: the current tab, the current stop on a request's route, the pump and tank number plates, the go button, the stock in a tank gauge. Amber and red appear only when something needs a person: low stock, a variance, a refusal.

The system refuses the grey admin dashboard with a single orange accent. Arabic, English and Urdu are equal; every rule below is written logically (start/end), and numbers stay in Western digits in all three languages.

**Key Characteristics:**

- Indigo sign plates with an inset white keyline, used for section bands, the KPI sign, the sign-in panel and active markers.
- Teal means go, current and primary; never decoration.
- White plates on a cool lavender-grey ground, one soft lift.
- Lexend Deca for Latin and every number (tabular), Noto Kufi Arabic for Arabic headings, Noto Sans Arabic (Naskh) for Arabic body and all Urdu.
- Phone first: fixed indigo bottom tab bar, stacked table rows as plates, 44px minimum targets (48 to 52px on phone inputs and big actions).

## Colors

A two-colour sign palette from Okten's gauge logo: deep indigo for structure, teal for go, set on a cool white ground with amber and red held back for warnings.

### Primary

- **Sign Indigo** (#2e2156): the shell (side rail, phone top bar, bottom tab bar), section sign bands, KPI sign, primary button, headings and plate figures on white. The colour of authority and structure.
- **Raised Indigo** (#3a2c69): hover on rail items, the account plate behind the user, info pill text.
- **Indigo Edge** (#4b3c82): primary button hover, avatar disc, borders of controls sitting on indigo.
- **On-Indigo Muted** (#c8c2e3): secondary text and inactive tab labels on indigo.

### Secondary

- **Go Teal** (#45c2b1): the active nav tab, the current route stop, pump and tank number plates, the go button (`.btn.acc`), gauge fill, KPI figures on indigo, the focus ring, text selection. Teal always carries indigo text, never white.
- **Go Teal Bright** (#63d0c1): go button hover.
- **Teal Ink** (#0d7466): teal used as text or border on white (completed state, success pill, focused input border, caret, accent-color for checkboxes). Same value as the `--ok` token.
- **Teal Wash** (#e2f5f2): success pill and note background, stepper and photo-button hover, completed stacked rows.

### Neutral

- **Ground** (#f2f1f7): page background behind plates.
- **Plate White** (#ffffff): cards, inputs, ghost buttons.
- **Well** (#f7f6fb): table headers, key-figure wells, readonly inputs, tank card top gradient.
- **Ink** (#1d1838): body text.
- **Ink Muted** (#5b5775): labels, metadata, inactive route labels.
- **Rule** (#dddae8) and **Rule Strong** (#c9c5da): 1px plate borders and table rules; 1.5px control borders.

### Warnings

- **Stop Red** (#b8321f) on **Stop Red Wash** (#fcebe8): refusals, rejected and variance states, negative figures, the notification badge, the near-empty tank gauge.
- **Caution Amber Ink** (#8f5200) on **Caution Amber Wash** (#fff0d2) with **Caution Amber Line** (#f0c46b): in-progress delivery pills, default notes, low-stock tank borders. **Caution Amber Gauge** (#e7a325) is the low-stock gauge stroke only.
- **Info Wash** (#ecebf5): info pills and queued-on-phone notes.

### Named Rules

**The Go Means Teal Rule.** Teal marks where you are or what moves you forward: the active tab, the current stop, the go action, a pump number. If nothing is current or forward, it is not teal.

**The Warnings Are Earned Rule.** Amber and red appear only on states that need a person (low stock, in-progress delivery, variance, refusal, error). Every coloured state also says itself in words (pill text, percentage, data label); colour alone never carries meaning.

## Typography

**Latin and figures:** Lexend Deca (400, 500, 600 bundled), a wide, open, sign-legible sans.
**Arabic headings:** Noto Kufi Arabic (600, 700 bundled), the Kufi of Okten's site and of the road sign.
**Arabic body and all Urdu:** Noto Sans Arabic (400, 600, 700 bundled), a Naskh-style sans. Urdu headings use it too, because Urdu readers expect Naskh, and Urdu body line-height opens to 1.75.

All faces are bundled through @fontsource so the offline PWA renders them without a network. Family stacks put Lexend Deca first so Latin and digits always render in it, with the Arabic face picking up Arabic script; under `html:lang(ar)` the heading stack flips to Kufi first.

### Hierarchy

- **Page title** (700, 21px desktop, 17px on phone, 1.25, two-line clamp on phone): the top bar title, indigo on white, white on indigo.
- **Sign band** (700, 16.5px): card and section headings; white on the indigo sign band in `.sect` and `.sect-m`, indigo on white in plain cards.
- **Subhead** (700, 14px): sub-sections inside a card, indigo.
- **Body** (400, 15px desktop, 16px on phone, 1.55; Urdu 1.75): all reading text.
- **Label** (600, 13px, muted): field labels, `data-label` captions on stacked rows (12px), table headers (12.5px on well).
- **Figure** (600, tabular): KPI figures at 26px teal on indigo; tank volume 20px; stacked-row numbers 16px; inputs on stacked rows 19px.
- **Plate number** (600, 14px, 0.02em): pump and tank IDs on teal plates, always LTR.
- **Wordmark** (Lexend Deca 600, 20px, 0.14em tracking) over Noto Kufi Arabic 700 at 13px; scaled to 40px/24px on the sign-in panel.

### Named Rules

**The Meter Digits Rule.** Numbers are Western digits in all three languages (dates use `ar-SA-u-nu-latn` and `ur-PK-u-nu-latn`; quantities use `en-US`). Every figure is wrapped in `.num`: Lexend Deca, tabular, `direction: ltr` and `unicode-bidi: isolate`, so a figure never reorders inside right-to-left text.

**The Naskh for Urdu Rule.** Kufi is for Arabic headings only. Urdu headings and body stay in Noto Sans Arabic.

## Layout

- **Desktop (900px and up):** a 256px sticky indigo side rail (wordmark, nav, account plate at the foot) beside the stage. The stage has a sticky 64px white top bar with the page title and icon buttons, an outbox strip, and `main` padded 20px 28px 64px with content capped at 1240px.
- **Phone (below 900px):** the rail breaks apart. The top bar turns indigo with the gauge mark, a two-line title, outbox, bell and an account button that opens the account plate as a fixed sheet under the bar. Nav becomes a fixed indigo bottom tab bar (66px plus safe-area inset) with icon over label, equal-width tabs, two-line label clamp. Single-tab roles (drivers) get no bar. `main` padding drops to 12px.
- **Stacked tables (below 700px):** station tables marked `t stack` drop their header and render each row as a white plate in a two-column grid; every cell shows its column name from `data-label` above the value; `lead` and `wide` cells span both columns. Office tables without `stack` scroll sideways instead.
- **Spacing rhythm:** 4/6/8/10/12/14/16/18/28px observed; 12px is the default gap between form fields and tank cards, 16px between cards, 28px the desktop gutter.
- **Grids:** forms are `repeat(auto-fit, minmax(180px, 1fr))`; tanks `minmax(190px, 1fr)` on desktop and two columns on phone; key-figure wells `minmax(140px, 1fr)`.
- **Driver and job link:** one column, max 560px, full-width 52px buttons, an indigo header band.
- **Sign-in:** two columns on desktop (white form, indigo sign panel with keyline and a sample route strip); on phone the indigo panel stacks on top without keyline or route.
- **RTL:** `dir` follows the language (Arabic and Urdu RTL, English LTR). Layout uses logical properties (`inset-inline`, `margin-inline-start`, `text-align: start`); where a physical asymmetric padding is used (sign bands, phone top bar), an explicit `html[dir="rtl"]` mirror follows it.

## Elevation & Depth

Flat plates with one soft lift. Depth is mostly tonal: indigo against white, a well tint for headers, and the white keyline that makes a plate read as a sign.

**Shadow Vocabulary:**

- **Lift** (`0 1px 2px rgb(29 24 56 / 0.06), 0 4px 14px -6px rgb(29 24 56 / 0.12)`): every card, tank card inside a section, and stacked row plate on phone.
- **Keyline** (`inset 0 0 0 2px #2e2156, inset 0 0 0 3.5px rgb(255 255 255 / 0.95)`): teal plates, the active nav tab, the current route stop. Sign bands and the KPI sign use a wider version (3px indigo, 4.5px white at 0.9); the desktop sign-in panel uses 14px/16px.
- **Overlay** (`0 18px 40px -12px rgb(29 24 56 / 0.35)`): bell and outbox popovers; 0.5 alpha for the phone account sheet.
- **Bar** (`0 -6px 18px -8px rgb(29 24 56 / 0.4)`): the phone bottom tab bar. The phone sticky action bar uses `0 10px 30px -10px rgb(29 24 56 / 0.35)`.

### Named Rules

**The Keyline Rule.** A sign plate is indigo or teal with a white inset keyline, drawn with inset box-shadows so it stays inside the plate's radius. The keyline marks sign-grade elements only: section bands, the KPI sign, pump plates, the active tab, the current stop. Plain cards and pills do not get it.

**The One Lift Rule.** Resting surfaces share the single lift shadow. Heavier shadows belong only to things that float over content (popovers, the account sheet, the bottom bar, the sticky actions).

## Shapes

- 6px: pump plates, status pills, the current-stop marker.
- 8px: buttons, inputs, nav items, tabs, notes, key-figure wells.
- 10px: section sign bands.
- 12px: cards and tank cards on desktop, the KPI sign, the account plate, stacked rows; 14px for cards and the sticky action bar on phone.
- Full circles only for the avatar, route stops that are not current, and the tank gauge.
- Borders are full and thin: 1px on plates and table rules, 1.5px on controls, a 2px indigo rule above table totals, 1.5px dashed on the empty meter-photo button.

## Components

### Buttons

Square-shouldered sign buttons, 44px minimum, 600 weight.

- **Primary** (indigo, white text, 8px radius, 10px 18px): default action; hovers to Indigo Edge; presses down 1px.
- **Go** (`.btn.acc`, teal with indigo text): the forward action on a step; hovers to Go Teal Bright.
- **Ghost** (`.btn.gh`, white with 1.5px Rule Strong inset ring, indigo text): secondary; hovers to Well.
- **Danger** (white, red text, 1.5px pale red ring): destructive; hovers to Stop Red Wash. **OK** and **Bad** fill with Teal Ink and Stop Red.
- **Sizes:** `sm` 38px / 13.5px; `big` 52px / 16px; phone sticky actions 50px; driver screens full-width 52px.
- **Disabled:** #e4e2ec ground, #8e8aa6 text, no shadow, not-allowed cursor.

### Inputs

White, 1.5px Rule Strong border, 8px radius, 44px (48px and 16px text on phone; 52px and 19px on stacked rows). Hover darkens the border to Ink Muted; focus turns it Teal Ink with a 3px teal halo at 0.35. Numeric inputs use Lexend Deca tabular. Readonly inputs sit on Well in muted text. The **stepper** pairs 44px (56px on stacked rows) minus/plus buttons around a centred figure. The **meter photo** button is a dashed 44px chip that turns solid Teal Ink on Teal Wash once a photo is attached.

### Navigation

- **Desktop rail:** indigo, nav items 46px with icon and label in On-Indigo Muted; hover on Raised Indigo; active item is a teal plate with the keyline and indigo text.
- **Phone bottom tab bar:** fixed indigo bar, equal tabs 54px tall with a 22px icon over an 11.5px label; active tab is the same teal keyline plate.
- **Icon buttons:** 44px squares, 8px radius; on the phone's indigo bar they turn transparent with Indigo Edge borders. The red badge sits at the inline-end corner.
- **Tabs:** 40px outlined chips; the active tab fills indigo.

### Cards and sign-band sections

White plate, 1px Rule, 12px radius, 18px padding, lift. Headings are indigo at 16.5px. A `.sect` card drops its own plate and turns its heading into an indigo **sign band** (10px radius, 44px tall, keyline) with its contents as plates beneath. `.sect-m` does the same only below 700px, so a desktop card becomes a sign band over stacked row plates on the phone.

### Pump plate

The canopy's pump-number box: inline teal plate, 30px tall, 40px minimum width, 6px radius, indigo Lexend Deca 600 figure, keyline, always LTR. Used for nozzle, pump and tank IDs.

### Status pill and notes

Pills are 6px-radius tags at 12.5px 600 on a wash with matching ink: info (indigo), warn (amber), ok (teal ink), bad (red). Request statuses map new/taken/approved to info, assigned through delivered to warn, completed to ok, variance/rejected/not-delivered to bad. Notes are 8px-radius banners at 14px: default amber, `i` info, `e` error (role alert), `s` success.

### Route strip (signature)

Each request's lifecycle drawn as a road of six stops: new, approved, assigned, in transit, delivered, completed. The road between stops is a 6px rounded bar; travelled road is indigo with a dashed white centre line. Past stops are solid indigo discs; future stops are white discs with a Rule Strong ring; the current stop is a 30 by 22px teal sign marker with the keyline. A variance ends on a red marker. Labels come from `data-label` via CSS so the strip does not repeat the pill to screen readers; on phones only the current stop's label shows. Rejected, cancelled and not-delivered requests show no road. On the sign-in panel the strip inverts: teal road on indigo.

### Tank gauge (signature)

The brand gauge as a tank level: a 270-degree ring (11px stroke, round caps) on a #e6e3ef track, teal fill that animates its sweep over 400ms on an ease-out-expo curve, an indigo needle and hub. Below 25% the fill turns amber, below 10% red, and the tank card's border goes amber; the percentage and litres beneath always state the level in words. Tank cards are 12px plates with a Well-to-white top gradient, a pump plate and status pill in the head; 132px dial on desktop, 112px on phone.

### KPI sign

The dashboard's headline figures sit on one indigo sign with the wide keyline: teal 26px tabular figures followed by white 14px labels.

### Stacked table rows

Below 700px a `t stack` table becomes one white plate per row (12px radius, 12px padding, two-column grid, lift inside `.sect-m`). Each cell prints its `data-label` caption above the value; the `lead` cell carries the pump plate at 16px; completed rows get a teal-wash header gradient and teal border. Inputs inside grow to 52px.

### Gauge mark and wordmark

Drawn in SVG: an open teal ring with a needle in `currentColor`, so it reads white on indigo and indigo on white. The wordmark stacks OKTEN over اوكتين beside the mark. Icons are one hand-drawn stroke set on a 24px grid, 1.8 stroke, round caps, in `currentColor`.

## Do's and Don'ts

### Do:

- **Do** use Sign Indigo (#2e2156) for structure (shell, sign bands, KPI sign, primary button) and Go Teal (#45c2b1) only for current, forward and numbered things.
- **Do** put indigo text on teal and white text on indigo; use Teal Ink (#0d7466) when teal must sit on white as text or border.
- **Do** draw sign plates with the inset keyline (`inset 0 0 0 2px #2e2156, inset 0 0 0 3.5px rgb(255 255 255 / 0.95)`), not with a border.
- **Do** wrap every figure in `.num` (Lexend Deca, tabular, LTR isolate) and format with Latin digits in Arabic and Urdu.
- **Do** give every stacked-table cell a `data-label`, and every coloured state a word.
- **Do** keep touch targets at 44px or more, 48 to 52px for phone inputs and primary actions.
- **Do** write layout with logical properties, and mirror any physical asymmetric padding under `html[dir="rtl"]`.
- **Do** set Arabic headings in Noto Kufi Arabic and keep Urdu headings in Noto Sans Arabic.

### Don't:

- **Don't** build a grey admin dashboard with a single orange accent; the palette is indigo and teal on cool white.
- **Don't** use amber or red for decoration or emphasis; they mean low stock, in-progress, variance or refusal.
- **Don't** put white text on teal, or teal text on white at Go Teal (#45c2b1).
- **Don't** add a keyline to plain cards, pills or inputs; it marks sign-grade plates only.
- **Don't** stack heavier shadows on resting plates; the lift is the only resting shadow.
- **Don't** use Eastern Arabic digits or let a figure inherit RTL direction.
- **Don't** use an icon package or emoji icons; extend the 24px, 1.8-stroke set in `brand.tsx`.
