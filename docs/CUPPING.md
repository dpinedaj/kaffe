# Cupping and roast colour

What the Library records per roast, and where each piece comes from. Everything is stored on the device (`localStorage`) and included in the Library JSON export/import.

## Roast colour (Agtron)

A roast can carry several colour readings: scale (`agtron-ground` or `agtron-whole`), value (0–150 accepted), the date measured and an optional note. Ground and whole-bean readings are different scales (whole bean reads higher, because the surface is less developed than the core), so they are stored apart and never mixed.

For later model calibration each reading is exported with its roast id, profile name, origin / variety / process, designed roast level, roast date and, when entered, the measured first-crack and drop temperatures (`kaffe-colour.csv`). Kaffe does not use these readings in the roast model yet; the model does not predict colour from time (see [ROAST-MODEL.md](ROAST-MODEL.md)).

## Cupping form (SCA Coffee Value Assessment)

The Library cupping form follows the structure of the SCA **Coffee Value Assessment (CVA)** introduced in 2024, which separates describing a coffee from scoring how much you like it:

- **Descriptive form.** Intensity per attribute on a 0–15 scale (fragrance, aroma, flavor, aftertaste, acidity, sweetness, mouthfeel) plus check-all-that-apply descriptors. Kaffe's descriptors are the nine top-level categories of the SCA/WCR Coffee Taster's Flavor Wheel (fruity, floral, sweet, nutty/cocoa, spices, roasted, green/vegetative, sour/fermented, other). This is a Kaffe simplification, not SCA's own CATA list.
- **Affective form.** A 9-point hedonic rating (1 = dislike extremely … 9 = like extremely) for the same attributes plus overall, and the number of non-uniform and defective cups.

`kaffe-cuppings.csv` exports every cupping: roast id and name, date, form, each rating, the raw rating sum, cup flags, descriptors and note.

### What is verified, and what is not

- Verified (SCA pages, [sca.coffee/value-assessment](https://sca.coffee/value-assessment), [sca.coffee/cuppingscore](https://www.sca.coffee/cuppingscore)): the CVA has descriptive, affective, physical and extrinsic assessments; the affective assessment is a preference measure kept separate from descriptive scoring; SCA publishes an affective score calculator that takes the section ratings and the number of defective / non-uniform cups.
- **Not verified from an SCA primary source:** the affective score formula, the exact affective attribute list, the 0–15 intensity scale and SCA's own CATA list. SCA's PDFs (SCA-103/104/105 and the CVA forms) could not be read here. A third-party study guide ([OpenExamPrep, "Affective Assessment (SCA-104)"](https://open-exam-prep.com/study-guides/sca-q-grader/cva-descriptive-affective/cva-affective-form-scoring)) reports eight ratings (fragrance, aroma, flavor, aftertaste, acidity, sweetness, mouthfeel, overall) and a score of 0.65625 × (sum of ratings) + 52.75, minus 2 per non-uniform cup and 4 per defective cup, rounded to 0.25. That is consistent with its own table (sum 40 → 79.00, sum 72 → 100.00) but is not an SCA document.

Because the formula is not verified, Kaffe shows the raw ratings and their sum and **does not compute an SCA affective score**. Use SCA's own calculator for an official number. Attribute list and intensity range follow the brief above and should be checked against SCA's current forms before being relied on.
