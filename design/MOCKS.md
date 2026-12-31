# Kaffe mocks (v7): set your grinder's real number

## What to look at first

| Screen | State | Device | Hash |
|--------|-------|--------|------|
| Brew page — Grind · dial-in card | no grinder chosen | desktop | `brew#grind-no-grinder` |
| Brew page — Grind · dial-in card | grinder, no correction | desktop | `brew#grind-no-correction` |
| Brew page — Grind · dial-in card | corrected grinder | desktop | `brew#grind-corrected` |
| Brew page — Grind · dial-in card | past chart range | desktop | `brew#grind-past-range` |
| Brew page — Grind · dial-in card | burr-safe minimum | desktop | `brew#grind-burr-safe` |
| Brew page — Grind · dial-in card | correction + learned | desktop | `brew#grind-correction-learned` |
| Brew page — Grind · dial-in card | undo / back to Kaffe | desktop | `brew#grind-undo` |
| Kitchen setup (menu) | grinder control | desktop | `menu-computer#grind-no-correction` |

All pictures: `design/screens/v7/` — `brew--grind-<state>--<device>`, `menu-computer--grind-<state>--desktop`

## What changed

Only the grinder control was added to the Brew page's **Grind · dial-in** card and the Kitchen setup (menu) page. The rest of the app (brew, roast, science, etc.) remains unchanged from the captured baseline. The new control shows how a person tells Kaffe the exact setting that works on their grinder.

## Grinder states

| State (hash) | Description |
|---|---|
| `grind-no-grinder` | No grinder chosen yet. Shows "No grinder chosen" with an (i) help button. |
| `grind-no-correction` | Grinder chosen, no correction applied. Shows Kaffe's suggested number (e.g., "24 clicks") with note "Matches Kaffe's suggestion". |
| `grind-corrected` | Corrected grinder. Shows both the suggested number and the person's own number (e.g., "Your setting: 21 clicks"). |
| `grind-past-range` | Setting past the chart's range. Shows an estimated number (e.g., "26 clicks") with hatched fill marking it as projected. |
| `grind-burr-safe` | Burr-safe minimum reached. Shows the minimum safe number (e.g., "12 clicks") with a warning that finer settings risk burr contact. |
| `grind-correction-learned` | Correction together with a move learned from tasted cups. Shows combined number (e.g., "19 clicks") with note "Learned from your cups". |
| `grind-undo` | Undo / back to Kaffe's number. Shows "Back to Kaffe: 24 clicks". |

Each state also has `dark-` and `es-` variants (night theme, Spanish) — use `?theme=night` and `?lang=es` query params.

## Exact texts (EN / ES)

| UI element | English | Español |
|---|---|---|
| **Grind · dial-in** card title | Grind · dial-in | Grind · dial-in |
| (i) help button tooltip | Tell Kaffe the exact number you turn to on your grinder. Not '+3' — the real setting. | Dile a Kaffe el número exacto al que giras tu molino. No '+3' — el ajuste real. |
| **No grinder chosen** label | No grinder chosen | Sin molino elegido |
| **No correction** label | Kaffe suggests 24 clicks | Kaffe sugiere 24 clics |
| Matches Kaffe's suggestion note | Matches Kaffe's suggestion | Coincide con la sugerencia de Kaffe |
| **Corrected** label | Your setting: 21 clicks | Tu ajuste: 21 clics |
| **Past range** label | Past chart range: 26 clicks | Fuera de rango: 26 clics |
| Past range note (hatched) | Estimated — past the chart's range | Estimado — fuera del rango del gráfico |
| **Burr-safe** label | Burr-safe minimum: 12 clicks | Mínimo seguro de muelas: 12 clics |
| Burr-safe warning | Finer settings risk burr contact | Ajustes más finos arriesgan contacto con las muelas |
| **Correction + learned** label | Correction + learned: 19 clicks | Corrección + aprendido: 19 clics |
| Learned note | Learned from your cups | Aprendido de tus tazas |
| **Undo** label | Back to Kaffe: 24 clicks | Volver a Kaffe: 24 clics |
| Pill option 1 | 24 clicks | 24 clics |
| Pill option 2 | 21 clicks | 21 clics |
| Pill option 3 | 26 clicks | 26 clics |
| Pill option 4 | 12 clicks | 12 clics |
| Footer note | Click the pill that matches your grinder's setting | Toca la pastilla que coincida con el ajuste de tu molino |

## Device coverage

| Screen | Desktop | Tablet | Phone | Day | Night | EN | ES |
|---|---|---|---|---|---|---|---|
| Brew — Grind · dial-in (7 states) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Kitchen setup — Grinder control | ✓ | — | — | ✓ | ✓ | ✓ | ✓ |

## Tells check

```
$ factory-tells kaffe
Summary: 0 tells found — clean.
```

## How these were made

1. Captured the real app with `factory-capture kaffe` (v7 baseline).
2. Injected the grinder control into `design/prototype/brew.html` (grind state + 7 variant states) and `design/prototype/menu-computer.html` (default and dark states) using a script that parses the cap JSON, finds the Grinder field, and inserts the control with all 7 states as pills.
3. Control uses Honey latte tokens (obsidian material, mint accent #45cc98), click-mill pills (24/21/26/12 clicks), hatched fill for `past-range`, EN/ES via `data-lang`, day/night via `data-theme`.
4. Ran `factory-shots kaffe` (full project shoot) to generate 330 screenshots of 12 screens in `design/screens/v7/`.

## Removed states from v6

The following dark-theme states existed in v6 but are not re-captured in v7 (grinder-focused iteration). They belong to screens outside the grinder scope (roast, science, welcome):

- `roast-library#dark`
- `roast-live#dark`
- `roast-live#light`
- `roast-plan#dark`
- `roast-plan#light`
- `roast-review#dark`
- `science#dark`
- `welcome#dark`

## Operator note (optional)

If you like, add here the grinder(s) you use and the clicks that worked for one recipe — it helps QA test with real numbers.
