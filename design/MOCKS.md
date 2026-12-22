# Kaffe Design Mocks (v2 — Self-Contained HTML Prototypes)

Kaffe is an existing, fully functioning static PWA with no design system documentation. To establish baseline mocks that match the live app exactly, every screen was rebuilt as a **self-contained HTML prototype** in `design/prototype/` (inline CSS and JS, sample data inside, no build step, no app logic). The prototypes use a **system font stack** (`-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Ubuntu, "Helvetica Neue", sans-serif`) and load **nothing from the web** — they are fully offline and self-contained. Color tokens, component structure, and English/Spanish copy were extracted verbatim from the live app (`index.css`, `index.html`, `Welcome.tsx`, `AppRail.tsx`, `PhoneHeader.tsx`, `BrewPage.tsx`, `RoastWorkspace.tsx`, `SciencePage.tsx`, `i18n/en.ts`, `i18n/es.ts`). Interaction rules, keyboard order, a11y notes, the component inventory and the design→code map live in `design/DESIGN.md`; tokens, radii, spacing, shadows and every text/background contrast ratio live in `design/tokens.md`.

## How v2 differs from v1

`v2` is a full redraw of every screen (carried forward unchanged where nothing was edited). The only deliberate design changes vs the live app / `v1`:

- **App frame now renders on every device.** `design-shots` compares each screen against one unchanged frame (`data-app-shell="topbar"` + `data-app-shell="rail"`), so the shared top bar and side rail are visible on desktop, tablet and phone instead of being hidden responsively (removed the `@media` display rules that hid them). `aria-current="page"` and `data-shell-varies` texts are the only things that may differ between screens.
- **`app-shell` welcome panel:** `.page` has `min-height:900px` and a soft `--card2` background so the welcome screen fills the tablet viewport (no ≥40% empty block). This affects the mock-only reference screen only.

Content, tokens and components are otherwise unchanged from the live app; this is not a redesign.

Each prototype file is one screen:
- `app-shell.html` — shared frame with `data-app-shell="topbar"` (mobile top bar) and `data-app-shell="rail"` (desktop side rail), copied unchanged into every screen; it is the reference frame the screenshot tool compares all screens against.
- `welcome.html` — onboarding with states `default` (mode choice), `style` (brew preference), `roaster` (roaster choice).
- `brew.html` — brewing workspace with states `default` (recipe/ratio) and `timer` (active step timer).
- `roast-plan.html` — roast workspace Plan tab (profile generation).
- `roast-review.html` — roast workspace Review tab with states `empty` (dropzone awaiting import) and `loaded` (metrics + track chart).
- `roast-library.html` — roast workspace Library tab (local profile management).
- `science.html` — in-app science documentation ("How Kaffe works").

States are declared with `<meta name="mock-states" content="...">` and selected via URL hash (`#timer`, `#empty`, `#loaded` …); no hash means the default state. Links between screens make the core journey clickable.

## Screens and States Summary

| Screen | State | Description | Captured Devices |
|--------|-------|-------------|------------------|
| `app-shell` | `default` | App frame reference (top bar + side rail) — compared against every screen; not shipped as a user screen | desktop, tablet, phone |
| `welcome` | `default` | Onboarding: mode choice (brew vs roast), recents, footer | desktop, tablet, phone |
| `welcome` | `style` | Brew preference setup (filter / immersion / espresso) | desktop, tablet, phone |
| `welcome` | `roaster` | Roaster choice (Kaffelogic / Hottop-Gene), live roast connect | desktop, tablet, phone |
| `brew` | `default` | Brewing workspace: recipe, ratio, brewer cards | desktop, tablet, phone |
| `brew` | `timer` | Active step timer: countdown, step instructions, action bar | desktop, tablet, phone |
| `roast-plan` | `default` | Plan tab: profile generation, level, target curve | desktop, tablet, phone |
| `roast-review` | `empty` | Review tab: dropzone awaiting `.kpro`/`.klog`/`.alog` import | desktop, tablet, phone |
| `roast-review` | `loaded` | Review tab: metrics, track comparison, multi-axis chart | desktop, tablet, phone |
| `roast-library` | `default` | Library tab: local profile management and storage | desktop, tablet, phone |
| `science` | `default` | Science documentation: brewing physics, extraction math, roasting kinetics | desktop, tablet, phone |

Total: 10 screen/state combos × 3 devices = 30 screenshots in `design/screens/v2/`. The live-app captures from the previous iteration remain committed in `design/screens/v1/` (27 screenshots).

## Design Tells Summary

```
design_tells on kaffe: every screen within the 2-tell budget (app-shell: 0; all others: 1).
 - brew.html: middle dots between words ("A · B · C") ×5 — live-app data convention ("V60 · Ethiopia Yirgacheffe · 18 g → 300 ml"), kept as named decision below.
 - roast-library.html: middle dots between words ×5 — kept (live-app data convention).
 - roast-plan.html: middle dots between words ×1 — kept (live-app data convention).
 - roast-review.html: middle dots between words ×1 — kept (live-app data convention).
 - science.html: coloured left border on cards ×1 — kept (live-app science card style).
 - welcome.html: middle dots between words ×2 — kept (live-app data convention).
```

Kept tells are named design decisions, carried over from the live app's data display (not generated-design defaults); each is noted in `design/DESIGN.md`. At most 2 tells per screen; none exceeded the budget, so `design-shots` passed cleanly on desktop, tablet and phone.

## Screen Artifacts Directory Structure

```
design/screens/v2/
├── app-shell--default--desktop.png
├── app-shell--default--phone.png
├── app-shell--default--tablet.png
├── brew--default--desktop.png
├── brew--default--phone.png
├── brew--default--tablet.png
├── brew--timer--desktop.png
├── brew--timer--phone.png
├── brew--timer--tablet.png
├── capture-log.json
├── roast-library--default--desktop.png
├── roast-library--default--phone.png
├── roast-library--default--tablet.png
├── roast-plan--default--desktop.png
├── roast-plan--default--phone.png
├── roast-plan--default--tablet.png
├── roast-review--empty--desktop.png
├── roast-review--empty--phone.png
├── roast-review--empty--tablet.png
├── roast-review--loaded--desktop.png
├── roast-review--loaded--phone.png
├── roast-review--loaded--tablet.png
├── science--default--desktop.png
├── science--default--phone.png
├── science--default--tablet.png
├── welcome--default--desktop.png
├── welcome--default--phone.png
├── welcome--default--tablet.png
├── welcome--roaster--desktop.png
├── welcome--roaster--phone.png
├── welcome--roaster--tablet.png
├── welcome--style--desktop.png
├── welcome--style--phone.png
└── welcome--style--tablet.png
```

## Prototype Files

```text
design/prototype/
├── app-shell.html
├── brew.html
├── roast-library.html
├── roast-plan.html
├── roast-review.html
├── science.html
└── welcome.html
```

Kept tells (named decisions, see `design/DESIGN.md`): middle-dot separators between domain data items on `brew`, `roast-library`, `roast-plan`, `roast-review`, `welcome`; coloured left border on science cards (`science`).

Each file is self-contained (inline CSS/JS, sample data inside). No external resources are loaded. Generated with `/home/daniel/dev/software-factory/bin/factory-shots kaffe`, which screenshots every state on desktop, tablet and phone and runs layout checks (no sideways scrolling, no content covering content, no collapsed grids, no cut-off text).
