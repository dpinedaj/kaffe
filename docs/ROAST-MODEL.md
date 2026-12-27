# Roast model

> The in-app **How Kaffe works** page (`src/science/content.ts`) is the reader-facing summary of this doc. When a figure here changes, change it there too (EN and ES).

Kaffe does not pick a 6 / 9 / 11 minute bucket and then stretch a curve to fit. It estimates **dehydration slope**, **Maillard slope**, **first-crack temperature and time**, and **development**, then labels the result Nordic / classic / slow from total time.

This is a **reduced-form** model for Nano 7 Bézier profiles. It keeps the same *dependencies* as the literature (wetter and denser seed slow the front; faster Maillard reads brighter and thinner; DTR near 20%). It does **not** integrate Hernández’s moisture ODE inside the bean, and the numerical coefficients are calibrated to Kaffelogic fluid-bed behaviour, not to a drum.

Implementation: `src/roast/lib/generate/` (`plan.ts` `durationPlan`, `zones.ts` `suggestedZones`, `adjust.ts` `FLAVOR_DELTA`; `densityFromAltitude` in `src/shared/lib/roastIntent.ts`).

**Roaster.** Everything here is calibrated for **Kaffelogic Nano 7**, the one machine in `src/shared/lib/roasters.ts` (the Roaster picker in the Roast section and the ⋯ menu). A new roaster needs its own coefficients — heat transfer, probe placement, load and control differ — so Kaffe will not translate a Nano profile to another machine.

---

## 1. Phases

| Phase | Probe window (typical) | What changes |
|---|---|---|
| Charge / drying | ~25–50 °C → yellow (~150 °C) | Evaporative cooling. The Nano charges **room-temperature** beans into a ~250 °C chamber (`preheat_nominal_temperature`). The design curve’s first handle is a PID setpoint, not a drum-style charge temp. |
| Maillard | ~150 °C → first crack | Reducing sugars + amino acids → melanoidins, aroma, perceived sweetness/body. |
| First crack | ~196–205 °C internal; ~203–210 °C on a naked KL probe | Steam ruptures the cell wall. Moisture dump is endothermic; then the bean can go exothermic. |
| Development | crack → drop | Roast degree. DTR is (time after first crack) / (total roast time). |

Yellow at ~150 °C is the usual colour-change / start-of-Maillard marker in roasting practice (Rao). Generated `.kpro` files write that as `expect_colrchange` so the Nano / Studio show a colour-change line next to `expect_fc`. First-crack temperatures follow bean-core measurements in the 196–205 °C band; Kaffelogic’s exposed probe reads several degrees hotter.

---

## 2. Moisture kinetics (why drying slope depends on moisture and density)

Schwartzberg (2002), as used by Hernández et al. (*J. Food Eng.* 78:1141–1148, 2007), gives moisture loss as Arrhenius diffusion:

$$
\frac{dX}{dt} = -4.32\times 10^{9}\,\frac{X^{2}}{d_{p}^{2}}\exp\left(\frac{-9889}{T_{b}+273.15}\right)
$$

$X$ is moisture (kg water / kg dry matter), $d_{p}$ effective diameter, $T_{b}$ bean temperature (°C). Evaporation is strongly endothermic (latent heat ~2790 kJ/kg in Schwartzberg). Wetter, larger, or denser seed therefore **slows the 50 → 150 °C rise**.

Kaffe does not integrate that ODE. It keeps the same signs as a drying slope (°C/min):

$$
k_{\mathrm{bean}} = \left(\frac{680}{\rho}\right)^{0.5}\left(\frac{11}{X}\right)^{0.45}\,k_{\mathrm{size}}\,k_{\mathrm{process}}
$$

- $\rho$: settled bulk density (g/L). Reference 680 g/L.
- $X$: green moisture (%). Reference 11% (typical export).
- $k_{\mathrm{size}}$: 1.08 small, 1.0 medium, 0.82 large (Pacamara / Maragogipe take longer to heat through).
- $k_{\mathrm{process}}$: washed 1.04, natural 0.94, honey 0.92, anaerobic 0.90.

Then (RoR in °C/min):

$$
\mathrm{RoR}_{\mathrm{dry}} = 40\cdot k_{\mathrm{bean}}\cdot k_{\mathrm{dry}} \in [28,85]
$$

$$
\mathrm{RoR}_{\mathrm{mail}} = 12\cdot k_{\mathrm{bean}}^{0.5}\cdot k_{\mathrm{mail}} \in [7,20]
$$

$$
\mathrm{RoR}_{\mathrm{dev}} = 7\cdot k_{\mathrm{dev}} \in [4,14]
$$

$$
t_{\mathrm{dry}} = 60\cdot \frac{150-50}{\mathrm{RoR}_{\mathrm{dry}}}
$$

$$
t_{\mathrm{mail}} = 60\cdot \frac{T_{\mathrm{FC}}-150}{\mathrm{RoR}_{\mathrm{mail}}}
$$

Development time mixes that slope with Rao DTR (section 4).

$k_{\mathrm{dry}}$, $k_{\mathrm{mail}}$, $k_{\mathrm{dev}}$ are dimensionless multipliers from flavor, roast style, brew, and RTD (below). **Steeper dry/Maillard** → more perceived acidity and aroma, less body. **Shallower** → caramel, viscosity, chocolate (Royal Coffee aW / Maillard cupping).

---

## 3. First crack

$$
T_{\mathrm{FC}} = 203.5 + 3.8\cdot\frac{\rho-680}{80} + \mathrm{adj} + \delta_{\mathrm{process}}
\quad \in \bigl[196,\ \min(212,\,T_{\mathrm{drop}}-4)\bigr]
$$

- Density raises crack temperature (stronger cell wall, more energy to rupture). **The 3.8 °C per 80 g/L slope is a Kaffe heuristic** — no published density → crack-temperature relation exists; Kaffelogic only says crack “typically starts around 205 °C” and varies by bean. Log your crack and set Expected first crack (Overlay → *Use in Generate*).
- Moisture **delays the time** to crack (evaporative load), and Kaffe does not move the crack temperature for it. That split is plausible but weakly evidenced either way.
- Washed $-0.5$ °C, natural $+0.3$ °C, applied once (craft: washed often sounds slightly earlier). Cupping adds $+0.5$ °C.
- Variety and flavor `fcTemp` adj stack on top.
- Capped **4 °C below drop** when Kaffe *guesses* crack, so an estimated light roast still has a development band.
- **Measured `expect_fc` is lot knowledge**, not a colour stop. Roast style still sets `recommended_level` on the Nordic **205–218 °C** table (light L1.6 ≈ 209 °C). If this lot pops at 207 °C, Light still drops ~209 °C — a short °C band, not a darker roast. Measured crack is only pulled down if it would sit **at or after** drop (the curve cannot pin crack past the colour stop).
- **The estimate moves with the taste goal** (Kaffe heuristic), through the flavor `fcTemp` adj: on a washed Colombian Light plan, for example, Floral alone puts crack about 2 °C lower than no goal. A study of 18 logged roasts across 4 lots found that the *measured* crack did not follow it: within a lot, crack temperature did not follow the taste term (slope −0.21 ± 0.76 °C; about +1 °C per unit would be expected). Removing the term would lower held-out error from 3.31 °C to 2.08 °C on those roasts, but the gain is weak (−0.4 to +1.7 °C bootstrap; one lot holds 13 of 18 roasts) and disappears if the press comes about 10 s after real onset. The evidence is too weak to change the estimate yet: density, process, variety and flavor adj set crack temperature, and taste goals also shape Maillard and development (§4). Numbers are totals across the study roasts — not a per-roast table.

Manual **Expected first crack** overrides $T_{\mathrm{FC}}$ for timing and `expect_fc` in the `.kpro`.

---

## 4. Development (DTR)

DTR is (time from first crack to **drop**) / (time to drop). On the Nano, **roast_end starts cooling** (`cooldown_*` in the `.kpro`; klog ignores samples after `roast_end`). Studio’s red level marker is drop; the last blue handle is unused profile time, not roast time (KL community). Official Nordic still eases ~1 °C in the last minute (~1 °C/min) as headroom if you raise level — it does not flick. A last-minute RoR near 0 stacks the yellow Bézier handle on the last blue point and Studio warns to move it (or use Smooth Point). Kaffe keeps that tail at ~2 °C over 60 s (~2 °C/min), writes the last triple as `[blue, end-blue, yellow CP]` like Nordic, and measures DTR at drop temperature.

**Colour vs time.** Münchow, Alstrup, Steen & Giacalone (2020, *Beverages* 6:29) found roast **colour** the stronger flavour predictor, but at constant colour **development time** (crack → drop) moved the cup more than time-to-crack. Alstrup, Petersen, Larsen & Münchow (2020, *Beverages* 6:70) held Agtron 76 and varied only post-crack time (90 / 143 / 266 / 390 s, dropping cooler when slower). Short development read fruitier, sweeter, more acid; long development read roastier, nuttier, more bitter. So a generator that claims a DTR must actually spend that time between crack temperature and drop temperature.

**The 20–25% number** is Scott Rao’s craft band for drum roasters at typical load, dropped between the end of first crack and the start of second (*The Coffee Roaster’s Companion*; [2016 note](https://www.scottrao.com/blog/2016/8/25/development-time-ratio)). It is a correlation from exceptional lots, not a kinetic law. Rao’s own exception: high burner-to-batch energy (sample roaster, lightly loaded drum) develops well nearer **15%**. The Nano 7 is a high-power fluid bed at 120 g, so Kaffe sits in **15–27%**, not a forced 20–25%. Chris Hilder / KL community: default profiles are ~**20%** at light levels; on a *fixed* KL curve, raising level always raises DTR — to keep DTR in-band while changing drop °C you have to reshape the post-crack slope (which is what Alstrup et al. did).

**Espresso vs filter.** Rao ([2017](https://www.scottrao.com/blog/roasting-for-espresso-vs-filter)) argues espresso is often a **slightly darker colour** because brew temperature is lower, not a larger DTR at the same colour. Kaffe’s roast-style level is that colour lever. The extra **+2 pp DTR** for espresso is a modest solubility/body overlay (same direction as Alstrup’s longer development at constant colour). It is not a 25–30% internet rule. On this machine, Ribes (2020, LightSide on a Nano 7) compared **10% vs 15%** DTR as espresso; 15% gained body and bitterness. Light filter’s extra **−1.5 pp** matches short development → more acid/fruit at a light drop.

### RoR-first synthesis (roast model v2)

The curve is no longer the Nordic baseline stretched by a piecewise time warp (that put a 46 → 21 °C/min spike at the yellow join). Kaffe designs the **RoR first**: a lumped bean heated by hotter air follows Newton's law, so RoR rises to a peak within ~30–45 s of charge and then falls roughly exponentially to the drop (Rao: declining RoR, no crash, no flick). One monotone cubic (Fritsch–Carlson) through a few knots gives RoR(t); the knot values are solved so its integral lands on the phase pins (yellow 150 °C, first crack, drop) at the planned times. That RoR is integrated to °C, anchors sit on the pins plus 2–4 interior points, and every Bézier handle is the Hermite tangent at its anchor (cp = anchor ± (Δt/3)·(1, RoR/60)). The post-drop tail (~2 °C over 60 s, Studio-safe last span) is unchanged. Implementation: `src/roast/lib/rorSynth.ts`, `buildRoastCurve` in `src/roast/lib/generate/build.ts`. Smoothness guards (Kaffe heuristics): dehydration may not outrun the Maillard average by more than ~26 °C/min (the declining RoR would otherwise change by >1 °C/min per 2 s between peak and yellow); the crack RoR stays ≤ 0.7 × the Maillard average so Maillard still declines; the synthesis falls back to a monotone cubic through the pins when no declining solution exists; Bézier handles are scaled so T never falls and sit ≥ 12 s from their anchors; the tail starts at the drop RoR (no step).

### Light development by RoR, not DTR

A light drop sits only ~4 °C above first crack, so a DTR target (≥15%) plus a 60 s floor forced ~80 s of development at 2–3 °C/min: a stalled, baked 205–209 °C that darkens the bean. For **light**, Kaffe designs development by RoR: average development RoR at least $\max(5,\ 0.55\cdot\mathrm{RoR}_{\mathrm{FC}})$ °C/min, development time $(T_{\mathrm{drop}}-T_{\mathrm{FC}})/\overline{\mathrm{RoR}}$ with a **36 s** minimum (3 × the 12 s Studio handle gap), and DTR is reported (expect ~8–15% on this fluid bed; Rao says high energy-to-batch develops nearer 15%; Ribes 2020 compared 10% vs 15% on a Nano 7). **Medium and dark** keep the DTR blend (target 15–27%) and the 60 s minimum, but the **same RoR floor now caps it**: development is never longer than $(T_{\mathrm{drop}}-T_{\mathrm{FC}})/\max(5,\ \min(0.55\cdot\mathrm{RoR}_{\mathrm{FC}},\ 10))$, and the DTR stretch of the end time applies only while it stays inside that cap. Medium and dark also get a **style minimum development**, **75 s** (medium) and **90 s** (dark), a Kaffe heuristic: a "dark" plan with 60 s of development is not dark. Reference points: Rao's 20–25% DTR on drums is 100–150 s on a ~9 min roast; Kaffelogic's dark factory profiles in the Kaffe log archive developed **95, 140, 170 and 173 s** (mean 5.4–8.9 °C/min), and Kaffe's medium-range logs 66–121 s. Development is `clamp(DTR blend, style minimum, RoR cap)`. If the cap is below the style minimum (drop too close to crack), Kaffe **raises the drop** so that $T_{\mathrm{drop}}-T_{\mathrm{FC}}\ge 5\cdot t_{\min}/60$ °C and `recommended_level` follows (0.1-level steps, never past level 5.9), instead of cutting development. The medium raise stops at **213.8 °C** (about level 3.9, the medium/dark classifier edge); past it the RoR floor still holds and development falls below 75 s, down to 60 s, and below that the shorter development wins (Studio says "development is shortened to keep RoR up"). A locked level behaves the same way. Flavors shift development relative to the flavor-free plan (volatile shorter, heavy longer) inside the floor and the minimum, and a heavy goal that lifts crack keeps the flavor-free plan's drop-to-crack gap. Result over the 64 medium and dark test plans (4 origins, 4 flavor sets, filter and espresso): medium development 60–110 s, DTR 9.6–20.7%, drop 212.4–213.8 °C; dark development 89–145 s, DTR 13.6–24.2%, drop 215.2–217.8 °C; finished-curve development RoR 5.0–6.0 °C/min everywhere except six medium Ethiopian-natural plans held at 60 s (4.0–4.9 °C/min, drop under 5 °C above crack). Where the cap binds the realised DTR is lower than the target and is reported as such, and espresso adds its extra development only where the RoR floor allows it. Evidence: (1) manufacturer reference, Kaffelogic's own medium and dark factory profiles hold **5.4–8.9 °C/min** through development; (2) Kaffe heuristic, Kaffe logs of plans ending in the medium range (n = 5) developed at only **1.6–4.3 °C/min** over 66–121 s of development, because the old DTR stretch designed development at 2–2.3 °C/min, the stalled, baked development Rao warns against (a flat or crashing RoR after crack). The 5 °C/min value and the 0.55 × RoR_FC term are Kaffe heuristics, not a published threshold. The thermal-dose cap stays light-only; medium and dark simply carry less dose now.

### Thermal dose (Kaffe heuristic)

The same drop °C on a longer roast is darker. Kaffe reports an Arrhenius-weighted time above 150 °C,

$$
D=\int_{T>150}\exp\!\Big[-\tfrac{E_a}{R}\Big(\tfrac{1}{T+273.15}-\tfrac{1}{473.15}\Big)\Big]\,dt,\qquad E_a=100\ \mathrm{kJ/mol},
$$

and shows `doseRatio` = D ÷ D_ref, where D_ref is the dose of Kaffelogic's own Nordic baseline roast up to level 2.0 (the dark edge of KL's official 1.5–2.0 lighter band; computed once from `BASELINE_KPRO`, `lightDoseRef()` in `src/roast/lib/curve.ts`). This is a **Kaffe heuristic**: the Arrhenius form is the standard way to model roasting colour/browning kinetics (Hernández et al. 2008), but no verified coffee-colour $E_a$ is published, so only the **ratio** between two curves is used; it is robust for $E_a$ = 60–140 kJ/mol. Dose is not colour: Baggenstoss et al. (2008) reached the same colour with high-temperature-short-time and low-temperature-long-time roasts and got different chemistry, so a matched dose is a guard-rail, not a guarantee.

**Light dose cap.** The old generated light Colombian washed lot carried ~2× the Nordic Light dose (near our medium). If a light curve exceeds **1.15 × D_ref**, in order: (i) steepen the Maillard slope in +12.5% steps, up to **+50%** (the first brief said +25%, but Colombian lots only reach the cap near +50%; still inside the 7–20 °C/min clamp), (ii) shorten development to its 36 s minimum (the 5 °C/min RoR floor is kept), (iii) lower the drop by 0.1 level at a time, never below first crack + 3 °C (`recommended_level` follows), and only then (iv) keep steepening Maillard to +100% (still ≤ 20 °C/min). The 20 °C/min ceiling is a Kaffe heuristic from Nano 7 log tracking (120 g): the heater lags the design by more than ~3 °C above ~16–20 °C/min and at 26.5 °C/min it lagged 4–7 °C at ~90 % heater power, then the PID surged before crack. A measured crack close to the drop raises the (auto) level until drop ≥ FC + 3 °C. If the cap still fails, `doseCapMet` is false and Studio says so. Medium and dark are not capped. **Flavors:** a flavored Light plan is built from the flavor-free baseline's steepening factor, so volatile goals (floral, fruity, bright, juicy) come out shorter and lighter than none and heavy goals (body, deep sweet) longer, up to **1.25×** with `doseCapMet` false ("Body/deep-sweet goals push a Light roast toward medium colour"), as §8 describes.

### Roast style vs Kaffelogic level

The Nano displays **level 0.1–5.9**. That number is a stop on the profile’s `roast_levels` table (seven temperatures, index 0…6 — Classic L3 = 227 °C). It is **not** a universal colour and it is **not** DTR.

| | Official KL (JP manual) | Official cores on this machine | Kaffe style |
|---|---|---|---|
| Lighter | **1.5–2.0** | Washed/Natural v1.1 **1.4**; Classic **1.2**; Cupping **1.4** | Light **1.6** (~209 °C on the Nordic table) |
| Medium | **2.5–3.5** | Rest 1500–2000 m **2.0**; some altitude Rest **3.0–3.2** | Medium **3.2** (~212 °C) |
| Darker | **4.0+** | Super dark **5.6** | Dark **4.6** (~215 °C) |

On a **fixed** curve, raising level always raises DTR (Hilder, *Development Time Analysis*). Kaffe does not do that: style sets the **drop °C**, and the Bézier is reshaped so DTR stays in the 15–27% band (same move Alstrup et al. made — hold colour, change post-crack time). Light used to write **2.2**, which is already the official “medium” side of the lighter band and hotter than every current official light/filter core. Colour (Münchow) still dominates the cup; a “light” DTR at L2.2 can grind medium if first crack is ~207 °C and you still run to 210–213 °C.

Kaffe target (craft overlay on that evidence, clamped 15–27%):

$$
\mathrm{DTR} \approx 0.20 + 0.035\,\mathbf{1}_{\mathrm{dark}} - 0.015\,\mathbf{1}_{\mathrm{light}} + 0.02\,\mathbf{1}_{\mathrm{espresso}} - 0.015\,\mathbf{1}_{\mathrm{light+filter}} + 0.025\,w_{\mathrm{heavy}} - 0.03\,w_{\mathrm{volatile}}
$$

For **medium and dark**, development time is 40% slope-based and 60% this DTR, then $t_{\mathrm{end}} \ge t_{\mathrm{FC}}/(1-\mathrm{DTR})$ only while development stays inside the 5 °C/min RoR cap (§4; minimum 75 s medium, 90 s dark, 60 s absolute); for light the DTR terms above are only the old expectation, since light development is set by RoR. Yellow, first crack, and drop are pinned by the RoR-first synthesis (monotone-cubic RoR, C1, declining through drop). Studio DTR, development clock, dose and late RoR are read off that finished curve.

**Roast family** is not a control. After the curve exists:

| Label | Total time |
|---|---|
| Nordic | < 7:45 (465 s) |
| Classic | 7:45–10:00 |
| Slow | > 10:00 |

Community / official KL evidence: Nordic Light ~5:20–6:30; Classic / Ninja / Firestarter ~9:00–9:35; Nano 7 typical ~10 min at 120 g.

### Roast log dial-in (Kaffe heuristic)

The Plan screen's **Roast log · dial-in** card lists the last five roasts of the lot (the same green lot, or the same origin, variety and process when there is no lot), oldest first. After cupping you mark each one **Under**, **Right** or **Over** developed, and the card suggests the level for the next roast (`src/roast/lib/roastDial.ts`):

- **Under** raises the Kaffelogic level by **0.3**; **Over** lowers it by 0.3; **Right** keeps it.
- If an earlier roast was judged the other way on the far side (over at a higher level, or under at a lower one), the suggestion is the **midpoint** between the two, rounded to 0.1. Two roasts 0.1 apart settle on the last one.
- Levels stay inside the Nano's **0.1–5.9**. **Use** locks that level in the plan (auto level off).

All of this is a **Kaffe heuristic**, not a published rule. The lever is level because on Kaffelogic it is the drop stop: a higher level drops later and hotter, and Kaffe's model then reshapes development around the new drop (see above). One step of 0.3 is about **0.65 °C** of drop on the Nordic 205–218 °C table (~2.2 °C per level), small enough to taste one change at a time. Halving toward an opposite verdict is the same narrowing Brew's grind dial-in uses. The verdict is yours, from the cup: under-developed tends to taste grassy, sour or astringent, over-developed roasty, bitter or flat. Kaffe does not infer it from the curve, colour or cupping scores.

---

## 5. Density from altitude

Kamal et al. (2021, Nepal, *IJHAF*): bulk density rose from **~620 kg/m³ at 800–900 m** to **~688 kg/m³ at 1400–1500 m** (slope ≈ **0.11 g/L per metre**). Other highland studies show the same direction (e.g. Indonesia: high vs medium altitude 0.72 vs 0.65 g/mL).

Kaffe:

$$
\rho = 640 + 0.11\,(h-850) + \delta_{\mathrm{origin}} + \delta_{\mathrm{variety}}
\quad \in [600,780]
$$

Turn **Density from altitude** off when you have a measured g/L. Heat then follows that reading: denser seed → more preheat and a longer dry; softer seed → less preheat and more fan.

---

## 6. Boosts (RoR-error, not the Boost kit)

The **BOOST kit** is hardware (chamber rings + variable batch size). A **boost zone** is software.

Chris Hilder: the Nano controls **rate of rise**, not temperature error. A boost is a constant **°C/min added to RoR-error** every PID cycle — like aiming up-current when sailing. Official Nordic Light uses a short **+3 °C/min into crack**; Kaffe Rest **does not copy that**. Nano logs showed the extra RoR raising crack temperature a couple of degrees. Rao: enter crack already decelerating — do not slam heat *at* crack. Community espresso sometimes uses **−6…−15** after crack. The *Kaffelogic Roaster’s Companion* says to **finish any negative boost before the onset of first crack** — crack itself absorbs heat, so a brake running through it can crash RoR. Kaffe’s **flick brake** therefore runs from ~45 s before crack to ~3 s before it, at −2…−6 °C/min. A crashing design RoR is a curve fault. Maillard is rebuilt as a **declining-RoR quadratic** (yellow → crack), not a late 30 s approach pin — that pin made the 24→7 °C/min cliff on log0039.

`roast_min_desired_rate_of_rise` is the **floor** of what that controller may ask for while catching the profile. The Nordic baseline copies **−0.7**. Kaffelogic Studio warns when the Bézier itself never goes below ~0.8 °C/min: −0.7 then permits an unduly negative correction. Kaffe sets the field to **design min RoR − 1**, Studio's own recommendation, clamped to **[−1, −0.1]** (so typical generated curves write **−0.1** and Studio shows no warning). It is saved in the `.kpro`, not a separate machine pref.

Nano 7 has **three** slots. Rest (default) only enables a zone when the bean needs it:

| Slot / role | When | Why |
|---|---|---|
| Drying | Moisture ≳ 12% or dense natural/anaerobic | Endothermic water loss can stall RoR before yellow. |
| Maillard | Honey process or body / deep-sweet | Colour-change dip; hold RoR so sugars brown. |
| Into first crack | **Never auto** on Rest | Rao: enter crack already decelerating. Official Nordic +3 is optional by hand if this lot actually stalls. |
| After crack | Dark / espresso / body *and* hot design RoR | Bean goes exothermic. Negative boost tames a flick. |

Boost is **diluted** if the roast leaves the design line (Hilder): a +5 °C/min zone for 2 min is not a guaranteed +10 °C.

---

## 7. RTD vs Rest

Official Kaffelogic core profiles ([RTD](https://kaffelogicjp.com/en/pages/kl-rtd), [Rest](https://kaffelogicjp.com/en/pages/rest), [profiles overview](https://www.kaffelogic.com/pages/profiles)):

| | **Rest** (default) | **RTD** |
|---|---|---|
| Drink | Peak **3–5 days** after roast | **1–3 days**; flavour drops hard around day 4 |
| CO₂ | Stays in the seed, degasses in the bag | Driven out **during** the roast |
| Boosts | Only if the bean needs them (drying, Maillard, after-crack brake). **No** auto into-crack +boost. | Always a Maillard **RoR step**, then **+boost into first crack** (“T through crack”), truncated at crack if the roast-level band is tight. No negative after-crack brake (that would hold gas in). |
| Slopes | Baseline | Slightly steeper dry (esp. ≥ 1500 m), Maillard, and development |

KL community advice is that Nano roasts want **more rest than drum coffee**. Treat it as craft: Wang & Lim (2014) found high-temperature short-time roasts degas *faster* at equal roast degree, with larger pores. The Rest / RTD day windows come from Kaffelogic’s own pages (RTD best 1–3 days; Rest at least 3–5).

Fnq (KL community, *Rest Time and Profile Selection*): RTD 1500–2000 shows a large RoR step just after drying–Maillard, plus sustained energy through crack to force CO₂ out and flatten dip/flick. Rest profiles do that less directly. Altitude bands matter for how CO₂ moves.

Kaffe’s **Cup timing** switch is this concept, not the BOOST kit.

---

## 8. Flavor goals

Up to two flavors share one adjustment budget (`FLAVOR_DELTA` in `generate/adjust.ts`). Two picks are a **split that sums to 1** (default 50/50; sliders are locked). A single pick keeps its own 0–1 weight. They are **craft heuristics** from roasting practice (Rao; Royal Coffee Maillard/aW; SCA cupping language), not a published mapping from a flavor word to a unique curve.

Volatile group (steeper dry/Maillard, shorter DTR): floral, fruity, bright, juicy.  
Heavy group (shallower, longer mid and development): deep sweet, body.

**Maillard realised vs design (Kaffe log evidence).** In 12 of 16 Kaffe logs the realised Maillard ran shorter than the design (median −18 s), regardless of flavor, so it is a machine trait (heater lag on a steep ramp), not a flavor effect. `FLAVOR_DELTA` is unchanged.

These are **roast levers**, not a full SCA wheel. Variety-locked notes (blueberry, jasmine, bergamot) cannot be extracted from a bean that does not have the precursors (Münchow: colour and time move a shared acid/Maillard space; they do not rewrite origin).

| Goal | Idea | Typical curve |
|---|---|---|
| Floral | Volatile aromatics; heat them late and they disappear (Yeretzian-type roast-gas work). | High energy, early crack, very short development. |
| Fruity / bright | Organic acids survive a fast light roast; linger after crack and they collapse. | Fast dry, compact Maillard, short DTR. |
| Juicy | Acidity plus a little sweetness — not a race to drop. | Moderate dry, balanced mid. |
| Wine-like | Natural / anaerobic ferment character. | Slower start; do not flatten the dry. |
| Light sweet | Honey / cane / simple syrup. Compact Maillard, no caramelized darkness. | Slightly longer mid than fruit. |
| Deep sweet / body | Panela, molasses, cooked fruit, and viscosity — not candy or milk chocolate. Melanoidins need time (van Boekel; Royal). | Longer Maillard, later crack, more development, less late fan. |
| Clean | Even heat, washed-style, no fermenty linger. | Small deltas, no late stall. |
| Balance | No single loud phase. | Classic 8–10 min, moderate DTR. |

Dark roast style marks floral/fruit/bright as **avoid** (those notes are already gone at a ~4.6 drop). Light style recommends them. Variety `flavorLean` and process (washed → clean/bright; natural → fruity/winey) nudge recommendations.

### Variety families

About 110 cultivars and species live in `VARIETIES` (`src/shared/lib/knowledge.ts`). Each one reuses a small set of heat templates instead of inventing its own numbers. The `roast` deltas stack on origin / process / density / moisture exactly like the rest of the model. A variety also gives density (±6 g/L and a one-step brew density bump), seed size (drying `sizeK`), and up to two `flavorLean` icons that This bag uses when no flavor is picked. `kpro.test.ts` checks every row against its family.

| Family | Examples | Roast deltas | Style |
|---|---|---|---|
| Gesha / landrace (volatile) | Gesha, Pink Bourbon, Chiroso, Sidra, Heirloom (Ethiopian landrace), JARC 741xx, Kurume, Typica Mejorado, Bourbon Ají, Casiopea | Lower FC, preheat up, **mid and development negative** | Light |
| Kenya dense | SL28, SL34, SL14, K7 | Preheat +8…12, drying +2…4, restrained development | Light |
| Bourbon sweet | Bourbon, Red / Yellow / Orange / Striped Bourbon, Tekisic, Jackson, Mibirizi, French Mission | Longer mid, a little more development, fan −40…−50 | Light–medium |
| Compact dwarf | Caturra, Villa Sarchi, Pacas, Villalobos, San Ramón | Preheat −2, drying −3, small negatives | Light |
| Typica / clean | Typica, Java, Pache, Kent, Tabi, Marsellesa, Mundo Maya, Arusha | Small negatives, modest development | Light |
| Catuai baseline | Catuai, Red / Yellow Catuai, Topázio, Paraíso | Near zero, a little extra mid | Medium |
| Body (Catimor / Sarchimor / Timor) | Castillo, Cenicafé 1, Catimor, Lempira, IHCAFE 90, Obatã, Tupi, Tim Tim, Ateng, S795, Timor Hybrid, Selection 9, Cauvery, Robusta | **Mid and development positive**, fan −60…−80 | Medium |
| Large seed | Pacamara, Maragogipe, Maracaturra, Maragesha, Blue Mountain, Chandragiri, Liberica | Preheat ≥ +10, drying ≥ +8, fan up | By cup |
| Mokka / Yemen | Mokka, Udaini, Tuffahi, Dawairi, Jaadi, Yemenia | Small dense seed: firm charge, short drying, modest development | Medium |
| Other species | Eugenioides, Stenophylla, Excelsa (Liberica and Robusta sit in Large seed / Body above) | Small seeds: short drying, light finish; Excelsa: a little more drying | Light–medium |
| F1 / low-caffeine | Milenio (H10), Aramosa | Near zero, stop a little early | Light |

The volatile and body sets (`VOLATILE_VARIETIES` / `BODY_VARIETIES`) also drive `recommendFlavor`. Volatile cultivars recommend floral / fruity / bright and mark body / deep sweet as **avoid** on Light. Body cultivars recommend body / balance / deep sweet. These are craft groupings from cultivar lineage and seed size (WCR Varieties catalogue), not measured per-cultivar kinetics.

---

## 9. Fan

The Nano’s default is **14 700 RPM** ([Studio / uneven roast](https://kaffelogicjp.com/en/pages/uneven-roasting); calibration display is 120 g @ 14 700). Across **101 public profiles** on [kl-profiles.com](https://kl-profiles.com/) (Sep 2026): 72 start at ~14 700; median drop is **1 500 RPM**; the majority ease in mid-roast, not at first crack.

| Family | Examples | Drop |
|---|---|---|
| Current official | (KL) Washed/Natural v1.1, Explorer, Filter altitude packs, Firestarter, JLightEthiopia | Mid-roast (~55–62% of a 10:00 fan), 14 700 → 13 200 |
| Nordic community | NordicLight | Earlier (~4:35 already down) |
| Older Rest cores | Rest v1.0 altitude, ninjaturtle, shapeshifter | Hold until ~9:00, then drop |

Kaffe follows the **current official / majority** family, not Rest v1.0’s late cliff and not a crash at crack (community [fan profiling](https://community.kaffelogic.com/viewtopic.php?t=196)).

Schwartzberg (2002) / Hernández: convective supply $\propto E\,G'(T_{\mathrm{GI}}-T_B)$. High $G'$ through drying moves moisture and keeps a fluid bed even (KL: raise the *whole* curve if circulation is sluggish). Lower $G'$ in development reduces cooling so the PID can finish; the official −1 500 RPM (~10%) is craft, not an integrated $G'(t)$ ODE. Drum “airflow” essays say the same in phase language: more air to dry, less into development.

**Times** (seconds) mix the roast phases with the official 10 min clock, then clamp **before first crack**:

$$
\alpha = 0.78 + \delta_{\mathrm{style}}+\delta_{\mathrm{flavor}}+\delta_{\mathrm{process}}+\delta_{\mathrm{RTD}}+\delta_{\mathrm{size}}+\delta_{X}+\delta_{\rho}
$$

$$
t_{\mathrm{hold}} = 0.55\bigl(t_{\mathrm{yellow}} + \alpha\,(t_{\mathrm{FC}}-t_{\mathrm{yellow}})\bigr) + 0.45\cdot 0.50\,T
\quad \le t_{\mathrm{FC}}-20
$$

$$
t_{\mathrm{low}} = t_{\mathrm{FC}} + \beta\,(T-t_{\mathrm{FC}}),\quad \beta \approx 0.72
$$

$\alpha$ rises (hold longer) for dark, body, natural/anaerobic, RTD, large seed, wetter, denser. It falls for light, floral/bright, washed, small seed. $\beta$ is higher for dark/espresso (low plateau later in a long development) and lower for light and RTD (reach low sooner after crack so heat can drive CO₂ — boosts still do the RoR-error work).

**RPM**

$$
N_{\mathrm{hold}} = 14700 + \Delta + \delta_{\mathrm{size}} + 25\cdot\max(0, X-11)
$$

$$
N_{\mathrm{end}} = 13200 + \Delta + \delta_{\mathrm{style}} + \delta_{\mathrm{RTD}} + \delta_{\mathrm{espresso}} + \delta_{\mathrm{heavy/volatile}}
$$

$\Delta$ is the uniform Studio transform (flavor / density / process / moisture on the whole curve). Light $+80$ / dark $-100$ on the *end* only; RTD $-80$ end; espresso $-50$ end. Clamped 12 000–16 800; drop at least 700 RPM.

**Late air for steep designs** (Kaffe heuristic). $N_{\mathrm{end}}$ is raised when the design climbs fast through crack:

$$
\delta_{\mathrm{steep}} = 600\cdot\mathrm{clamp}\!\left(\frac{\overline{\mathrm{RoR}}_{\mathrm{FC}}-13}{20-13},\,0,\,1\right)
$$

$\overline{\mathrm{RoR}}_{\mathrm{FC}}$ is the mean design RoR from 30 s before crack to 30 s after it (or to the drop, if sooner). Typical light designs sit near 9–11 °C/min and get no lift; a low crack temperature (estimated or measured) with a light drop can reach 20 °C/min and gets all of it. The hold RPM and the timing do not change.

Why: when beans stop circulating at or after crack ("late bean lock"), hot air is trapped under the bed and the roaster can stop with a [thermal runaway](https://kaffelogic.atlassian.net/wiki/spaces/RWK/pages/21364737/Thermal+runaway+and+thermal+dip) warning. Kaffelogic’s advice is a smaller batch first, then more air where the beans lock. The 13 / 20 °C/min limits and the 600 RPM are Kaffe choices from a small set of Nano 7 logs, where the one late lock came on the steepest design; gentler designs ran with less late air and did not lock. The lift is **not yet proven** to prevent a lock, and it does not replace a circulation check, a clean chaff collector or a smaller load.

Batch size does **not** change this shape. BOOST firmware adds $\Delta\mathrm{RPM} = 34.3\,(m-120)$ on a **120 g** reference ([JP Studio fan chart](https://kaffelogicjp.com/en/pages/studio_fanprofile); [reference load size](https://kaffelogic.atlassian.net/wiki/spaces/RWK/pages/11698443/Reference+load+size)). High-altitude *machine* calibration (spin faster for thinner air) stays on the roaster, not in the `.kpro`.

Implementation: `planFanSchedule` / `buildOfficialFanCurve` in `src/roast/lib/generate/fan.ts`.

---

## 10. Limits

- Coefficients are **Nano 7 fluid-bed**, ~120 g, not a drum or a 4 kg shop machine.
- No lot-specific $E_{a}$, diameter, or bean-core thermocouple — only probe, density, moisture, process, variety, flavor.
- DTR on a **light** drop is tight because drop sits only a few degrees above crack. That is why light is designed by development RoR (§4), not by DTR.
- `.kpro` start padding is **20 °C at t = 0** (Kaffelogic dummy). The first real handle on the Nordic baseline is ~49 °C at ~7 s; dragging it floors at 25 °C. Beans are still ambient at charge.

---

- **Colour is not modelled from time.** Style maps to a drop temperature, but the same colour needs a hotter end on a fast roast than a slow one (Schenker/ETH fluid-bed data cited by Schwartzberg: ~245 °C at 3 min vs ~212 °C at 12 min). A 5:30 Nordic and an 11:00 slow roast at the same “Light” will not match in Agtron. Measure colour if you can.
- **The probe reads air as well as bean.** Kaffelogic: the probe sits 5–10 °C above the bean surface and the gap grows with air speed. Kaffe changes fan RPM per lot but does not shift its crack / colour-change estimates for that. Colour change is written at 150 °C; Kaffelogic’s guide puts it nearer 160 °C on the probe.
- **DTR is an output, not a law.** Rao’s 20–25% assumes a loaded drum dropped after first crack ends; Kaffe’s light drops are mid-crack. Medium and dark design at least **75 s / 90 s** of development (60 s only where the RoR floor leaves no room) and a development RoR of at least 5 °C/min; light designs by RoR (≥ 5 °C/min average, 30 s minimum, shorter than Alstrup’s 90 s shortest arm on a 1 kg drum, so cup effects there are extrapolation) and reports DTR.
- **Thermal dose is a heuristic, not a colour model.** The Arrhenius dose (§4) has no verified coffee-colour $E_a$; the ratio is robust to 60–140 kJ/mol but only compares curves on this machine, and HTST vs LTLT at equal colour changes chemistry (Baggenstoss 2008). The 1.15 cap and the 48 °C/min dry-slope cap are Kaffe choices.
- **Moisture and density enter once.** They set the drying / Maillard slopes through $k_{\mathrm{bean}}$; their second-count offsets only move preheat and fan.
- **Naturals and anaerobics.** Naturals carry more glucose and fructose (Knopp et al. 2006), so they brown faster at a given temperature; Kaffe’s gentler natural RoR follows the craft response (lower thermal load). There is no good kinetic data for anaerobic lots — treat their offsets as guesses.
- **Power headroom is not checked.** Kaffelogic suggests keeping heater power under ~1 300 W; cold rooms, low mains, wet or dense lots and high fan can leave a steep design curve unreachable, and the roast then runs below it.

### RoR events on a log (Kaffe heuristics)

Review-mode log analysis flags three RoR events (smoothed actual and design RoR, 15 s centred average, 60 s to roast end; `src/roast/lib/rorEvents.ts`). The crash / flick concept is Rao (*The Coffee Roaster's Companion*, 2014): RoR should decline smoothly; a collapse at crack flattens flavour and a rise in development gives scorched or roasty notes. All thresholds below are Kaffe heuristics, not published constants. The crack reference is the marked first crack, else the time the probe crosses `expect_fc` (shown as "estimated crack").

- **Surge**: between yellow (150 °C) and crack, RoR at least 10 °C/min above the design RoR for at least 10 s (usually the controller catching up after the bean lagged a too-steep design slope; lever: lower the yellow-to-crack slope, Kaffe caps it at 20 °C/min, or add early energy).
- **Crash**: within 60 s before to 45 s after the crack reference, RoR falls within 30 s by at least 8 °C/min *more than the design RoR falls over the same interval* (a planned drop at crack is not a crash), ends at or below 50% of its peak (or 2 °C/min), and ends at least 3 °C/min below the design RoR. Lever: more energy into crack (small zone boost before it, no steep fan step-down).
- **Flick**: after the crash (or crack), RoR rises at least 8 °C/min more than the design RoR rises, within 30 s, before roast end. Lever: lower power late, no late fan drops.

### Live monitor and run-screen heuristics

Used by Live mode (`src/roast/lib/liveMonitor/`, `src/roast/lib/crackListen/plan.ts`). All are Kaffe heuristics, not published constants; details in [LIVE-ROAST.md](LIVE-ROAST.md).

- **Live RoR**: trailing 15 s least-squares slope of the mean probe, in °C/min (Review mode's 15 s width, trailing).
- **Drift alert**: mean temp beyond Review mode's ±3 °C band for 10 s (after 30 s of roast); clears at ±2 °C (1 °C hysteresis) so it does not repeat.
- **First-crack prediction**: (`expect_fc` - temp) / mean(current RoR, design RoR at crack).
- **Short development warning**: planned end less than 60 s after (expected or marked) crack. Evidence: one 43 s / 14 % roast against 78 to 98 s / about 20 % in logs that tasted as designed.

### Tracking on the Nano 7 (log evidence)

Evidence from 29 real Nano 7 logs (Kaffe's own analysis; heuristics, not published constants).

- **End of roast runs above the design curve.** Kaffelogic factory profiles finish a median +2.8 °C over their design curve (range −0.8…+5.0 °C, 10 roasts); Kaffe profiles a median of about +2 °C (16 roasts), +2.6…+4.2 °C on the newest light plans. This is a machine / controller trait (post-crack exotherm; the heater cannot brake), not a Kaffe curve error. Kaffe deliberately keeps the Nordic-style end of curve: the light dose cap compares against Kaffelogic's Nordic design curve, and reshaping only ours would break that comparison (a 4 °C post-drop tail raised design dose 1–5 % and pushed a fruity light plan over the 1.15 cap). Review mode shows a hint beside the "at end" deviation.
- **Late-drying lag (140–220 s).** Factory profiles run −1.5…−7.4 °C under the design, Kaffe profiles −3.4…−7.3 °C; the roast recovers without a surge. Heater power scales with mains voltage squared (115 V vs 122 V is about 11 % less power); one roast at 115.6 V lagged −13.4 °C.
- **Crack onset vs the FC press.** Users tend to press first crack late, waiting for a cluster. With firmware "Dial in using DTR" the roaster ends on DTR measured from the press, so development from the real onset is longer than shown (one log: onset ~309 s at 204.3 °C from an RoR rise with falling heater power and a matching rise in >2.5 kHz audio, press 323.7 s; DTR 14 % from onset vs 10.2 % reported). An RoR-plus-power onset detector was tried on 29 logs and rejected: smoothing hides the bump, and controller bumps in late Maillard gave false onsets up to 96 s before the press. Automatic onset needs audio together with RoR (roadmap), so the Overlay does not estimate it.
- **Pressing advice.** Press at the first pops you are confident about (around the profile's `expect_fc`) rather than waiting for a cluster, so the DTR the roaster targets matches the plan.

## References

### Heat, mass, Maillard

1. Schwartzberg, H.G. (2002). Modeling bean heating during batch roasting of coffee beans. In Welti-Chanes, J., Barbosa-Cánovas, G.V. & Aguilera, J.M. (eds.), *Engineering and Food for the 21st Century*, pp. 862–881. CRC Press. Moisture-loss and energy balances used by later roasting models.
2. Hernández, J.A., Heyd, B., Irles, C., Valdovinos, B. & Trystram, G. (2007). Analysis of the heat and mass transfer during coffee batch roasting. *Journal of Food Engineering*, 78(4), 1141–1148. [https://doi.org/10.1016/j.jfoodeng.2005.12.041](https://doi.org/10.1016/j.jfoodeng.2005.12.041)
3. van Boekel, M.A.J.S. (2006). Formation of flavour compounds in the Maillard reaction. *Biotechnology Advances*, 24(2), 230–233. [https://doi.org/10.1016/j.biotechadv.2005.11.004](https://doi.org/10.1016/j.biotechadv.2005.11.004)
4. Labuza, T.P. & Saltmarch, M. (1981). The nonenzymatic browning reaction as affected by water in foods. In Rockland, L.B. & Stewart, G.F. (eds.), *Water Activity: Influences on Food Quality*. Academic Press. Maillard rate vs water activity (peak near $a_{w} \approx 0.6$–$0.7$).

### Density, altitude, green physical quality

5. Kamal, B.K., Acharya, B., Srivastava, A.K. & Pandey, M. (2021). Effect of different altitudes in qualitative and quantitative attributes of green coffee beans (*Coffea arabica*) in Nepal. *International Journal of Horticulture, Agriculture and Food Science*, 5(3), 1–7. [https://doi.org/10.22161/ijhaf.5.3.1](https://doi.org/10.22161/ijhaf.5.3.1)
6. Randriani, E., Dani, & Mubassysyir, H. (2016). Physical bean quality of Arabica coffee cultivated at high and medium altitude. *Pelita Perkebunan*, 32(3). Highland bulk density ~0.72 vs ~0.65 g/mL at medium altitude. [https://doi.org/10.22302/iccri.jur.pelitaperkebunan.v32i3.241](https://doi.org/10.22302/iccri.jur.pelitaperkebunan.v32i3.241)

### Thermal dose and development

16. Hernández, J.A., Heyd, B. & Trystram, G. (2008). On-line assessment of brightness and surface kinetics during coffee roasting. *Journal of Food Engineering*, 87(3), 314–322. [https://doi.org/10.1016/j.jfoodeng.2007.12.009](https://doi.org/10.1016/j.jfoodeng.2007.12.009)
17. Alstrup, J., Petersen, M.A., Larsen, B. & Münchow, M. (2020). *Beverages*, 6(4), 70. [https://doi.org/10.3390/beverages6040070](https://doi.org/10.3390/beverages6040070) — constant colour, varied post-crack time.
18. Baggenstoss, J., Poisson, L., Kaegi, R., Perren, R. & Escher, F. (2008). Coffee roasting and aroma formation: application of different time–temperature conditions. *Journal of Agricultural and Food Chemistry*, 56, 5836–5846. [https://doi.org/10.1021/jf800327j](https://doi.org/10.1021/jf800327j) — same colour via HTST vs LTLT changes chemistry.

### Craft roasting (DTR, acids, body)

7. Rao, S. (2014). *The Coffee Roaster’s Companion*. (DTR ~20–25%; phase language used throughout specialty roasting.)
8. Kornman, C. (2017). The relationship between water activity and the Maillard reaction in roasting. Royal Coffee. Informal sample-roaster tests (author calls them preliminary): faster Maillard → more sweetness/acidity, less viscosity; slower → more body. [https://royalcoffee.com/the-relationship-between-water-activity-and-the-maillard-reaction-in-roasting/](https://royalcoffee.com/the-relationship-between-water-activity-and-the-maillard-reaction-in-roasting/)
9. Yeretzian, C., Jordan, A., Badoud, R. & Lindinger, W. (2002). From the green bean to the cup of coffee: investigating coffee roasting by on-line monitoring of volatiles. *European Food Research and Technology*, 214, 92–104. Volatile aromatics are generated and then lost with heat/time.

### Kaffelogic (machine, boosts, RTD/Rest)

10. Hilder, C. Boosts as °C/min added to RoR-error. Kaffelogic community, *Boosts – C/min vs %/min*. [https://community.kaffelogic.com/viewtopic.php?t=279](https://community.kaffelogic.com/viewtopic.php?t=279)
11. Kaffelogic. RTD profile (drink 1–3 days). [https://kaffelogicjp.com/en/pages/kl-rtd](https://kaffelogicjp.com/en/pages/kl-rtd) · Rest profile (peak 3–5 days). [https://kaffelogicjp.com/en/pages/rest](https://kaffelogicjp.com/en/pages/rest) · Core profiles. [https://www.kaffelogic.com/pages/profiles](https://www.kaffelogic.com/pages/profiles)
12. Fnq. Rest time and profile selection (RTD RoR step, “T through crack”, CO₂). Kaffelogic community. [https://community.kaffelogic.com/viewtopic.php?t=228](https://community.kaffelogic.com/viewtopic.php?t=228)
13. Green Coffee Collective. *Kaffelogic Nano 7: Everything You Need to Know* — fluid-bed rest vs drum; RTD as the drink-now exception. [https://greencoffeecollective.com/blogs/learn/kaffelogic-nano-7-guide](https://greencoffeecollective.com/blogs/learn/kaffelogic-nano-7-guide)
14. Kaffelogic. Default fan 14 700 RPM; Studio transform is a uniform RPM shift (×10). [Uneven roasting](https://kaffelogicjp.com/en/pages/uneven-roasting) · [Fan profile vs load (BOOST)](https://kaffelogicjp.com/en/pages/studio_fanprofile) · [Reference load size](https://kaffelogic.atlassian.net/wiki/spaces/RWK/pages/11698443/Reference+load+size) · Community: no drastic fan change into first crack. [https://community.kaffelogic.com/viewtopic.php?t=196](https://community.kaffelogic.com/viewtopic.php?t=196)
15. Public Nano 7 library (fan-shape census, 101 profiles). [https://kl-profiles.com/](https://kl-profiles.com/)
