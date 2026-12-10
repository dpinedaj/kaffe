# Community recipes

One JSON file per recipe. Kaffe bundles every file here at build time, adds the recipe to its method's list (marked **Community · @you**) and gives it a page at `/recipes/<method>/<id>/` with a share image. No server, nothing to install.

**A recipe needs a source.** A link to where the recipe and its numbers come from: a competition page, the creator's video or article. Recipes without one are not merged. A recipe you worked out yourself is welcome too: publish it somewhere with a stable address first (a gist, a blog post) and link that.

## File

Name the file after the id: `<id>.json`, lowercase letters, digits and hyphens. The id must be unique within its method and must not be one of the built-in recipes (the tests check both).

JSON has no comments, so the notes are below the template. Copy it, drop the notes, fill in your own numbers.

```json
{
  "pack": "kaffe.community-recipe",
  "version": 1,
  "id": "my-recipe",
  "method": "v60",
  "name": "My recipe",
  "contributor": "your-github-username",
  "source": "https://example.com/where-this-recipe-comes-from",
  "credit": "Optional short credit, e.g. WBrC 2024 · Jane Doe",
  "flavor": "Clean / sweet",
  "mechanic": "Bloom, then two pours",
  "blurb": "One or two sentences: what it does and when to use it.",
  "doseG": 15,
  "brewRatio": 16,
  "bypassRatio": 0,
  "wantedC": 93,
  "timeS": 150,
  "grind": "medium",
  "steps": [
    { "at": "Prep", "title": "Rinse and grind", "detail": "Heat water to 93 C. Rinse the paper, weigh 15 g and grind medium." },
    { "at": "0:00", "title": "Bloom", "detail": "30 g, swirl gently. Wait 30 s." },
    { "at": "0:30", "title": "Main pour", "detail": "Pour to 240 g in small circles by 1:15." },
    { "at": "2:30", "title": "Serve", "detail": "Lift the dripper, swirl and serve.", "kind": "serve" }
  ]
}
```

| Field | Notes |
| --- | --- |
| `pack`, `version` | Always `"kaffe.community-recipe"` and `1`. |
| `id` | Same as the file name. |
| `method` | `v60`, `kalita`, `origami`, `chemex`, `switch`, `clever`, `aeropress`, `frenchpress`, `orea`, `coldbrew`, `moka`, `espresso`, `cupping`, `siphon`, `batch` or `phin`. |
| `contributor` | Your GitHub username. Shown on the card and on the recipe page. |
| `source` | `https://` link, required. |
| `credit` | Optional. Defaults to `Community · @username`. |
| `doseG` | Grams of coffee for the recipe as written. |
| `brewRatio` | Grams of water per gram of coffee (`16` is 1:16). |
| `bypassRatio` | Optional. Grams of bypass water per gram of coffee (AeroPress, iced). |
| `wantedC` | Water temperature in °C. |
| `timeS` | Total brew time in seconds. |
| `grind` | `coarse`, `medium-coarse`, `medium`, `medium-fine` or `fine`. |
| `steps` | 1 to 40 steps with `at` (clock time), `title` and `detail`, and optionally `kind` (`pour`, `bloom`, `wait`, `swirl`, `stir`, `press`, `flip`, `open`, `close`, `remove`, `serve`). The first step must be `"at": "Prep"` (Kaffe writes your grinder's setting there) and the last must have `"kind": "serve"` or `"remove"`. Steps are shown as written; write them in English or Spanish, for the dose above. |

Only the fields above are allowed. Run `npm test`: it checks every file here against the schema (`src/brew/lib/communityPacks.ts`).

The recipe is shared under the repository's [MIT licence](../../LICENSE) like everything else here. Add recipes you have the right to share: a short summary with numbers and a link to the original is fine, a copy of someone's paid course is not.
