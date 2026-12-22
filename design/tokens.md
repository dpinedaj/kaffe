# Kaffe design tokens

> **Note (v3):** this table lists the **dark** theme only. The mocks (`design/screens/v3/`) show the **light** theme.
> `src/index.css` holds both and is the source of truth.

Mirror of `src/index.css` (values taken from the live app). The house baseline starts from
`docs/design/tokens.css`; with no approved brand yet, Kaffe's tokens equal the live app's
`index.css`. When the brand card lands, only the accent color, the display face and the
signature element change inside the baseline. The Fullstack takes values from this file
instead of choosing their own.

## Colors

| token | value | role | contrast notes |
|-------|-------|------|----------------|
| `--ink` | `#060a09` | canvas / body background | |
| `--card` | `#111816` | soft card surface | fg 15.98:1, muted 6.90:1 |
| `--card2` | `#19221f` | welcome panel surface | fg 14.45:1, muted 6.24:1 |
| `--rail` | `#0c1311` | side rail background | fg 16.68:1, rail-icon 6.92:1 |
| `--line` | `#24302c` | hairlines / dividers | fg 12.15:1 |
| `--fg` | `#ecf3ef` | body text | on ink 17.66:1 |
| `--muted` | `#93a49e` | secondary text | on ink 7.62:1 |
| `--label` | `#b4c2bd` | tertiary text | on ink 10.80:1 |
| `--rail-icon` | `#7fa597` | rail icons | on rail 6.92:1 |
| `--accent` | `#6fe0b8` | single accent (green-teal) | on card 11.17:1 |
| `--accent-soft` | `#173a2f` | accent surface | |
| `--on-accent` | `#062a20` | text on accent | on accent 9.58:1 |
| `--hero` | `#103a30` | hero surface | fg 11.16:1 |
| `--hero-muted` | `#b5d3c8` | muted text on hero | on hero 7.85:1 |
| `--warm` | `#f7a35c` | status/warning surface only | text on warm uses `--on-warm` |
| `--on-warm` | `#2b1400` | text on warm | on warm 8.60:1 |

Accent rule: one accent color only; `--warm` is for status badges, never a second brand color.
Every text/background pair above is ≥ 4.5:1 (WCAG 2.2 AA; ≥ 3:1 for large text). Pairs used
only decoratively (e.g. `--accent` on `--ink`) are not text pairs.

## Type

- Font stack (`--f`): `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Ubuntu,
  "Helvetica Neue", sans-serif` — system fonts, no web font; identical metrics in every render
  context so the prototype frame compares 1:1 across screens.
- Body: 16px / 1.5. Sizes in use: 28 / 20 / 18 / 17 / 16 / 15 / 14 / 13 / 12 px.
- Headline numbers: 32–44px per the baseline (the live app mocks peak at 28px; keep as-is until
  the brand sets a display face).
- One strong type decision: the system stack everywhere; no second face.

## Spacing

Gap steps: 6, 8, 10, 12, 16, 20, 28px. Padding range: 2–30px depending on component.

## Radii

Pills `999px`, rail `28px`, cards `12–20px`, hairline elements `14px`.

## Shadows

Single hairline: `0 0 0 1px rgba(255,255,255,0.06)`. No colored glows, no drop shadows.

## Contrast pairs (text → background, WCAG 2.2 AA = ≥4.5:1, large text ≥3:1)

| pair | ratio | verdict |
|------|-------|---------|
| `--fg` on `--ink` | 17.66:1 | AA |
| `--fg` on `--card` | 15.98:1 | AA |
| `--fg` on `--card2` | 14.45:1 | AA |
| `--fg` on `--rail` | 16.68:1 | AA |
| `--fg` on `--hero` | 11.16:1 | AA |
| `--fg` on `--line` | 12.15:1 | AA |
| `--muted` on `--ink` | 7.62:1 | AA |
| `--muted` on `--card` | 6.90:1 | AA |
| `--muted` on `--card2` | 6.24:1 | AA |
| `--label` on `--ink` | 10.80:1 | AA |
| `--label` on `--card` | 9.77:1 | AA |
| `--label` on `--card2` | 8.83:1 | AA |
| `--label` on `--hero` | 6.82:1 | AA |
| `--rail-icon` on `--rail` | 6.92:1 | AA |
| `--rail-icon` on `--ink` | 7.33:1 | AA |
| `--on-accent` on `--accent` | 9.58:1 | AA |
| `--on-warm` on `--warm` | 8.60:1 | AA |
| `--hero-muted` on `--hero` | 7.85:1 | AA |
| `--hero-muted` on `--ink` | 12.43:1 | AA |
