# Roasters

Kaffe designs roast profiles for a specific machine. Each roaster needs its own file format and its own calibration, so machines are added one at a time. Kaffe does **not** translate profiles between roasters: machines differ in heat transfer, probe placement, load and control, so a translation would need logs from both.

## Supported today

| Roaster | Heat | Load | Profile | Log |
|---|---|---|---|---|
| [Kaffelogic Nano 7](https://www.kaffelogic.com/) | Fluid bed | 50–120 g | `.kpro` | `.klog` |

What the Roast section does with it:

- **Generate**: origin, variety (~110 cultivars and species grouped into roast families), process, altitude or measured density, moisture, brew method, roast style, **Rest / RTD** cup timing, up to two flavor goals and recommended boost zones. You get a live Bézier preview you can edit (add, delete, smooth, reset), then download the `.kpro`.
- **Review mode**: compares profiles, and a `.klog`'s design curve against the actual roast, with RoR and a ±3 °C band, a zone/scalar diff and the phases. A logged first crack can be sent back to Generate.
- **Library**: save, rename, favorite, roast date and notes (Brew counts rest days from the date), last tasted cup, roast colour readings (Agtron ground / whole bean), cupping forms, a green-coffee inventory (one tap to Generate; roasting from a lot subtracts the batch weight after you confirm it), export and import as JSON. Data stays on the device. See [CUPPING.md](CUPPING.md).

### File formats (Kaffelogic)

- `.kpro` is plain `key:value` ASCII with LF line endings and no checksum. Curves are cubic Bézier groups of three pairs. Parser and writer: `src/shared/lib/kpro.ts`.
- A `.klog` already contains the design curve in its `=profile` column. Review mode uses that when a log is loaded, and only analyses samples up to `roast_end`. Parser: `src/roast/lib/klog.ts`.

### Artisan logs in Review mode

Review mode also reads Artisan `.alog` files, so drum-roaster users get RoR, crash / flick detection, phases and DTR without a Kaffelogic. An `.alog` is a Python-literal dict; Kaffe parses it with its own tokenizer (nothing is evaluated). Mapped: `timex` (time from CHARGE), `temp2` (BT) as the bean probe, `temp1` (ET), `timeindex` (CHARGE, DRY END, FC start, DROP; FC end and SC are kept as events), `computed` (DROP time, DEV ratio) when the indices are missing, `roastisodate` / `roastdate`, `title`, `weight`, and `mode` (Fahrenheit is converted). RoR is the BT slope over a 20 s window. An `.alog` has no design curve, so the "design RoR" the crash / flick detectors compare against is a slower baseline (45 s half window, a Kaffe heuristic) and surge is not reported. Heater power is not read, so there is no heat-dose figure from an `.alog`. Parser: `src/roast/lib/alog.ts`.

Community profiles and logs for this roaster: [community/kaffelogic-nano7](../community/README.md).

The science behind the generated curves (phase slopes, first crack, development, boosts, fan) is in [ROAST-MODEL.md](ROAST-MODEL.md).

## Adding a roaster

Contributions are welcome, especially with real roast logs from the machine. Roughly:

1. Add an entry to `ROASTERS` in `src/shared/lib/roasters.ts` (brand, model, profile and log extensions, capacity, heat type) and extend `RoasterId`.
2. Write a parser/writer for its profile and log formats next to `kpro.ts` / `klog.ts`, with unit tests built from real files.
3. Calibrate the roast model for the machine and document every coefficient in [ROAST-MODEL.md](ROAST-MODEL.md) with its source, or label it as a Kaffe heuristic.
4. Add the user-facing strings in English and Spanish (`src/i18n/en.ts`, `src/i18n/es.ts`). The roaster picker (`src/shared/components/RoasterSelect.tsx`) and the welcome screen read from `ROASTERS`.

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the checks a pull request must pass.
