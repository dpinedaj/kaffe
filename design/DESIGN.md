# Kaffe — Design

Status: mocks ready for operator review (iteration v2). The visual design reproduces the live
Kaffe app (tokens, components, English/Spanish copy) inside the house baseline
(`docs/design/BASELINE.md`, `docs/design/tokens.css`). Kaffe has no approved brand yet, so no
new visual language was introduced; when the brand card lands, only the accent color, display
face and signature element change inside the baseline.

## Screen inventory (design/prototype/, screenshots in design/screens/v2/)

| Screen | States | Purpose |
|--------|--------|---------|
| `app-shell` | default | Shared frame reference (top bar + side rail); compared 1:1 against every screen; not shipped as a user screen |
| `welcome` | default, style, roaster | Onboarding: mode choice (brew vs roast), brew preference, roaster choice |
| `brew` | default, timer | Brewing workspace: recipe/ratio, active step timer |
| `roast-plan` | default | Roast workspace Plan tab: profile generation, level, target curve |
| `roast-review` | empty, loaded | Roast workspace Review tab: import dropzone, metrics + track chart |
| `roast-library` | default | Roast workspace Library tab: local profile management |
| `science` | default | In-app science documentation: brewing physics, extraction math, roasting kinetics |

States are declared with `<meta name="mock-states">` and selected via URL hash (`#timer`,
`#empty`, `#loaded`…); no hash means the default state. Links between screens make the core
journey clickable. Every state is captured on desktop, tablet and phone.

## Interaction rules

- The shared frame (`data-app-shell="topbar"` and `data-app-shell="rail"`) is copied unchanged
  into every screen and is present on all device sizes, so each screen compares 1:1 against it.
  Only `aria-current="page"` and texts marked `data-shell-varies` may differ between screens;
  a screen's title lives in its content, never in the frame.
- Keyboard: tab order follows visual order — top bar → rail → page content → page actions.
  Rail sections are buttons; the active section carries `aria-current="page`; Enter/Space activate.
- Focus: a visible focus ring on every interactive element.
- Errors, loading and empty are full-viewport states with a single primary action each; nothing
  fades in on scroll; deliberate overlays (floating button, toast) are marked
  `data-mock-overlay`.
- Phone: single-column page, 44px+ touch targets.
- One accent (#6fe0b8); pill controls; hatched diagonal fill for projected/estimated values;
  soft status pills; numbers used as headlines (32–44px).

## Accessibility

- WCAG 2.2 AA: every text/background pair ≥ 4.5:1 (≥ 3:1 for large text); the pair table and
  ratios are in `design/tokens.md`.
- 44px touch targets; no motion in prototypes; all copy in `src/i18n/en.ts` + `src/i18n/es.ts`.

## Components

top bar, side rail, page canvas, choice card (icon + title + body + arrow), pill button,
icon button (40px square), status pill, hatched fill, skeleton loading state, empty state,
error state.

### Kept tells (named decisions)

The `design_tells` budget allows 2 tells per screen; none exceeded it. The tells kept are
carried over from the live app's data display, not generated-design defaults:

- Middle-dot separators between domain data items (`V60 · Ethiopia Yirgacheffe · 18 g → 300 ml`)
  on `brew`, `roast-library`, `roast-plan`, `roast-review`, `welcome` — the live app's metric
  list convention, reproduced verbatim because the mocks match the live app's copy exactly.
- Coloured left border on science cards (`science`) — the live app's science card style.

## Design → code map (ADR.md §Repo layout)

| Mock | Built in |
|------|----------|
| Frame (top bar + rail) | `src/App.tsx` + `src/shared/components/` |
| welcome onboarding | `src/App.tsx` (mode switch) + `src/shared/components/` |
| brew screens | `src/brew/pages/*`, `src/brew/components/*` |
| roast-plan / roast-review / roast-library | `src/roast/pages/*`, `src/roast/components/*` |
| science | `src/shared/pages/*`, `src/science/content.ts` |
| tokens | `src/index.css` (mirrored in `design/tokens.md`) |

The Fullstack builds to these screens and takes all color/type/spacing values from
`design/tokens.md` (and ultimately `src/index.css`), never choosing their own.
