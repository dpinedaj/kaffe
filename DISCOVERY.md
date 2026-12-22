# Kaffe — discovery: review gates

## Product
Kaffe is a local-first coffee studio for **brewing** and **roasting**: a React 19 + Vite 7 + Tailwind 4 PWA, free and open source (MIT), no account, no ads, no tracking, nothing leaves the device. It is publicly deployed on GitHub Pages (https://dpinedaj.github.io/kaffe/) and installable as an app on computer, tablet and phone (Chrome/Edge/Android install menu, Safari "Add to Home Screen"). Users design roast profiles, overlay them with roast logs, keep a library, open any roast in Brew with one tap, and share profiles and logs with other roasters (community/).

Sources: README.md, AGENTS.md (this repo).

## Users: real users, not an internal tool
Kaffe is a public product for coffee roasters and brewers — it is not an internal tool for the operator or the factory. Evidence of real users: public installable PWA, sharing of roast profiles and logs with other roasters, donation links ("Buy me a coffee", GitHub Sponsors). Actual user numbers: **not measured / not found** (no analytics in the repo). Treat as: real users exist by design, usage not quantified.

## The operator's goal
Improve the roast model and the roast pages (project goal in `~/.hermes/factory/projects.json`, tenant `kaffe`).

## Decision: which review gates apply
Project kind: **software** (`projects.json`: kaffe, `"kind": "software"`, `"design_review": true`).

Kaffe is a public product real users will see, so **all software review gates apply**. The business, brand and launch-kit steps are not skipped — the CEO skips those only for internal tools, games for the operator and small changes (PRODUCT_CYCLE.md, "The business, brand and launch-kit steps…").

| # | Gate | Card / artifact | Status | Evidence in project |
|---|------|-----------------|--------|---------------------|
| — | Idea | `[idea] Onboard kaffe and continue it` (t_fd40da25) | Done | CEO brief; project registered in projects.json (active, goal: improve roast model and roast pages) |
| 1 | Business | `[discovery] Business case` → BUSINESS.md | **Pending** | No DISCOVERY.md / BUSINESS.md in the repo. This card records the gate scoping only; full stories/criteria follow in a later discovery card. |
| 2 | Brand | `[design] Brand` → BRAND.md, design/brand/ | **Pending** | design_review is on; no BRAND.md in the repo. |
| 3 | Mocks | `[design]` → mocks, prototype, DESIGN.md | **Pending / todo** | Board card t_c419addd "[design] Capture mocks for existing screens" (ui-ux, todo). |
| 4 | Architecture | `[planning] Architecture` → ARCHITECTURE.md | **In progress** | Board card t_5a17d8ca "[planning] Onboard existing repo" (architect, running): ADR.md § Repo layout + structure.json. ARCHITECTURE.md itself not yet written. |
| 5 | Try (QC) | `[validation]` → VALIDATION.md, QC gate | **Pending** | No VALIDATION.md; no release in this factory cycle yet. |
| 5 | Launch kit | `[build] Launch kit` → marketing/LAUNCH_KIT.md | **Pending** | No `marketing/` directory in the repo. |
| 6 | Results | `[feedback] Results review` → RESULTS.md | **Pending** | Filed 21 days after a release of a product with a business case; no release yet in this cycle. |

Release (README/CHANGELOG/OPERATIONS) exists de facto for the live site (v1.5.0 shipped on GitHub Pages via `.github/workflows/pages.yml` before this factory cycle), so no formal release gate applies to it retroactively.

## What this means for the roast model and roast pages
Those improvements are build work on the existing live product. They enter the cycle through the pending gates above: mocks for the roast screens (computer, tablet, phone), architecture review if the model changes how the app runs locally, QC on the changed behavior, and a launch kit only if the operator wants a publicized release. If a review contradicts BUSINESS.md, a `[discovery] Business case: update after the … review` card is filed so every agent works from the corrected product (PRODUCT_CYCLE.md § How a gate works).

## Pending follow-ups
- `[discovery]` user stories + testable acceptance criteria for the roast model/roast pages work (this card scopes gates only).
- `[discovery] Business case` card for Gate 1 operator review.
- Brand (Gate 2) and mocks (Gate 3) cards for UI/UX; design_review is on.
