# Community roast profiles, logs, recipes and grinders

Share your roast profiles and roast logs with other Kaffe users by opening a pull request that adds them here. Anyone can browse this folder, download a profile, or load a profile and its log into Kaffe's **Overlay** to see how the roast actually went.

Logs from real roasts are also the most useful thing you can give the roast model: they are how new roasters get calibrated and how Kaffe's numbers get checked.

This folder also holds two data packs for the Brew side, as one JSON file each: [recipes/](recipes/README.md) (every recipe needs a source link) and [grinders/](grinders/README.md). Kaffe bundles them at build time, marks them as community, and gives every recipe its own shareable page. No server involved. If you would rather not write JSON, open an "Add a recipe" or "Add my grinder" issue and we will turn it into a file. Questions go to GitHub Discussions.

## Layout

One folder per roaster, named with its id from `src/shared/lib/roasters.ts`:

```
community/
  kaffelogic-nano7/
    profiles/   .kpro files
    logs/       .klog files
  recipes/      .json brew recipes
  grinders/     .json grinders
```

Only the Kaffelogic Nano 7 is supported today. Have another roaster? See [docs/ROASTERS.md](../docs/ROASTERS.md). Logs from a new machine are welcome even before Kaffe supports it: open an issue first, and we will add the roaster and its folder.

## Naming

Lowercase letters, digits and hyphens, with underscores between the parts:

```
<origin>_<process>_<style>_<github-user>.kpro
ethiopia-guji_natural_nordic_jdoe.kpro
```

- A log of a roast made with a shared profile uses the **same name** with `.klog`, so the two pair up: `ethiopia-guji_natural_nordic_jdoe.klog`.
- Several logs of the same profile: add a number, `ethiopia-guji_natural_nordic_jdoe-2.klog`.
- Optional notes: a `.md` file with the same name next to the profile. Useful things to include: green coffee (origin, variety, process, altitude, density if measured), batch size in grams, roast level, room temperature, rest days and how it tasted.

## Before you open the pull request

1. **Check the file opens in Kaffe.** Load it in Overlay (or Generate, for a profile).
2. **Remove anything you don't want public.** Profiles carry a `profile_designer` and a `profile_description`; logs carry a header from the roaster. Edit them in a text editor if needed.
3. **Run the tests** (`npm test`). They parse every file in this folder and check the names, and check every recipe and grinder file against its schema (unique id, source link, known fields), so a broken file fails the check.

Only share files you made yourself, or that you have the right to share. By opening the pull request you agree to share them under the repository's [MIT licence](../LICENSE).

See [CONTRIBUTING.md](../CONTRIBUTING.md) for the general pull request steps.
