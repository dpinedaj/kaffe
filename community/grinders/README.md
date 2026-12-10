# Community grinders

One JSON file per grinder missing from Kaffe's list. Kaffe bundles every file here at build time and adds the grinder to the Brew screen's grinder picker (marked **Community · @you**), so the recipe cards show your grinder's setting instead of a grind word.

**Bands need a source.** The numbers are the range on your grinder's dial, clicks or numbers that suit each brew method: the maker's chart or manual, or [Honest Coffee Guide](https://honestcoffeeguide.com/)'s grind settings. Put that link in `source`. Settings you worked out yourself are welcome as a starting point: say so in `note`, and link where you wrote them down.

## File

Name the file after the id: `<brand>-<model>.json`, lowercase letters, digits and hyphens, not one of the built-in grinders.

JSON has no comments, so the notes are below the template.

```json
{
  "pack": "kaffe.community-grinder",
  "version": 1,
  "id": "acme-mill-2",
  "brand": "Acme",
  "name": "Mill 2",
  "kind": "clicks",
  "unit": "clicks from zero",
  "note": "Optional: where zero is, anything odd about the dial.",
  "source": "https://example.com/acme-mill-2-grind-chart",
  "contributor": "your-github-username",
  "minSafe": 6,
  "aliases": ["mill 2"],
  "bands": {
    "espresso": { "lo": 5, "hi": 10 },
    "v60": { "lo": 11, "hi": 18 },
    "pourOver": { "lo": 11, "hi": 24 },
    "steep": { "lo": 12, "hi": 21 },
    "frenchPress": { "lo": 19, "hi": 25 }
  }
}
```

| Field | Notes |
| --- | --- |
| `pack`, `version` | Always `"kaffe.community-grinder"` and `1`. |
| `id` | Same as the file name. |
| `kind` | How the setting is read: `clicks`, `dial`, `niche`, `dotted` (rotation.number.tick), `letters`, `rotation` or `label`. Pick the closest built-in grinder of the same kind to see how it reads. |
| `unit` | How to read the number, in a few words ("clicks from zero"). |
| `bands` | Any of `espresso`, `moka`, `aeropress`, `v60`, `pourOver`, `steep`, `frenchPress`, `coldBrew`, `cupping`. Each has `lo` (finer end) and `hi` (coarser end), with `hi` above `lo`. Leave out a band you have no number for. |
| `minSafe` | Optional. Finest setting that keeps the burrs from touching. |
| `steps`, `sep` | Optional, only for `letters` and `rotation` grinders (see `src/brew/lib/grinders.ts`). |
| `aliases` | Optional extra search words. |
| `source`, `contributor` | An `https://` link and your GitHub username, both required. |

Run `npm test`: it checks every file here against the schema (`src/brew/lib/communityPacks.ts`) and that the id is new.
