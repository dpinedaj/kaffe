# Kaffe

[![Open the app](https://img.shields.io/badge/Open-the%20app-2ea44f)](https://dpinedaj.github.io/kaffe/) [![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-%E2%98%95-ff5e5b?logo=kofi&logoColor=white)](https://ko-fi.com/danielpineda58100) [![GitHub Sponsors](https://img.shields.io/badge/GitHub-Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/dpinedaj)

A local-first coffee studio for **brewing** and **roasting**. Free, open source, offline, with no account, no ads and no tracking. Your data stays on your device unless you send it somewhere yourself.

- **Brew**: recipes from world champions and trusted community guides for 15 brewers, grinder clicks for ~210 mills, a step-by-step timer, [Bluetooth scales](docs/SCALES.md), a TDS / extraction chart and two-tap tasting that says what to change next.
- **Roast**: design roast profiles for your [roaster](docs/ROASTERS.md), overlay them with your roast logs and keep a library. Every roast you finish is kept there with its times. Any roast opens in Brew with one tap, and you can [share your profiles and logs](community/README.md) with other roasters.

## Open it

**[dpinedaj.github.io/kaffe](https://dpinedaj.github.io/kaffe/)**. It is an installable web app (PWA) and works offline:

- **Chrome / Edge / Android**: open the **⋯** menu and tap **Install**.
- **iPhone / iPad**: Safari → Share → **Add to Home Screen**.

Three colour styles (**⋯ → Colours**): where the browser allows it, the installed icon follows the one you pick.

**Two devices:** **⋯ → Back up or restore** sends everything as one file, which Kaffe on the other device merges. It is by hand: nothing syncs on its own.

Updates install themselves; the **⋯** menu shows **Update ready** when one arrives. English and Spanish.

## The science, in short

Every coefficient cites a source or is labelled as a Kaffe heuristic. In the app, **⋯ → How Kaffe works** explains it in plain language.

**Roast**: the curve is timed from phase slopes (rate of rise), driven by bean density $\rho$ and moisture $X$ (Schwartzberg 2002; Hernández et al. 2007):

$$
k_{\mathrm{bean}} = (680/\rho)^{0.5}\,(11/X)^{0.45}\,k_{\mathrm{size}}\,k_{\mathrm{process}}
\qquad
\mathrm{RoR}_{\mathrm{dry}} = 40\,k_{\mathrm{bean}}\,k_{\mathrm{dry}}
\qquad
\mathrm{RoR}_{\mathrm{mail}} = 12\,k_{\mathrm{bean}}^{0.5}\,k_{\mathrm{mail}}
$$

$$
T_{\mathrm{FC}} = 203.5 + 3.8\,(\rho-680)/80 + \mathrm{adj}
\qquad
t_{\mathrm{dry}} = \frac{60\,(150-50)}{\mathrm{RoR}_{\mathrm{dry}}}
\qquad
t_{\mathrm{mail}} = \frac{60\,(T_{\mathrm{FC}}-150)}{\mathrm{RoR}_{\mathrm{mail}}}
$$

Development then takes 15–27% of the roast (DTR), and boosts, Rest vs RTD, fan and flavor goals adjust the curve. Full model: **[docs/ROAST-MODEL.md](docs/ROAST-MODEL.md)**.

**Brew**: the kettle is capped at the local boiling point, and extraction is placed on the SCA / ECBC control chart (18–22% PE):

$$
T_{\mathrm{boil}} \approx 100 - \frac{h}{300}\ (^\circ\mathrm{C})
\qquad
\mathrm{PE} = \frac{\mathrm{TDS}\times m}{\mathrm{dose}}
$$

where $h$ is your kitchen altitude in metres and $m$ is all the water for immersion brews or the drained cup for percolation. Full model: **[docs/BREW.md](docs/BREW.md)**.

## Documentation

| Topic | Doc |
|---|---|
| Supported roasters and adding a new one | [docs/ROASTERS.md](docs/ROASTERS.md) |
| Bluetooth scales | [docs/SCALES.md](docs/SCALES.md) |
| Share your roast profiles and logs | [community/](community/README.md) |
| Run locally (npm, make, Docker, tests) | [docs/LOCAL-DEV.md](docs/LOCAL-DEV.md) |
| Set up the AI overlay coach (OpenAI today) | [docs/AI-COACH.md](docs/AI-COACH.md) |
| Roast science | [docs/ROAST-MODEL.md](docs/ROAST-MODEL.md) |
| Brew science | [docs/BREW.md](docs/BREW.md) |
| How to contribute | [CONTRIBUTING.md](CONTRIBUTING.md) |
| What changed | [CHANGELOG.md](CHANGELOG.md) |

## Licence

[MIT](LICENSE). Use it, change it, share it; keep the copyright notice.

## Support

If Kaffe helps your coffee, **[buy me a coffee ☕ on Ko-fi](https://ko-fi.com/danielpineda58100)** (or via [GitHub Sponsors](https://github.com/sponsors/dpinedaj)). It keeps Kaffe free and funds testing new scales, roasters and recipes.
