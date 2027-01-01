# Kaffe mocks (v7): set your grinder's real number

**Where to look first:** `design/prototype/brew.html#grind-no-grinder` (computer: the Grind card; tablet and phone: the
sheet). Tap **None** to get a grinder, then **+** twice, **Use 22**, **Restore 24**.
Pictures: `design/screens/v7/brew--<state>--<desktop|tablet|phone>.png`.

## What changed
Only the grinder parts. “My grinder offset − 0 +” becomes **Your setting**: the number on your grinder, with − and +,
or typed. The big number in the card, tile and steps is the one to turn to. The same control is in Kitchen setup.
Every other screen is carried forward from v6. The pages are copies of the app with the control added; example
numbers come from the public grinder catalogue.

## States
| Hash | What it shows | Also as |
|---|---|---|
| `grind-no-grinder` | No grinder: a line says to choose one | `dark-`, `es-` |
| `grind-kaffe-tile`, `grind-step-tile` | Where “Done” lands with 22 or 23 | |
| `grind-yours-tile` | Sheet closed, corrected: the Grind tile says 24, “Yours · Kaffe 22” (tablet, phone) | `es-` |
| `grind-learned-tile` | Sheet closed, with a lesson: the tile says 23, “Last cup sour · yours 24” | |
| `grind-kaffe` | Click mill, no correction: 22 | |
| `grind-step` | One press coarser: 23, Kaffe's number and “Use 22” | |
| `grind-yours` | Corrected: 24 | `dark-`, `es-`, `es-dark-` |
| `grind-past` | 27, past the usual range 15–25 | `es-` |
| `grind-minimum` | Burr-safe stop at 6, − off (another click mill) | `dark-`, `es-` |
| `grind-learned` | Yours 24, turn to 23 after a sour cup | `dark-`, `es-` |
| `grind-undone` | Back to Kaffe's 22, “Restore 24” | `dark-`, `es-` |
| `grind-dial` | Dial mill: 24.5, Kaffe 22.5 | |
| `grind-rotation` | Rotation mill: 2.7.1, Kaffe 2.5.2 | |
| `grind-help` | The (i) text | `es-` |
| `kitchen-kaffe`, `-step`, `-yours`, `-undone`, `-no-grinder`, `-minimum`, `-rotation` | Kitchen setup | `kitchen-yours`: `dark-`, `es-` |

The two `es-` versions of Kitchen setup and night are `es-kitchen-yours` and `dark-kitchen-yours`.

## Exact texts
Numbers are examples. `{n}` is a number in the grinder's own units.

| Where | English | Español |
|---|---|---|
| Control label | Your setting | Tu ajuste |
| Field name (screen reader), click mill | Your grinder setting, in clicks | Tu ajuste del molino, en clics |
| Field name, other mills | Your grinder setting | Tu ajuste del molino |
| − name, click mill / other | One click finer, to {n} / One step finer, to {n} | Un clic más fino, a {n} / Un paso más fino, a {n} |
| + name, click mill / other | One click coarser, to {n} / One step coarser, to {n} | Un clic más grueso, a {n} / Un paso más grueso, a {n} |
| No correction | Kaffe’s number. If another one works on your grinder, set it here. | El número de Kaffe. Si en tu molino funciona otro, ponlo aquí. |
| Corrected | Kaffe suggests {n}. | Kaffe sugiere {n}. |
| Back button | Use {n} | Usar {n} |
| After going back | Back to Kaffe’s {n}. | De vuelta al {n} de Kaffe. |
| Undo button | Restore {n} | Recuperar {n} |
| Past range pill | Past the usual V60 range, 15–25 | Fuera del rango habitual de V60, 15–25 |
| Safe stop | {n} is the finest safe setting: below it the burrs touch. | {n} es el ajuste seguro más fino: más abajo las muelas se tocan. |
| With a cup's lesson | For this coffee, turn to {n}: the last cup tasted sour. | Para este café, gira a {n}: la última taza salió ácida. |
| No grinder | Choose your grinder to get its number. Then you can set the one that works for you. | Elige tu molino para ver su número. Luego podrás poner el que te funciona. |
| Grind tile, corrected | Yours · Kaffe {n} | Tuyo · Kaffe {n} |
| Grind tile, with a lesson | Last cup sour · yours {n} | Última taza ácida · tuyo {n} |
| Click unit (the app says “clicks” in Spanish today) | clicks | clics |
| (i) text 1 | Turn your grinder to the big number. | Gira tu molino al número grande. |
| (i) text 2 | If another setting makes a better cup, set it here with − and +, or type it. Kaffe keeps the difference for this grinder and uses it for every brewer and coffee. “Use” puts Kaffe’s number back. | Si con otro ajuste la taza sale mejor, ponlo aquí con − y +, o escríbelo. Kaffe guarda la diferencia para este molino y la usa con todas las cafeteras y cafés. «Usar» vuelve al número de Kaffe. |

The bitter case of the lesson line follows the same shape (“…the last cup tasted bitter.” / “…salió amarga.”).

## Limits of this prototype
- Typing in the field and presses other than the path above do nothing here (“Not in this prototype”).
- The desktop card is short: the Grinder row moves under the control and needs a small scroll.
- Dose, recipe, saved coffee, reload and old backups change no screen; they are build and QA checks.

## Tells
`factory-tells` flags tells in the copied app itself (Inter, gradient text, the pulsing dot, ✨ on the roast pages).
They are how Kaffe looks today, so they stay; this round fixes none and the grinder control adds none.

## How these were made
`factory-capture` on the v6 build of the app with a mock-only script that draws the control
(`scratch/`, not shipped). No app code changed and no page was drawn by hand.
