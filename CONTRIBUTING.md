# Contributing to Kaffe

Thanks for helping! Bug reports, scale and roaster test results, recipes with sources, Spanish or English copy fixes and code are all welcome.

## Ways to help

- **Own a Bluetooth scale?** Tell us in an issue whether connect, live weight and tare worked. See [docs/SCALES.md](docs/SCALES.md).
- **Roast on a supported machine?** Share your profiles and logs in [community/](community/README.md).
- **Have a recipe with a source, or a grinder Kaffe is missing?** Open an "Add a recipe" or "Add my grinder" issue, or add a JSON file to [community/recipes/](community/recipes/README.md) or [community/grinders/](community/grinders/README.md). Recipes need a source link. Each recipe also gets a shareable page on the site.
- **Questions or ideas?** Use GitHub Discussions.
- **Own another roaster?** Real profile and log files are the first step to supporting it. See [docs/ROASTERS.md](docs/ROASTERS.md).
- **Found a wrong number?** Open an issue with the source (paper, SCA, manufacturer doc).

## Pull requests

1. Set up the project: [docs/LOCAL-DEV.md](docs/LOCAL-DEV.md).
2. Keep the change focused, and add or update tests.
3. Before opening the PR, these must pass:
   ```bash
   npm test
   npx tsc -b
   npm run e2e
   ```

## House rules

- **Local-first.** Kaffe is a static app on GitHub Pages: no backend, no tracking, no account. Data stays on the device.
- **Code layout.** `src/brew/` (brewing), `src/roast/` (roasting) and `src/shared/` (used by both). Brew never imports roast, and shared imports neither; `src/boundary.test.ts` fails if they do. If both need a file, it goes in `src/shared/`.
- **Two languages, on purpose.** Kaffe ships in English and Latin American Spanish only; other languages are out of scope. Every user-facing string goes in both `src/i18n/en.ts` and `src/i18n/es.ts` (Latin American Spanish).
- **Cite the science.** Roast and brew coefficients must cite a source or be labelled as a Kaffe heuristic in [docs/ROAST-MODEL.md](docs/ROAST-MODEL.md) or [docs/BREW.md](docs/BREW.md). When a number changes, update that doc and the in-app science page (`src/science/content.ts`, EN and ES).
- **No secrets.** Never commit `.env` or API keys.

By contributing you agree that your work is shared under the repository's [MIT licence](LICENSE).
