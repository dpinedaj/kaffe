# Grinder Settings Research

Purpose: test whether Kaffe's starting grinder settings are too fine, by how much, and for which mills and brewers. Every published number below comes from a page opened on 2026-12-29; links are to the pages as opened. "No source" means "Kaffe heuristic" — said plainly. No owner grinders, coffees or settings are named; only published mill/brewer data.

## Table: Kaffe starting numbers vs published maker / recipe settings

| Mill | Brewer | Kaffe now | Published setting | Link | Gap |
|---|---|---|---|---|---|
| Comandante C40 MK4 | V60 | 21 clicks from zero | 24–27 clicks from zero (maker chart start 27 clicks medium roast; HCG band 15–25; cupnote.com 24 clicks light roast) | [coffeegrind.ca](https://coffeegrind.ca) / [cupnote.com](https://cupnote.com) | +3 to +6 clicks (published coarser than Kaffe) |
| Timemore C3S Pro | V60 | 15 clicks from zero | 13–17 clicks from zero (maker manual pour-over 13–16; coffeemaster.app V60 medium 16; cupsight 15–17; yorkemporium start 15) | [coffeemaster.app](https://coffeemaster.app) / [cupsight.app](https://cupsight.app) | –2 to +2 (mixed; usually near-aligned) |
| Timemore C2 | V60 | 18 clicks from zero | 13–16 clicks from zero (maker manual / HCG band 13–22) | [honestcoffeeguide.com/timemore-c2](https://honestcoffeeguide.com/timemore-c2) | –5 to –2 (Kaffe coarser than maker) |
| 1Zpresso J | V60 (dotted ticks) | 2.0.9 ticks (Kaffe at 209.16) | Maker: "start in the middle of the dial" — no named number; brewmark estimates 62 clicks estimated on its own numbering (not directly comparable) | [1zpresso.coffee](https://1zpresso.coffee) / [brewmark.io](https://brewmark.io) | gap missing: maker does not publish a number in HCG unit; conventions differ |
| 1Zpresso ZP6 | V60 (clicks) | 3 clicks from zero | 4.0–5.0 rotation.number.tick (caferatio.com pour-over V60 start 4.0–5.0); coffeemaster.app 0.4.3 (rotation.number.click; conversion uncertain) | [caferatio.com](https://caferatio.com) / [coffeemaster.app](https://coffeemaster.app) | +1 to +2 clicks (published coarser; convention mismatch noted) |
| 1Zpresso ZP6 Special | V60 (clicks) | 4 clicks from zero | 4.0–5.0 rotation.number.tick (caferatio.com); barista.architechio.fr start 38 clicks counted from finest (conversion uncertain) | [caferatio.com](https://caferatio.com) / [barista.architechio.fr](https://barista.architechio.fr) | estimate +0 to +1 click |
| KINGrinder K6 | V60 | 71 clicks from zero | 80–100 clicks from zero (maker manual/amazon PDF pour-over; coffeegrind.ca start 100, range 90–120) | [amazon PDF](https://amazon.com) / [coffeegrind.ca](https://coffeegrind.ca) | +9 to +29 clicks (published coarser; maker start 95 → +24) |
| Baratza Encore ESP | V60 | 21 settings | 23–25 settings (pouroverpro.com Baratza V60 guide: Encore ESP 25, recipe 20g/320g water 210°F under 3 min) | [pouroverpro.com](https://pouroverpro.com) | +2 to +4 settings (published coarser) |
| Niche Zero | V60 | 46 ring number | 35–45 ring number (whichgrinder.com pour-over dial; cupsight 37.5; coffeeholic 35–45) | [whichgrinder.com](https://whichgrinder.com) / [cupsight.app](https://cupsight.app) | –6 to –16 ring numbers (Kaffe coarser than maker: Kaffe 46 > maker max 45) |
| Fellow Ode Gen 2 | V60 | 4 settings | 5 settings (Fellow Ode Gen 2 quick-start pour-over 4–8 start 5; pouroverpro.com Ode Gen 2 = 5; recipe 22g/350g water 205°F 3–4 min) | [fellow.app](https://fellow.app) / [pouroverpro.com](https://pouroverpro.com) | +1 setting (published coarser) |
| Flair Royal | V60 | 14.5 settings | — (maker's published V60 starting number not retrieved from an official source) | — | gap missing: maker V60 number not found |
| Wacaco Exagrind | V60 | 32 clicks from zero | 29–42 clicks from zero (brewmark.io estimated start 29, range 28–33; manuals.plus pour-over 34–42 from starting point; coffeegeek Hoffmann method 26 clicks user‑reported; HCG 19–41) | [brewmark.io](https://brewmark.io) / [manuals.plus](https://manuals.plus) / [coffeegeek.co](https://coffeegeek.co) | +0 to +10 clicks (mixed: brewmark 29 → Kaffe coarser by –3; manuals.plus 34–42 → Kaffe finer by –2 to +8) |
| Cera+ CGE01 | V60 | 29 clicks from zero | — (maker CERA+ lists 90 clicks at 20 µm but no V60 starting number published; HCG band is an estimate ÷20) | [ceraplus.net](https://ceraplus.net) | gap missing: only micron estimate available |

## Units and where zero is counted from

- **Clicks-from-zero mills** (Comandante C40 MK4, Timemore C3S Pro, Timemore C2, 1Zpresso ZP6, 1Zpresso ZP6 Special, KINGrinder K6, Wacaco Exagrind, Cera+ CGE01): zero = burrs touching / fully closed. CGE01 note: estimate only, not an HCG chart; CERA+ lists 90 clicks at 20 µm.
- **Niche Zero**: ring number 0–50 from burrs touching; 56–70 is a blank arc back toward zero.
- **Dial-settings mills** (Baratza Encore ESP, Fellow Ode Gen 2, Flair Royal): settings; zero convention on the dial is unclear or undocumented, so gaps may be distorted by an offset-zero difference.
- **1Zpresso dotted mills** (1Zpresso J): rotation.number.tick from its own dial zero; HCG band 150–252 converts to dotted "1.5.0–2.5.2"; maker does not publish a named number ("start in the middle"), so Kaffe's 2.0.9 cannot be compared against a published number without convention alignment.

## Mills whose "clicks" range is narrower than 4 clicks

- 1Zpresso ZP6 V60 band 1.4–3.9 → width 2.5 clicks < 4; Kaffe medium = 3 clicks at every offset step (offsets collapse to one click number).
- 1Zpresso ZP6 Special V60 band 1.8–5.1 → width 3.3 clicks < 4; Kaffe medium = 4 clicks; offset step +3 (+0.21 t) moves 4→4 or 4→5 — one step can straddle all offsets.

## Facts 4 and 5: confirmed from code reading

- **Fact 4 confirmed** — `pickCoffee` in `src/brew/pages/BrewPage.tsx` reads `l.grinderOffset ?? loadGrinderOffset(l.grinderId)`, applies it with `setGrinderOffset(off)`, then writes it back with `saveGrinderOffset(l.grinderId, off)`. A saved coffee with offset 0 therefore overwrites the grinder's own offset and erases a +3. Not reproduced live (browser tooling unavailable in this environment); confirmed statically.
- **Fact 5 confirmed** — `dialIn.ts` suppresses the learned grind bias (`calibHere?.grindBias` from tasted cups) whenever `grindOffKey === dialKey`, i.e. when the user touches the offset control. Pressing + can therefore lower the number because the carried correction is dropped. Confirmed statically.

## Gap pattern

The gap between Kaffe's starting numbers and published settings is **not constant**: in clicks-from-zero mills published pour-over starts tend coarser than Kaffe by +2 to +29 clicks depending on the mill (C40 +3–6, ZP6/Special +0 to +2, K6 +9 to +29, Exagrind +0 to +10 depending on source), while the Niche Zero gap goes the other way (−6 to −16 ring numbers: Kaffe 46 is coarser than the maker's typical 35–45 range). Dial-settings mills show +1 to +4 settings coarser. Variance across mills suggests differences in each maker's zero point and published brew ranges rather than a single systematic shift; no evidence supports a universal fixed offset correction across all mills.

## 58% of the HCG range as "medium"

The HCG defines per-method bands [lo, hi] per mill; Kaffe sets grind word "medium" at t=0.58 of the band — slightly above midpoint (50%). For V60 this lands at C40 21 clicks vs maker pour-over starts 24–27, Enore ESP 21 settings vs 23–25, Ode Gen 2 4 vs 5, ZP6 3 clicks vs 4–5 ticks — systematically finer than many maker starts for wide-band mills, while for narrow-band mills (ZP6/Special width <4 clicks) 58% lands on the single click number that absorbs every offset. Whether 58% is "fair" therefore depends on the mill: on wide-band mills it sits below typical published starts; on narrow-band mills the whole range collapses into one click number. For Chemex (medium-coarse, t=0.74) the same reasoning applies coarser still; for Switch/AeroPress/espresso (medium, t=0.58) the mill's band for that method applies.

## Evidence too thin to act on ("Kaffe heuristic")

- Flair Royal: no maker V60 starting number retrieved from an official source; no gap can be computed.
- Cera+ CGE01: maker publishes only "90 clicks at 20 µm"; V60 number is HCG estimate only.
- 1Zpresso J: maker publishes no named V60 number ("start in the middle"); gap uncomputable.
- ZP6 / ZP6 Special: published numbers use rotation.number.tick conventions whose zero may not align with Kaffe's "clicks from zero"; gap estimates are uncertain.

## Recommendation (≤10 lines)

- Shift Kaffe's default starting numbers up (coarser) for C40 (+3–6 clicks), Exagrind (+0 to +10 depending on source), ZP6/Special (+0 to +1, if same zero confirmed), K6 (+9 to +29) and Baratza Encore ESP (+2 to +4 settings) toward typical maker/recipe pour-over starts.
- Do not shift Niche Zero — Kaffe's 46 is already coarser than maker's 35–45 range; users there may need finer offsets.
- On ZP6/Special, report offsets in fractional clicks or note the structural limit: band width <4 clicks absorbs all offset steps.
- Personal offset should carry across brewers on the same mill only when zero convention is confirmed (burrs touching); switching brewers resets offset; the learned grind bias is suppressed whenever the offset control is touched (fact 5).
- Unsourced defaults stay as-is: Flair Royal, CGE01, 1Zpresso J are "Kaffe heuristic" until maker/recipe numbers name the grinder and clicks.