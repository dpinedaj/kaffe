# Brew model

> The in-app **How Kaffe works** page (`src/science/content.ts`) is the reader-facing summary of this doc. When a figure here changes, change it there too (EN and ES).

Kaffe’s Brew page is a **starting card**, not a lock. It does not read the Bézier and does not invent TDS/PE — After brew takes a refractometer Brix or TDS and places the cup on a Lockhart / SCA control chart. It does not treat a World Brewers Cup routine as law for a home V60 at 1 800 m.

The card is built from three corpora, in this order:

1. **Academic** — what actually moves the cup (TDS, PE, ratio, time). Temperature is a rate knob.
2. **Competition** — published winning recipes, almost all **Light** filter or espresso.
3. **Community** — Hoffmann and SCA-shaped daily skeletons where competition is silent.

Brew is its own section, the same page whether you roast or not. It does not depend on a roaster.

Implementation: `src/brew/lib/brewRecommend.ts` (`recommendBrew`) and `src/brew/lib/brewCatalogue.ts` (`snapshotFromKpro`, `boilingPointC`, methods and techniques). Farm altitude stays on the lot (This bag or the roast). **Kitchen** altitude is a separate, persisted input.

The **Coffee** card and sheet have two tabs. **This bag** (the default) is for a bought coffee: origin, variety, style, process, farm metres, and up to two flavor icons. **Profile** attaches a Generate / library / .kpro roast; Generate’s **Brew →** and Library’s **Brew recipe** open Brew on this tab with that roast attached. Origin / variety move **density**, **seed size**, and a **flavor lean** (when you have not picked I want) — not a separate origin-indexed recipe table. Same `recommendBrew` path; no .kpro required.

---

## 1. What the literature actually says

Lockhart’s brewing control chart, still the SCA Golden Cup spine, defines a cup by **strength** (TDS) and **extraction** (PE), not by dripper brand. The usual certification band is about **55 g/L** (~1:18) and **18–22%** PE, with water at the grounds **90–96 °C**. SCA-certified auto drippers must hit **92 °C in the first minute**, hold at least that, and **never exceed 96 °C**.

**Phin chart scale (Kaffe heuristic).** A phin cup (~1:6.25) is far stronger than the filter plot. After brew uses its own window: the same 18–22% PE goal divided by the plotted ratio (6.25 − 2 g/g retained = 4.25) gives **4.2–5.2% TDS**, plotted on a 2.5–8% TDS axis with cup-ratio isolines 1:5 to 1:12.

UC Davis (Batali, Ristenpart & Guinard, 2020, *Sci. Rep.*, drip, trained panel of 12): 87 vs 90 vs 93 °C barely moved descriptive sensory **once PE was matched** — and they matched it by changing grind and time. So temperature matters mostly through extraction; it does not prove you never compensate. One coffee, one roast, no consumer test.

UC Davis (Liang et al., 2021, full immersion): equilibrium PE is about **21%** and is **insensitive** to roast level, grind, brew ratio, and temperature from **80–99 °C**. Temperature changes **how fast** you get there. Ratio sets TDS. That is why Switch / Clever / French press can give back time when the kettle is capped.

So the Brew page’s job is: pick a method skeleton → set a sea-level **wanted** temperature → **cap** it at local boil → spend the deficit on grind, time, and (if large) a slightly tighter ratio.

---

## 1b. The Brew page layout

Wide screens (lg+) show one dashboard. A banner holds the recipe (with an "N recipes ▾" pill that opens the Recipes side sheet), a one-line summary, Everyday / Tuned and Start. Below it, six cards sit in a 3 × 2 grid beside a full-height **Steps** card:
- **Brewer**: the current brewer, up to five recent chips, and "All N ›" (every brewer grouped Pour-over / Immersion / Pressure / Cold).
- **Coffee**: This bag / My coffees ›, light / medium / dark, process, origin, roast date (with the day count) and I want; "All details ›" opens the Coffee sheet (This bag / Profile).
- **Cup**: dose, ratio, grams in the cup, brewer size, and the "brew X g · top up Y g" line for a concentrate.
- **Water**: kettle temperature, water profile and altitude.
- **Grind · dial-in**: the grind word or the grinder's clicks, the grinder, the coffee's last five cups as coloured dots (sour, balanced, bitter), and the journal's next move with **Use**. "All cups ›" opens the dial-in sheet (next move, chart, goals, every cup).
- **Timer**: total time and steps, the scale, and "start on first pour". Rate and Measure show only after a brew.

The week card sits at the top of the My coffees sheet. When the window is at least 720 px tall the page fits the window and the cards and Steps scroll inside themselves; on a shorter window the page scrolls. A saved recipe locks dose, ratio and cup (duplicate it to change them); the brewer size stays editable. Altitude, water, grinder and scale also sit together in **Kitchen setup** (the ⋯ menu).

Phones show the banner, six tiles (Brewer, Coffee, Cup, Kitchen, Grind with the next move, Timer) that each open a sheet, then the recipe and its steps.

## 2. Kitchen altitude (not farm metres)

Open-kettle water cannot go past the local boiling point. An engineering fit for inhabited elevations:

$$
T_{\mathrm{boil}}\approx 100-\frac{h}{300}\quad(^\circ\mathrm{C})
$$

about −1 °C per 300 m. ISA barometric pressure plus the Antoine equation for water agrees within ~0.05 °C up to 3 600 m (1 500 m ≈ 95.0 °C, 1 800 m ≈ 94.0 °C, 2 600 m ≈ 91.4 °C). Weather moves the real boil by about ±0.5 °C.

| Brew site | $T_{\mathrm{boil}}$ | What a “96–100 °C Light filter” card becomes |
|---|---|---|
| Sea level | 100 °C | Reachable; cool if you want mid-SCA |
| 1 000 m | 96.7 °C | Off-boil is already the SCA top |
| 1 500 m | 95.0 °C | Off-boil ≈ 93–94 °C |
| 1 800 m | 94.0 °C | Off-boil ≈ 92–93 °C |
| 2 600 m | 91.4 °C | Boil is **under** the SCA 92 °C floor |

Kettle target for open methods:

$$
T_{\mathrm{kettle}}=\min(T_{\mathrm{wanted}},\,T_{\mathrm{boil}}-1)
$$

Pour at a **rolling boil** when you are against the ceiling. Do not print 96 °C when boil is 94.

**Do not grind finer just because a sea-level “96 °C Light” card is out of reach.** At 2 000 m boil is ~93 °C and the kettle sits at ~92 °C — that is Kasuya’s published 4:6 temperature and the middle of the SCA 90–96 °C band. UC Davis (2020): at fixed TDS/PE, 87 vs 93 °C barely moves the cup. Extra-fine clicks at 2 000 m are a fake deficit.

Grind / time / ratio only move when the kettle sits **under the SCA 92 °C floor** (above ~2 400 m: Bogotá, Cuzco). The correction grows **continuously** with the deficit instead of jumping at 92.0 °C: per 3 °C short, pour-over **+20 s**, immersion / hybrid **+40 s**, ~7% tighter ratio, and **one grind word** finer (max two). Between whole steps the grinder click moves a fraction of the band. The size is an estimate — Batali 2020 matched extraction with grind and time, but no paper gives Kaffe’s numbers. Let the After-brew reading close the rest.

**Grind rules (Kaffe heuristics).** Acid flavors (fruity, bright, juicy, floral, winey) do **not** grind finer: finer raises extraction, and higher extraction lowers perceived sourness (Barista Hustle Coffee Compass; Batali et al. 2020 matched sensory by PE). Hard density (farm ≥ 1 800 m) or a small bean grinds only **half a word** finer, as a fractional nudge that shows once it crosses a click; soft / large beans stay one word coarser. On filter methods the total finer shift is capped at **+1 word**; coarser shifts are unchanged.

**Espresso is pressurized.** A 93 °C group is still reachable at altitude. Only the fill water on a moka is kettle-capped.

Published recipe temperatures stay on the card: Kasuya / Chad **92 °C**, Medina **91 °C**, Wölfl **93 °C**, Peng **96 then 80 °C**, Rao **~97 °C**, Stanica **96 °C**. Hoffmann “just off boil” is 96 °C at sea level — at altitude that becomes local boil, not two finer clicks. The acid nudge never prints above **96 °C** (SCA ceiling). Rao is the one selectable exception because he published ~97.

`intent.altitudeM` is **farm** metres (density / heat). Brew uses a device-local kitchen setting. “Same as this lot” is optional, never the default.

---

## 2b. My recipes (this device)

Championship chips stay **cited and read-only**. A user card is a **clone**, never an edit of Hoffmann / Kasuya / WBrC.

- **New Recipe** (beside Import) opens a blank sheet for the current method. No championship steps are copied.
- **Edit** on a competition card copies that card. **Edit** on a My recipes card opens the same sheet for your copy.
- **My recipes** lists cards for the current method. Tap one to view it; tap a competition card to leave it.
- Storage is `localStorage` (`kaffe.brew.mine.v1`), same pattern as the roast library. GitHub Pages has no server.
- **Export** writes a single `kaffe.brew-recipe` JSON. **Export all** writes a `kaffe.brew-recipe-pack`. **Import** always creates new ids on this device.

Kitchen boil still caps an open-kettle Mine card. The roast attach is unchanged.

Implementation: `src/brew/lib/brewRecipes.ts`, sheet `src/brew/components/BrewRecipeSheet.tsx`.

---

## 2c. My coffees and the brew journal (this device)

- The Brew **Coffee** card reads **This bag / Profile**, with **My coffees** as its own sheet. Save a configured bag under **This bag** with a name; it gets a stable lot id (`coffee:<id>`), so taste cups attach to that coffee. A cup saved after a brew of a bag that is not yet a saved coffee never stays loose: the After-brew sheet shows Roasted and Name (prefilled) above Save, and Save keeps the coffee too, so the cup lands in its journal (`src/brew/lib/afterSave.ts`). Profile lots are unchanged.
- **My coffees** lists saved coffees (name, origin, variety, days since roast). **Use** loads the bag and brings back the method, recipe (My recipe or technique) and kitchen grinder last used with it; you can change any of them. **Edit** opens the bag form for that coffee (changes save to it). **Archive** is manual only; archived coffees sit in a collapsed list. **Delete** also removes its journal; cup notes stay.
- Picking a coffee with tasted cups shows the **last cup** (date, method, sour / balanced / bitter, strength, stars, note) and the same next-cup tips as the taste card (`tasteTips`), computed on the current card. No tastes, no notice.
- **Journal:** when the timer finishes, or a cup is saved, an entry is stored for the active coffee: date, lot, method, recipe, dose, water, ratio, grind word, grinder and setting, and the taste summary. A cup saved within 3 h of a finished brew joins that entry; otherwise it records a new one. The newest **20 per coffee** are kept. The coffee detail draws grind and ratio over the brews as a small chart, each dot coloured sour / balanced / bitter. The grind axis is the grinder dial when every brew used the same grinder with a setting; otherwise a 1 (fine) to 5 (coarse) step.
- **Dial-in panel (coffee detail), top to bottom:** a **Next brew** box, **Aiming for** (the bag's flavours; tasted flavours that match are highlighted), the chart, then each brew (date, recipe, dose : water, grind; taste, flavour chips and note; **Brew this again**). The chart shades the grinder's range for the method, shades the **sweet spot** between the latest bitter and sour cups on the same grinder, labels each dot with its setting, and draws a hollow **Next** point for the suggestion.
- **Taste cup:** besides balance, strength, stars and a note, a cup can carry up to **3 flavours** from the same `FLAVORS` list as the roast side (`flavor.<id>` labels). The journal entry keeps the note, the flavours and a recipe snapshot (technique or My recipe id, kettle temperature, time) so a brew can be reopened. Dial settings are stored snapped to the grinder's own notch.
- **Next-brew suggestion (`nextDial`, `src/brew/lib/dialIn.ts`)** reads the latest *tasted* brew: balanced keeps the grind; **sour goes one step finer, bitter one step coarser** (a step is `stepGrindSetting`: about 0.14 of the method band, at least one notch, past the chart if need be and stopped only by the burr-safe setting; with no grinder setting, one named grind word). **Weak / strong** multiplies the ratio by **0.93 / 1.07** (espresso **0.9 / 1.1**), shared with the taste tips. When an earlier cup on the same grinder had the opposite verdict (sour at A, bitter at B, A coarser than B), the suggestion is the **midpoint** of the two settings, snapped to the notch. The midpoint, like the step sizes, is a **Kaffe heuristic** (bracketing a target from both sides), not a published constant. With no tasted brew there is no suggestion.
- **Applying it (calibration carry-over):** a coffee's learning is stored as an offset against Kaffe's model, not as absolute clicks. Each journal entry keeps `modelAt` (the dial position the card proposed for that brew) and `goals` (the bag's flavour goals). From the latest tasted brew, `coffeeCalibration` computes `grindBias` = suggested next setting − `modelAt` (old entries without `modelAt` use the plain band position). `modelAt` is stored without the start correction, as 1.9 counted it, and the correction is added when it is read, so a brew still reads right after an older version has saved the journal and dropped the fields it does not know. With a saved coffee active on the same grinder, the card's grind is Kaffe's number + your correction (see *Grinder numbers*, §8) + `grindBias`, snapped to the notch and held only by the burr-safe stop (it may pass the chart's top), for any technique, flavour goal or dose, but **only within the same grind band** (V60 does not carry to espresso). A weak / strong last cup scales the new recipe's own ratio by the same 0.93 / 1.07 (espresso 0.9 / 1.1) factor. Brew temperature is left to the recipe: at matched strength and extraction it barely changes the cup (Batali, Ristenpart & Guinard 2020, *Sci. Rep.* 10, 16450), so grind and ratio carry the dial-in. The card says "tuned from your cups of this coffee (+2 vs Kaffe)" and offers an undo link. The offset carry-over is a **Kaffe heuristic**. **Use suggestion** in the panel loads the coffee, method, recipe and dose from that brew; **Brew this again** restores a brew's own recipe, dose and ratio and shows the setting that was really used, without changing your saved correction.
- Storage: `kaffe.coffees.v1`, `kaffe.journal.v1` (`localStorage`). **Export all** adds `coffees` and `journal` to the `kaffe.brew-recipe-pack` file; **Import** merges them by id (journal by lot and time).

Implementation: `src/brew/lib/coffees.ts`, `journal.ts`, `dialIn.ts`, `brewPack.ts`; UI `src/brew/components/MyCoffees.tsx`, `DialInChart.tsx`.

---

## 2d. Water recipe calculator

A sheet opened from the **Water profile** row of the Water card on Brew (also in the Kitchen setup sheet). Inputs: target GH / KH (mg/L as CaCO₃), volume, calcium share of GH, and either **dry salts** (Epsom salt MgSO₄·7H₂O, baking soda NaHCO₃, optional CaCl₂·2H₂O) or **two concentrate bottles** (hardness and buffer). Output is grams to 0.01 g, plus the resulting Mg, Ca, Na, sulfate and chloride in mg/L. It always warns that tap water is not distilled: its minerals add to the dose.

Maths (`src/brew/lib/waterRecipe.ts`): molar masses CaCO₃ 100.09, MgSO₄·7H₂O 246.47, NaHCO₃ 84.01, CaCl₂·2H₂O 147.01 g/mol. GH = mmol/L (Mg + Ca) × 100.09. KH = 0.5 × mmol/L HCO₃⁻ × 100.09 (CaCO₃ neutralises two H⁺, bicarbonate one). The two-bottle mode divides the salt mass by the bottle strength (default 100 g Epsom and 40 g baking soda per kg of solution — a **Kaffe heuristic**, editable; not a published recipe).

Presets, each checked against the primary source:

| Preset | GH | KH | Source |
|---|---|---|---|
| SCA standard (2009) | 68 (calcium hardness, so dosed as CaCl₂) | 40 | SCAA, *Water for Brewing Specialty Coffee*, v. 21 Nov 2009 (TDS 150, range 75–250; calcium hardness 68, range 17–85; alkalinity 40; pH 7.0, 6.5–7.5; sodium 10). [PDF](https://cdn.shopify.com/s/files/1/0561/9102/5336/files/water-standards.pdf) |
| Rao / Perger | 90 | 42 | Scott Rao, [Lotus water drops](https://www.scottrao.com/blog/lotus-water-drops) |
| Hedrick Light & Bright | 60 | 25 | same Rao page |

Not preset, on purpose: Barista Hustle's recipes and "Pretty Good Water", and Hendon's ideal zone. Barista Hustle's pages were not readable (HTTP 402) and secondary sources disagree on their GH / KH, so no number is shown. Hendon, Colonna-Dashwood and Colonna-Dashwood (2014), *The role of dissolved cations in coffee extraction*, J. Agric. Food Chem. 62(21), 4947–4950, [doi:10.1021/jf501687c](https://doi.org/10.1021/jf501687c), reports that the water's ions (not only TDS) change extraction, with magnesium-rich water extracting more; it gives no recipe. The same authors' book *Water for Coffee* was not checked, and its GH / KH units are disputed. Any of these can be typed in as **Custom**.

---

## 3. Competition cluster (Light only)

WBrC / WBC / WAC recipes are written for **one coffee, one roast, one room**. Kaffe uses them to **calibrate the Light row**, not to clone a stage routine.

### World Brewers Cup

Compulsory competition coffee sits roughly **Agtron 60–80** (Medium). Open-service winners are almost always **Light**.

| Year | Champion | Brewer | Dose / water | Ratio | Temp | Time | In Kaffe |
|---|---|---|---|---|---|---|---|
| 2013 | James McCarthy (US) | Kalita Wave | 24 g / 380 g | 1:15.8 | just off boil | ~3:30 | **Kalita · column** |
| 2016 | Tetsu Kasuya (JP) | V60 | 20 g / 300 g | 1:15 | 92 °C | ~3:30 | **V60 · 4:6** acid or sweet |
| 2017 | Chad Wang (TW) | V60 | 15 g / 250 g | 1:16.7 | 92 °C | ~2:00 | **V60 · one-pour center** |
| 2018 | Emi Fukahori (CH) | GINA | 17 g / 220 g | 1:12.9 | 80 → 95 → 80 °C | ~3:30 | **Clever · 80/95/80** (GINA maps to Clever) |
| 2019 | Jia-Ning Du (CN) | Origami | 16 g / 240 g | 1:15 | 94 °C | ~1:46 | **Origami · three pours, no bloom** |
| 2012 | Matt Perger (AU) | V60 | 12 g / 200 g | 1:16.7 | 97 °C | ~2:20 | Fine grind + stir; same even-extraction school as **Rao spin** |
| 2021 | Matt Winton (CH) | V60 | 20 g / 300 g | 1:15 | 93 then 88 °C | ~2:40 | **V60 · five pours, cooler after bloom** (60 g × 5, no stir) |
| 2022 | Shih Yuan Hsu (TW) | OREA V3 | 14 g / 200 g | 1:14.3 | **70 then 95 °C** | ~2:00 | **OREA · cool first** |
| 2023 | Carlos Medina (CL) | Origami | 15.5–16 g / 250 g | 1:16 | 91 °C | ~2:40–3:00 | **Origami · five pulses** |
| 2024 | Martin Wölfl (AT) | OREA V4 | 17 g / 270 g | 1:15.9 | 93 °C | 2:20–2:25 | **OREA · Wölfl pulses** |
| 2025 | George Peng | SOLO | 15 g / 210 g | 1:14 | 96 °C then 80 °C | 1:45 | **V60 · split-temp** (Solo → V60) |
| 2026 | Nas Jaafar (MY) | UFO V3 on a Switch base | 15 g / 200 g | 1:13.3 | 92 °C | ~2:10 | **Switch · open pour, closed finish** — published round-one routine; finals details may differ |

US Brewers Cup 2025 (Justin Bull, Hario Switch): open first (acid), then closed steep (sweet). **Switch · open first**.

WAC years we do **not** clone as extra chips (same drink family as Stanica / Pop / van Bunnik): Filip Kucharczyk 2016 (81 °C high-dose concentrate), Carolina Garay 2018 (85 °C + room-temp top-up), Paulina Miczka 2017. **Jibbi Little 2022** is kept as its own card — stirred inverted 94 g at 92 °C plus a 150 g bypass at 90 °C, a hot-bypass cup the others do not make — **AeroPress · stirred inverted + hot bypass**. **Tay Wipvasutt 2023** is a different drink (mid-brew grounds + split bypass) — **AeroPress · mid-brew charge**. Full archive: [worldaeropresschampionship.com/pages/recipes](https://worldaeropresschampionship.com/pages/recipes).

Cluster used in code: Light filter **1:14–1:16**, **91–96 °C**, **~1:45–3:00**. Recent winners are **not** on a V60. The V60 card still uses that cluster because the physics (ratio, temp, time) transfers; the pour pattern does not have to.

**Dark has no WBrC corpus.** Those rows are craft.

### World AeroPress Championship

| Year | Champion | Position | Dose | Brew water | Temp | Then |
|---|---|---|---|---|---|---|
| 2024 | George Stanica (RO) | Inverted | 18 g | 100 g (50+50) | 96 °C | Press ~76–79 g, dilute to ~150–165 g |
| 2025 | Némo Pop (AU) | Upright + flow cap | 18 g | 100 g | 84 °C | 70 g bypass at 50 °C |
| 2022 | Jibbi Little (AU) | Inverted | 18 g | 94 g | 92 °C | 35 stirs, press to 2:10, 150 g bypass at 90 °C |

Light AeroPress in Kaffe is a **scaled Stanica**: concentrate + bypass. Medium/dark go upright and cooler (Pop’s direction, daily grind).

### World Barista Championship

Light espresso cluster: about **1:2–1:2.5**, **90–94 °C** group, **25–30 s**. Not kettle-capped.

That cluster is **not** the only espresso card. Anyone with a **PID and flow control** (paddle, needle valve, dimmer, Decent, Gaggiuino) gets timed phases: fill at X ml/s, hold Y bar for Z seconds, then decline. Gaggiuino users also get the exact [SproFiler](https://sprofiler.io/community-profiles) name as a shortcut. Utility profiles (`[UT] Boiler Off`, Cycle, PZ Cal, Tube Fill, FlimsyLC PREP) are calibration, not drinks — we skip them.

Phases follow Decent / IUIUIU / SproFiler write-ups: blooming = fill to 4–5 bar, pump off ~30 s, ramp to 8–9 bar, decline; turbo (Extractamundo) = 8 ml/s to 4.5 bar, soak to 6 g, 3 ml/s capped at 6 bar; Londinium = fast flood, 3 bar until 4–8 g drips, rise to ~8.5 bar, spring decline; Adaptive Light = fill, 0 bar decay soak, 6 s rise, descending tail.

| Script | SproFiler name | What it does | Suggest when |
|---|---|---|---|
| Adaptive Light | `Adaptive for Light Roast` | Descending pressure after a hold. Sweetness/clarity over body. | Light default |
| Blooming | `Blooming espresso` | Long soak, then extract. Pour-over flavours, less sharp sour. | Light + floral |
| Turbo | `Extractamundo Dos!` | 15–20 s, 6 bar cap, paper in the basket. High extraction, low bitterness. | Light + fruit / acid |
| Low–high–low | `Low High Low` | Fast **1:3.5**, needs scales. Lower TDS, fewer harsh notes. | Selectable (Light, harsh lots) |
| Londinium / lever | `Londinium` (Leva 6 / Leva 9 same family) | Spring-lever rise then decline. Syrupy body. | Medium, or body / deep-sweet |
| Adaptive Dark | `Adaptive Dark Roast` | Cooler (~88 °C), slower tail. Creamy Dark. | Dark / heavy |
| Stock 9 bar | `Stock - 9 Bar` | Pump-on Classic feel. You cut the shot. | Selectable, café traditional |
| Filter on espresso | `Filter` | Paper + puck screen, 1:5, dilute ~230 g. | When the Gaggia is the only brewer |

Same-family names we do **not** clone as extra chips: IUIUIU Classic (all-rounder under Londinium/Adaptive), Allonge (blooming lungo), Flimsy / LMD / LowRider / Funky Town (variants or machine-specific).

---

## 4. Community skeletons

Used where the academic paper does not name a dripper and the competition winner used something you may not own.

| Method | Skeleton | Numbers we keep |
|---|---|---|
| V60 | Hoffmann *Ultimate V60 Technique* | 60 g/L idea; bloom ~2×; 60% of the water in by the 1:15 mark; stir N–S / E–W; finish ~3:30 |
| Chemex | Hoffmann V60 adaptation | 30 g : 500 g (1:16.7), 95–100 °C, ~4:10; 3-ply to the spout; rinse hard |
| Hario Switch | Four valve patterns — see §4b | 15 g : 250 g card; mode sets the clock and the open/close script |
| French press | Hoffmann *Ultimate French Press* | 30 g : 500 g; medium (not boulders); break/skim at 4:00; settle ~5–8 min; plunge **to the surface** ([source](https://secure.lamose.com/blogs/recipes/james-hoffmanns-french-press-method-the-better-way), secondary). The classic card's skim at 3:30 before the 4:00 press is a **Kaffe heuristic** |
| Clever | Same hybrid idea as Switch | Fill, steep ~2:00, set on the cup to drain |
| Kalita Wave | Café / older WBrC flat-bottom | Centre pulses, flat bed, slightly longer than a V60 |
| OREA | Wölfl WBrC 2024 + official V4 pulses | 17 g / 270 g, 93 °C, four pours, ~2:20, fast flat bed |
| Cold brew | Hoffmann fridge steep; CCC concentrate | ~1:13, 12–16 h fridge, medium grind; no kettle |
| Moka | Hoffmann moka | Hot fill to the valve, no tamp, medium heat, **off at first blonde** (the ~1:15 time to blonde is a Kaffe heuristic) |
| Phin | Coava | 16 g / 100 g, 202–205 °F (94–96 °C), 30 g at 0:00, to 100 g at 0:45, gravity press on the bed, offset lid, first drip 2:00–2:30 (lift the press gently if nothing by 2:30), done 5:00–6:00, ~68 g in the cup. Grind uses the pour-over band (Kaffe choice) | [Coava](https://coavacoffee.com/brew-methods/phin) |
| Cupping | SCA protocol | 8.25 g / 150 g, 93 °C, 4 min, break and skim |

Hoffmann often says “off boil” for Light. That is a **sea-level** instruction. At altitude it becomes “rolling boil.”

---

### Well-documented community and café recipes (added 2026-09)

Chosen for wide adoption and a primary source with numbers. Recipes whose numbers disagree across sources (Osmotic Flow, Tøllefsen 2015 pour splits, a Hoffmann batch recipe) are left out.

| Brewer | Recipe | Numbers | Source |
|---|---|---|---|
| V60 | Hoffmann *A Better 1-Cup V60* (2023) | 15 g / 250 g, freshly boiled, 50 g bloom + four 50 g pours by 2:00, ~3:00 | Hario USA |
| Kalita / flat | April two pours (Patrik Rolf, WBrC 2019 2nd) | 13 g / 200 g, 94 °C, 2 × 100 g (30 g circles + 70 g centre) | April Coffee Roasters |
| Kalita / pour-over | Tim Wendelboe | 65 g/L, ~60 g stirred bloom; from ~0:30 pour on to ~200 g, keep circling to the full weight (pouring 2–2.5 min), ~1 min drawdown, stir the brew; done ~3:00–3:30. His page is a generic pour-over guide (32.5 g / 500 g, no temperature given), not Wave-specific; the Wave mapping is Kaffe's | [timwendelboe.no](https://timwendelboe.no/pages/how-to-brew-pourover-and-filter-coffee) |
| Chemex | Stumptown | 42 g / 700 g, ~96 °C, 150 g bloom → 450 → 700 g, ~4:00 | stumptowncoffee.com |
| French press | Tim Wendelboe | 65–70 g/L boiling, 4–5 min, stir + skim, press, settle 1–5 min | [timwendelboe.no](https://www.timwendelboe.no/brewing-guides/french-press) |
| Cold brew | Kyoto slow drip | 60 g to ~500 g ice + water (~2/3 ice), ~1 drop / 2 s, 5 h+, dilute. The 120 s load and the valve-open order in the steps are a **Kaffe heuristic**. Hario's own page says 1–3 h, so the 5 h+ comes from the retailer guide | [Coffee Circle](https://coffeecircle.com/en/e/step-by-step-iced-coffee-preparation-with-the-hario-water-dripper) |
| Espresso | Rao allongé | 18 g → ~90 g, ~92 °C, 8–9 bar, 4–4.5 ml/s, no pre-infusion, 30–60 s, ~22–23% PE (the 2 ml/s figure belongs to Decent's Adaptive v2 profile, not the allongé) | [Decent docs](https://decentespresso.com/docs/all_about_rao_allong) |
| Siphon | Sprudge | 35 g / 560 g (1:16), ~93 °C held, stir 0:00 / 0:30, off at 2:00, ~3:30 | Sprudge |
| Siphon | Blue Bottle | 24 g / 300 g, 90 °C, grounds at 0:40, 70 s, 10 stirs, ~3:10 | Blue Bottle via Gota (secondary) |
| Batch brew | SCA Golden Cup | 55 g/L ±10%, 92–96 °C at the grounds, 4–8 min, 2.5–5 cm bed | SCA certified brewer / Moccamaster |
| Batch brew | Scott Rao | 1:16–1:18, coarse, 3–5 cm bed, 6:00–6:30 contact, no bypass under ~4 L | Rao, *Batch Brew Basics* |
| Batch brew | Tim Wendelboe | 32.5 g / 500 g (65 g/L), stir when dripping starts, stir the carafe | timwendelboe.no |

Siphon is treated as **immersion** in After brew and uses the HCG steep band (siphon 375–800 µm); batch brew is **percolation** on the pour-over band (filter machine 300–900 µm). No source splits siphon or batch by roast; Medium / Dark rows follow the other brewers’ cooler, coarser direction.

## 4b. Hario Switch valve patterns

Closed = immersion. Open = V60 percolation. The same 15 g : 250 g card can be four different drinks. Championship and shop scripts we keep:

| Mode | Valve | Source | What it does |
|---|---|---|---|
| **Steep + release** | Closed the whole steep, open to drain | Hoffmann daily driver | Forgiving, more body. Suggested for Dark, heavy/sweet, or naturals that clog. |
| **Closed bloom → open pour** | Closed bloom, then open for the rest | Emi Fukahori, WBrC 2018 champion; MAME shops | Clarity and consistency. Suggested for Light + fruity / bright / juicy / floral. |
| **Super Hybrid** | Closed bloom → open mid pours → closed last (cool 70–80 °C) → open drain | Tetsu Kasuya 2025 Super Hybrid; Bøen / Zhang competition shape | Sweetness and body without a harsh finish. Suggested default for Light without a loud acid goal. |
| **Closed first, open last** | Closed bloom + first pour (~60%), open last pour | Common shop hybrid (the “closed first pour, open last” pattern) | More body than Fukahori, more clarity than a full steep. Suggested for Medium washed. |
| **Double immersion** | Closed pulse, drain, closed pulse, drain | Ryan Wibawa, WBrC 2024 3rd (Switch) | Two short immersions (he used 86 °C then 92 °C). Cleaner than one long steep. Selectable; not the auto pick. |

The UI defaults from roast style + flavor + process (`suggestedSwitchMode`). You can override; the card keeps the pick you tapped.

---

## 4c. Flavor-mapped competition recipes

Same chip pattern as the Switch, only where a published recipe actually claims a cup. We do **not** invent a “blueberry V60.”

### AeroPress (WAC) — temperate water is a real cluster

WAC winners repeatedly drop brew temperature to **keep sweetness and cut bitterness**, then **temper the cup** with cooler bypass or a cooler serve.

| Recipe | Script | Flavor it aims at | Suggest when |
|---|---|---|---|
| **Stanica, WAC 2024** | Inverted, ~96 °C, 18 g / 100 g, dilute | Fruit / acid | Light + fruity / bright / juicy — including juicy + light-sweet |
| **Pop, WAC 2025** | Upright, **84 °C brew**, **70 g bypass at 50 °C** already in the carafe | Sweet / defined | Medium, Dark, or body / deep-sweet |
| **Merikanto, WAC 2021** | Inverted, **80 °C**, 18 g / 200 g, gentle, no bypass | Sweet-sour, low astringency | Light + floral / winey, or light-sweet without a fruit word |
| **van Bunnik, WAC 2019** | Inverted 30 g / 100 g, 40 s, dilute, serve ~60 °C | Acid + sweet together | Selectable; not the auto pick |
| **Wipvasutt, WAC 2023** | 16 g in, **2 g more at 0:45**, press, room-temp then hot bypass | Aroma / Kenya-like | Selectable; not the auto pick |

Pop and Merikanto are the “temperate water” recipes. Lock their published temperatures — do not add the usual +1 °C acid nudge on top of 80–84 °C.

### V60

| Recipe | Script | Flavor |
|---|---|---|
| Hoffmann Ultimate | Bloom, 60% pour, stir | Balanced / daily. Dark or heavy. |
| Kasuya 4:6, **larger** first pour | First 40% then three equal pours | Bright / juicy. Light + acid. |
| Kasuya 4:6, **smaller** first pour (his WBrC 2016 cup) | Same, less water in pour 1 | Honey / sweet. Light-sweet or Medium. |
| Peng WBrC 2025, adapted | 96 °C bloom + mid, **80 °C** last pour | Floral / clean finish. Light + floral. |
| Rao spin | Aggressive bloom spin, two pours, 4:00–4:30 | Even / high extraction. Light + clean. |
| Hedrick double bloom | 45 g, 90 g, fast centre pour, no swirl | Clear on gassy lots. Light Rest still degassing (≤10 days), or winey. |
| Hoffmann Japanese iced | 60% hot onto 40% ice in the server | Flash-chill / bright. Select when you want a cold cup — not fridge cold brew. |

Kasuya’s lever is pour size, not a new dripper. The V60 card temperature (and the fruit-hotter-than-body nudge) stays unless you pick Peng.

### Gassy vs degassed (the pick, not a lock)

Light Rest is still blooming through day 10. Championship no-bloom / turbo cards stay on the chip list; the **suggested** pick dumps gas until the lot is degassed.

| Method | Still blooming (Light ≤10 d, Medium ≤6 d) | Degassed Light + juicy / floral |
|---|---|---|
| V60 | Hedrick (45 s + 45 s bloom when gassy) | 4:6 acid / Peng / Rao |
| Switch | Super Hybrid (40 s closed bloom; 60 s while still degassing is a Kaffe heuristic) | Fukahori (washed acid) or Bull (acid natural) |
| Origami | Medina five pulses | Du (no bloom) |
| Espresso | Blooming | Extractamundo turbo / Adaptive Light |
| OREA | Hsu if the process clogs; else Wölfl | Hsu (natural / floral / winey) or Wölfl |
| Clever | Full steep (or GINA if floral/sweet) | Short steep for washed acid |
| AeroPress | `standard` (new; `classic` restored, Tuned only) | pour all the water, stir ~3 s, plunger in and pull up slightly (vacuum), wait 60 s, press gently until the hiss (~1:10). Guide: 16–18 g, water to the 4 mark at 185 °F (85 °C); the help center says stir 10 s | AeroPress · Signature Brew, [Getting started](https://aeropress.com/pages/how-to-use) |
| Kalita / Chemex / FP | McCarthy / Hoffmann — already bloom or immerse | Same |

Do **not** stack altitude + acid + hard-density finer clicks on a gassy paper or puck bed. Honey and anaerobic clog like a natural.

Skipped as redundant: Domatiotis 2014 and Tøllefsen 2015 (standard V60 pulses), Perger 2012 (same even-extraction school as Rao; needs a sieve at home).

### French press / Clever / cold brew

Fewer championship scripts, still a real fork: Hoffmann settle vs classic 4:00; long vs short Clever steep; fridge ready vs 1:8 concentrate.

### Chemex / Moka / cupping

One cited skeleton each — Hoffmann Chemex, Hoffmann moka, SCA cupping. The card still shows so you can see the credit and clone it. We do not invent a second fork.

---

## 4d. Everyday vs tuned

Competition scripts are the wrong default for a daily cup, so every method with techniques has exactly one **Everyday** technique (`everyday: true` in `brewCatalogue.ts`) and the recipe card switches between it and the **Tuned** pick (`suggestedTechniqueId(..., mode)`).

- **Tuned** is the logic in §4c, unchanged.
- **Everyday** keeps the coffee-specific numbers from `recommendBrew`: dose, cup ratio, grind, and a single kettle temperature (with the usual acid / heavy nudges and the altitude cap). The daily technique contributes its steps and its time only; any dose, ratio, grind or temperature profile it might carry is ignored. An explicitly picked technique always wins over the mode.
- A saved coffee stores its own choice (`Coffee.techniqueMode`, included in the export / import pack); otherwise the global `kaffe.brewStyle` preference applies. Unset means Tuned, so existing users see no change. The first-run welcome asks "How do you like to brew?" and sets the global value.
- After a sour, bitter or weak cup on Everyday, when the tuned technique is a different one, the taste card offers to switch back.

### Everyday = standard routines

Everyday is the **standard** routine for each brewer, not a championship or enthusiast one (those stay under Tuned). The routine sets the **step structure** (bloom, number of pours, timings); the **amounts** come from the coffee-tuned dose and water that `recommendBrew` already computes, so a guide's own ratio or temperature is **not** copied into the recipe (guide numbers are listed here only). Pour-over routines have no spoon stir; a gentle swirl is allowed (Switch). Sources were read on their official pages; where a maker's guide could not be read, the routine is a plain conventional one labelled **Kaffe heuristic**.

| Method | Everyday technique | Routine | Source |
|---|---|---|---|
| V60 | `standard` (new) | bloom 3x dose (45 g on 15 g) 30–45 s, pour to 60%, pour to total; no stir. Guide: 15 g / 250 g, 92–94 °C, 2:30–3:00 | Hario UK, [How to brew with the V60](https://www.hario.co.uk/blogs/news/how-to-brew-coffee-with-hario-v60-coffee-dripper) |
| Hario Switch | `standard` (new) | closed bloom 3.3x dose (50 g on 15 g) 30 s, fill closed, open at 2:00, gentle swirl. Guide: 15 g / 250 g, 92–94 °C | Hario UK, [How to brew with the V60 Switch](https://www.hario.co.uk/blogs/news/how-to-brew-with-the-hario-v60-switch) |
| Kalita | `standard` (new) | bloom 3x dose (60 g on 20 g) 30–45 s, rest in two circular pours; no stir. Guide: 20 g / 320 g, 195–205 °F as printed (≈ 91–96 °C) | Kalita USA, [The Kalita pour-over method](https://kalitausa.com/blogs/news/brew-like-a-pro-the-kalita-pour-over-method-for-exceptional-coffee) |
| Chemex | `standard` (new) | small bloom ~30 s (size ~2x dose is a **Kaffe heuristic**; the guide gives none), then slow circular pours in two steps. The guide gives no ratio, temperature or time | CHEMEX, [Classic series instructions](https://chemexcoffeemaker.com/pages/classic-series-product-support) |
| AeroPress | `classic` (reused, relabelled) | upright, pour, brief stir, press at 1:00. Guide: 16–18 g, 185 °F (85 °C), stir ~3 s, plunger in, wait 60 s, press slowly (the help center says stir 10 s) | AeroPress, [Getting started](https://aeropress.com/pages/how-to-use) |
| Moka | `standard` (new) | water to the safety valve, funnel filled and not pressed, **low** heat, off once it has all risen. The guide uses room-temperature water; Kaffe keeps the tuned hot-fill temperature | Bialetti, [Moka Express](https://www.bialetti.com/it_en/moka-express.html) |
| Origami | `daily` (reused, relabelled) | bloom ~2x dose (3x when gassy), pour to 60%, pour to total; no stir | **Kaffe heuristic · standard Origami** (no official guide read; ORIGAMI's own site only shows a guest roaster's recipe) |
| OREA | `daily` (reused, relabelled) | same as Origami | **Kaffe heuristic · standard OREA** (no official OREA guide found) |
| Clever | `standard` (new) | all the water, lid, steep ~3:00, drain on the cup; no stir | **Kaffe heuristic · standard Clever** (no manufacturer guide found) |
| French press | `standard` (new) | all the water, one gentle stir, 4:00, press slowly, pour out | **Kaffe heuristic · standard French press** (the Bodum pages could not be read; their published method stirs, skims and brews 4 min) |
| Espresso | `standard` (new) | prepared puck, flat 9 bar, stop at the yield (ratio and time from the coffee's tuned numbers) | **Kaffe heuristic · standard espresso** |
| Siphon | `sprudge` (unchanged) | Sprudge's 1:16, stir at 0:00 / 0:30, off at 2:00. Hario's own guide (17 g / 250 g, stir 3–5 times, 70 s, three firm stirs) also stirs | Sprudge siphon guide (existing citation); Hario UK siphon guide read for comparison |
| Batch brew | `sca` (unchanged) | machine brews, stir the carafe | SCA Golden Cup / certified brewer (existing citation) |
| Cupping | `sca` (unchanged) | 8.25 g / 150 g, 93 °C, 4 min, break and skim | SCA cupping protocol (existing citation) |
| Phin | `coava` (unchanged) | Coava's phin routine | Coava (existing citation) |
| Cold brew | `rtd` (unchanged) | fridge steep, filter, no stir step | Hoffmann, fridge steep (existing citation; no manufacturer guide applies) |

The earlier Everyday picks were the Hoffmann Ultimate V60 (with a spoon stir), Hoffmann Chemex, Hoffmann moka, Hoffmann Switch daily driver, a Café-pulses Kalita, a Classic 4:00 French press and the SproFiler Stock 9 Bar espresso. They remain selectable under Tuned or as an explicit technique.

### Difficulty badge

`techniqueDifficulty(steps)` (`src/brew/lib/techniqueDifficulty.ts`) reads the built steps. **Kaffe heuristic** — there is no published scale. Points: one per bloom/pour beyond two, one per separate swirl / stir card, one per valve action (open, close, flip), two for a bypass (a pour after the press or valve opens), two for a second kettle temperature (measured from the temperatures named in the setup and action cards). **Easy** is up to 2 points, **Medium** up to 5, **Advanced** more. `everydaySkips` compares the tuned and Everyday steps to say what Everyday leaves out (second temperature, bypass, valve moves, extra swirls / stirs, extra pours).

---

## 5. Cards in `recommendBrew`

Wanted temperatures are sea-level. Open-kettle methods are then capped (§2). Doses are a single-cup (or Chemex/FP carafe) starting point.

| Method | Light | Medium | Dark |
|---|---|---|---|
| V60 | 15 g · 1:16 · 96 °C · 2:45 · med | 15 g · 1:16.7 · 93 °C · 2:35 · med | 15 g · 1:17 · 90 °C · 2:20 · med |
| Kalita Wave | 15 g · 1:16 · 96 °C · 3:00 · med | 15 g · 1:16.5 · 93 °C · 2:50 · med | 15 g · 1:17 · 90 °C · 2:35 · med-coarse |
| Origami | 15.5 g · 1:16 · **91 °C** · 2:40 · med (Medina) | 15 g · 1:16 · 93 °C · 2:35 · med | 15 g · 1:16.5 · 90 °C · 2:25 · med |
| Chemex | 30 g · 1:16.7 · 96 °C · 4:10 · med | same, 93 °C | 30 g · 1:17 · 90 °C · 3:50 · med-coarse |
| Switch | 15 g · 1:16.7 · 96 °C · 2:45 · med | 15 g · 1:16.7 · 93 °C · 2:45 · med-coarse | 15 g · 1:16.7 · 90 °C · 2:30 · med-coarse |
| Clever | 15 g · 1:16.7 · 96 °C · 3:00 · med | 15 g · 1:16.7 · 93 °C · 3:00 · med-coarse | 15 g · 1:17 · 90 °C · 2:45 · med-coarse |
| AeroPress | 15 g · 1:6 brew + 1:5 bypass · 96 °C · inverted | 15 g · 1:14.7 · 93 °C · upright | 15 g · 1:15.3 · 85 °C · upright |
| French press | 30 g · 1:16.7 · 96 °C · 9:00 (Hoffmann settle) | same, 93 °C | 30 g · 1:16.7 · 90 °C · 4:00 (no long settle) |
| OREA | 17 g · 1:15.9 · **93 °C** · 2:20 · med (Wölfl) | 16 g · 1:16 · 93 °C · 2:45 · med | 16 g · 1:16.5 · 90 °C · 2:35 · med |
| Cold brew | 60 g · 1:13.3 · fridge · **16 h** · med | 60 g · 1:13.3 · 14 h · med-coarse | 60 g · 1:13.3 · 12 h · med-coarse |
| Moka | 18 g · 1:10 fill · 96 °C · ~1:15 to blonde · med-fine | 18 g · 1:9 · 93 °C | 18 g · 1:8 · 90 °C · fine |
| Espresso | 18 g · 1:2.3 · 93 °C group · 28 s | 18 g · 1:2 · 92 °C · 27 s | 18 g · 1:2 · 90 °C · 25 s |
| Cupping | 8.25 g · 1:18.2 · **93 °C SCA** · 4:00 · med-coarse (all styles) | same | same |

Steps are in `buildSteps`. They scale bloom and pour weights with the dose.

---

## 5b. Pour window, instant actions and motions (timer)

Each built-in step can carry optional timer fields (`kind`, `fromG`, `toG`, `pourEndS`, `motion`; see `BrewStep` in `src/brew/lib/brewCatalogue.ts`). They are not part of a shared link or an imported recipe; those carry text only.

- **One ending.** Every built-in recipe closes with exactly one "Finish" step, last in the list. A recipe that already ends on a lift, press, serve or stop action keeps that action's time and cue kind under the title Finish (one short line visible, the longer why behind its (i) as `note`); any other recipe gets a Finish at the end of the brew. The timer then offers Rate and Measure (the after-brew sheet). Structure and copy only: no amount, temperature or time changes.
- **Pour window.** When a recipe publishes when a pour must be done, that time is used (Hoffmann Ultimate V60: 60% by 1:15, 100% by 1:45; Wölfl-style "in 10 s" AeroPress pours; Wendelboe Kalita "done pouring by ~2:15"). Otherwise the window is the grams to pour at **5 g/s, a Kaffe heuristic for a gooseneck kettle** (minimum 5 s), cut so at least 5 s are left before the next card. The timer shows "Pour to X g, finish by m:ss", a live scale target (linear from the previous reading to X g) and, after the window, "Wait" with a countdown to the next step.
- **Pour rate indicator (Kaffe heuristic).** On pour and bloom steps of pour-over and hybrid methods the timer shows "Pour speed ≈ X ml/s · about N s for this pour": grams to pour divided by the pour window, rounded to **0.5 ml/s** (minimum 0.5). **1 g of brewing water is taken as 1 ml**, so the number is the same in g/s and ml/s; the default 5 g/s above is the same heuristic. It is shown to every user, scale or not, and hidden for immersion, cold brew, pressure (espresso, moka) and cupping, and on instant actions. With a scale connected the live flow (the scale's smoothed 1 s window) is shown beside the target; the on-pace / faster / slower verdict is the existing pour-coach hint (above), not a second cue.
- **Timer cues and accessibility.** Once per step change (and once at pour-to-wait and at the end) the timer vibrates and updates a polite `aria-live` region ("Pour to 150 grams", "Wait", "Done"); the opt-in **Voice** toggle (default off, saved in the browser) also speaks the same text with the Web Speech API in the app language (`en-US`, `es-419` where a voice is installed; silent where speech is missing). iOS Safari only speaks once speech has started inside a tap, while cues fire from the clock: the first tap or key press in the timer (and **Start**) speaks a silent line to unlock them, and a speech engine that iOS left paused (screen locked, app in the background) is resumed before each cue. On iPhone and iPad, speech also follows the silent switch, so the voice picker there says to turn silent mode off; where Safari supports it, the unlock also sets the page's audio session to "playback", which may let cues through in silent mode. The voice picker lists the voices of the person's own device. It suggests Google's voices first when the device has them (Chrome desktop, Android; Spanish: "Google español de Estados Unidos" first), since some other engines read Spanish text with English number rules; elsewhere (Safari, iOS) it suggests the region's standard voices (Paulina, Mónica, Samantha…), Latin American Spanish first. **＋ Add voices…** at the end of the list opens a checklist of every other voice installed on the device (Apple's character and classic voices included; only macOS sound-effect voices such as Bubbles or Zarvox are hidden), each with a ▶ sample: tick one, a few or all and they join the list. Added voices and the chosen voice are remembered per language; removing the voice in use falls back to the first suggested one. Labels read "Name — Region" (Apple's "Reed (Spanish (Mexico))" shows as "Reed — México"). Numbers are spelled out in the app language before speaking; a picker with a Test button saves your choice per language, and a hint explains how to install a Latin American voice when none exists. **Large type** and **High contrast** toggles are saved too; high contrast starts on when the system asks for `prefers-contrast: more`.
- **Screen stays on.** The phone's screen is held on (Screen Wake Lock) from the moment the timer opens until it closes: Prep, running, paused and the drawdown. It is asked again when you come back to the page, when the browser drops it, and on the next touch or key if a request was refused. Battery guard (**product choices, not coffee science**): after **10 minutes** without a touch or key it is let go when the clock is not running, or when the recipe is longer than **30 minutes** (cold brew); the count restarts on Start, Pause, the end of the clock and coming back to the page, and the next touch, key or Start takes the lock again. Where the browser has no wake lock, or refuses it (some do on low battery), the phone follows its own auto-lock. `src/shared/lib/wakeLock.ts`, `src/brew/hooks/useScreenAwake.ts`.
- **Instant actions** (lift the dripper, open or close the Switch valve, heat off, flip, set the Clever on the cup) are shown as one event row, not a card with a countdown.
- **Technique motions** (swirl, N-S then E-W stir, circular stir, spiral, centre pour, press, flip, break the crust, skim, open / close the valve, lift off the heat, pour into the cup) show a small animation of the brewer; with reduced-motion enabled a static arrow diagram is shown. A step without its own `motion` gets the default for its kind (`stepMotion`): bloom = swirl on drippers (spiral elsewhere), pour = spiral, stir = N-S then E-W, swirl / press / flip / open / close / remove as named, serve = pour into the cup. Recipes override the default where the kind is too generic (French press break = break the crust, skim = skim, cupping break = break, siphon / Chemex / batch stir = circular stir, cold brew decant = pour into the cup, Fukahori's cut = close). Only wait, and the pours of espresso, cold brew, moka, batch and cupping, have none. So the same kind of step animates the same way in every recipe.

- **Scale sync (BOOKOO Themis, Decent, Acaia, DiFluid Microbalance, Felicita).** BOOKOO is built from the official spec; the other four are community-tested (protocols from open-source community notes and the Decent Scale API doc, not yet confirmed on hardware; reports welcome as GitHub issues; sources in `THIRD_PARTY_NOTICES.md`). With a scale connected over Web Bluetooth (Chrome/Edge, desktop or Android; BOOKOO service 0x0FFE), the pour window shows live grams against the linear target above. A Kaffe heuristic: on track is within max(8 g, 6% of that pour) of the target; beyond it the hint says pour faster or slow down, and at the target it says stop. "Start timer on first pour" starts the clock when more than 2 g land after a tare. All local; nothing is sent anywhere.
- **Rescale to the weighed dose (scale only).** In Prep, "Use {g} g" takes the dose on the scale. Every pour and bloom target (and so the live scale line) is multiplied by weighed ÷ recipe dose, so the ratio is kept ("15 g → 16.2 g · pours rescaled, 1:16.7 kept"); times and the text of the steps stay as written. Pour-over, hybrid, immersion, cold and cupping round to whole grams; espresso keeps 0.1 g. Without a scale nothing changes. A weighed dose more than **10 % off the recipe** shows a warning (**Kaffe heuristic**: grind and timing were set for the recipe dose). A weighed dose under **0.5×** or over **2×** the recipe's is refused with an explanation (**Kaffe heuristic**: a wrong reading or the wrong recipe), and "Use" is disabled once the timer has started. The step text follows too: gram amounts in the written detail that match the recipe's pour amounts or targets are rewritten to the live (rescaled or shifted) ones (`src/brew/lib/scale/detailGrams.ts`). `doseRescale` / `rescaleSteps` in `src/brew/lib/scale/doseRescale.ts`.
- **Re-target after a pour (scale only, suggestion).** When a pour ends (the wait phase) more than the coach tolerance (max(8 g, 6% of the pour), the same **Kaffe heuristic** as above) away from its target, the timer offers "Shift remaining pours": the next pour starts from the grams you have and the pours still to come are scaled together so the total stays. Past the total, or on the last pour, nothing can be re-aimed (the former only warns). It is never applied without a tap. `retarget` in `src/brew/lib/scale/pourCoach.ts`.
- **Slow-pour warning (scale only, Kaffe heuristic).** In a pour-over / hybrid pour, three seconds in, a measured flow under **half** of the target rate above ("Pouring slowly: 1.5 ml/s against a target of 4") is flagged. `isSlowPour` in `src/brew/lib/pourRate.ts`.
- **Actual numbers in the brew log (scale only).** The timer keeps the scale readings on the brew clock. On "Taste" the journal entry gets `actual`: the weighed dose (the recipe's if not weighed), the water that ended on the scale, the ratio and the time. For pour-over and hybrid brews the drawdown is only recorded when it can be seen. **Automatic** (dripper alone on the scale): after the last pour's scheduled end the weight must fall at least **2 g** below its peak, and the **drawdown ends** when it falls by less than **0.3 g/s for 3 s** (flow measured over 1.5 s of readings, so 0.1 g resolution and ~10 Hz jitter do not matter; a gap in readings restarts the count; **Kaffe heuristic**). With brewer and server both on the scale the weight stays flat after the last pour, so nothing is detected and no `drawdownS` is stored. **Manual:** the timer's last wait phase (and the final card) has a "Drawdown done" button for pour-over and hybrid; the tap wins over detection. `drawdownS` is the time from the last pour's end to the end of the drawdown and `timeS` the time from the start at that moment. Other methods use the time the brew was closed. My coffees shows "On the scale" beside the recipe. Old entries and brews without a scale have no `actual`. `src/brew/lib/scale/drawdown.ts`.
- **Drawdown grind hint (pour-over only, Kaffe heuristic).** Next to the taste-based "Next brew" suggestion, the newest brew's end time from the start (`actual.timeS`, only when a drawdown was measured or tapped) is compared with the recipe's total time: more than **20 %** and at least **20 s** long → "a click or two coarser", the same amount short → "a click or two finer". Hybrids, immersion, espresso, cold brew, batch and phin are ignored. No published threshold backs these numbers; draw time is also moved by dose, agitation, filter and bean age, so it is a second opinion, never applied for you. `src/brew/lib/drawdownHint.ts`.

## 6. Extrapolation from the roast (honest, small)

There is **no** published “Castillo + Light Sweet + L1.6 → this V60 pour.” Nudges are craft, signed the same way as the roast model, and shown in the Why copy.

| Input | Nudge |
|---|---|
| Flavors `fruity` / `bright` / `juicy` / `floral` / `winey` | +1 °C wanted (then cap); **no grind shift** (finer would raise extraction and lower perceived acidity); pour-over −10 s |
| Flavors `body` / `deepSweet` | −2 °C; one step coarser; +15 s |
| Hard density or small seed | one step finer **unless still blooming on paper** |
| Soft density or large seed | one step coarser |
| Natural / honey / anaerobic | one step coarser on paper; does not stack on the gassy coarsen |
| Rest, day 0–2 | still degassing; 3× bloom, 45–60 s; one step coarser if the bed domes |
| Rest Light, day 3–10 | **still good, still blooming**. Defaults dump gas — see the matrix below. Paper / puck beds do **not** grind finer for altitude / acid / density while gassy. Altitude only grinds finer when the kettle is **under 92 °C**, not at 2 000 m. Net grind shift is capped at −2 / +2 steps (filter methods: at most +1 finer). Overriding to Bull / Du / turbo / short Clever adds a warning |
| Rest Light, day 11–21 | still good; bloom can shorten toward 2× |
| Rest Light, day 22–35 | aging — faster drawdown, click finer if it races; freeze leftover |
| Rest Light, day 36+ | fading. Medium / dark windows are shorter (good through ~16 / ~10) |
| RTD, day 1–3 | planned window |
| RTD, day 4+ | warn: front-loaded flavour is usually gone |

Do **not** recommend a fresher bag at day 10. Rao: air-roaster coffee often wants 1–4 weeks. Filter “acceptable” is commonly cited through ~35 days. GCC: Nano Rest needs *more* rest than drum, not less.

### Dose and ratio (user-editable)

Ratio is **strength**. Grind is **extraction** (and, on a percolation bed, flow). Liang 2021: at immersion equilibrium, PE ~21% regardless of ratio — ratio then only sets TDS.

| Change | Water / steps | Grind (pour-over, batch, espresso, moka) | Time |
|---|---|---|---|
| Bigger dose, same ratio | water = dose × ratio; bloom 2–3× dose | deeper bed → **coarser** (clicks move with bed; the grind word jumps ~1 step at 1.45× card dose) so it does not stall | pour-over scales ~dose^0.4 |
| Smaller dose | same | shallower bed → **finer** (≤0.7×) | shorter |
| Tighter ratio (e.g. 1:16 → 1:14) | less water | **finer** — less solvent, keep PE | same target |
| Looser ratio | more water | **coarser** — more solvent | same target |
| Switch / Clever | water follows ratio | drain is a paper bed → **same coarsen / fine as pour-over** | card time |
| Immersion / cupping / cold brew / AeroPress | water follows ratio | **no grind shift** from dose/ratio (Liang: equilibrium PE) | card time (hours for cold brew) |

The card dose/ratio are the method default. Editing them recomputes every pour weight in the steps.

A `.kpro` import reads Kaffe `profile_description` (origin · variety · process · metres · brew · style, `Flavor:`, `Cup: Rest|RTD`) and `recommended_level`. Other designers still yield style from level and brew from the short name (`F-` / `E-` / `C-`).

### Brewer size

Some brewers hold less than a big cup needs (an AeroPress Original takes ~295 ml, water and grounds together). Brew sizes are set per method on the Cup card (**Brewer size**: a preset, **My own…** with 100–3000 ml, or **No limit**) and kept on this device. AeroPress starts at the Original (295 ml); the other sized brewers start at No limit. Kaffe keeps the cup and the dose you asked for, and fits the brew inside the brewer:

- `fit = floor(0.95 × brewer ml − 1.0 × coffee g)`: wet grounds displace ~1 ml per g (bean solids ~1.2 g/ml plus trapped gas) and 5 % of the brewer stays empty for bloom, stir and press. **Kaffe heuristic.**
- If the brew water is more than `fit`: brew water = `fit`, and the excess is added to the bypass (the cup total does not change). The recipe ends with a **Top up** pour step (a pour step, so the timer and scale weigh it) unless the technique already has its own bypass step. The top-up uses the kettle's temperature; a technique's own bypass temperature still wins.
- The concentrate never goes below **1:5** (brew water / coffee). Below that the bed does not wet evenly; the WAC bypass recipes brew about 1:5 to 1:6. **Kaffe heuristic.** If even 1:5 does not fit, the dose is split into the smallest number of equal rounds that do, the card shows one round, and a warning says how many rounds to make.
- Grind and time are left alone; Kaffe does not invent an extraction correction for the stronger concentrate.

Example: AeroPress Original (295 ml), 23 g coffee, 350 g cup: brew 257 g (1:11), top up 93 g.

Saved recipes adapt the same way: their stored numbers are kept and only what you brew changes (the brew pours scale with the water, the recipe's own bypass pour grows, or a Top up step is added).

| Brewer | Sizes (ml, water + grounds) | Source |
|---|---|---|
| AeroPress | Go 237 (8 oz), Original / Clear 295 (10 oz), XL 590 (20 oz) | aeropress.com/pages/compare-aeropress |
| French press | Bodum Chambord 3-cup 350, 4-cup 500, 8-cup 1000, 12-cup 1500 | Bodum |
| Clever Dripper | Small 296 (10 oz), Large 500 (18 oz nominal, ~500 ml practical) | Clever / retailer specs |
| Hario Switch | 200, 360 (by volume; model numbering differs between listings) | Hario practical capacity |
| Siphon | Hario Technica TCA-2 240, TCA-3 360, TCA-5 600 | Hario |

---

## 7. Rest vs RTD on the cup

Same *intent* as the roast model ([ROAST-MODEL.md](ROAST-MODEL.md)), but the **drinkable window is longer than KL’s 3–5 day peak label** — especially Light on a Nano.

| | Rest | RTD |
|---|---|---|
| Designed for | Degassing in the bag | Drink **1–3 days** |
| Brew default day | 4 | 2 |
| Light still good | Through ~**21 days**; day 10 is normal | Front-loaded; usually hollow after day 4 |
| Bloom | Long (3×, 45–60 s) while it still foams — often through day 10 on Light | Short; RTD already dumped CO₂ in the roast |

KL Rest 3–5 days is when the cup *starts* to settle, not when it dies. Official: [Rest](https://kaffelogicjp.com/en/pages/rest), [RTD](https://kaffelogicjp.com/en/pages/kl-rtd). Fluid-bed: [Green Coffee Collective Nano 7 guide](https://greencoffeecollective.com/blogs/learn/kaffelogic-nano-7-guide). Air-roaster rest: [Rao, *Resting roasts*](https://www.scottrao.com/blog/restingbeans).

---

## 7b. After brew: what the extraction is computed on

$$
\mathrm{PE} = \frac{\mathrm{TDS}\times m}{\mathrm{dose}}
$$

$m$ depends on the brewer (Liang et al. 2021 measured **2.48 ± 0.19 g/g** retained in a drained bed; Barista Hustle):

| Basis | Methods | $m$ |
|---|---|---|
| Immersion | French press, Clever, Switch steeps, AeroPress, cupping, cold brew, siphon | **all the water** (+ bypass). The liquid left in the grounds is as strong as the cup, so the weighed cup is not asked for. |
| Percolation | V60, Kalita, Origami, Chemex, OREA, batch brew, moka, Switch open-pour | the drained cup — default **water − 2 g × dose** (+ bypass). Weigh it if you can. |
| Shot | Espresso | the weighed shot (+ dilution for Filter-on-espresso). |

The chart’s ratio diagonals are labelled by the **poured** ratio ((water + bypass) ÷ dose) and drawn on the same basis, so a default reading sits on its own line. Strength box: **SCA** 1.15–1.35% TDS or **European (ECBC)** 1.20–1.45%, both 18–22% PE. Rao’s spin V60 (published 22–24.5%) and the turbo shot get their own extraction window so the app does not call its own recipe “over”.

Measure at room temperature, zero the meter with your brew water, filter espresso samples. Brix × 0.85 is an approximation (independent tests put the factor ~0.83–0.90 across strengths).

Espresso rests longer than filter (Light: gassy to ~day 14, good to ~30). Pressure pushes CO₂ through the puck; the day counts are café practice, not a paper.

**Water.** SCA’s standard targets ~150 mg/L TDS, ~68 mg/L calcium hardness and **~40 mg/L alkalinity**. High-alkalinity tap water buffers acids and flattens Light / acid cups — the card warns. The Water profile row is by effect (recipe, soft, hard), not a lab reading.

## 8. Limits

- Preview. Taste is last.
- **Light** competition calibrates Light filter / espresso only. Medium is SCA + compulsory-coffee adjacent. **Dark is craft.**
- WBrC 2024–25 winners used OREA / SOLO, not a V60. We keep a V60 card because people own one.
- No water chemistry (ppm, Ca/Mg). Medina specified ~65 ppm; we do not.
- Grind stays a five-step word. The Grind card (and Kitchen setup) can search a grinder (Honest Coffee Guide charts, ~210 mills; one-letter typos and squashed model codes still match) and we print **starting clicks**. Zero is burrs touching. Each HCG band is already that method — **medium sits near the middle of the V60 / steep / espresso window**, not the fine edge. Light V60 starts **medium**; acid flavors do not change it. On pour-over / Switch / Clever / espresso / moka the click number also follows **dose vs this card** (full immersion does not — Liang). Most 1Zpresso mills read as rotation.number.tick, ZP6 and ZP6 Special as number.tick. If another setting works better on your mill, see *Grinder numbers* below. Not a lock — burr wear and bean density move the number. On espresso the picker lists only espresso-capable mills: filter-only models (Timemore C2 / C3 / C3S non-ESP, Baratza Encore, Fellow Ode, 1Zpresso ZP6 / JX, Hario Mini Mill…) are hidden even though HCG extrapolates an espresso band for them. Filter methods list every mill. Cera+ CGE01 has no HCG chart; its clicks are an estimate from the maker’s 20 µm step (HCG micron ranges ÷ 20).
- After brew takes a **measured** Brix or TDS. We do not invent a TDS target.
- Flavor / variety nudges are **not** a paper. They will be wrong for some lots.
- Moka and espresso are different machines. Moka is not a cheap espresso.

### Grinder numbers

**Your correction.** Kaffe keeps, per grinder, the difference between the setting that works for you and its own number, in the grinder's own units. It is added on every brewer, grind word, dose and coffee. One press is one notch: one click, ring number, tick or letter, or half a number on numbered and turn-and-number dials (the notch size is a **Kaffe heuristic**). It may go past the chart's range. Only the burr-safe stop (or the mill's zero) holds it; Kaffe has no data on any mill's coarsest stop, so there is no upper limit. Tasted cups add their move on top. Picking a saved coffee does not change it.

**Corrected starting numbers.** The catalogue is kept as generated; changes are listed in `src/brew/lib/grinders.corrections.ts`. A shift applies to the V60 band only, because the published settings are for pour-over. Where the start falls inside the published range is a **Kaffe heuristic**. The links are as recorded in [research/grinder-settings.md](research/grinder-settings.md).

| Mill | Medium V60 before → now | Published | Source |
|---|---|---|---|
| Comandante C40 MK4 | 21 → 24 clicks | 24–27 | [cupnote.com](https://cupnote.com) |
| Timemore C2 | 18 → 15 clicks | 13–16 | [honestcoffeeguide.com](https://honestcoffeeguide.com/timemore-c2) |
| Baratza Encore ESP | 21 → 24 | 23–25 | [pouroverpro.com](https://pouroverpro.com) |
| 1Zpresso ZP6 | "3 clicks" → 4.0 | 4.0–5.0 | [caferatio.com](https://caferatio.com) |
| 1Zpresso ZP6 Special | "4 clicks" → 4.5 | 4.0–5.0 | [caferatio.com](https://caferatio.com) |

**ZP6 units.** The chart writes these dials as number.tick ([ZP6](https://honestcoffeeguide.com/1zpresso-zp6-grind-settings/), [ZP6 Special](https://honestcoffeeguide.com/1zpresso-zp6-special-grind-settings/)), which were shown as whole clicks. Kaffe counts ten ticks per number, read from the chart using every digit 0–9.

Other mills keep their chart position: the published figures agree with it, disagree with each other, or are missing.

**Corrections saved up to 1.9** (the −3…+3 offset) show the number 1.9 showed, on every brewer, grind word and dose, for as long as you do not change them: each step still counts as 7% of that brewer's own range, from the chart position (without the corrected V60 start). The first press of − or + moves the number on the brewer in use by one notch; a typed number shows exactly. From then on it is a normal correction: every other brewer shows Kaffe's own number (with the corrected V60 start) plus the difference you now have on the brewer in use. **Those other brewers can move by much more than one notch from what they showed before**, so check the number when you change brewer. "Use" goes to Kaffe's number and "Restore" brings the old offset back as it was.

ZP6 and ZP6 Special showed no true number, so their offset counts from the new start, in the notches it moved a medium V60.

An offset inside a saved coffee follows the same rule. It is used only when that grinder has none of its own, and the first such coffee you pick keeps it for the grinder. If another coffee of the same grinder stores 0, it is not kept for the grinder: it shows only while its own coffee is in use. Journal brews keep the setting they taught.

**Backup.** Corrections are stored under `kaffe.grinderCorrection.v2`; the old `kaffe.grinderOffset.v1` is left as it was, so an older version of the app still reads it. Restoring with replace writes the file's corrections; a file without any (1.9 or older) leaves this device's. Merge does not write corrections, like other per-device settings.

---

## References

### Academic (extraction, temperature, cupping)

1. Lockhart, E.E. / SCA. *The Coffee Brewing Handbook* and Golden Cup: ~55 g/L, 18–22% PE, 90–96 °C at the grounds. SCA certified brewer spec: 92 °C within the first minute, never exceed 96 °C. [SCA certified home brewer](https://sca.coffee/certified-home-brewer)
2. Batali, M.E., Ristenpart, W.D. & Guinard, J.-X. (2020). Brew temperature, at fixed brew strength and extraction, has little impact on the sensory profile of drip brew coffee. *Scientific Reports*, 10, 16450. 87 / 90 / 93 °C at matched TDS/PE. [https://doi.org/10.1038/s41598-020-73341-4](https://doi.org/10.1038/s41598-020-73341-4)
3. Frost, S.C., Ristenpart, W.D. & Guinard, J.-X. (2020). Effects of brew strength, brew yield, and roast on the sensory quality of drip brew coffee. *Journal of Food Science*. TDS/PE dominate; roast still moves attributes. [https://doi.org/10.1111/1750-3841.15326](https://doi.org/10.1111/1750-3841.15326)
4. Liang, J., Chan, K.C. & Ristenpart, W.D. (2021). An equilibrium desorption model for the strength and extraction yield of full immersion brewed coffee. *Scientific Reports*, 11, 6904. Equilibrium PE ~21%; $K$ insensitive to roast, grind, and 80–99 °C; ratio sets TDS. [https://doi.org/10.1038/s41598-021-85787-1](https://doi.org/10.1038/s41598-021-85787-1) · [SCA write-up](https://sca.coffee/sca-news/25/issue-17/how-strong-is-the-coffee-youre-cupping-new-model-captures-the-equilibrium-extraction-nature-of-full-immersion-brewing-992ht)
5. Specialty Coffee Association. Cupping protocol: 8.25 g / 150 mL, 93 °C, 4 min, break and skim. [SCA cupping standards](https://sca.coffee/research/coffee-standards)

### Water

- SCAA (2009). *Water for Brewing Specialty Coffee*, standard v. 21 Nov 2009. [PDF](https://cdn.shopify.com/s/files/1/0561/9102/5336/files/water-standards.pdf)
- Rao, S. Lotus water drops: Rao / Perger 90 GH / 42 KH; Hedrick Light & Bright 60 / 25. [https://www.scottrao.com/blog/lotus-water-drops](https://www.scottrao.com/blog/lotus-water-drops)
- Hendon, C.H., Colonna-Dashwood, L. & Colonna-Dashwood, M. (2014). The role of dissolved cations in coffee extraction. *J. Agric. Food Chem.* 62(21), 4947–4950. [https://doi.org/10.1021/jf501687c](https://doi.org/10.1021/jf501687c)

### Altitude

6. Boiling point vs elevation, barometric table (e.g. 1 800 m → 94.0 °C). [Deleze table](https://www.deleze.name/marcel/en/physique/TemperaturesEbullition/table_temperature-en.html). ISA + Antoine fit $T_{\mathrm{boil}}\approx 100-h/300$.
7. Perfect Daily Grind (2018). How elevation affects brew temperature. Tamas Erdélyi: at 1 524 m you have lost ~5.5 °C; at Bogotá / Cuzco grind finer and/or use pressure. [https://perfectdailygrind.com/2018/10/how-does-elevation-affect-your-ideal-coffee-brew-temperature/](https://perfectdailygrind.com/2018/10/how-does-elevation-affect-your-ideal-coffee-brew-temperature/)

### Competition

8. Medina, C. (2023). World Brewers Cup. Origami, ~16 g / 250 g, 91 °C, five 50 g pulses. Recap: [Slow Pour Supply](https://www.slowpoursupply.co/blogs/brew-recipes/recipe-recap-carlos-medina-s-representing-chile-world-brewers-cup-champion-recipe) · [Cup Timer](https://www.cup-timer.com/en/recipe/carlos-medina-wbrc-2023)
9. Wölfl, M. (2024). World Brewers Cup. OREA V4, 17 g / 270 g, 93 °C, ~2:20. [Cup Timer](https://www.cup-timer.com/en/recipe/martin-wolfl-wbrc-2024) · [OREA V4 guides](https://www.orea.uk/guides-v4)
10. Peng, G. (2025). World Brewers Cup. SOLO, 15 g / 210 g, 96 °C then 80 °C, pours at 0:00 (30 g) / 0:30 (to 120 g) / 1:10 (to 210 g), drawdown to 1:45. All secondary write-ups, none Peng's own post: [Slow Pour Supply](https://www.slowpoursupply.co/blogs/journal/2025-world-brewers-cup-champion-george-pengs-solo-dripper-recipe) · [Sprudge](https://sprudge.com/how-to-brew-coffee-like-the-2025-world-brewers-cup-champion-338576.html) · [Honest Coffee Guide](https://honestcoffeeguide.com/brew-recipes/george-jinyang-peng-2025-wbc/)
11. Stanica, G. (2024). World AeroPress Championship. Inverted, 18 g / 100 g at 96 °C, dilute. [WAC recipe](https://worldaeropresschampionship.com/pages/1st-george-stanica-romania-2024)
12. Pop, N. (2025). World AeroPress Championship. Upright, 18 g / 100 g at 84 °C + 70 g bypass at 50 °C. [WAC recipe](https://worldaeropresschampionship.com/pages/1st-nemo-pop-australia-2025)
12b. Merikanto, T. (2021). World AeroPress Championship. Inverted, 18 g / 200 g at **80 °C**, gentle agitation. [WAC / AeroPress](https://aeropress.com/blogs/blog/wac)
12c. van Bunnik, W. (2019). World AeroPress Championship. Inverted 30 g / 100 g, ~40 s, dilute, serve ~60 °C. [WAC recipes](https://worldaeropresschampionship.com/pages/recipes)
12d. Kasuya, T. (2016). World Brewers Cup. 4:6 method: first 40% sets acid vs sweet (more water in pour 1 = more acidity). [Kurasu write-up](https://kurasu.kyoto/blogs/kurasu-journal/2016-world-brewers-cup-champion-tetsu-kasuya)
12e. Wang, C. (2017). World Brewers Cup. V60, 15 g / 250 g, 92 °C, one centre pour, ~2:00. [Cup Timer](https://www.cup-timer.com/en/recipe/chad-wang-wbrc-2017)
12f. McCarthy, J. (2013). World Brewers Cup. Kalita Wave, 24 g / 380 g, column / low agitation, ~3:30. [Sprudge](https://sprudge.com/meet-the-worlds-best-brewer-james-mccarthy-brewers-cup-champ-38672.html)
12g. Hsu, S. Y. (2022). World Brewers Cup. OREA, 14 g / 200 g, first pour 70 °C then 95 °C. [Cup Timer](https://www.cup-timer.com/en/recipe/shih-yuan-hsu-wbrc-2022)
12h. Du, J. N. (2019). World Brewers Cup. Origami, 16 g / 240 g, 94 °C, three pours, no bloom, ~1:46. [Gota](https://gota.cafe/en/recipes/origami-m/origami-m-du)
12i. Bull, J. (2025). US Brewers Cup. Hario Switch, percolation first then steep. [Barista Magazine](https://www.baristamagazine.com/justin-bull-rebounds-to-win-u-s-brewers-cup/)
12j. Wipvasutt, T. (2023). World AeroPress Championship. 16 g + 2 g mid-brew, 89 °C, split bypass. [WAC recipe](https://worldaeropresschampionship.com/pages/1st-tay-wipvasutt-thailand-2023)
13. World Barista Championship 2024–25 open-service espresso recipes (cluster: ~1:2–1:2.5, 90–94 °C). World Coffee Events / competitor disclosures.
13b. SproFiler community profiles for Gaggiuino (Adaptive Light/Dark, Blooming espresso, Extractamundo Dos!, Londinium, Leva, Low High Low, Stock 9 Bar, Filter 2.1). [sprofiler.io/community-profiles](https://sprofiler.io/community-profiles)

### Community (Hoffmann and SCA-shaped)

14. Hoffmann, J. *The Ultimate V60 Technique*. Bloom, 60% pour, stir. [YouTube](https://www.youtube.com/watch?v=AI4ynXzkSQo)
14b. Rao, S. V60: bloom spin, two pours, 20 g / 330 g, ~97 °C, 4:00–4:30. [Hario UK](https://www.hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-scott-rao)
14c. Hedrick, L. *The Last V60 Recipe You'll Ever Need*: 15 g / 225 g, ~92–93 °C, 45 g bloom, +45 g at 0:30, +135 g fast centre pour at 1:00, drawdown 2:00–2:30. [YouTube](https://www.youtube.com/watch?v=PNFVCmxBjQQ) (numbers checked against secondary write-ups: [A Cup of Stories](https://acupofstories.com/brew/v60/hedrick), [Pourist](https://pourist.app/en/recipes/lance-hedrick-one-and-done)). The longer 45 s / 90 s waits on a gassy lot are a **Kaffe heuristic**, not Hedrick's.
14d. Hoffmann, J. Japanese iced filter: 65 g/L, 60% hot / 40% ice in the server. [YouTube](https://www.youtube.com/watch?v=PApBycDrPo0)
15. Hoffmann, J. Chemex as a V60 adaptation, 30 g / 500 g, ~4:10. Write-up: [timer.coffee](https://www.timer.coffee/recipes/chemex/james-hoffmann-chemex-recipe/)
16. Hoffmann, J. Hario Switch daily driver, 15 g / 250 g, ~2:00 steep, open ~2:15. [YouTube](https://www.youtube.com/watch?v=QjIvN8mlK9Y)
16b. Fukahori, E. Switch shop recipe (MAME): closed bloom, then open centre pour, 14 g / 200 g at ~93 °C, pour ends ~1:10, total ~2:20 ([coffeenotes](https://www.coffeenotes.fyi/recipe/hario-switch-emi-fukahori), secondary). Her WBrC 2018 routine was different — a GINA at 17 g / 220 g, 80 / 95 / 80 °C (the Clever card here). Recap: [European Coffee Trip](https://europeancoffeetrip.com/emi-fukahori-world-brewers-cup-2018-champion/)
16c. Kasuya, T. Super Hybrid 2025: 20 g / 300 g, ~40 s closed bloom, open mid pours, closed ~45 s cool (70–80 °C) last steep, open ~2:55, done ~3:30. [RoastAroma write-up](https://roastaroma.com/blog/tetsu-kasayas-evolved-hybrid-recipe-v2-super-hybrid-sneaky-recipe) (secondary; Kasuya's own video not checked). The 60 s closed bloom on a still-degassing lot is a Kaffe heuristic.
16d. Wibawa, R. Double immersion on a Switch, 15 g / 220 g, 100 g at 86 °C (40 s closed), then 120 g at 92 °C. WBrC 2024 3rd. [Hario Europe interview](https://hario-europe.com/blogs/hario-community/interview-with-ryan-wibawa-switch-recipe)
17. Hoffmann, J. *The Ultimate French Press Technique*, 30 g / 500 g, break crust, settle, plunge to the surface. [YouTube](https://www.youtube.com/watch?v=st571DYYTR8)
18. Hoffmann, J. Moka: hot fill to the valve, no tamp, off at first blonde. Secondary: [Blue Bottle](https://blog.bluebottlecoffee.com/posts/bialetti-moka-pot), [Open Culture summary](https://www.openculture.com/2022/12/how-to-make-coffee-in-the-bialetti-moka-pot-the-ultimate-techique.html). The ~1:15 time to blonde is a **Kaffe heuristic** (hot-fill estimate); no source gives it. Primary video link not verified.
18c. Coava. Phin brew guide: 16 g / 100 g, 202–205 °F, 30 g at 0:00 and to 100 g at 0:45, first drip 2:00–2:30, done 5:00–6:00. [Coava](https://coavacoffee.com/brew-methods/phin)
18b. Hoffmann, J. Cold brew: ~75 g / 1 L, fridge ~12 h, finer than “boulders.” [Facebook/recipe notes](https://www.facebook.com/jameshoffmanncoffee/videos/everything-i-learned-about-cold-brew-coffeehere-is-the-recipe-if-youd-like-to-gi/2009932969795608/) · Counter Culture 1:8 concentrate. [CCC guide](https://counterculturecoffee.com/blogs/counter-culture-coffee/guide-to-cold-brew)

### Rest / RTD (roast side, used for drink day)

19. Kaffelogic. Rest (peak 3–5 days). [https://kaffelogicjp.com/en/pages/rest](https://kaffelogicjp.com/en/pages/rest) · RTD (drink 1–3 days). [https://kaffelogicjp.com/en/pages/kl-rtd](https://kaffelogicjp.com/en/pages/kl-rtd)
20. Green Coffee Collective. *Kaffelogic Nano 7* — community advice that Nano roasts want **more** rest than drum. Treat as craft: Wang & Lim (2014, *Food Res. Int.*) found fast, hot roasts degas *faster* at equal roast degree. [https://greencoffeecollective.com/blogs/learn/kaffelogic-nano-7-guide](https://greencoffeecollective.com/blogs/learn/kaffelogic-nano-7-guide)
21. Rao, S. *Resting roasts: is fresher better?* Air / fluid-bed: often **1–4 weeks**, not 3–5 days. [https://www.scottrao.com/blog/restingbeans](https://www.scottrao.com/blog/restingbeans)

**Coach recipe check (Kaffe heuristic).** A recipe proposed by the AI coach is checked against the spread of the method's own starting cards (`BASE`, above) widened by a margin (ratio ±12%, water −5 / +4 °C, dose ×0.5 to ×2.5, one grind word either side) and clamped to hard limits (dose 5–80 g, water 60–100 °C, cold brew 2–25 °C). Outside the window it gets a warning, never a silent change. Details: `docs/AI-COACH.md`.
