// Reader-facing summary of docs/BREW.md and docs/ROAST-MODEL.md — keep it in step with those docs.

export type ScienceTopic = "brew" | "roast";
export interface ScienceRef { id: string; text: string; url?: string }
export interface ScienceRefGroup { title: string; refs: ScienceRef[] }
export interface ScienceSection { id: string; title: string; body: string[]; refs: string[] }
export interface ScienceTab { intro: string; sections: ScienceSection[]; groups: ScienceRefGroup[]; limits: string[] }

/** Shared by both locales so a ref id always points at the same source. */
const REF_URL: Record<string, string> = {
  // Brew
  "sca-golden-cup": "https://sca.coffee/certified-home-brewer",
  "scaa-water-2009": "https://cdn.shopify.com/s/files/1/0561/9102/5336/files/water-standards.pdf",
  "rao-water": "https://www.scottrao.com/blog/lotus-water-drops",
  "hendon-2014": "https://doi.org/10.1021/jf501687c",
  "batali-2020": "https://doi.org/10.1038/s41598-020-73341-4",
  "frost-2020": "https://doi.org/10.1111/1750-3841.15326",
  "liang-2021": "https://doi.org/10.1038/s41598-021-85787-1",
  "liang-2021-sca": "https://sca.coffee/sca-news/25/issue-17/how-strong-is-the-coffee-youre-cupping-new-model-captures-the-equilibrium-extraction-nature-of-full-immersion-brewing-992ht",
  "sca-cupping": "https://sca.coffee/research/coffee-standards",
  "boil-table": "https://www.deleze.name/marcel/en/physique/TemperaturesEbullition/table_temperature-en.html",
  "pdg-2018": "https://perfectdailygrind.com/2018/10/how-does-elevation-affect-your-ideal-coffee-brew-temperature/",
  "medina-2023": "https://www.slowpoursupply.co/blogs/brew-recipes/recipe-recap-carlos-medina-s-representing-chile-world-brewers-cup-champion-recipe",
  "wolfl-2024": "https://www.cup-timer.com/en/recipe/martin-wolfl-wbrc-2024",
  "peng-2025": "https://www.slowpoursupply.co/blogs/journal/2025-world-brewers-cup-champion-george-pengs-solo-dripper-recipe",
  "stanica-2024": "https://worldaeropresschampionship.com/pages/1st-george-stanica-romania-2024",
  "pop-2025": "https://worldaeropresschampionship.com/pages/1st-nemo-pop-australia-2025",
  "merikanto-2021": "https://aeropress.com/blogs/blog/wac",
  "van-bunnik-2019": "https://worldaeropresschampionship.com/pages/recipes",
  "kasuya-2016": "https://kurasu.kyoto/blogs/kurasu-journal/2016-world-brewers-cup-champion-tetsu-kasuya",
  "wang-2017": "https://www.cup-timer.com/en/recipe/chad-wang-wbrc-2017",
  "mccarthy-2013": "https://sprudge.com/meet-the-worlds-best-brewer-james-mccarthy-brewers-cup-champ-38672.html",
  "hsu-2022": "https://www.cup-timer.com/en/recipe/shih-yuan-hsu-wbrc-2022",
  "du-2019": "https://gota.cafe/en/recipes/origami-m/origami-m-du",
  "bull-2025": "https://www.baristamagazine.com/justin-bull-rebounds-to-win-u-s-brewers-cup/",
  "wipvasutt-2023": "https://worldaeropresschampionship.com/pages/1st-tay-wipvasutt-thailand-2023",
  "sprofiler": "https://sprofiler.io/community-profiles",
  "hoffmann-v60": "https://www.youtube.com/watch?v=AI4ynXzkSQo",
  "hario-v60": "https://www.hario.co.uk/blogs/news/how-to-brew-coffee-with-hario-v60-coffee-dripper",
  "hario-switch": "https://www.hario.co.uk/blogs/news/how-to-brew-with-the-hario-v60-switch",
  "kalita-wave": "https://kalitausa.com/blogs/news/brew-like-a-pro-the-kalita-pour-over-method-for-exceptional-coffee",
  "chemex-brew": "https://chemexcoffeemaker.com/pages/classic-series-product-support",
  "aeropress-how-to": "https://aeropress.com/pages/how-to-use",
  "bialetti-moka": "https://www.bialetti.com/it_en/moka-express.html",
  "rao-v60": "https://www.hario.co.uk/blogs/hario-ambassadors/hario-v60-recipe-interview-with-hario-ambassador-scott-rao",
  "hedrick-bloom": "https://www.youtube.com/watch?v=PNFVCmxBjQQ",
  "hoffmann-iced": "https://www.youtube.com/watch?v=PApBycDrPo0",
  "hoffmann-chemex": "https://www.timer.coffee/recipes/chemex/james-hoffmann-chemex-recipe/",
  "hoffmann-switch": "https://www.youtube.com/watch?v=QjIvN8mlK9Y",
  "fukahori-switch": "https://europeancoffeetrip.com/emi-fukahori-world-brewers-cup-2018-champion/",
  "kasuya-super-hybrid": "https://www.youtube.com/results?search_query=tetsu+kasuya+super+hybrid+2025",
  "hoffmann-french-press": "https://www.youtube.com/watch?v=st571DYYTR8",
  "hoffmann-cold-brew": "https://www.facebook.com/jameshoffmanncoffee/videos/everything-i-learned-about-cold-brew-coffeehere-is-the-recipe-if-youd-like-to-gi/2009932969795608/",
  "ccc-cold-brew": "https://counterculturecoffee.com/blogs/counter-culture-coffee/guide-to-cold-brew",
  "wac-archive": "https://worldaeropresschampionship.com/pages/recipes",
  // Shared by both tabs
  "kl-rest": "https://kaffelogicjp.com/en/pages/rest",
  "kl-rtd": "https://kaffelogicjp.com/en/pages/kl-rtd",
  "gcc-nano7": "https://greencoffeecollective.com/blogs/learn/kaffelogic-nano-7-guide",
  "rao-resting": "https://www.scottrao.com/blog/restingbeans",
  // Roast
  "hernandez-2007": "https://doi.org/10.1016/j.jfoodeng.2005.12.041",
  "hernandez-2008": "https://doi.org/10.1016/j.jfoodeng.2007.12.009",
  "baggenstoss-2008": "https://doi.org/10.1021/jf800327j",
  "van-boekel-2006": "https://doi.org/10.1016/j.biotechadv.2005.11.004",
  "kamal-2021": "https://doi.org/10.22161/ijhaf.5.3.1",
  "randriani-2016": "https://doi.org/10.22302/iccri.jur.pelitaperkebunan.v32i3.241",
  "kornman-2017": "https://royalcoffee.com/the-relationship-between-water-activity-and-the-maillard-reaction-in-roasting/",
  "rao-dtr-2016": "https://www.scottrao.com/blog/2016/8/25/development-time-ratio",
  "rao-espresso-2017": "https://www.scottrao.com/blog/roasting-for-espresso-vs-filter",
  "hilder-boosts": "https://community.kaffelogic.com/viewtopic.php?t=279",
  "kl-core-profiles": "https://www.kaffelogic.com/pages/profiles",
  "fnq-rest": "https://community.kaffelogic.com/viewtopic.php?t=228",
  "kl-fan-default": "https://kaffelogicjp.com/en/pages/uneven-roasting",
  "kl-fan-load": "https://kaffelogicjp.com/en/pages/studio_fanprofile",
  "kl-ref-load": "https://kaffelogic.atlassian.net/wiki/spaces/RWK/pages/11698443/Reference+load+size",
  "kl-fan-community": "https://community.kaffelogic.com/viewtopic.php?t=196",
  "kl-profiles-census": "https://kl-profiles.com/",
  "sca-cva": "https://sca.coffee/value-assessment",
};

function ref(id: string, text: string): ScienceRef {
  const url = REF_URL[id];
  return url ? { id, text, url } : { id, text };
}

/* ------------------------------------------------------------------ */
/* English                                                             */
/* ------------------------------------------------------------------ */

const BREW_EN: ScienceTab = {
  intro:
    "Brew gives you a starting card, not a lock. It is built from the extraction research first, then published competition recipes, then trusted community recipes where competition is silent — and your own taste has the last word.",
  sections: [
    {
      id: "extraction",
      title: "Strength, extraction and temperature",
      body: [
        "Coffee science describes a cup by two numbers, not by the dripper: **strength** (how much coffee is dissolved, TDS) and **extraction** (how much of the grounds ended up in the cup, PE). The classic Golden Cup target is about **55 g/L** (~1:18), **18–22%** extraction, with water at the grounds of **90–96 °C**.",
        "Temperature mostly works as a speed knob. A UC Davis panel found **87, 90 and 93 °C** barely changed the taste once extraction was matched with grind and time. Another UC Davis study found full-immersion brews settle near **21%** extraction whatever the roast, grind, ratio or temperature (**80–99 °C**); heat only changes how fast you get there, and the ratio sets strength.",
        "So Kaffe picks a method recipe, sets the temperature you would want at sea level, caps it at your local boil, and only then spends any shortfall on grind, time or a slightly tighter ratio.",
      ],
      refs: ["sca-golden-cup", "batali-2020", "frost-2020", "liang-2021"],
    },
    {
      id: "altitude",
      title: "Your kitchen altitude",
      body: [
        "An open kettle cannot get hotter than your local boiling point, which drops about **1 °C every 300 m**: boil ≈ 100 − altitude/300 °C. That gives about **95.0 °C** at 1 500 m, **94.0 °C** at 1 800 m and **91.4 °C** at 2 600 m; weather moves it by about ±0.5 °C. Kaffe aims the kettle no higher than 1 °C under local boil and tells you to pour at a rolling boil instead of printing 96 °C when you can’t reach it.",
        "It does **not** grind finer just because a sea-level card is out of reach. At 2 000 m the kettle sits near 92 °C — Kasuya’s published 4:6 temperature and inside the SCA band. Grind, time and ratio only move once the kettle falls under the SCA **92 °C** floor (above about 2 400 m, like Bogotá or Cuzco): for every 3 °C short, pour-over gets about **+20 s**, immersion **+40 s**, a ~7% tighter ratio and one grind step finer (two at most; filter methods cap total finer at one). Those sizes are an estimate; your After brew reading closes the rest.",
        "Kitchen altitude is its own setting, separate from the farm metres on the bag. Espresso is pressurized, so a 93 °C group still works up high; on a moka only the fill water is capped.",
      ],
      refs: ["boil-table", "pdg-2018", "batali-2020", "sca-golden-cup"],
    },
    {
      id: "competition",
      title: "Championship recipes",
      body: [
        "World Brewers Cup, AeroPress and Barista champions write for one coffee, one roast and one room, and almost always a **Light** roast. Kaffe uses them to calibrate its Light cards — around **1:14–1:16**, **91–96 °C** and **~1:45–3:00** for filter — and keeps each champion’s published temperature on the card. These cards stay cited and read-only; Edit makes your own copy.",
        "Filter champions on the list include McCarthy 2013 (Kalita), Kasuya 2016 (V60 4:6), Chad Wang 2017 (V60), Fukahori 2018 (GINA, shown as Clever), Du 2019 (Origami), Winton 2021 (V60), Hsu 2022 (OREA), Medina 2023 (Origami), Wölfl 2024 (OREA), Peng 2025 (SOLO, shown as V60) and Jaafar 2026 (UFO on a Switch). AeroPress brings Stanica 2024, Pop 2025, Merikanto 2021 and Little 2022; espresso follows the Barista cluster of about **1:2–1:2.5**, **90–94 °C**, **25–30 s**.",
        "Where a published recipe claims a cup, Kaffe offers it as a flavor pick — for example Kasuya’s bigger first pour for brightness, or Pop and Merikanto’s cooler water for sweetness. Dark roasts have no competition recipes; those cards are craft.",
      ],
      refs: ["mccarthy-2013", "kasuya-2016", "wang-2017", "du-2019", "hsu-2022", "medina-2023", "wolfl-2024", "peng-2025", "stanica-2024", "pop-2025", "merikanto-2021", "wbc-espresso"],
    },
    {
      id: "community",
      title: "Community and café recipes",
      body: [
        "Where the research doesn’t name a dripper and the champion used gear you may not own, Kaffe falls back on widely used recipes with published numbers: James Hoffmann’s V60, French press, Chemex, moka, Switch and cold brew, Scott Rao’s spin V60, Lance Hedrick’s double bloom, and the SCA cupping protocol (**8.25 g / 150 g**, **93 °C**, **4 min**).",
        "Café recipes were added only when a primary source gives the numbers; ones whose numbers disagree across sources were left out. The Hario Switch gets several named valve patterns, because the same dose and water can be a steep, a pour-over or a hybrid.",
        "Many recipes say “just off boil” for Light roasts. That is a sea-level instruction; at altitude Kaffe turns it into a rolling boil.",
      ],
      refs: ["hoffmann-v60", "hoffmann-french-press", "hoffmann-chemex", "hoffmann-moka", "coava-phin", "hoffmann-switch", "fukahori-switch", "kasuya-super-hybrid", "hoffmann-cold-brew", "rao-v60", "hedrick-bloom", "sca-cupping", "cafe-recipes"],
    },
    {
      id: "everyday",
      title: "Everyday vs tuned",
      body: [
        "Competition scripts can be a lot for a Tuesday morning. Every brewer has one **Everyday** routine, and it is the **standard** one: the brewer maker's own guide where we could read it (Hario for the V60 and Switch, Kalita, CHEMEX, AeroPress, Bialetti for the moka). That means a bloom and a pour or two, one temperature, no bypass, valve moves or spoon stirring, and the card header switches between it and the recipe **tuned** for your coffee. Everyday only changes the routine's shape: the dose, ratio, temperature and grind still come from your coffee, roast, rest days and altitude, and the bloom and pour sizes are worked out from them. The guides' own ratios and temperatures are not copied in (Hario says 15 g / 250 g at 92–94 °C, Kalita 20 g / 320 g, for instance); Kaffe keeps your coffee's numbers.",
        "Each recipe also gets an **Easy / Medium / Advanced** badge, counted from its steps (pours beyond two, swirls and stirs, valve moves, a bypass, a second temperature). Those thresholds are a Kaffe heuristic, not a published scale. Where we could not read a maker's guide (Origami, OREA, Clever, French press, espresso) the routine is a plain conventional one and is labelled a Kaffe heuristic. Siphon, batch brew, cupping, phin and cold brew keep their existing cited recipes. Competition and enthusiast routines stay available under Tuned.",
        "If a cup on Everyday tastes sour, bitter or flat and the tuned recipe differs, Kaffe suggests trying it. Everyday is the default only if you pick **Quick & easy** on first run; existing users stay on Tuned.",
      ],
      refs: ["hario-v60", "hario-switch", "kalita-wave", "chemex-brew", "aeropress-how-to", "bialetti-moka", "sca-golden-cup"],
    },
    {
      id: "grind",
      title: "Grind words and grinder clicks",
      body: [
        "Every card uses one of five grind words, from coarse to fine. Pick your grinder on the Grind card (about **210** mills from the Honest Coffee Guide charts) and Kaffe prints **starting clicks**, where zero is the burrs touching. “Medium” sits near the middle of each method’s range, not at the fine edge.",
        "On pour-over, Switch, Clever, espresso and moka the clicks also follow your dose: a bigger dose makes a deeper bed, so it goes coarser to keep the drain from stalling, and a tighter ratio goes finer to keep extraction. Full immersion doesn’t shift, because it settles at the same extraction anyway. On espresso the list shows only espresso-capable grinders.",
        "Bright, fruity or floral flavors do **not** grind finer: finer raises extraction, and higher extraction lowers perceived sourness. Hard or small beans move only half a grind word, and on filter methods the total finer shift is capped at one word. If another number makes a better cup on your mill, set it under **Your setting** on the Grind card, on the Grind sheet or in Kitchen setup: press − or + (one click or step of your mill) or type it. Kaffe keeps the difference from its own number for that grinder and adds it on every brewer, recipe, dose and coffee; **Use** goes back to Kaffe’s number. It can go past the chart’s usual range, and only the burr-safe stop holds it. Tasted cups add their own move on top, and the card says so. The numbers are a place to start, not a lock: burr wear and bean density move them.",
      ],
      refs: ["honest-coffee-guide", "liang-2021"],
    },
    {
      id: "pour-timer",
      title: "Pour windows, wait phases and pour speed",
      body: [
        "In the timer each pour has a **window**: how long you have to get the water in. When a recipe publishes the time (Hoffmann’s V60: 60% by 1:15, 100% by 1:45), Kaffe uses it. Otherwise the window is the grams to pour at **5 g/s, a Kaffe heuristic for a gooseneck kettle** (never under 5 s), cut short so at least 5 s are left before the next step. After the window the card says **Wait** and counts down to the next step.",
        "On pour steps the timer also shows a **target pour speed**: grams to pour divided by the window, rounded to **0.5 ml/s**, taking 1 g of water as 1 ml. This is also a Kaffe heuristic, not a published constant. It is hidden for immersion, cold brew, espresso, moka and cupping. With a Bluetooth scale connected you also see your live flow beside the target, and the “pour faster / slow down” hint uses a Kaffe tolerance of max(**8 g**, **6%** of the pour) around the expected scale line.",
        "Voice cues, vibration and screen-reader announcements fire once per step change (“Pour to 150 grams”, “Wait”, “Done”); the timer also offers large type and a high-contrast mode that follows your system’s contrast setting.",
      ],
      refs: ["hoffmann-v60"],
    },
    {
      id: "scale-brew",
      title: "Scale: weighed dose, retargeting and the drawdown hint",
      body: [
        "With a scale, **Use {g} g** in Prep rescales every pour target to the dose you weighed, keeping the ratio; a dose more than **10 %** off the recipe gets a warning, and one under half or over double the recipe is refused (both Kaffe heuristics); the button is locked once the timer starts. If a pour ends further than that same tolerance from its target, Kaffe *suggests* shifting the remaining pours so the total stays (never automatic), and a flow under half the target pour speed is flagged as slow (a Kaffe heuristic).",
        "The scale also fills the brew log with your real dose, water, ratio and time. For pour-over the drawdown is only timed when it can be seen: with the dripper alone on the scale the weight must fall (at least **2 g**) after the last pour, and it counts as over once it falls by less than **0.3 g/s for 3 s** (a Kaffe heuristic). With brewer and server both on the scale the weight stays flat, so nothing is guessed: tap **Drawdown done** in the timer instead. If the measured brew time ran more than **20 %** (and 20 s) longer than the recipe's total time, My coffees adds a second line next to the taste-based suggestion, “a click or two coarser”; clearly shorter, “finer”. These thresholds are Kaffe heuristics, not published constants, and the hint is never applied for you.",
      ],
      refs: [],
    },
    {
      id: "brewer-size",
      title: "Brewer size: concentrate and top up",
      body: [
        "Some brewers hold less than a big cup needs: an AeroPress Original takes about **295 ml**, water and grounds together. On the Cup card you pick the **Brewer size** (a preset, your own size from 100 to 3000 ml, or no limit). Kaffe keeps your cup and dose, brews a **concentrate** that fits, and adds the rest as hot water at the end (a **Top up** step).",
        "What fits is `0.95 × brewer ml − 1.0 × coffee g`: wet grounds take up about 1 ml per gram and 5 % of the brewer stays empty for bloom, stir and press. The concentrate never goes below **1:5**, because below that the bed does not wet evenly. Both numbers are Kaffe heuristics (World AeroPress Championship bypass recipes brew about 1:5 to 1:6). If even 1:5 does not fit, the dose is split into equal rounds and the card shows one. Grind and time are not changed for the stronger concentrate. Example: Original, 23 g, 350 g cup: brew 257 g, top up 93 g. Your saved recipes adapt too: their stored numbers are kept, and only what you brew changes.",
        "Sizes: AeroPress Go 237, Original 295, XL 590 ml (aeropress.com); Bodum Chambord French press 350, 500, 1000, 1500 ml; Clever Small 296, Large 500 ml; Hario Switch 200 and 360 ml; Hario Technica siphon TCA-2 240, TCA-3 360, TCA-5 600 ml.",
      ],
      refs: [],
    },
    {
      id: "rest",
      title: "Rest, ready-to-drink and degassing",
      body: [
        "Fresh coffee keeps releasing CO₂, and a gassy bed blooms, domes and can taste uneven. A **Rest** roast degasses in the bag: Kaffe’s default brew day is **4**, and a Light Rest roast is still good through about **21 days** — day 10 is normal. A **ready-to-drink (RTD)** roast is made to drink in **1–3 days** and usually tastes hollow after day 4.",
        "While a Light roast is still blooming (up to about day 10; Medium about day 6), Kaffe suggests recipes that dump gas first — a long **3×** bloom of 45–60 s, a double bloom, or a blooming espresso — and avoids grinding finer on that bed. Espresso rests longer than filter; those day counts are café practice, not a paper.",
        "Kaffelogic’s “peak 3–5 days” label is when the cup starts to settle, not when it dies. Scott Rao finds air-roasted coffee often wants 1–4 weeks, and Nano roasters in the community say to rest longer than drum coffee — Kaffe treats that as craft.",
      ],
      refs: ["kl-rest", "kl-rtd", "gcc-nano7", "rao-resting", "hedrick-bloom"],
    },
    {
      id: "after-brew",
      title: "After brew: reading your cup",
      body: [
        "If you own a refractometer, After brew takes your measured Brix or TDS and places the cup on the brewing control chart. Kaffe never invents a TDS for you. Extraction = TDS × liquid ÷ dose, where the liquid depends on the brewer.",
        "For immersion (French press, Clever, AeroPress, cupping, cold brew, siphon) that is all the water, because the liquid left in the grounds is as strong as the cup. For pour-over it is the drained cup — about the water minus **2 g per gram** of coffee unless you weigh it. For espresso it is the weighed shot.",
        "The chart shows the SCA box (**1.15–1.35%** TDS) or the European one (**1.20–1.45%**), both at **18–22%** extraction; recipes that aim higher on purpose, like Rao’s spin V60, get their own window, and so does the phin (**4.2–5.2%** TDS, a Kaffe heuristic: the same 18–22% goal over its much tighter ratio). Measure at room temperature, zero the meter with your brew water and filter espresso samples; Brix × 0.85 is only an approximation.",
      ],
      refs: ["sca-golden-cup", "liang-2021", "barista-hustle", "rao-v60"],
    },
    {
      id: "taste",
      title: "Taste: sour or bitter, weak or strong",
      body: [
        "No refractometer? Two taps work too, after Barista Hustle’s Coffee Compass. **Sour ↔ bitter** is extraction: sour means grind finer or brew a little longer; bitter means go coarser or shorter. **Weak ↔ strong** is strength: tighten the ratio for a fuller cup, loosen it for a lighter one.",
        "That split follows the research: ratio sets strength, while grind and time set extraction. Your taste is always the final check — the card is only a preview. On the **Grind · dial-in** card (and in **My coffees**), the latest tasted brew becomes a **next-brew suggestion**: sour moves the grinder one step finer, bitter one step coarser, weak or strong moves the ratio by about **7 %** (**10 %** for espresso), and a balanced cup keeps everything. If you have a sour and a bitter cup on the same grinder, the suggestion is the **midpoint** between those two settings. That bracketing, and the step sizes, are Kaffe heuristics, not published constants. What you learn about a coffee is kept as an **offset against Kaffe’s own grind proposal**, so it carries over when you change the recipe or flavour goals on the same grinder and grind band (never across bands, e.g. V60 to espresso); a weak or strong cup scales the new recipe’s ratio. Brew temperature is left to the recipe, since at matched strength and extraction it barely changes the cup (Batali, Ristenpart and Guinard, 2020). The offset carry-over is a Kaffe heuristic. You can also tag a cup with up to three flavours from the same list the roast side uses, and compare them with what the bag is aiming for.",
        "Water matters too. SCA’s standard targets about **40 mg/L** alkalinity; hard, alkaline tap water buffers acids and flattens Light, bright cups, so the card warns you when that is likely.",
      ],
      refs: ["frost-2020", "liang-2021", "sca-golden-cup"],
    },
    {
      id: "water",
      title: "Brewing water you can make",
      body: [
        "Water is most of the cup, and its minerals matter. **GH** (general hardness, mostly magnesium and calcium) and **KH** (alkalinity, mostly bicarbonate) are both counted in mg/L as CaCO₃. Hendon, Colonna-Dashwood and Colonna-Dashwood (2014) found that the ions in the water, not just the total dissolved solids, change how much of the coffee ends up in the cup, with magnesium-rich water extracting more. Their paper gives no recipe, so Kaffe does not turn it into a preset.",
        "The Water tool turns a target into grams. Epsom salt (MgSO₄·7H₂O, 246.47 g/mol) adds hardness; baking soda (NaHCO₃, 84.01 g/mol) adds alkalinity; calcium chloride (CaCl₂·2H₂O, 147.01 g/mol) is the optional calcium. One mmol/L of Mg²⁺ or Ca²⁺ is **100.09 mg/L** of GH; bicarbonate counts **half** a mole of CaCO₃ per mole, so 1 mmol/L of NaHCO₃ is about **50 mg/L** of KH. Dose into **distilled** water: tap water already holds minerals, and the grams would add to them.",
        "Targets: the **SCAA standard (2009)** asks for **68 mg/L** calcium hardness (17–85) and **40 mg/L** alkalinity, with **150 mg/L** TDS (75–250), pH 7.0 and sodium near 10 mg/L. It names calcium hardness, so its preset is made with calcium chloride. **Rao / Perger** is **90 GH / 42 KH** and **Hedrick’s Light & Bright** is **60 / 25**, both as listed on Scott Rao’s site. The two-bottle option uses bottle strengths that are a Kaffe heuristic, not a published recipe. Check the result with a GH / KH drop test.",
      ],
      refs: ["scaa-water-2009", "rao-water", "hendon-2014"],
    },
    {
      id: "your-coffee",
      title: "What the bag changes",
      body: [
        "This bag takes what is printed on a bought coffee — origin, variety, process, farm metres — and turns it into density, seed size and a flavor lean. It does not look up a separate recipe per country.",
        "Those feed small, signed nudges: bright, fruity or floral goals brew about 1 °C hotter (still capped) and a touch finer; body and deep-sweet goals brew about 2 °C cooler and coarser; naturals and honeys go a step coarser on paper, since they tend to clog. There is no published study behind these nudges; they are craft and will be wrong for some lots.",
      ],
      refs: [],
    },
  ],
  groups: [
    {
      title: "Brewing water",
      refs: [
        ref("scaa-water-2009", "Specialty Coffee Association of America (2009). Water for Brewing Specialty Coffee, standard v. 21 Nov 2009 — TDS 150 mg/L (75–250), calcium hardness 68 mg/L (17–85), alkalinity 40 mg/L, pH 7.0 (6.5–7.5), sodium 10 mg/L."),
        ref("rao-water", "Rao, S. Lotus water drops (blog) — the Rao / Perger recipe at 90 GH / 42 KH and Lance Hedrick’s Light & Bright at 60 GH / 25 KH."),
        ref("hendon-2014", "Hendon, C.H., Colonna-Dashwood, L. & Colonna-Dashwood, M. (2014). The role of dissolved cations in coffee extraction. Journal of Agricultural and Food Chemistry 62(21), 4947–4950."),
      ],
    },
    {
      title: "Research: extraction, temperature, cupping",
      refs: [
        ref("sca-golden-cup", "Lockhart, E.E. / SCA. The Coffee Brewing Handbook and Golden Cup — ~55 g/L, 18–22% extraction, 90–96 °C at the grounds; certified brewers reach 92 °C in the first minute and never exceed 96 °C."),
        ref("batali-2020", "Batali, M.E., Ristenpart, W.D. & Guinard, J.-X. (2020). Brew temperature, at fixed brew strength and extraction, has little impact on the sensory profile of drip brew coffee. Scientific Reports 10, 16450 — 87 / 90 / 93 °C at matched TDS and extraction."),
        ref("frost-2020", "Frost, S.C., Ristenpart, W.D. & Guinard, J.-X. (2020). Effects of brew strength, brew yield, and roast on the sensory quality of drip brew coffee. Journal of Food Science — strength and extraction dominate; roast still moves attributes."),
        ref("liang-2021", "Liang, J., Chan, K.C. & Ristenpart, W.D. (2021). An equilibrium desorption model for the strength and extraction yield of full immersion brewed coffee. Scientific Reports 11, 6904 — immersion settles near 21% extraction across roast, grind and 80–99 °C; ratio sets strength."),
        ref("liang-2021-sca", "SCA News. How strong is the coffee you’re cupping? — a plain-language write-up of Liang et al. (2021)."),
        ref("sca-cupping", "Specialty Coffee Association. Cupping protocol — 8.25 g / 150 mL, 93 °C, 4 min, break and skim."),
      ],
    },
    {
      title: "Altitude",
      refs: [
        ref("boil-table", "Boiling point vs elevation, barometric table (e.g. 1 800 m → 94.0 °C), matching the fit boil ≈ 100 − altitude/300 °C."),
        ref("pdg-2018", "Perfect Daily Grind (2018). How elevation affects brew temperature — Tamas Erdélyi: at 1 524 m you have lost ~5.5 °C; at Bogotá or Cuzco grind finer and/or use pressure."),
      ],
    },
    {
      title: "Competition",
      refs: [
        ref("medina-2023", "Medina, C. (2023). World Brewers Cup — Origami, ~16 g / 250 g, 91 °C, five 50 g pulses."),
        ref("wolfl-2024", "Wölfl, M. (2024). World Brewers Cup — OREA V4, 17 g / 270 g, 93 °C, ~2:20."),
        ref("peng-2025", "Peng, G. (2025). World Brewers Cup — SOLO, 15 g / 210 g, 96 °C then 80 °C, 1:45."),
        ref("stanica-2024", "Stanica, G. (2024). World AeroPress Championship — inverted, 18 g / 100 g at 96 °C, diluted."),
        ref("pop-2025", "Pop, N. (2025). World AeroPress Championship — upright, 18 g / 100 g at 84 °C plus a 70 g bypass at 50 °C."),
        ref("merikanto-2021", "Merikanto, T. (2021). World AeroPress Championship — inverted, 18 g / 200 g at 80 °C, gentle agitation."),
        ref("van-bunnik-2019", "van Bunnik, W. (2019). World AeroPress Championship — inverted 30 g / 100 g, ~40 s, diluted, served ~60 °C."),
        ref("kasuya-2016", "Kasuya, T. (2016). World Brewers Cup — the 4:6 method: the first 40% sets acid vs sweet (more water in pour one, more acidity)."),
        ref("wang-2017", "Wang, C. (2017). World Brewers Cup — V60, 15 g / 250 g, 92 °C, one centre pour, ~2:00."),
        ref("mccarthy-2013", "McCarthy, J. (2013). World Brewers Cup — Kalita Wave, 24 g / 380 g, column pour with low agitation, ~3:30."),
        ref("hsu-2022", "Hsu, S. Y. (2022). World Brewers Cup — OREA, 14 g / 200 g, first pour at 70 °C then 95 °C."),
        ref("du-2019", "Du, J. N. (2019). World Brewers Cup — Origami, 16 g / 240 g, 94 °C, three pours, no bloom, ~1:46."),
        ref("bull-2025", "Bull, J. (2025). US Brewers Cup — Hario Switch, percolation first, then steep."),
        ref("wipvasutt-2023", "Wipvasutt, T. (2023). World AeroPress Championship — 16 g plus 2 g mid-brew, 89 °C, split bypass."),
        ref("wbc-espresso", "World Barista Championship 2024–25 open-service espresso recipes (cluster ~1:2–1:2.5, 90–94 °C). World Coffee Events / competitor disclosures."),
        ref("sprofiler", "SproFiler community profiles for Gaggiuino — Adaptive Light/Dark, Blooming espresso, Extractamundo Dos!, Londinium, Leva, Low High Low, Stock 9 Bar, Filter 2.1."),
      ],
    },
    {
      title: "Manufacturer guides (Everyday routines)",
      refs: [
        ref("hario-v60", "Hario UK. How to brew with the V60 — 15 g / 250 g at 92–94 °C, 45 g bloom for 30–45 s, pour to 150 g, then 250 g, 2:30–3:00."),
        ref("hario-switch", "Hario UK. How to brew with the V60 Switch — 15 g / 250 g at 92–94 °C, 50 g closed bloom 30 s, fill, open at 2:00, swirl, ~3:00."),
        ref("kalita-wave", "Kalita USA. The Kalita pour-over method — 20 g / 320 g, 60 g bloom for 30–45 s, then the rest in circular increments."),
        ref("chemex-brew", "CHEMEX. Classic series instructions — medium-coarse, ~30 s bloom, slow circular pours. No ratio or time given."),
        ref("aeropress-how-to", "AeroPress. Signature Brew (getting started) — 16–18 g, water to the 4 mark at 85 °C, stir ~3 s, plunger in for a vacuum, wait 60 s, press gently until the hiss."),
        ref("bialetti-moka", "Bialetti. Moka Express — water to the safety valve, funnel filled and not pressed, low heat, off when it has all risen."),
      ],
    },
    {
      title: "Community (Hoffmann and SCA-shaped)",
      refs: [
        ref("hoffmann-v60", "Hoffmann, J. The Ultimate V60 Technique — bloom, 60% pour, stir."),
        ref("rao-v60", "Rao, S. V60 — bloom spin, two pours, 20 g / 330 g, ~97 °C, 4:00–4:30."),
        ref("hedrick-bloom", "Hedrick, L. Double bloom, then one fast centre pour (for gassy coffees)."),
        ref("hoffmann-iced", "Hoffmann, J. Japanese iced filter — 65 g/L, 60% hot water onto 40% ice in the server."),
        ref("hoffmann-chemex", "Hoffmann, J. Chemex as a V60 adaptation — 30 g / 500 g, ~4:10."),
        ref("hoffmann-switch", "Hoffmann, J. Hario Switch daily driver — 15 g / 250 g, ~2:00 steep, open ~2:15."),
        ref("fukahori-switch", "Fukahori, E. Switch shop recipe (MAME): closed bloom, then open centre pour. Her WBrC 2018 routine was a GINA at 17 g / 220 g, 80 / 95 / 80 °C."),
        ref("kasuya-super-hybrid", "Kasuya, T. Super Hybrid (2025) — 20 g / 300 g, closed bloom, open middle pours, closed cool last pour at 70–80 °C, open ~3:30."),
        ref("wibawa-switch", "Wibawa, R. Double immersion on a Switch — 15 g / 220 g, 86 °C then 92 °C (WBrC 2024, 3rd). Hario Asia / competitor recaps."),
        ref("hoffmann-french-press", "Hoffmann, J. The Ultimate French Press Technique — 30 g / 500 g, break the crust, settle, plunge to the surface."),
        ref("hoffmann-moka", "Hoffmann, J. Moka — hot water to the valve, no tamp, off at the first blonde."),
        ref("coava-phin", "Coava Coffee Roasters. Phin brew guide — 16 g / 100 g, 202–205 °F, 30 g at 0:00, to 100 g at 0:45, first drip 2:00–2:30, done 5:00–6:00 (coavacoffee.com/brew-methods/phin)."),
        ref("hoffmann-cold-brew", "Hoffmann, J. Cold brew — ~75 g / 1 L, fridge ~12 h, finer than “boulders.”"),
        ref("ccc-cold-brew", "Counter Culture Coffee. Guide to cold brew — 1:8 concentrate."),
      ],
    },
    {
      title: "Rest and ready-to-drink (roast side, used for drink day)",
      refs: [
        ref("kl-rest", "Kaffelogic. Rest profile — peak 3–5 days."),
        ref("kl-rtd", "Kaffelogic. RTD profile — drink in 1–3 days."),
        ref("gcc-nano7", "Green Coffee Collective. Kaffelogic Nano 7 guide — community advice that Nano roasts want more rest than drum. Treated as craft: Wang & Lim (2014, Food Res. Int.) found fast, hot roasts degas faster at equal roast degree."),
        ref("rao-resting", "Rao, S. Resting roasts: is fresher better? — air and fluid-bed roasts often want 1–4 weeks, not 3–5 days."),
      ],
    },
    {
      title: "Also cited in Kaffe’s notes",
      refs: [
        ref("honest-coffee-guide", "Honest Coffee Guide grinder charts — micron bands per brew method for about 210 grinders; the source of Kaffe’s starting clicks."),
        ref("barista-hustle", "Barista Hustle — cited with Liang et al. (2021) for liquid retained in the spent grounds (Liang measured 2.48 ± 0.19 g/g in a drained bed)."),
        ref("cafe-recipes", "Well-documented café recipes (added 2026-09): Hoffmann’s A Better 1-Cup V60 (Hario USA), April Coffee Roasters, Tim Wendelboe, Stumptown, Sprudge and Blue Bottle siphon, SCA Golden Cup batch, Scott Rao’s Batch Brew Basics and allongé (Decent docs), Kyoto slow drip (Hario / Coffee Circle)."),
        ref("wac-archive", "World AeroPress Championship — full recipe archive."),
      ],
    },
  ],
  limits: [
    "The card is a preview; your taste is the last word.",
    "Light competition recipes calibrate Light filter and espresso only — Medium leans on SCA practice, and Dark is craft.",
    "Kaffe does not model water chemistry (ppm, calcium, magnesium); Medina specified ~65 ppm and Kaffe does not.",
    "Grinder clicks are starting points: burr wear and bean density move the real number.",
    "After brew needs a measured Brix or TDS; Kaffe does not invent a TDS target.",
    "Flavor and variety nudges are not from a paper and will be wrong for some lots.",
  ],
};

const ROAST_EN: ScienceTab = {
  intro:
    "Kaffe doesn’t pick a 6, 9 or 11 minute template and stretch it. It estimates how fast your beans will dry, brown, crack and develop from what you know about the lot, then draws the curve — today calibrated for the Kaffelogic Nano 7.",
  sections: [
    {
      id: "phases",
      title: "The phases of a roast",
      body: [
        "**Drying** runs from charge to yellow at about **150 °C**, while water evaporates and cools the bean. **Maillard** runs from yellow to first crack: sugars and amino acids brown into aroma, sweetness and body. **First crack** is steam breaking the cell wall, about **196–205 °C** inside the bean. **Development** is the time from crack to drop, and it sets roast degree.",
        "Kaffe estimates each phase’s speed, the crack temperature and time, and development, then labels the result from total time: Nordic under **7:45**, Classic **7:45–10:00**, Slow over **10:00**. The label is a description, not a control.",
        "The numbers are calibrated for the Kaffelogic Nano 7, a fluid-bed air roaster at about **120 g**, the one roaster Kaffe supports today. Another machine heats, measures and loads differently, so it needs its own calibration; Kaffe won’t translate a Nano profile to it.",
      ],
      refs: ["rao-2014", "van-boekel-2006", "schwartzberg-2002"],
    },
    {
      id: "moisture",
      title: "Moisture and drying",
      body: [
        "Roasting research models water leaving the bean as heat-driven diffusion, and evaporation soaks up a lot of heat. So wetter, larger or denser beans **climb more slowly** from about 50 to 150 °C. Kaffe doesn’t run that full model; it keeps the same directions, measured against a reference of **680 g/L** and **11%** moisture.",
        "Large beans like Pacamara and Maragogipe take longer to heat through; washed coffee dries a little faster than natural, honey or anaerobic. Faster drying and Maillard tend to read brighter and more aromatic with less body; slower reads more caramel and chocolate with more viscosity.",
      ],
      refs: ["schwartzberg-2002", "hernandez-2007", "labuza-1981", "kornman-2017"],
    },
    {
      id: "first-crack",
      title: "Predicting first crack",
      body: [
        "Kaffe estimates crack from density: crack ≈ 203.5 + 3.8 × (density − 680) / 80 °C. Denser seed has a stronger wall to break. That slope is Kaffe’s own heuristic — no published study links density to crack temperature, and Kaffelogic only says crack usually starts around **205 °C**. Washed lots get −0.5 °C, naturals +0.3 °C, and a guessed crack is kept at least **4 °C** under drop so a Light roast still has a development band.",
        "Moisture delays **when** crack comes, not the temperature. The Nano’s exposed probe reads several degrees hotter than the bean core (about 203–210 °C at crack). The best estimate is your own: log where this lot actually cracks and set Expected first crack.",
        "Kaffe’s estimate still moves with the taste goal, through the flavor adjustment: on a washed Colombian Light plan, for example, Floral alone puts crack about 2 °C lower than no goal. The measured crack did not follow it: in 18 logged roasts across 4 lots, crack temperature did not follow the taste term within a lot (slope −0.21 ± 0.76 °C, where about +1 °C per unit would be expected). Removing the term would lower held-out error from 3.31 °C to 2.08 °C on those roasts, but the gain is weak (−0.4 to +1.7 °C; one lot holds 13 of 18 roasts) and disappears if the press comes about 10 s after real onset. The evidence is too weak to change the estimate yet — crack temperature comes from density, process, variety and flavor adjustment, and taste goals also shape Maillard and development — a Kaffe heuristic, not a published constant. Totals across the study roasts only.",
      ],
      refs: ["hernandez-2007", "schwartzberg-2002"],
    },
    {
      id: "development",
      title: "Development and DTR",
      body: [
        "DTR = time after first crack ÷ total time to drop. Münchow and colleagues found roast **colour** predicts flavor most, but at the same colour, **development time** moved the cup more than time-to-crack. Holding Agtron 76 and changing only post-crack time, short development tasted fruitier, sweeter and more acidic; long development roastier, nuttier and more bitter.",
        "The familiar **20–25%** is Scott Rao’s craft band for loaded drum roasters, and he notes high-energy roasters develop well nearer **15%**. The Nano is a high-power fluid bed, so Kaffe works in **15–27%** for Medium and Dark as a target (at least **75 s** / **90 s** of development), adding a little for espresso where the RoR floor allows it. **Light is designed by RoR, not DTR.** A Light drop sits only ~4 °C above crack, so a DTR floor used to stall development at 2–3 °C/min and bake the bean. Kaffe now keeps the average development RoR at **≥ 5 °C/min** (and ≥ 0.55 × the RoR at crack), with a **36 s** minimum; DTR is just reported (~8–15% on this fluid bed). **Medium and Dark use the same floor as a cap:** the DTR target only stretches development while the average RoR stays at **≥ 5 °C/min** (Kaffelogic’s own medium and dark profiles hold 5.4–8.9 °C/min; Kaffe logs of medium-range plans developed at only 1.6–4.3 °C/min, the stall Rao warns about). Medium also keeps at least **75 s** of development and Dark **90 s** (Kaffe heuristics; Kaffelogic’s dark profiles in our logs developed 95–173 s). If the drop sits too close to crack for both, Kaffe raises the drop a little instead of cutting development (Medium stops at about 213.8 °C; past that development shortens, down to 60 s, to keep the RoR up, and Studio says so). Where the cap binds, the realised DTR comes out below the 15–27% target (Medium 10–21%, Dark 14–24% on our test lots). The 5 °C/min value is a Kaffe heuristic. The whole curve is built RoR-first: one smooth RoR that peaks early and only declines (Newtonian heating, no crash, no flick), integrated to the yellow, crack and drop pins. When crack comes early (low-density beans, or a low measured crack), a Light has more degrees left to climb. Kaffe lengthens development so RoR keeps falling, even if the roast ends a little more developed. The **16 °C/min** limit at crack is a Kaffe heuristic from a small set of logs, where a steeper curve ended in a thermal runaway.",
        "Kaffelogic’s roast level (0.1–5.9) is a stop on the profile’s temperature table, not a colour and not DTR. Kaffe’s Light is **1.6** (~209 °C), Medium **3.2** (~212 °C), Dark **4.6** (~215 °C): style sets the starting drop temperature (Medium and Dark may raise it slightly to keep development at ≥ 5 °C/min), and the curve is reshaped around it.",
      ],
      refs: ["munchow-2020", "alstrup-2020", "rao-2014", "rao-dtr-2016", "rao-espresso-2017", "hilder-dta", "ribes-2020"],
    },
    {
      id: "dose",
      title: "Heat dose",
      body: [
        "**Heat dose.** Studio shows an Arrhenius-weighted time above 150 °C (Kaffe heuristic, 100 kJ/mol; the ratio barely moves for 60–140 kJ/mol) against Kaffelogic’s own Nordic roast dropped at level 2.0. The same drop °C on a longer roast is darker, and equal colour reached by short-hot vs long-cool roasting changes chemistry (Baggenstoss 2008). If a Light roast exceeds **1.15×**, Kaffe steepens Maillard, trims development to its minimum, then lowers the drop (never below crack + 3 °C).",
      ],
      refs: ["hernandez-2008", "baggenstoss-2008"],
    },
    {
      id: "density",
      title: "Density from farm altitude",
      body: [
        "Higher farms tend to grow denser beans. A 2021 Nepal study measured about **620 kg/m³** at 800–900 m rising to about **688 kg/m³** at 1 400–1 500 m — roughly **0.11 g/L per metre** — and an Indonesian study found the same direction.",
        "Without a measurement, Kaffe estimates density ≈ 640 + 0.11 × (altitude − 850) g/L, kept between 600 and 780, then nudges it for origin and variety. If you measured the lot, turn Density from altitude off: denser seed gets more preheat and a longer dry; softer seed less preheat and more fan.",
      ],
      refs: ["kamal-2021", "randriani-2016"],
    },
    {
      id: "boosts",
      title: "Boosts",
      body: [
        "The BOOST kit is hardware; a boost **zone** is software. The Nano steers by rate of rise, and a boost adds a fixed number of °C/min to that target — like aiming up-current when sailing. If the roast drifts off the design line the boost is diluted: +5 °C/min for 2 minutes is not a guaranteed +10 °C.",
        "Following Rao, a roast should enter crack already slowing down, so on Rest Kaffe never adds heat into crack automatically. Its flick brake runs from about **45 s** to **3 s** before crack at **−2 to −6 °C/min**, because Kaffelogic advises finishing any negative boost before crack starts.",
        "Of the Nano’s three slots, Rest only turns one on when the bean needs it: drying for wet (about 12%+) or dense natural and anaerobic lots, Maillard for honey or body goals, and an after-crack brake for dark, espresso or body roasts arriving hot.",
      ],
      refs: ["hilder-boosts", "rao-2014", "kl-roasters-companion"],
    },
    {
      id: "rtd",
      title: "Rest vs ready-to-drink",
      body: [
        "**Rest** (the default) follows Kaffelogic’s Rest profiles: CO₂ stays in the bean and leaves in the bag, peaking **3–5 days** after roast. **RTD** follows Kaffelogic’s ready-to-drink profiles: the roast drives CO₂ out itself, so the coffee is best in **1–3 days** and drops off around day 4.",
        "For RTD, Kaffe adds a step of extra rate of rise in Maillard and a boost through first crack, uses slightly steeper slopes, and skips any after-crack brake, which would hold gas in. Rest uses boosts only where the bean needs them.",
        "Community advice says Nano roasts need more rest than drum coffee. Kaffe treats that as craft: one study found fast, hot roasts actually degas **faster** at the same roast degree. The Cup timing switch is this choice — not the BOOST kit.",
      ],
      refs: ["kl-rest", "kl-rtd", "kl-core-profiles", "fnq-rest", "gcc-nano7", "wang-lim-2014"],
    },
    {
      id: "flavor",
      title: "Flavor goals",
      body: [
        "You can pick up to two flavor goals; two picks split one budget. Floral, fruity, bright and juicy lean on steeper drying and Maillard with shorter development, because volatile aromas and acids are lost with heat and time. Deep sweet and body lean on a longer Maillard and more development, since browning compounds need time. In 12 of 16 Kaffe logs the realised Maillard ran shorter than designed (median −18 s) whatever the flavor: a machine trait, not a flavor effect.",
        "These are craft rules from roasting practice, not a published map from a flavor word to a curve. A roast can’t create notes the bean doesn’t have — colour and time move a shared acid-and-browning space; they don’t rewrite origin. That is why a Dark style marks floral and fruit as ones to avoid, and why variety and process nudge the suggestions.",
      ],
      refs: ["rao-2014", "kornman-2017", "yeretzian-2002", "van-boekel-2006", "munchow-2020"],
    },
    {
      id: "fan",
      title: "Fan",
      body: [
        "The Nano’s default fan is **14 700 RPM**. Across **101** public Nano profiles (Sep 2026), 72 start around 14 700, the median drop is **1 500 RPM**, and most ease the fan down mid-roast rather than at crack.",
        "Kaffe follows that current official shape — more air while drying to move moisture and keep the bed even, then less in development so the heater can finish — easing from about 14 700 to 13 200 RPM, with no late cliff and no crash at crack. Batch size doesn’t change the shape; the BOOST firmware adjusts fan speed for load around the **120 g** reference.",
      ],
      refs: ["kl-fan-default", "kl-profiles-census", "kl-fan-community", "kl-fan-load", "kl-ref-load", "schwartzberg-2002"],
    },
    {
      id: "live-roast",
      title: "Live roast and first-crack listening",
      body: [
        "Live mode shows a roast clock against the profile’s plan: drying until yellow (**150 °C**), Maillard until the expected crack, then development, with live DTR against the designed target. It has no live temperature; the curve is the plan, not a measurement. A built-in monitor (replay of a saved log, dev/demo only) computes a **15 s trailing RoR**, flags drift beyond Review mode’s **±3 °C** band held for **10 s** (clearing at ±2 °C), and predicts first crack from the current RoR averaged with the design RoR at crack; a warning shows when the planned end leaves under **60 s** of development. All of these are Kaffe heuristics. After the roast you can import the roaster’s .klog and compare plan and actual in Review mode.",
        "Optionally the microphone listens for first crack. The signal is high-passed at **2.5 kHz** and a crack is a short pop well above the noise baseline (peak ≥ 5× the 30 s median level); an alert needs **3 pops in 10 s** together with a sustained rise in that band (≥ 3 dB for 4 s), or 5 pops, and only from about 90 s before the expected crack. Every threshold is a Kaffe heuristic, not a published constant. Audio is analysed on the device and never stored or sent. Kaffe does not control the roaster: you press first crack on the roaster, and with firmware DTR dial-in that press sets development.",
      ],
      refs: ["rao-2014"],
    },
    {
      id: "ror-events",
      title: "RoR events on a log",
      body: [
        "Review mode flags three events on a logged roast, using a 15 s smoothed RoR. A **crash** (RoR falling within 30 s at least 8 °C/min faster than the design RoR does, to half its peak or less and at least 3 °C/min below the design, within about a minute either side of first crack; a drop the profile itself plans is not a crash) tends to flatten flavour; a **flick** (RoR rising at least 8 °C/min more than the design RoR within 30 s after crack) tends to give scorched or roasty notes (Rao). A **surge** (RoR at least 10 °C/min above the design for 10 s or more between yellow and crack) usually means the bean lagged a too-steep design curve and the controller caught up hard.",
        "These thresholds are Kaffe heuristics, not published constants. If first crack was not marked, the crack time is estimated from the profile’s expected crack temperature.",
        "The Nano 7 tends to finish **+1…+4 °C over the design curve** (29 logs: factory profiles median +2.8 °C, Kaffe about +2 °C); this is the controller and the post-crack exotherm, not a curve error, so Kaffe keeps the Nordic-style end of curve that its light dose cap compares against. Late drying (140–220 s) usually lags **−1.5…−7 °C** and recovers; heater power scales with mains voltage squared (115 V vs 122 V is about 11 % less). Users press first crack late, and with firmware DTR dial-in the roast ends on DTR from the press, so real development is longer than shown. In one logged roast crack began about 15 s (2 °C) before the press, so DTR from onset was about 14 % against 10 % reported. Kaffe does not detect onset automatically yet (log data alone gave false onsets). Press at the first pops you are confident about.",
      ],
      refs: ["rao-2014"],
    },
    {
      id: "colour-cupping",
      title: "Colour and cupping logs",
      body: [
        "Library keeps roast colour readings (Agtron, ground or whole bean) and cupping forms per roast. Ground and whole-bean Agtron are different scales (whole bean reads higher), so Kaffe stores them apart. The readings do not change the roast model yet; they are collected, with profile, level and measured crack and drop, so colour can be calibrated later.",
        "The cupping form follows the SCA Coffee Value Assessment: a descriptive form (intensity 0–15 per attribute plus descriptors) and an affective form (9-point liking per attribute). Kaffe could not verify SCA’s affective score formula from an SCA document, so it shows the raw ratings and their sum and does not compute a score; use SCA’s calculator for that. The descriptor list is a Kaffe simplification of the SCA flavor wheel.",
      ],
      refs: ["sca-cva"],
    },
    {
      id: "roast-dial",
      title: "Roast log dial-in",
      body: [
        "On Plan, the Roast log card lists the last five roasts of the lot. After cupping, mark each one Under, Right or Over developed. Under raises the Kaffelogic level by 0.3 for the next roast, Over lowers it by 0.3, Right keeps it. If an earlier roast went the other way on the far side, Kaffe suggests the midpoint between the two. Use locks that level in the plan.",
        "This is a Kaffe heuristic, not a published rule. Level is the lever because it is the drop stop on Kaffelogic; 0.3 is about 0.65 °C of drop on the Nordic table, small enough to taste one change at a time. The verdict is yours, from the cup: under-developed tends to taste grassy, sour or astringent, over-developed roasty or bitter.",
      ],
      refs: [],
    },
  ],
  groups: [
    {
      title: "Colour and cupping",
      refs: [
        ref("sca-cva", "Specialty Coffee Association. The Coffee Value Assessment (CVA), 2024 — descriptive, affective, physical and extrinsic assessments; affective score calculator at sca.coffee/cuppingscore."),
      ],
    },
    {
      title: "Heat, mass, Maillard",
      refs: [
        ref("schwartzberg-2002", "Schwartzberg, H.G. (2002). Modeling bean heating during batch roasting of coffee beans. In Engineering and Food for the 21st Century, pp. 862–881. CRC Press — moisture-loss and energy balances used by later roasting models."),
        ref("hernandez-2007", "Hernández, J.A., Heyd, B., Irles, C., Valdovinos, B. & Trystram, G. (2007). Analysis of the heat and mass transfer during coffee batch roasting. Journal of Food Engineering 78(4), 1141–1148."),
        ref("van-boekel-2006", "van Boekel, M.A.J.S. (2006). Formation of flavour compounds in the Maillard reaction. Biotechnology Advances 24(2), 230–233."),
        ref("labuza-1981", "Labuza, T.P. & Saltmarch, M. (1981). The nonenzymatic browning reaction as affected by water in foods. In Water Activity: Influences on Food Quality. Academic Press — browning rate peaks at water activity near 0.6–0.7."),
      ],
    },
    {
      title: "Density, altitude, green quality",
      refs: [
        ref("kamal-2021", "Kamal, B.K., Acharya, B., Srivastava, A.K. & Pandey, M. (2021). Effect of different altitudes in qualitative and quantitative attributes of green coffee beans (Coffea arabica) in Nepal. International Journal of Horticulture, Agriculture and Food Science 5(3), 1–7."),
        ref("randriani-2016", "Randriani, E., Dani & Mubassysyir, H. (2016). Physical bean quality of Arabica coffee cultivated at high and medium altitude. Pelita Perkebunan 32(3) — highland bulk density ~0.72 vs ~0.65 g/mL at medium altitude."),
      ],
    },
    {
      title: "Craft roasting (DTR, acids, body)",
      refs: [
        ref("rao-2014", "Rao, S. (2014). The Coffee Roaster’s Companion — DTR ~20–25%; the phase language used across specialty roasting."),
        ref("kornman-2017", "Kornman, C. (2017). The relationship between water activity and the Maillard reaction in roasting. Royal Coffee — preliminary sample-roaster tests: faster Maillard, more sweetness and acidity, less viscosity; slower, more body."),
        ref("yeretzian-2002", "Yeretzian, C., Jordan, A., Badoud, R. & Lindinger, W. (2002). From the green bean to the cup of coffee: investigating coffee roasting by on-line monitoring of volatiles. European Food Research and Technology 214, 92–104 — aromatics are made and then lost with heat and time."),
      ],
    },
    {
      title: "Kaffelogic (machine, boosts, Rest/RTD)",
      refs: [
        ref("hilder-boosts", "Hilder, C. Boosts – C/min vs %/min. Kaffelogic community — boosts as °C/min added to rate-of-rise error."),
        ref("kl-rtd", "Kaffelogic. RTD profile — drink in 1–3 days."),
        ref("kl-rest", "Kaffelogic. Rest profile — peak 3–5 days."),
        ref("kl-core-profiles", "Kaffelogic. Core profiles overview."),
        ref("fnq-rest", "Fnq. Rest time and profile selection. Kaffelogic community — the RTD rate-of-rise step, “T through crack” and CO₂."),
        ref("gcc-nano7", "Green Coffee Collective. Kaffelogic Nano 7: Everything You Need to Know — fluid-bed rest vs drum; RTD as the drink-now exception."),
        ref("kl-fan-default", "Kaffelogic. Uneven roasting — default fan 14 700 RPM; the Studio transform is a uniform RPM shift."),
        ref("kl-fan-load", "Kaffelogic. Fan profile vs load (BOOST)."),
        ref("kl-ref-load", "Kaffelogic. Reference load size (120 g)."),
        ref("kl-fan-community", "Kaffelogic community. Fan profiling — no drastic fan change into first crack."),
        ref("kl-profiles-census", "Public Nano 7 profile library — Kaffe’s fan-shape census of 101 profiles."),
      ],
    },
    {
      title: "Also cited in Kaffe’s notes",
      refs: [
        ref("munchow-2020", "Münchow, Alstrup, Steen & Giacalone (2020). Beverages 6:29 — colour is the stronger flavor predictor; at constant colour, development time moves the cup more than time to crack."),
        ref("alstrup-2020", "Alstrup, Petersen, Larsen & Münchow (2020). Beverages 6:70 — Agtron 76 held, post-crack time 90 / 143 / 266 / 390 s: short reads fruitier and more acidic, long roastier and more bitter."),
        ref("hernandez-2008", "Hernández, J.A., Heyd, B. & Trystram, G. (2008). On-line assessment of brightness and surface kinetics during coffee roasting. J. Food Eng. 87(3):314–322."),
        ref("baggenstoss-2008", "Baggenstoss et al. (2008). J. Agric. Food Chem. 56:5836–5846 — the same colour reached by high-temperature-short-time vs low-temperature-long-time roasting changes the chemistry."),
        ref("rao-dtr-2016", "Rao, S. (2016). Blog note on development time ratio — the 20–25% band as craft, not a law."),
        ref("rao-espresso-2017", "Rao, S. (2017). Blog note on roasting for espresso vs filter — espresso is often a slightly darker colour, not a much longer DTR."),
        ref("hilder-dta", "Hilder, C. Development Time Analysis. Kaffelogic community — on a fixed curve, raising roast level always raises DTR; default profiles sit near 20% at light levels."),
        ref("ribes-2020", "Ribes (2020). LightSide on a Nano 7 — 10% vs 15% DTR as espresso; 15% gained body and bitterness."),
        ref("wang-lim-2014", "Wang & Lim (2014). Food Research International — fast, hot roasts degas faster at equal roast degree, with larger pores."),
        ref("kl-roasters-companion", "Kaffelogic. Kaffelogic Roaster’s Companion — finish any negative boost before first crack begins."),
        ref("knopp-2006", "Knopp et al. (2006) — natural-process coffee carries more glucose and fructose, so it browns faster."),
      ],
    },
  ],
  limits: [
    "The numbers are calibrated for the Nano 7 fluid bed at about 120 g, not a drum or a 4 kg shop roaster.",
    "Kaffe has no bean-core thermometer or lot-specific kinetics — only the probe, density, moisture, process, variety and flavor.",
    "Colour is not modelled from time: a fast Nordic and a slow roast at the same “Light” level will not match in Agtron, so measure colour if you can.",
    "The probe reads air as well as bean (about 5–10 °C above the bean surface), and Kaffe does not shift its crack estimate for fan speed.",
    "There is no good kinetic data for anaerobic lots; their adjustments are guesses.",
    "Heater power headroom is not checked; a cold room, low mains or a wet, dense lot can leave a steep design curve out of reach.",
  ],
};

/* ------------------------------------------------------------------ */
/* Español                                                             */
/* ------------------------------------------------------------------ */

const BREW_ES: ScienceTab = {
  intro:
    "Brew te da una carta de partida, no un candado. Se arma primero con la investigación sobre extracción, luego con recetas de competencia publicadas y, donde la competencia no dice nada, con recetas confiables de la comunidad — y tu paladar tiene la última palabra.",
  sections: [
    {
      id: "extraction",
      title: "Fuerza, extracción y temperatura",
      body: [
        "La ciencia del café describe una taza con dos números, no con el gotero: **fuerza** (cuánto café hay disuelto, TDS) y **extracción** (cuánto del café molido terminó en la taza, PE). El objetivo clásico Golden Cup es cerca de **55 g/L** (~1:18), **18–22%** de extracción, con el agua sobre el café a **90–96 °C**.",
        "La temperatura funciona sobre todo como una perilla de velocidad. Un panel de UC Davis encontró que **87, 90 y 93 °C** casi no cambiaban el sabor una vez igualada la extracción con molienda y tiempo. Otro estudio de UC Davis encontró que la inmersión total se asienta cerca de **21%** de extracción sin importar tueste, molienda, ratio o temperatura (**80–99 °C**); el calor solo cambia qué tan rápido llegas, y el ratio fija la fuerza.",
        "Por eso Kaffe elige una receta de método, fija la temperatura que querrías a nivel del mar, la limita a tu ebullición local y solo entonces gasta lo que falte en molienda, tiempo o un ratio un poco más cerrado.",
      ],
      refs: ["sca-golden-cup", "batali-2020", "frost-2020", "liang-2021"],
    },
    {
      id: "altitude",
      title: "La altitud de tu cocina",
      body: [
        "Una tetera abierta no pasa de la ebullición local, que baja cerca de **1 °C cada 300 m**: ebullición ≈ 100 − altitud/300 °C. Eso da cerca de **95,0 °C** a 1 500 m, **94,0 °C** a 1 800 m y **91,4 °C** a 2 600 m; el clima la mueve unos ±0,5 °C. Kaffe apunta la tetera a no más de 1 °C bajo la ebullición local y te dice que viertas a hervor fuerte en vez de imprimir 96 °C cuando no llegas.",
        "**No** muele más fino solo porque una carta a nivel del mar queda fuera de alcance. A 2 000 m la tetera queda cerca de 92 °C — la temperatura publicada del 4:6 de Kasuya y dentro de la banda SCA. Molienda, tiempo y ratio solo se mueven cuando la tetera cae bajo el piso SCA de **92 °C** (por encima de unos 2 400 m, como Bogotá o Cuzco): por cada 3 °C que faltan, el pour-over suma cerca de **+20 s**, la inmersión **+40 s**, un ratio ~7% más cerrado y un paso de molienda más fino (dos como máximo). Esos tamaños son una estimación; tu lectura de Después del brew cierra el resto.",
        "La altitud de la cocina es su propio ajuste, aparte de los metros de finca de la bolsa. El espresso va a presión, así que un grupo a 93 °C sigue funcionando en altura; en una moka solo el agua de llenado queda limitada.",
      ],
      refs: ["boil-table", "pdg-2018", "batali-2020", "sca-golden-cup"],
    },
    {
      id: "competition",
      title: "Recetas de campeonato",
      body: [
        "Los campeones del World Brewers Cup, de AeroPress y de Barista escriben para un café, un tueste y un salón, y casi siempre un tueste **Light**. Kaffe los usa para calibrar sus cartas Light — cerca de **1:14–1:16**, **91–96 °C** y **~1:45–3:00** en filtro — y deja en la carta la temperatura publicada de cada campeón. Estas cartas quedan citadas y de solo lectura; Editar hace tu propia copia.",
        "Entre los campeones de filtro están McCarthy 2013 (Kalita), Kasuya 2016 (V60 4:6), Chad Wang 2017 (V60), Fukahori 2018 (GINA, mostrada como Clever), Du 2019 (Origami), Winton 2021 (V60), Hsu 2022 (OREA), Medina 2023 (Origami), Wölfl 2024 (OREA), Peng 2025 (SOLO, mostrada como V60) y Jaafar 2026 (UFO sobre una Switch). AeroPress trae a Stanica 2024, Pop 2025, Merikanto 2021 y Little 2022; el espresso sigue el grupo de Barista de cerca de **1:2–1:2,5**, **90–94 °C**, **25–30 s**.",
        "Cuando una receta publicada promete una taza, Kaffe la ofrece como opción de sabor — por ejemplo, el primer vertido más grande de Kasuya para brillo, o el agua más fresca de Pop y Merikanto para dulzor. Los tuestes oscuros no tienen recetas de competencia; esas cartas son oficio.",
      ],
      refs: ["mccarthy-2013", "kasuya-2016", "wang-2017", "du-2019", "hsu-2022", "medina-2023", "wolfl-2024", "peng-2025", "stanica-2024", "pop-2025", "merikanto-2021", "wbc-espresso"],
    },
    {
      id: "community",
      title: "Recetas de la comunidad y de cafeterías",
      body: [
        "Donde la investigación no nombra un gotero y el campeón usó equipo que quizá no tienes, Kaffe recurre a recetas muy usadas con números publicados: el V60, la prensa francesa, la Chemex, la moka, la Switch y el cold brew de James Hoffmann, el V60 con spin de Scott Rao, el doble bloom de Lance Hedrick y el protocolo de cupping de la SCA (**8,25 g / 150 g**, **93 °C**, **4 min**).",
        "Las recetas de cafetería entraron solo cuando una fuente primaria da los números; las que no coinciden entre fuentes se dejaron fuera. La Hario Switch tiene varios patrones de válvula con nombre, porque la misma dosis y agua puede ser una infusión, un pour-over o un híbrido.",
        "Muchas recetas dicen “recién hervida” para tuestes Light. Es una instrucción a nivel del mar; en altura Kaffe la convierte en hervor fuerte.",
      ],
      refs: ["hoffmann-v60", "hoffmann-french-press", "hoffmann-chemex", "hoffmann-moka", "coava-phin", "hoffmann-switch", "fukahori-switch", "kasuya-super-hybrid", "hoffmann-cold-brew", "rao-v60", "hedrick-bloom", "sca-cupping", "cafe-recipes"],
    },
    {
      id: "everyday",
      title: "Diaria vs afinada",
      body: [
        "Los guiones de competencia pueden ser demasiado para un martes por la mañana. Cada método tiene una rutina **Diaria**, y es la **estándar**: la guía propia del fabricante donde pudimos leerla (Hario para V60 y Switch, Kalita, CHEMEX, AeroPress, Bialetti para la moka). Es decir, un bloom y uno o dos vertidos, una sola temperatura, sin agua de dilución, movimientos de válvula ni revolver con cuchara, y el encabezado de la receta cambia entre ella y la receta **afinada** para tu café. La diaria solo cambia la forma de la rutina: la dosis, la proporción, la temperatura y la molienda siguen saliendo de tu café, tu tueste, los días de reposo y la altitud, y de ahí se calculan el bloom y los vertidos. No se copian las proporciones ni temperaturas de las guías (Hario indica 15 g / 250 g a 92–94 °C, Kalita 20 g / 320 g, por ejemplo); Kaffe conserva los números de tu café.",
        "Cada receta también lleva una insignia **Fácil / Intermedia / Avanzada**, contada a partir de sus pasos (vertidos más allá de dos, giros y revueltas, movimientos de válvula, agua de dilución, una segunda temperatura). Esos umbrales son una heurística de Kaffe, no una escala publicada. Donde no pudimos leer la guía del fabricante (Origami, OREA, Clever, prensa francesa, espresso) la rutina es una convencional simple y se marca como heurística de Kaffe. Sifón, filtro por lotes, cupping, phin y cold brew conservan sus recetas citadas. Las rutinas de competencia y de entusiastas siguen disponibles en Afinada.",
        "Si una taza con la diaria sale ácida, amarga o plana y la receta afinada es distinta, Kaffe sugiere probarla. La diaria es la opción por defecto solo si eliges **Rápido y fácil** en el primer uso; quien ya usaba Kaffe sigue con la afinada.",
      ],
      refs: ["hario-v60", "hario-switch", "kalita-wave", "chemex-brew", "aeropress-how-to", "bialetti-moka", "sca-golden-cup"],
    },
    {
      id: "grind",
      title: "Palabras de molienda y clicks de molino",
      body: [
        "Cada carta usa una de cinco palabras de molienda, de gruesa a fina. Elige tu molinillo en la tarjeta Molienda (cerca de **210** molinos de las cartas de Honest Coffee Guide) y Kaffe imprime **clicks de partida**, donde cero es burrs tocando. “Media” queda cerca del centro del rango de cada método, no en el borde fino.",
        "En pour-over, Switch, Clever, espresso y moka los clicks también siguen tu dosis: más dosis hace una cama más alta, así que va más gruesa para que el drenaje no se atasque, y un ratio más cerrado va más fino para conservar la extracción. La inmersión total no se mueve, porque igual se asienta en la misma extracción. En espresso la lista muestra solo molinillos aptos para espresso.",
        "Los sabores brillantes, frutales o florales **no** muelen más fino: más fino sube la extracción, y más extracción baja la acidez percibida. Los granos duros o pequeños mueven solo media palabra de molienda, y en métodos de filtro el total hacia más fino se limita a una palabra. Si en tu molino otro número da una taza mejor, ponlo en **Tu ajuste** en la tarjeta Molienda, en la hoja de molienda o en la configuración de tu cocina: presiona − o + (un clic o paso de tu molino) o escríbelo. Kaffe guarda la diferencia frente a su propio número para ese molino y la suma en todas las cafeteras, recetas, dosis y cafés; **Usar** vuelve al número de Kaffe. Puede pasar el rango habitual de las cartas, y solo lo detiene el tope seguro de las muelas. Las tazas catadas suman su propio movimiento encima, y la carta lo dice. Los números son un punto de partida, no un candado: el desgaste de las muelas y la densidad del grano los mueven.",
      ],
      refs: ["honest-coffee-guide", "liang-2021"],
    },
    {
      id: "pour-timer",
      title: "Ventanas de vertido, fases de espera y velocidad de vertido",
      body: [
        "En el temporizador cada vertido tiene una **ventana**: el tiempo que tienes para echar el agua. Cuando la receta publica la hora (V60 de Hoffmann: 60% a 1:15, 100% a 1:45), Kaffe la usa. Si no, la ventana son los gramos a verter a **5 g/s, una heurística de Kaffe para un hervidor de cuello de cisne** (nunca menos de 5 s), recortada para dejar al menos 5 s antes del siguiente paso. Al terminar la ventana la carta dice **Espera** y cuenta hacia atrás hasta el siguiente paso.",
        "En los pasos de vertido el temporizador también muestra una **velocidad objetivo**: gramos a verter divididos entre la ventana, redondeados a **0,5 ml/s**, tomando 1 g de agua como 1 ml. Es otra heurística de Kaffe, no una constante publicada. Se oculta en inmersión, cold brew, espresso, moka y cupping. Con una báscula Bluetooth conectada ves además tu flujo en vivo junto al objetivo, y el aviso “vierte más rápido / más despacio” usa una tolerancia de Kaffe de max(**8 g**, **6%** del vertido) alrededor de la línea de báscula esperada.",
        "Los avisos de voz, la vibración y los anuncios para lector de pantalla suenan una vez por cambio de paso (“Vierte hasta 150 gramos”, “Espera”, “Listo”); el temporizador también ofrece letra grande y un modo de alto contraste que sigue el ajuste de contraste de tu sistema.",
      ],
      refs: ["hoffmann-v60"],
    },
    {
      id: "scale-brew",
      title: "Báscula: dosis pesada, reajuste de vertidos y pista de drenado",
      body: [
        "Con una báscula, **Usar {g} g** en Prep reescala cada objetivo de vertido a la dosis que pesaste, manteniendo la proporción; una dosis más de **10 %** fuera de la receta recibe una advertencia, y una menor a la mitad o mayor al doble de la receta se rechaza (ambas heurísticas de Kaffe); el botón se bloquea cuando arranca el temporizador. Si un vertido termina más lejos que esa misma tolerancia de su objetivo, Kaffe *sugiere* ajustar los vertidos que faltan para que el total se mantenga (nunca automático), y un flujo menor a la mitad de la velocidad objetivo se marca como lento (heurística de Kaffe).",
        "La báscula también llena la bitácora con tu dosis, agua, proporción y tiempo reales. En pour-over el drenado solo se mide cuando se puede ver: con el gotero solo sobre la báscula el peso debe bajar (al menos **2 g**) después del último vertido, y se da por terminado cuando baja menos de **0,3 g/s durante 3 s** (heurística de Kaffe). Con el gotero y la jarra juntos sobre la báscula el peso se queda plano, así que no se adivina nada: toca **Terminó el drenado** en el temporizador. Si el tiempo medido de la preparación superó en más de **20 %** (y 20 s) el tiempo total de la receta, Mis cafés agrega una segunda línea junto a la sugerencia basada en el sabor, “un clic o dos más grueso”; claramente más corto, “más fino”. Estos umbrales son heurísticas de Kaffe, no constantes publicadas, y la pista nunca se aplica sola.",
      ],
      refs: [],
    },
    {
      id: "brewer-size",
      title: "Tamaño del equipo: concentrado y completar",
      body: [
        "Algunos equipos caben menos de lo que pide una taza grande: una AeroPress Original admite unos **295 ml**, agua y café juntos. En la tarjeta Taza eliges el **Tamaño del equipo** (un modelo, tu propio tamaño de 100 a 3000 ml, o sin límite). Kaffe mantiene tu taza y tu dosis, prepara un **concentrado** que quepa y agrega el resto como agua caliente al final (un paso **Completar**).",
        "Lo que cabe es `0.95 × ml del equipo − 1.0 × g de café`: el café mojado ocupa cerca de 1 ml por gramo y se deja 5 % vacío para el bloom, el revuelto y el prensado. El concentrado nunca baja de **1:5**, porque con menos agua el lecho no se moja parejo. Ambos números son heurísticas de Kaffe (las recetas con bypass del Campeonato Mundial de AeroPress preparan a ~1:5 a 1:6). Si ni 1:5 cabe, la dosis se divide en tandas iguales y la ficha muestra una. El molido y el tiempo no cambian por el concentrado más fuerte. Ejemplo: Original, 23 g, taza de 350 g: prepara 257 g y completa con 93 g. Tus recetas guardadas también se adaptan: sus números guardados se conservan y solo cambia lo que preparas.",
        "Tamaños: AeroPress Go 237, Original 295, XL 590 ml (aeropress.com); prensa francesa Bodum Chambord 350, 500, 1000, 1500 ml; Clever Small 296, Large 500 ml; Hario Switch 200 y 360 ml; sifón Hario Technica TCA-2 240, TCA-3 360, TCA-5 600 ml.",
      ],
      refs: [],
    },
    {
      id: "rest",
      title: "Rest, listo para tomar y desgasificación",
      body: [
        "El café fresco sigue soltando CO₂, y una cama con gas hace bloom, se abomba y puede extraer disparejo. Un tueste **Rest** desgasifica en la bolsa: el día de brew por defecto de Kaffe es el **4**, y un Rest Light sigue bien hasta cerca de **21 días** — el día 10 es normal. Un tueste **listo para tomar (RTD)** está hecho para tomarse en **1–3 días** y suele saber hueco después del día 4.",
        "Mientras un Light sigue haciendo bloom (hasta cerca del día 10; Medium cerca del día 6), Kaffe sugiere recetas que sacan el gas primero — un bloom largo de **3×** y 45–60 s, un doble bloom o un espresso Blooming — y evita moler más fino sobre esa cama. El espresso reposa más que el filtro; esos días son práctica de cafetería, no un paper.",
        "La etiqueta “pico 3–5 días” de Kaffelogic es cuando la taza empieza a asentarse, no cuando se muere. Scott Rao encuentra que el café tostado por aire suele querer 1–4 semanas, y en la comunidad del Nano dicen que reposa más que el de tambor — Kaffe lo trata como oficio.",
      ],
      refs: ["kl-rest", "kl-rtd", "gcc-nano7", "rao-resting", "hedrick-bloom"],
    },
    {
      id: "after-brew",
      title: "Después del brew: leer tu taza",
      body: [
        "Si tienes refractómetro, Después del brew toma tu Brix o TDS medido y ubica la taza en la carta de control de brew. Kaffe nunca inventa un TDS por ti. Extracción = TDS × líquido ÷ dosis, donde el líquido depende del método.",
        "En inmersión (prensa francesa, Clever, AeroPress, cupping, cold brew, sifón) es toda el agua, porque el líquido que queda en el café molido es tan fuerte como la taza. En pour-over es la taza drenada — cerca del agua menos **2 g por gramo** de café si no la pesas. En espresso es el shot pesado.",
        "La carta muestra la caja SCA (**1,15–1,35%** TDS) o la europea (**1,20–1,45%**), ambas con **18–22%** de extracción; las recetas que buscan más a propósito, como el V60 con spin de Rao, tienen su propia ventana, igual que el phin (**4,2–5,2%** de TDS, heurística de Kaffe: la misma meta de 18–22% sobre una proporción mucho más corta). Mide a temperatura ambiente, pon el medidor en cero con tu agua de brew y filtra las muestras de espresso; Brix × 0,85 es solo una aproximación.",
      ],
      refs: ["sca-golden-cup", "liang-2021", "barista-hustle", "rao-v60"],
    },
    {
      id: "taste",
      title: "Cata: ácida o amarga, débil o fuerte",
      body: [
        "¿Sin refractómetro? Dos toques también sirven, según el Coffee Compass de Barista Hustle. **Ácida ↔ amarga** es extracción: ácida pide moler más fino o preparar un poco más largo; amarga, más grueso o más corto. **Débil ↔ fuerte** es fuerza: cierra el ratio para una taza más llena, ábrelo para una más suave.",
        "Esa división sigue la investigación: el ratio fija la fuerza, y la molienda y el tiempo fijan la extracción. Tu paladar siempre es la prueba final — la carta es solo un adelanto. En la tarjeta **Molienda · ajuste** (y en **Mis cafés**), la última taza catada se convierte en una **sugerencia para la próxima preparación**: ácida mueve el molino un paso más fino, amarga uno más grueso, débil o fuerte mueve la proporción cerca de **7 %** (**10 %** en espresso) y una taza balanceada lo deja todo igual. Si tienes una taza ácida y una amarga con el mismo molino, la sugerencia es el **punto medio** entre esos dos ajustes. Ese método de acotar y el tamaño de los pasos son heurísticas de Kaffe, no constantes publicadas. Lo que aprendes de un café se guarda como un **desfase respecto a la propuesta de molienda de Kaffe**, así que se mantiene si cambias la receta o los sabores buscados con el mismo molino y la misma banda de molienda (nunca entre bandas, por ejemplo de V60 a espresso); una taza débil o fuerte ajusta la proporción de la nueva receta. La temperatura se deja a la receta, porque con fuerza y extracción iguales casi no cambia la taza (Batali, Ristenpart y Guinard, 2020). El desfase es una heurística de Kaffe. También puedes marcar una taza con hasta tres sabores de la misma lista del lado de tostado y compararlos con lo que busca la bolsa.",
        "El agua también cuenta. El estándar SCA apunta a cerca de **40 mg/L** de alcalinidad; el agua de la llave dura y alcalina amortigua los ácidos y aplana las tazas Light y brillantes, así que la carta te avisa cuando es probable.",
      ],
      refs: ["frost-2020", "liang-2021", "sca-golden-cup"],
    },
    {
      id: "water",
      title: "Agua para preparar que puedes hacer",
      body: [
        "El agua es casi toda la taza y sus minerales importan. **GH** (dureza general, sobre todo magnesio y calcio) y **KH** (alcalinidad, sobre todo bicarbonato) se cuentan en mg/L como CaCO₃. Hendon, Colonna-Dashwood y Colonna-Dashwood (2014) encontraron que los iones del agua, y no solo los sólidos disueltos totales, cambian cuánto del café llega a la taza, y que el agua rica en magnesio extrae más. Su artículo no da una receta, así que Kaffe no lo convierte en un preset.",
        "La herramienta de agua convierte un objetivo en gramos. La sal de Epsom (MgSO₄·7H₂O, 246,47 g/mol) aporta dureza; el bicarbonato (NaHCO₃, 84,01 g/mol) aporta alcalinidad; el cloruro de calcio (CaCl₂·2H₂O, 147,01 g/mol) es el calcio opcional. 1 mmol/L de Mg²⁺ o Ca²⁺ son **100,09 mg/L** de GH; el bicarbonato cuenta **medio** mol de CaCO₃ por mol, así que 1 mmol/L de NaHCO₃ son unos **50 mg/L** de KH. Dosifica en agua **destilada**: la de la llave ya trae minerales y los gramos se sumarían.",
        "Objetivos: el **estándar SCAA (2009)** pide **68 mg/L** de dureza de calcio (17–85) y **40 mg/L** de alcalinidad, con **150 mg/L** de TDS (75–250), pH 7,0 y sodio cerca de 10 mg/L. Nombra la dureza de calcio, por eso su preset se hace con cloruro de calcio. **Rao / Perger** es **90 GH / 42 KH** y **Light & Bright de Hedrick** es **60 / 25**, ambos según el sitio de Scott Rao. La opción de dos botellas usa concentraciones que son una heurística de Kaffe, no una receta publicada. Verifica el resultado con un kit de gotas de GH / KH.",
      ],
      refs: ["scaa-water-2009", "rao-water", "hendon-2014"],
    },
    {
      id: "your-coffee",
      title: "Lo que cambia la bolsa",
      body: [
        "Este café toma lo que viene impreso en un café comprado — origen, variedad, proceso, metros de finca — y lo convierte en densidad, tamaño de grano y un sesgo de sabor. No busca una receta aparte por país.",
        "Eso alimenta ajustes chicos y con signo: las metas brillantes, frutales o florales preparan cerca de 1 °C más caliente (siempre con el límite) y un poco más fino; body y dulce profundo, cerca de 2 °C más fresco y más grueso; naturales y honey van un paso más grueso en papel, porque tienden a atascar. No hay un estudio publicado detrás de estos ajustes; son oficio y fallarán con algunos lotes.",
      ],
      refs: [],
    },
  ],
  groups: [
    {
      title: "Agua para preparar",
      refs: [
        ref("scaa-water-2009", "Specialty Coffee Association of America (2009). Water for Brewing Specialty Coffee, estándar v. 21 nov 2009 — TDS 150 mg/L (75–250), dureza de calcio 68 mg/L (17–85), alcalinidad 40 mg/L, pH 7,0 (6,5–7,5), sodio 10 mg/L."),
        ref("rao-water", "Rao, S. Lotus water drops (blog) — la receta Rao / Perger a 90 GH / 42 KH y Light & Bright de Lance Hedrick a 60 GH / 25 KH."),
        ref("hendon-2014", "Hendon, C.H., Colonna-Dashwood, L. y Colonna-Dashwood, M. (2014). The role of dissolved cations in coffee extraction. Journal of Agricultural and Food Chemistry 62(21), 4947–4950."),
      ],
    },
    {
      title: "Investigación: extracción, temperatura, cupping",
      refs: [
        ref("sca-golden-cup", "Lockhart, E.E. / SCA. The Coffee Brewing Handbook y Golden Cup — ~55 g/L, 18–22% de extracción, 90–96 °C sobre el café; las cafeteras certificadas llegan a 92 °C en el primer minuto y nunca pasan de 96 °C."),
        ref("batali-2020", "Batali, M.E., Ristenpart, W.D. & Guinard, J.-X. (2020). Brew temperature, at fixed brew strength and extraction, has little impact on the sensory profile of drip brew coffee. Scientific Reports 10, 16450 — 87 / 90 / 93 °C con TDS y extracción iguales."),
        ref("frost-2020", "Frost, S.C., Ristenpart, W.D. & Guinard, J.-X. (2020). Effects of brew strength, brew yield, and roast on the sensory quality of drip brew coffee. Journal of Food Science — fuerza y extracción dominan; el tueste igual mueve atributos."),
        ref("liang-2021", "Liang, J., Chan, K.C. & Ristenpart, W.D. (2021). An equilibrium desorption model for the strength and extraction yield of full immersion brewed coffee. Scientific Reports 11, 6904 — la inmersión se asienta cerca de 21% de extracción con cualquier tueste, molienda y 80–99 °C; el ratio fija la fuerza."),
        ref("liang-2021-sca", "SCA News. How strong is the coffee you’re cupping? — resumen en lenguaje sencillo de Liang et al. (2021)."),
        ref("sca-cupping", "Specialty Coffee Association. Protocolo de cupping — 8,25 g / 150 mL, 93 °C, 4 min, romper y limpiar."),
      ],
    },
    {
      title: "Altitud",
      refs: [
        ref("boil-table", "Tabla barométrica de ebullición vs altitud (p. ej. 1 800 m → 94,0 °C), que coincide con ebullición ≈ 100 − altitud/300 °C."),
        ref("pdg-2018", "Perfect Daily Grind (2018). How elevation affects brew temperature — Tamas Erdélyi: a 1 524 m perdiste ~5,5 °C; en Bogotá o Cuzco muele más fino y/o usa presión."),
      ],
    },
    {
      title: "Competencia",
      refs: [
        ref("medina-2023", "Medina, C. (2023). World Brewers Cup — Origami, ~16 g / 250 g, 91 °C, cinco pulsos de 50 g."),
        ref("wolfl-2024", "Wölfl, M. (2024). World Brewers Cup — OREA V4, 17 g / 270 g, 93 °C, ~2:20."),
        ref("peng-2025", "Peng, G. (2025). World Brewers Cup — SOLO, 15 g / 210 g, 96 °C y luego 80 °C, 1:45."),
        ref("stanica-2024", "Stanica, G. (2024). World AeroPress Championship — invertida, 18 g / 100 g a 96 °C, diluida."),
        ref("pop-2025", "Pop, N. (2025). World AeroPress Championship — normal, 18 g / 100 g a 84 °C más un bypass de 70 g a 50 °C."),
        ref("merikanto-2021", "Merikanto, T. (2021). World AeroPress Championship — invertida, 18 g / 200 g a 80 °C, agitación suave."),
        ref("van-bunnik-2019", "van Bunnik, W. (2019). World AeroPress Championship — invertida 30 g / 100 g, ~40 s, diluida, servida a ~60 °C."),
        ref("kasuya-2016", "Kasuya, T. (2016). World Brewers Cup — el método 4:6: el primer 40% define ácido vs dulce (más agua en el primer vertido, más acidez)."),
        ref("wang-2017", "Wang, C. (2017). World Brewers Cup — V60, 15 g / 250 g, 92 °C, un vertido al centro, ~2:00."),
        ref("mccarthy-2013", "McCarthy, J. (2013). World Brewers Cup — Kalita Wave, 24 g / 380 g, vertido en columna con poca agitación, ~3:30."),
        ref("hsu-2022", "Hsu, S. Y. (2022). World Brewers Cup — OREA, 14 g / 200 g, primer vertido a 70 °C y luego 95 °C."),
        ref("du-2019", "Du, J. N. (2019). World Brewers Cup — Origami, 16 g / 240 g, 94 °C, tres vertidos, sin bloom, ~1:46."),
        ref("bull-2025", "Bull, J. (2025). US Brewers Cup — Hario Switch, primero percolación y luego infusión."),
        ref("wipvasutt-2023", "Wipvasutt, T. (2023). World AeroPress Championship — 16 g más 2 g a mitad del brew, 89 °C, bypass dividido."),
        ref("wbc-espresso", "World Barista Championship 2024–25, recetas de espresso del servicio abierto (grupo ~1:2–1:2,5, 90–94 °C). World Coffee Events / declaraciones de los competidores."),
        ref("sprofiler", "Perfiles de la comunidad SproFiler para Gaggiuino — Adaptive Light/Dark, Blooming espresso, Extractamundo Dos!, Londinium, Leva, Low High Low, Stock 9 Bar, Filter 2.1."),
      ],
    },
    {
      title: "Guías de fabricantes (rutinas Diarias)",
      refs: [
        ref("hario-v60", "Hario UK. Cómo preparar con el V60 — 15 g / 250 g a 92–94 °C, bloom de 45 g durante 30–45 s, verter hasta 150 g y luego 250 g, 2:30–3:00."),
        ref("hario-switch", "Hario UK. Cómo preparar con el V60 Switch — 15 g / 250 g a 92–94 °C, bloom cerrado de 50 g durante 30 s, llenar, abrir a 2:00, girar, ~3:00."),
        ref("kalita-wave", "Kalita USA. El método de filtrado de Kalita — 20 g / 320 g, bloom de 60 g durante 30–45 s y el resto en incrementos circulares."),
        ref("chemex-brew", "CHEMEX. Instrucciones de la serie Classic — molienda media-gruesa, bloom de ~30 s, vertidos circulares lentos. No da proporción ni tiempo."),
        ref("aeropress-how-to", "AeroPress. Signature Brew (primeros pasos) — 16–18 g, agua hasta la marca 4 a 85 °C, revolver ~3 s, émbolo para hacer vacío, esperar 60 s, presionar suave hasta el siseo."),
        ref("bialetti-moka", "Bialetti. Moka Express — agua hasta la válvula de seguridad, filtro lleno sin presionar, fuego bajo, apagar cuando haya subido todo."),
      ],
    },
    {
      title: "Comunidad (Hoffmann y estilo SCA)",
      refs: [
        ref("hoffmann-v60", "Hoffmann, J. The Ultimate V60 Technique — bloom, 60% del vertido, revolver."),
        ref("rao-v60", "Rao, S. V60 — bloom con spin, dos vertidos, 20 g / 330 g, ~97 °C, 4:00–4:30."),
        ref("hedrick-bloom", "Hedrick, L. Doble bloom y luego un vertido rápido al centro (para cafés con gas)."),
        ref("hoffmann-iced", "Hoffmann, J. Filtro japonés con hielo — 65 g/L, 60% de agua caliente sobre 40% de hielo en la jarra."),
        ref("hoffmann-chemex", "Hoffmann, J. Chemex como adaptación del V60 — 30 g / 500 g, ~4:10."),
        ref("hoffmann-switch", "Hoffmann, J. Hario Switch de todos los días — 15 g / 250 g, ~2:00 de infusión, abrir a ~2:15."),
        ref("fukahori-switch", "Fukahori, E. Receta Switch de su tienda (MAME): bloom cerrado y luego vertido abierto al centro. Su rutina del WBrC 2018 fue una GINA a 17 g / 220 g, 80 / 95 / 80 °C."),
        ref("kasuya-super-hybrid", "Kasuya, T. Super Hybrid (2025) — 20 g / 300 g, bloom cerrado, vertidos del medio abiertos, último vertido cerrado y fresco a 70–80 °C, abrir a ~3:30."),
        ref("wibawa-switch", "Wibawa, R. Doble inmersión en una Switch — 15 g / 220 g, 86 °C y luego 92 °C (WBrC 2024, 3.º). Hario Asia / resúmenes de competidores."),
        ref("hoffmann-french-press", "Hoffmann, J. The Ultimate French Press Technique — 30 g / 500 g, romper la costra, dejar asentar, bajar el émbolo hasta la superficie."),
        ref("hoffmann-moka", "Hoffmann, J. Moka — agua caliente hasta la válvula, sin compactar, apagar en el primer chorro rubio."),
        ref("coava-phin", "Coava Coffee Roasters. Guía del phin — 16 g / 100 g, 202–205 °F, 30 g en 0:00, hasta 100 g en 0:45, primera gota 2:00–2:30, listo 5:00–6:00 (coavacoffee.com/brew-methods/phin)."),
        ref("hoffmann-cold-brew", "Hoffmann, J. Cold brew — ~75 g / 1 L, refrigerador ~12 h, más fino que “piedras.”"),
        ref("ccc-cold-brew", "Counter Culture Coffee. Guía de cold brew — concentrado 1:8."),
      ],
    },
    {
      title: "Rest y listo para tomar (lado del tueste, para el día de brew)",
      refs: [
        ref("kl-rest", "Kaffelogic. Perfil Rest — pico 3–5 días."),
        ref("kl-rtd", "Kaffelogic. Perfil RTD — tomar en 1–3 días."),
        ref("gcc-nano7", "Green Coffee Collective. Guía del Kaffelogic Nano 7 — consejo de la comunidad: los tuestes Nano quieren más reposo que los de tambor. Se trata como oficio: Wang & Lim (2014, Food Res. Int.) encontraron que los tuestes rápidos y calientes desgasifican más rápido al mismo grado de tueste."),
        ref("rao-resting", "Rao, S. Resting roasts: is fresher better? — los tuestes por aire y lecho fluido suelen querer 1–4 semanas, no 3–5 días."),
      ],
    },
    {
      title: "También citado en las notas de Kaffe",
      refs: [
        ref("honest-coffee-guide", "Cartas de molinos de Honest Coffee Guide — bandas de micras por método para cerca de 210 molinos; de ahí salen los clicks de partida de Kaffe."),
        ref("barista-hustle", "Barista Hustle — citado junto a Liang et al. (2021) por el líquido que retiene el café usado (Liang midió 2,48 ± 0,19 g/g en una cama drenada)."),
        ref("cafe-recipes", "Recetas de cafetería bien documentadas (agregadas 2026-09): A Better 1-Cup V60 de Hoffmann (Hario USA), April Coffee Roasters, Tim Wendelboe, Stumptown, sifón de Sprudge y Blue Bottle, batch SCA Golden Cup, Batch Brew Basics y allongé de Scott Rao (docs de Decent), Kyoto slow drip (Hario / Coffee Circle)."),
        ref("wac-archive", "World AeroPress Championship — archivo completo de recetas."),
      ],
    },
  ],
  limits: [
    "La carta es un adelanto; tu paladar tiene la última palabra.",
    "Las recetas de competencia Light calibran solo filtro y espresso Light — Medium se apoya en la práctica SCA, y Dark es oficio.",
    "Kaffe no modela la química del agua (ppm, calcio, magnesio); Medina especificó ~65 ppm y Kaffe no.",
    "Los clicks de molino son un punto de partida: el desgaste de los burrs y la densidad del grano mueven el número real.",
    "Después del brew necesita un Brix o TDS medido; Kaffe no inventa un objetivo de TDS.",
    "Los ajustes por sabor y variedad no salen de un paper y fallarán con algunos lotes.",
  ],
};

const ROAST_ES: ScienceTab = {
  intro:
    "Kaffe no elige una plantilla de 6, 9 u 11 minutos para estirarla. Estima qué tan rápido tu grano va a secarse, dorarse, hacer crack y desarrollarse según lo que sabes del lote, y luego dibuja la curva — hoy calibrada para la Kaffelogic Nano 7.",
  sections: [
    {
      id: "phases",
      title: "Las fases de un tueste",
      body: [
        "El **drying** va de la carga al amarillo, cerca de **150 °C**, mientras el agua se evapora y enfría el grano. **Maillard** va del amarillo al first crack: azúcares y aminoácidos se doran en aroma, dulzor y cuerpo. El **first crack** es el vapor rompiendo la pared celular, cerca de **196–205 °C** dentro del grano. El **development** es el tiempo del crack al drop, y define el grado de tueste.",
        "Kaffe estima la velocidad de cada fase, la temperatura y el tiempo del crack y el development, y luego nombra el resultado por tiempo total: Nordic bajo **7:45**, Classic **7:45–10:00**, Slow sobre **10:00**. El nombre describe, no controla.",
        "Los números están calibrados para la Kaffelogic Nano 7, una tostadora de aire en lecho fluido a cerca de **120 g**, la única que Kaffe soporta hoy. Otra máquina calienta, mide y carga distinto, así que necesita su propia calibración; Kaffe no traduce un perfil Nano a otra tostadora.",
      ],
      refs: ["rao-2014", "van-boekel-2006", "schwartzberg-2002"],
    },
    {
      id: "moisture",
      title: "Humedad y drying",
      body: [
        "La investigación de tueste modela la salida del agua como una difusión impulsada por el calor, y la evaporación se lleva mucha energía. Por eso el grano más húmedo, más grande o más denso **sube más lento** de cerca de 50 a 150 °C. Kaffe no corre ese modelo completo; mantiene las mismas direcciones, medidas contra una referencia de **680 g/L** y **11%** de humedad.",
        "Los granos grandes como Pacamara y Maragogipe tardan más en calentarse por dentro; el lavado seca un poco más rápido que el natural, honey o anaerobic. Un drying y un Maillard más rápidos suelen dar más brillo y aroma con menos cuerpo; más lentos dan más caramelo y chocolate, con más viscosidad.",
      ],
      refs: ["schwartzberg-2002", "hernandez-2007", "labuza-1981", "kornman-2017"],
    },
    {
      id: "first-crack",
      title: "Predecir el first crack",
      body: [
        "Kaffe estima el crack desde la densidad: crack ≈ 203,5 + 3,8 × (densidad − 680) / 80 °C. Un grano más denso tiene una pared más fuerte que romper. Esa pendiente es una heurística propia de Kaffe — ningún estudio publicado relaciona densidad y temperatura de crack, y Kaffelogic solo dice que el crack suele empezar cerca de **205 °C**. Los lavados llevan −0,5 °C, los naturales +0,3 °C, y un crack estimado se mantiene al menos **4 °C** bajo el drop para que un Light conserve una banda de development.",
        "La humedad retrasa **cuándo** llega el crack, no su temperatura. La sonda expuesta del Nano marca varios grados más que el centro del grano (cerca de 203–210 °C en el crack). La mejor estimación es la tuya: anota dónde hace crack este lote y ponlo en First crack esperado.",
        "La estimación de Kaffe sí se mueve con la meta de sabor, por el ajuste de sabor: en un plan Light de un lavado colombiano, por ejemplo, Floral sola deja el crack cerca de 2 °C más bajo que sin meta. El crack medido no la siguió: en 18 tuestes registrados de 4 lotes, la temperatura de crack no siguió el término de sabor dentro de un lote (pendiente −0,21 ± 0,76 °C, donde se esperaría cerca de +1 °C por unidad). Quitar el término bajaría el error fuera de muestra de 3,31 °C a 2,08 °C en esos tuestes, pero la ganancia es débil (−0,4 a +1,7 °C; un lote concentra 13 de 18 tuestes) y desaparece si la marca llega unos 10 s después del inicio real. La evidencia todavía es demasiado débil para cambiar la estimación — la temperatura de crack viene de densidad, proceso, variedad y ajuste de sabor, y las metas de sabor también dan forma al Maillard y al development — una heurística de Kaffe, no una constante publicada. Solo totales de los tuestes del estudio.",
      ],
      refs: ["hernandez-2007", "schwartzberg-2002"],
    },
    {
      id: "development",
      title: "Development y DTR",
      body: [
        "DTR = tiempo después del first crack ÷ tiempo total hasta el drop. Münchow y colegas encontraron que el **color** del tueste predice más el sabor, pero con el mismo color el **tiempo de development** movió la taza más que el tiempo hasta el crack. Con Agtron 76 fijo y cambiando solo el tiempo después del crack, el development corto supo más frutal, dulce y ácido; el largo, más tostado, a nuez y amargo.",
        "El conocido **20–25%** es la banda de oficio de Scott Rao para tambores cargados, y él mismo nota que las tostadoras de mucha energía desarrollan bien cerca de **15%**. El Nano es un lecho fluido de mucha potencia, así que Kaffe trabaja en **15–27%** para Medium y Dark como meta (al menos **75 s** / **90 s** de development), sumando un poco para espresso donde el piso de RoR lo permite. **El Light se diseña por RoR, no por DTR.** Un drop Light queda solo ~4 °C sobre el crack, así que un piso de DTR estancaba el development en 2–3 °C/min y horneaba el grano. Kaffe ahora mantiene el RoR promedio de development en **≥ 5 °C/min** (y ≥ 0,55 × el RoR en el crack), con un mínimo de **36 s**; el DTR solo se reporta (~8–15% en este lecho fluido). **Medium y Dark usan el mismo piso como tope:** la meta de DTR solo alarga el development mientras el RoR promedio se mantenga en **≥ 5 °C/min** (los perfiles medium y dark de Kaffelogic mantienen 5,4–8,9 °C/min; los logs de Kaffe con planes de rango medio desarrollaron a solo 1,6–4,3 °C/min, el estancamiento contra el que advierte Rao). Medium además conserva al menos **75 s** de development y Dark **90 s** (heurísticas de Kaffe; los perfiles dark de Kaffelogic en nuestros logs desarrollaron 95–173 s). Si el drop queda demasiado cerca del crack para ambas cosas, Kaffe sube un poco el drop en vez de recortar el development. (Medium se detiene cerca de 213,8 °C; más allá el development se acorta, hasta 60 s, para mantener el RoR, y Studio lo avisa). Donde el tope aplica, el DTR real queda bajo la meta de 15–27% (Medium 10–21%, Dark 14–24% en nuestros lotes de prueba). El valor de 5 °C/min es una heurística de Kaffe. Toda la curva se construye primero como RoR: un RoR suave que sube pronto y solo desciende (calentamiento newtoniano, sin desplome ni latigazo), integrado hasta los puntos de amarillo, crack y drop. Si el crack llega temprano (granos de baja densidad o un crack medido bajo), un Light tiene más grados por subir después. Kaffe alarga el development para que el RoR siga bajando, aunque el tueste quede algo más desarrollado. El límite de **16 °C/min** en el crack es una heurística de Kaffe, basada en pocos registros donde una curva más empinada terminó en un thermal runaway.",
        "El nivel de tueste de Kaffelogic (0,1–5,9) es una parada en la tabla de temperaturas del perfil, no un color ni un DTR. El Light de Kaffe es **1,6** (~209 °C), Medium **3,2** (~212 °C), Dark **4,6** (~215 °C): el estilo fija la temperatura de drop inicial (Medium y Dark pueden subirla un poco para mantener el development en ≥ 5 °C/min) y la curva se rehace en torno a ella.",
      ],
      refs: ["munchow-2020", "alstrup-2020", "rao-2014", "rao-dtr-2016", "rao-espresso-2017", "hilder-dta", "ribes-2020"],
    },
    {
      id: "dose",
      title: "Dosis térmica",
      body: [
        "**Dosis térmica.** Studio muestra el tiempo sobre 150 °C ponderado por Arrhenius (heurística de Kaffe, 100 kJ/mol; la razón casi no cambia entre 60 y 140 kJ/mol) frente al tueste Nordic de Kaffelogic soltado en el nivel 2,0. La misma temperatura de drop en un tueste más largo es más oscura, y llegar al mismo color con tueste corto-caliente o largo-frío cambia la química (Baggenstoss 2008). Si un Light pasa de **1,15×**, Kaffe empina el Maillard, recorta el development al mínimo y luego baja el drop (nunca bajo crack + 2,5 °C).",
      ],
      refs: ["hernandez-2008", "baggenstoss-2008"],
    },
    {
      id: "density",
      title: "Densidad desde la altitud de la finca",
      body: [
        "Las fincas más altas suelen dar granos más densos. Un estudio de Nepal de 2021 midió cerca de **620 kg/m³** a 800–900 m subiendo a cerca de **688 kg/m³** a 1 400–1 500 m — unos **0,11 g/L por metro** — y un estudio de Indonesia encontró la misma dirección.",
        "Sin una medición, Kaffe estima densidad ≈ 640 + 0,11 × (altitud − 850) g/L, entre 600 y 780, y luego la ajusta por origen y variedad. Si mediste el lote, apaga Densidad por altitud: el grano más denso recibe más preheat y un drying más largo; el más blando, menos preheat y más fan.",
      ],
      refs: ["kamal-2021", "randriani-2016"],
    },
    {
      id: "boosts",
      title: "Boosts",
      body: [
        "El kit BOOST es hardware; una **zona** de boost es software. El Nano se guía por el rate of rise, y un boost suma una cantidad fija de °C/min a ese objetivo — como apuntar contra la corriente al navegar. Si el tueste se sale de la línea de diseño el boost se diluye: +5 °C/min por 2 minutos no garantiza +10 °C.",
        "Siguiendo a Rao, un tueste debería entrar al crack ya desacelerando, así que en Rest Kaffe nunca agrega calor hacia el crack por su cuenta. Su freno de flick va de cerca de **45 s** a **3 s** antes del crack, a **−2 a −6 °C/min**, porque Kaffelogic aconseja terminar cualquier boost negativo antes de que empiece el crack.",
        "De las tres zonas del Nano, Rest solo enciende una cuando el grano la necesita: drying para lotes húmedos (cerca de 12% o más) o naturales y anaerobic densos, Maillard para honey o metas de cuerpo, y un freno después del crack para tuestes oscuros, espresso o de cuerpo que llegan calientes.",
      ],
      refs: ["hilder-boosts", "rao-2014", "kl-roasters-companion"],
    },
    {
      id: "rtd",
      title: "Rest vs listo para tomar",
      body: [
        "**Rest** (por defecto) sigue los perfiles Rest de Kaffelogic: el CO₂ se queda en el grano y sale en la bolsa, con pico **3–5 días** después del tueste. **RTD** sigue los perfiles listos para tomar de Kaffelogic: el tueste mismo saca el CO₂, así que el café está mejor en **1–3 días** y se cae hacia el día 4.",
        "En RTD, Kaffe agrega un escalón de rate of rise en Maillard y un boost a través del first crack, usa pendientes un poco más empinadas y omite el freno después del crack, que retendría el gas. Rest usa boosts solo donde el grano los necesita.",
        "En la comunidad se dice que los tuestes del Nano necesitan más reposo que el café de tambor. Kaffe lo trata como oficio: un estudio encontró que los tuestes rápidos y calientes en realidad desgasifican **más rápido** al mismo grado de tueste. El switch Cuándo tomar es esta elección — no el kit BOOST.",
      ],
      refs: ["kl-rest", "kl-rtd", "kl-core-profiles", "fnq-rest", "gcc-nano7", "wang-lim-2014"],
    },
    {
      id: "flavor",
      title: "Metas de sabor",
      body: [
        "Puedes elegir hasta dos metas de sabor; dos elecciones se reparten un mismo presupuesto. Floral, frutal, brillante y jugoso se apoyan en un drying y un Maillard más empinados con development más corto, porque los aromas volátiles y los ácidos se pierden con calor y tiempo. Dulce profundo y cuerpo se apoyan en un Maillard más largo y más development, porque los compuestos del dorado necesitan tiempo. En 12 de 16 logs de Kaffe el Maillard real salió más corto que el diseñado (mediana −18 s) sin importar el sabor: es un rasgo de la máquina, no un efecto del sabor.",
        "Son reglas de oficio de la práctica de tueste, no un mapa publicado de una palabra de sabor a una curva. Un tueste no puede crear notas que el grano no tiene — el color y el tiempo mueven un espacio compartido de acidez y dorado; no reescriben el origen. Por eso un estilo Dark marca floral y frutal como a evitar, y por eso la variedad y el proceso ajustan las sugerencias.",
      ],
      refs: ["rao-2014", "kornman-2017", "yeretzian-2002", "van-boekel-2006", "munchow-2020"],
    },
    {
      id: "fan",
      title: "Fan",
      body: [
        "El fan por defecto del Nano es **14 700 RPM**. En **101** perfiles públicos del Nano (sep. 2026), 72 empiezan cerca de 14 700, la bajada mediana es de **1 500 RPM** y la mayoría baja el fan a mitad del tueste, no en el crack.",
        "Kaffe sigue esa forma oficial actual — más aire durante el drying para sacar la humedad y mantener el lecho parejo, y menos en development para que el calentador termine — bajando de cerca de 14 700 a 13 200 RPM, sin caída tardía y sin desplome en el crack. El tamaño de la carga no cambia la forma; el firmware BOOST ajusta la velocidad del fan según la carga, alrededor de la referencia de **120 g**.",
      ],
      refs: ["kl-fan-default", "kl-profiles-census", "kl-fan-community", "kl-fan-load", "kl-ref-load", "schwartzberg-2002"],
    },
    {
      id: "live-roast",
      title: "Tueste en vivo y escucha del primer crack",
      body: [
        "El modo En vivo muestra el reloj del tueste frente al plan del perfil: secado hasta el amarillo (**150 °C**), Maillard hasta el crack esperado y luego desarrollo, con el DTR en vivo frente al objetivo de diseño. No tiene temperatura en vivo; la curva es el plan, no una medición. Un monitor integrado (reproducción de un log guardado, solo dev/demo) calcula un **RoR con ventana móvil de 15 s**, avisa si te desvías más de la banda de **±3 °C** del modo Revisar durante **10 s** (se limpia a ±2 °C) y predice el primer crack con el RoR actual promediado con el RoR de diseño en el crack; se muestra una advertencia si el final planeado deja menos de **60 s** de desarrollo. Todo esto son heurísticas de Kaffe. Tras el tueste puedes importar el .klog de la tostadora y comparar plan y real en el modo Revisar.",
        "Opcionalmente el micrófono escucha el primer crack. La señal pasa por un filtro pasa-altos a **2,5 kHz** y un crack es un chasquido corto muy por encima del ruido de base (pico ≥ 5× el nivel mediano de 30 s); una alerta requiere **3 chasquidos en 10 s** junto con un aumento sostenido en esa banda (≥ 3 dB durante 4 s), o 5 chasquidos, y solo desde unos 90 s antes del crack esperado. Todos los umbrales son heurísticas de Kaffe, no constantes publicadas. El audio se analiza en el dispositivo y nunca se guarda ni se envía. Kaffe no controla la tostadora: tú marcas el primer crack en la tostadora, y con el DTR del firmware esa marca fija el desarrollo.",
      ],
      refs: ["rao-2014"],
    },
    {
      id: "ror-events",
      title: "Eventos de RoR en un log",
      body: [
        "El modo Revisar marca tres eventos en un tueste registrado, con el RoR suavizado a 15 s. Un **crash** (RoR que cae en 30 s al menos 8 °C/min más rápido que el RoR de diseño, hasta la mitad de su pico o menos y al menos 3 °C/min bajo el diseño, a un minuto del primer crack; una caída que el propio perfil planea no es un crash) tiende a aplanar el sabor; un **flick** (RoR que sube al menos 8 °C/min más que el RoR de diseño en 30 s tras el crack) tiende a dar notas quemadas o muy tostadas (Rao). Un **surge** (RoR al menos 10 °C/min sobre el diseño durante 10 s o más entre amarillo y crack) suele indicar que el grano se quedó atrás de una curva de diseño demasiado empinada y el controlador compensó de golpe.",
        "Estos umbrales son heurísticas de Kaffe, no constantes publicadas. Si no se marcó el primer crack, el momento del crack se estima con la temperatura de crack esperada del perfil.",
        "El Nano 7 suele terminar **+1…+4 °C sobre la curva de diseño** (29 logs: perfiles de fábrica mediana +2,8 °C, Kaffe cerca de +2 °C); es el controlador y la exotermia posterior al crack, no un error de curva, así que Kaffe mantiene el final de curva estilo nórdico con el que compara su tope de dosis en Light. El secado tardío (140–220 s) suele quedar **−1,5…−7 °C** y se recupera; la potencia del calentador escala con el voltaje de red al cuadrado (115 V frente a 122 V es cerca de 11 % menos). Se suele marcar el primer crack tarde, y con el DTR del firmware el tueste termina en el DTR desde la marca, así que el desarrollo real es mayor al mostrado. En un tueste registrado el crack empezó unos 15 s (2 °C) antes de la marca, así que el DTR desde el inicio fue cerca de 14 % frente al 10 % reportado. Kaffe aún no detecta el inicio automáticamente (solo con el log daba inicios falsos). Marca en los primeros estallidos de los que estés seguro.",
      ],
      refs: ["rao-2014"],
    },
    {
      id: "colour-cupping",
      title: "Registros de color y cata",
      body: [
        "La Biblioteca guarda por tueste lecturas de color (Agtron, molido o grano entero) y formularios de cata. El Agtron molido y el de grano entero son escalas distintas (el entero marca más alto), así que Kaffe las guarda por separado. Las lecturas aún no cambian el modelo de tueste; se reúnen, junto con perfil, nivel y crack y descarga medidos, para calibrar el color más adelante.",
        "El formulario de cata sigue el Coffee Value Assessment de SCA: uno descriptivo (intensidad 0–15 por atributo y descriptores) y uno afectivo (agrado de 9 puntos por atributo). Kaffe no pudo verificar la fórmula del puntaje afectivo de SCA en un documento de SCA, así que muestra las calificaciones y su suma y no calcula un puntaje; para eso usa la calculadora de SCA. La lista de descriptores es una simplificación de Kaffe de la rueda de sabores de SCA.",
      ],
      refs: ["sca-cva"],
    },
    {
      id: "roast-dial",
      title: "Ajuste con el registro de tuestes",
      body: [
        "En Plan, la tarjeta Registro de tuestes muestra los últimos cinco tuestes del lote. Después de catar, marca cada uno como Sub, Bien o Sobre desarrollado. Sub sube el nivel de Kaffelogic 0,3 para el próximo tueste, Sobre lo baja 0,3 y Bien lo mantiene. Si un tueste anterior fue al revés del otro lado, Kaffe sugiere el punto medio entre los dos. Usar fija ese nivel en el plan.",
        "Es una heurística de Kaffe, no una regla publicada. El nivel es la palanca porque en Kaffelogic es el punto de descarga; 0,3 equivale a unos 0,65 °C de descarga en la tabla nórdica, un cambio pequeño para probar uno a la vez. El veredicto es tuyo, desde la taza: un tueste subdesarrollado suele saber herbáceo, ácido o astringente, y uno sobredesarrollado tostado o amargo.",
      ],
      refs: [],
    },
  ],
  groups: [
    {
      title: "Color y cata",
      refs: [
        ref("sca-cva", "Specialty Coffee Association. The Coffee Value Assessment (CVA), 2024 — evaluaciones descriptiva, afectiva, física y extrínseca; calculadora del puntaje afectivo en sca.coffee/cuppingscore."),
      ],
    },
    {
      title: "Calor, masa, Maillard",
      refs: [
        ref("schwartzberg-2002", "Schwartzberg, H.G. (2002). Modeling bean heating during batch roasting of coffee beans. En Engineering and Food for the 21st Century, pp. 862–881. CRC Press — balances de humedad y energía que usan los modelos de tueste posteriores."),
        ref("hernandez-2007", "Hernández, J.A., Heyd, B., Irles, C., Valdovinos, B. & Trystram, G. (2007). Analysis of the heat and mass transfer during coffee batch roasting. Journal of Food Engineering 78(4), 1141–1148."),
        ref("van-boekel-2006", "van Boekel, M.A.J.S. (2006). Formation of flavour compounds in the Maillard reaction. Biotechnology Advances 24(2), 230–233."),
        ref("labuza-1981", "Labuza, T.P. & Saltmarch, M. (1981). The nonenzymatic browning reaction as affected by water in foods. En Water Activity: Influences on Food Quality. Academic Press — el dorado es más rápido con actividad de agua cerca de 0,6–0,7."),
      ],
    },
    {
      title: "Densidad, altitud, calidad del verde",
      refs: [
        ref("kamal-2021", "Kamal, B.K., Acharya, B., Srivastava, A.K. & Pandey, M. (2021). Effect of different altitudes in qualitative and quantitative attributes of green coffee beans (Coffea arabica) in Nepal. International Journal of Horticulture, Agriculture and Food Science 5(3), 1–7."),
        ref("randriani-2016", "Randriani, E., Dani & Mubassysyir, H. (2016). Physical bean quality of Arabica coffee cultivated at high and medium altitude. Pelita Perkebunan 32(3) — densidad aparente ~0,72 en altura vs ~0,65 g/mL a altitud media."),
      ],
    },
    {
      title: "Oficio de tueste (DTR, ácidos, cuerpo)",
      refs: [
        ref("rao-2014", "Rao, S. (2014). The Coffee Roaster’s Companion — DTR ~20–25%; el lenguaje de fases que usa el tueste de especialidad."),
        ref("kornman-2017", "Kornman, C. (2017). The relationship between water activity and the Maillard reaction in roasting. Royal Coffee — pruebas preliminares en tostadora de muestras: Maillard más rápido, más dulzor y acidez, menos viscosidad; más lento, más cuerpo."),
        ref("yeretzian-2002", "Yeretzian, C., Jordan, A., Badoud, R. & Lindinger, W. (2002). From the green bean to the cup of coffee: investigating coffee roasting by on-line monitoring of volatiles. European Food Research and Technology 214, 92–104 — los aromas se forman y luego se pierden con calor y tiempo."),
      ],
    },
    {
      title: "Kaffelogic (máquina, boosts, Rest/RTD)",
      refs: [
        ref("hilder-boosts", "Hilder, C. Boosts – C/min vs %/min. Comunidad Kaffelogic — los boosts como °C/min sumados al error de rate of rise."),
        ref("kl-rtd", "Kaffelogic. Perfil RTD — tomar en 1–3 días."),
        ref("kl-rest", "Kaffelogic. Perfil Rest — pico 3–5 días."),
        ref("kl-core-profiles", "Kaffelogic. Resumen de perfiles de fábrica."),
        ref("fnq-rest", "Fnq. Rest time and profile selection. Comunidad Kaffelogic — el escalón de rate of rise en RTD, “T through crack” y el CO₂."),
        ref("gcc-nano7", "Green Coffee Collective. Kaffelogic Nano 7: Everything You Need to Know — reposo en lecho fluido vs tambor; RTD como la excepción para tomar ya."),
        ref("kl-fan-default", "Kaffelogic. Tueste disparejo — fan por defecto 14 700 RPM; la transformación de Studio es un desplazamiento uniforme de RPM."),
        ref("kl-fan-load", "Kaffelogic. Perfil de fan vs carga (BOOST)."),
        ref("kl-ref-load", "Kaffelogic. Tamaño de carga de referencia (120 g)."),
        ref("kl-fan-community", "Comunidad Kaffelogic. Perfilado de fan — sin cambios bruscos de fan hacia el first crack."),
        ref("kl-profiles-census", "Biblioteca pública de perfiles Nano 7 — el censo de formas de fan de Kaffe sobre 101 perfiles."),
      ],
    },
    {
      title: "También citado en las notas de Kaffe",
      refs: [
        ref("munchow-2020", "Münchow, Alstrup, Steen & Giacalone (2020). Beverages 6:29 — el color predice más el sabor; con el mismo color, el tiempo de development mueve la taza más que el tiempo hasta el crack."),
        ref("alstrup-2020", "Alstrup, Petersen, Larsen & Münchow (2020). Beverages 6:70 — Agtron 76 fijo, tiempo después del crack 90 / 143 / 266 / 390 s: corto sabe más frutal y ácido, largo más tostado y amargo."),
        ref("hernandez-2008", "Hernández, J.A., Heyd, B. & Trystram, G. (2008). On-line assessment of brightness and surface kinetics during coffee roasting. J. Food Eng. 87(3):314–322."),
        ref("baggenstoss-2008", "Baggenstoss et al. (2008). J. Agric. Food Chem. 56:5836–5846 — el mismo color por tueste corto-caliente o largo-frío cambia la química."),
        ref("rao-dtr-2016", "Rao, S. (2016). Nota de blog sobre el development time ratio — la banda de 20–25% como oficio, no como ley."),
        ref("rao-espresso-2017", "Rao, S. (2017). Nota de blog sobre tostar para espresso vs filtro — el espresso suele ser de un color un poco más oscuro, no de un DTR mucho más largo."),
        ref("hilder-dta", "Hilder, C. Development Time Analysis. Comunidad Kaffelogic — en una curva fija, subir el nivel de tueste siempre sube el DTR; los perfiles por defecto quedan cerca de 20% en niveles claros."),
        ref("ribes-2020", "Ribes (2020). LightSide en un Nano 7 — 10% vs 15% de DTR como espresso; con 15% ganó cuerpo y amargor."),
        ref("wang-lim-2014", "Wang & Lim (2014). Food Research International — los tuestes rápidos y calientes desgasifican más rápido al mismo grado de tueste, con poros más grandes."),
        ref("kl-roasters-companion", "Kaffelogic. Kaffelogic Roaster’s Companion — termina cualquier boost negativo antes de que empiece el first crack."),
        ref("knopp-2006", "Knopp et al. (2006) — el café de proceso natural trae más glucosa y fructosa, así que se dora más rápido."),
      ],
    },
  ],
  limits: [
    "Los números están calibrados para el lecho fluido del Nano 7 a cerca de 120 g, no para un tambor ni una tostadora de 4 kg.",
    "Kaffe no tiene termómetro en el centro del grano ni cinética por lote — solo la sonda, densidad, humedad, proceso, variedad y sabor.",
    "El color no se modela desde el tiempo: un Nordic rápido y un tueste lento con el mismo nivel “Light” no van a coincidir en Agtron, así que mide el color si puedes.",
    "La sonda lee aire además de grano (cerca de 5–10 °C sobre la superficie del grano), y Kaffe no corrige su estimación de crack por la velocidad del fan.",
    "No hay buenos datos cinéticos para lotes anaerobic; sus ajustes son suposiciones.",
    "No se revisa el margen de potencia del calentador; un cuarto frío, voltaje bajo o un lote húmedo y denso pueden dejar fuera de alcance una curva de diseño empinada.",
  ],
};

export const SCIENCE: Record<"en" | "es", Record<ScienceTopic, ScienceTab>> = {
  en: { brew: BREW_EN, roast: ROAST_EN },
  es: { brew: BREW_ES, roast: ROAST_ES },
};
