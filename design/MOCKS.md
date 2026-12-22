# Kaffe mocks (v3): a clickable copy of the app as it is today

`design/prototype/` is a **capture of the real app**, not a drawing. `factory-capture` opened the production build
(`dist/`), saved every page as it stood (light theme, English, no saved data), linked the pages and compared each one
with the app: **105 pages (desktop, tablet, phone), all match; the worst differs by 0.46% of its pixels**
(`design/prototype/capture-report.json`). No app code changed. Start at `design/prototype/welcome.html`.
Screenshots of the app are in `design/screens/v3/`; the recipe for the capture is `design/capture.json`.

## Feedback answered
"v2 is a redesign and I never asked for one." **That was right, and this file was wrong to say v2 was not a redesign:**
v2 was drawn by hand with another theme, another layout and invented content. All hand-drawn pages, `app-shell.html`
included, are removed. `design/screens/v1/` and `v2/` stay as history; neither is the build reference.

## Screens and states
| Page | What it is | States |
|------|------------|--------|
| `welcome` | First run | default, style (brew), roaster, roaster-style (roast) |
| `brew` | Brewing | default, menu (section switch), more (app menu), backup, kitchen-setup, everyday, brewer, coffee, cup, kitchen, grind, timer-setup, recipes, timer, coach |
| `science` | How Kaffe works | default (brewing topic) |
| `roast-plan` | Plan a roast | default, menu, more, coach, coffee, target, flavor, zones, log, result |
| `roast-live` | Live roast, no roaster connected | default |
| `roast-review` | Review | default (empty), loaded (the app's example profiles and log) |
| `roast-library` | Saved roasts | default (empty), filled (one profile saved) |

Where a device has no such panel, its state is simply the page as the app shows it: on desktop, `menu`, `cup`,
`kitchen`, `grind`, `timer-setup` and `target` are inline on the page; on tablet, `recipes` has no separate list.

## What is left out, and why
Clicking these shows "Not in this prototype" (or does nothing for sliders and typing):
- **Dark theme and Spanish** (Theme, Language, EN/ES, System/Light/Dark): each would double the capture.
- **Choosing another recipe, brewer or value**, Learning mode and the switches: a capture holds fixed pages, it runs no app logic.
- **New recipe, Import, Duplicate, Share, My coffees, Water recipe, Green lots, Info (i) popovers, Download .kpro,
  Brew this roast**: secondary panels and file actions, not captured. Say which you want and they can be added.
- **Science contents links** and the roast topic of Science.
- **Live roast with a roaster, a connected scale, the after-brew sheet**: need hardware or a finished timed brew.
- **Luci and the app menu on Live, Review, Library and Science**: captured on Brew and Plan only.
- **Coach replies**: the coach panel is captured as it opens; nothing is sent to a model.
- **Closing the coach**: use the browser's Back button.
- **External links** (support, sponsor).

## Things that differ from using the live app
- The "close Science" button always returns to Brew, also when you came from Roast.
- In the desktop, tablet and phone screenshots of an open panel, the top bar can appear mid-page: that is how a
  full-page screenshot draws a fixed bar over a scrolled page, not an app layout.
