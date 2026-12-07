# Why "Light" roasts came out dark — development, heat dose and colour

December 2026 · Findings behind roast model v2 (see `docs/ROAST-MODEL.md` §4)

## Short answer

The design curve was being followed correctly, but the **concept** behind Kaffe's Light was off. Light was defined as a fixed probe temperature at drop (~209 °C, KL level 1.6), and on top of that the generator demanded a drum-style DTR (≥15%) and at least 60 s after first crack. On a Nano 7, Light drops only ~4 °C after crack, so the only way to spend 80 s there is a stalled RoR of **2–3 °C/min**: the beans soak at 205–209 °C, colour keeps forming, and the cup reads darker and flatter than the drop temperature suggests. Measured on the generated curves, a "Light" washed Colombian received about **2× the heat dose** of Kaffelogic's own Nordic Light core, and a natural **2.3×**, closer to Kaffe's Medium (2.8×) than to an official light.

## 1. What the literature actually supports

| Claim | Source | Strength |
|---|---|---|
| Roast **colour** is the strongest single predictor of flavour; at equal colour, **development time** (crack → drop) moves the cup more than time to crack. | Münchow, Alstrup, Steen & Giacalone (2020), *Beverages* 6(2):29, doi:10.3390/beverages6020029 | Multi-study, trained panels |
| At similar colour and crack, development of 90 / 143 / 266 / 390 s shifts the cup from fruity-sweet-acidic to roasty-nutty-bitter, with measurable chemistry changes (NMR, GC-MS). | Alstrup, Petersen, Larsen & Münchow (2020), *Beverages* 6(4):70, doi:10.3390/beverages6040070 | Controlled, 1 kg drum |
| The **same end colour** reached by high-temperature-short-time vs low-temperature-long-time gives different physical properties and aroma kinetics, in both drum and lab fluid bed. | Baggenstoss, Poisson, Kaegi, Perren & Escher (2008), *J. Agric. Food Chem.* 56:5836–5846, doi:10.1021/jf800327j; Schenker et al. (2002), *J. Food Sci.* 67(1):60–66 | Controlled |
| Colour (brightness) can be tracked on-line and follows bean temperature history. | Hernández, Heyd & Trystram (2008), *J. Food Eng.* 87(3):314–322, doi:10.1016/j.jfoodeng.2007.12.009 | Lab fluid bed |
| Roast chemistry (chlorogenic-acid loss) follows **first-order Arrhenius** kinetics in temperature. | Perrone, Donangelo, Donangelo & Farah (2010), *J. Agric. Food Chem.* 58:12238–12243, doi:10.1021/jf102110u | Lab kinetics |
| Naturals carry more glucose and fructose than washed seed → more browning substrate at a given heat. | Knopp, Bytof & Selmar (2006), *Eur. Food Res. Technol.* 223:195–201 | Green-bean chemistry |
| DTR 20–25% is a **drum** craft band; high energy-to-batch roasters develop well nearer 15%. | Rao (2014) *The Coffee Roaster's Companion*; Rao blog 2016 | Craft, not kinetics |
| Enter crack with a declining RoR; avoid a crash (stall) and a flick after crack. | Rao (2014) | Craft, widely reproduced |

What is **not** published (checked, Dec 2026): a verified activation energy for coffee colour formation, a density → crack-temperature law, and any academic data on carry-over in small fluid-bed roasters or on whole-vs-ground Agtron gaps. Kaffe labels those parts as heuristics.

## 2. Development metrics — which one matters on a Nano

- **DTR** = (drop − crack time) / drop time. A *ratio*, so it says nothing by itself about how much heat the bean received. It was designed around a loaded drum dropped after crack ends.
- **ΔT dev** = drop °C − crack °C. On a Nano light roast this is only **3–6 °C**.
- **Development time** (s) = what Alstrup varied at fixed colour.
- **Colour** = what Münchow found dominant.

When Δ°C is small but DTR is forced high, the time must come from a *lower RoR*, and that is exactly the crash that Rao warns against. The fix is to set light development from a **non-crashing RoR**, and to treat DTR as an output (expect ~8–15% for a Nano light).

## 3. Heat dose — making "colour depends on time too" computable

Because roast reactions follow Arrhenius kinetics, a useful single number is the Arrhenius-weighted time above 150 °C (the same idea as an F-value in thermal processing):

$$
D = \int_{T>150\,^{\circ}\mathrm{C}} \exp\!\left[-\frac{E_a}{R}\left(\frac{1}{T+273.15}-\frac{1}{473.15}\right)\right]\,dt
$$

$D$ is "equivalent seconds at 200 °C". Kaffe compares every generated light roast to the official Kaffelogic Nordic core at the dark edge of KL's lighter band (level 2.0). $E_a$ is not published for colour, so Kaffe uses 100 kJ/mol; the *ratio* between two curves barely moves between 60 and 140 kJ/mol (checked numerically), which is why it is usable without the exact constant.

Measured with model v1 (same 209.2 °C drop, design curves):

| Curve | Total | Crack | Dev | DTR | Dose vs Nordic L1.6 |
|---|---|---|---|---|---|
| KL Nordic core, level 1.6 | 5:16 | ~204 °C @ 4:48 | ~27 s | ~9% | 1.0× |
| Kaffe v1 Light, Colombia washed Castillo 1 550 m | 7:47 | 205.2 @ 6:24 | 83 s | 17.7% | 2.1× |
| Kaffe v1 Light, Colombia natural | 8:28 | 205.2 @ 6:58 | 90 s | 17.8% | 2.3× |
| Kaffe v1 Light, Pink Bourbon 1 800 m | 6:55 | 204.9 @ 5:48 | 67 s | 16.1% | 1.8× |
| Kaffe v1 Light, SL28 1 800 m | 6:58 | 205.2 @ 5:51 | 67 s | 16.1% | 1.8× |
| Kaffe v1 **Medium**, Colombia washed | 9:25 | 205.3 @ 7:28 | 117 s | 20.8% | 2.8× |

Design RoR of the v1 Colombian light after crack: 4.8 → 2.0 °C/min over 80 s (the stall). Before yellow: 45.9 → 21.1 °C/min in 40 s (the spike you see in the RoR chart).

## 4. Model v2

1. **RoR-first synthesis.** Design a single smooth RoR curve (peak in the first ~40 s, then monotone declining to drop: Newtonian heating of the bean towards hotter air), integrate it to temperature, and write Bézier handles from the exact RoR at each anchor. No phase-by-phase time warp → no step at yellow or crack.
2. **Light development by RoR.** Average development RoR ≥ max(5, 0.55 × RoR at crack) °C/min; minimum 30 s for light; DTR reported.
3. **Light dose cap.** If $D$ > 1.15 × the Nordic level-2.0 reference: steepen Maillard (≤ +25%), then shorten development to the minimum, then lower the drop (never below crack + 2.5 °C).
4. Studio shows the dose ratio next to DTR.

Measured with model v2 (design curves, same Light L1.6 drop 209.2 °C):

| Curve | Total | Crack | Dev | Dev RoR | DTR | Dose ratio* |
|---|---|---|---|---|---|---|
| Colombia washed Castillo 1 550 m | 5:48 | 205.2 @ 5:17 | 31 s | 7.8 °C/min | 8.9% | 1.13 |
| Colombia natural | 6:02 | 205.2 @ 5:30 | 32 s | ~7.5 | 8.9% | 1.10 |
| Caturra 1 900 m | 5:29 | 205.2 @ 4:59 | 30 s | ~8 | 9.1% | 1.08 |
| Pink Bourbon washed 1 800 m | 5:55 | 204.9 @ 5:25 | 30 s | ~8.6 | 8.5% | 1.13 |
| SL28 washed 1 800 m | 5:38 | 205.2 @ 5:08 | 30 s | ~8 | 8.9% | 1.11 |

\* vs the Nordic core at level 2.0 (cap 1.15). Max RoR change in the design curve is now < 1 °C/min per 2 s (was 4–8 at the yellow join). Medium and dark still use the DTR blend and keep a slower development (~3.7 °C/min).

These are design numbers. The machine follows the design, but crack temperature is still an estimate, so a lot that cracks early will still develop longer than planned: log the crack.
