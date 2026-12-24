# Kaffe design tokens (restyle v4, proposed)

Values come from `design/restyle.css` (proposed, waiting for review); "before" is `src/index.css` today.
Type, spacing, sizes and card radii do not change (restyle only).

## v5 directions (proposed, one will be picked)
| token | A night | A day | B night | B day |
|---|---|---|---|---|
| `--color-ink` | `#080402` | `#efd9b8` | `#060207` | `#ecd3da` |
| `--color-card` (solid) | `#24160d` | `#fff8ee` | `#1e0e18` | `#fff6f8` |
| `--color-fg` | `#fff3e4` | `#29180c` | `#fdeef4` | `#270f18` |
| `--color-muted` | `#d3b79b` | `#553b26` | `#d2adc0` | `#573441` |
| `--color-accent` | `#f0ae55` | `#e89a3c` | `#ff7d9c` | `#a81f4b` |
| `--color-on-accent` | `#2a1400` | `#2a1400` | `#35000f` | `#ffffff` |
| `--color-accent-ink` | `#ffc16e` | `#7a3a05` | `#ff9fb6` | `#8c1238` |
| `--color-hero` | `#4a2410` | `#4a2613` | `#500f2c` | `#561029` |
| `--color-rail` | `#1c1009` | `#3a1f10` | `#170912` | `#431022` |
| `--color-warm` | `#ff9a52` | `#ff9a52` | `#ffb27d` | `#ffb27d` |

The full set (scene, glass, edges, shadows) is in `direction-a.css` and `direction-b.css`.

| pair on the solid card (computed) | A night | A day | B night | B day |
|---|---|---|---|---|
| `fg` on `card` | 16.05 | 16.19 | 16.54 | 16.95 |
| `muted` on `card` | 9.21 | 9.76 | 9.26 | 10.03 |
| `accent-ink` on `card` | 10.96 | 8.18 | 9.62 | 8.76 |
| `on-accent` on `accent` | 9.09 | 7.61 | 7.48 | 7.09 |
| `hero-muted` on `hero` | 9.49 | 11.00 | 9.96 | 10.84 |
| `on-warm` on `warm` | 8.49 | 8.49 | 9.67 | 9.67 |

| measured on the rendered Brew pages, worst spot | A night | A day | B night | B day |
|---|---|---|---|---|
| text (needs 4.5:1) | 4.59 | 5.21 | 5.41 | 5.48 |
| large text and icons (needs 3:1) | 4.06 | 3.30 | 4.57 | 3.81 |

The sections below are v4.

## Colour
| token | night before | night after | day before | day after |
|---|---|---|---|---|
| `--color-ink` | `#060a09` | `#060a08` | `#e6eee9` | `#e4ebe1` |
| `--color-card` | `#111816` | `#131b17` | `#ffffff` | `#fdfefb` |
| `--color-card2` | `#19221f` | `#202b25` | `#eff5f2` | `#edf3e9` |
| `--color-line` | `#24302c` | `#2e3c35` | `#dbe5e0` | `#d4dfd0` |
| `--color-fg` | `#ecf3ef` | `#eef5f0` | `#10221d` | `#14241c` |
| `--color-muted` | `#93a49e` | `#9fb1a7` | `#566761` | `#506157` |
| `--color-label` | `#b4c2bd` | `#bfcec5` | `#3f4f49` | `#394a40` |
| `--color-accent` | `#6fe0b8` | `#6fe0b8` | `#3fcf9c` | `#45cc98` |
| `--color-on-accent` | `#062a20` | `#062a20` | `#062a20` | `#062a20` |
| `--color-accent-ink` | `#6fe0b8` | `#6fe0b8` | `#137a58` | `#0f6c4b` |
| `--color-accent-soft` | `#173a2f` | `#1b3d30` | `#dcf5ea` | `#d8f1e2` |
| `--color-hero` | `#103a30` | `#12392c` | `#0f3b31` | `#11392c` |
| `--color-on-hero` | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` |
| `--color-hero-muted` | `#b5d3c8` | `#b9d7ca` | `#b5d3c8` | `#b9d7ca` |
| `--color-warm` | `#f7a35c` | `#f7a35c` | `#f7a35c` | `#f7a35c` |
| `--color-on-warm` | `#2b1400` | `#2b1400` | `#2b1400` | `#2b1400` |
| `--color-rail` | `#0c1311` | `#0e1612` | `#0f3b31` | `#11392c` |
| `--color-rail-icon` | `#7fa597` | `#8aaf9f` | `#9cc7b8` | `#a5cdbd` |
| `--color-blue` | `#0a84ff` | `#0a84ff` | `#1767c9` | `#1767c9` |
| `--color-green` | `#30d158` | `#30d158` | `#197a42` | `#197a42` |
| `--color-orange` | `#ff9f0a` | `#ff9f0a` | `#a35200` | `#a35200` |
| `--color-red` | `#ff453a` | `#ff453a` | `#c9372c` | `#b32d23` |
| `--color-purple` | `#bf5af2` | `#bf5af2` | `#8e44c4` | `#8e44c4` |
| `--color-teal` | `#40c8e0` | `#40c8e0` | `#0e7c8f` | `#0e7c8f` |
| `--color-pink` | `#ff6482` | `#ff6482` | `#c2185b` | `#c2185b` |

Tone colours (blue, green, orange, purple, teal, pink) and the warm are unchanged.

## Material and effects
| token | night | day |
|---|---|---|
| `--obsidian-shadow` (cards) | lit top edge `rgb(214 255 236 / .13)` + hairline `.05` | white lit edge, hairline `rgb(34 74 52 / .075)`, shadows `.06` and `.2` |
| `--obsidian-sheen` | mint sheen from above `.055`, leaf green from below `.085` | white sheen `.7` to 40 % |
| `--lg-bg` (bars) | `rgb(22 32 27 / .74)` | `rgb(253 255 250 / .72)` |
| `--lg-menu` | `rgb(27 38 32 / .9)` | `rgb(253 255 251 / .86)` |
| `--lg-sheet-head` to `--lg-sheet-body` (by 76 px) | `.82` to `.97` | `.84` to `.985` |
| `--lg-rim` | `rgb(214 255 236 / .17)` | `rgb(34 74 52 / .16)` |
| `--lg-solid` (fallback) | `#17211c` | `#fdfefb` |
| `--lg-blur` | 28 px, phone 16 px | the same |
| `--focus` (2 px, offset 2 px) | `#8aeac7` | `#0f6c4b` (on banner and rail `#8aeac7`) |
| radius | menus 16 px; phone sheets 24 px | the same |

## Token contrast (computed)
| pair | night | day |
|---|---|---|
| `fg` on `ink` | 17.97:1 | 13.30:1 |
| `fg` on `card` | 15.84:1 | 15.97:1 |
| `fg` on `card2` | 13.22:1 | 14.32:1 |
| `muted` on `ink` | 8.84:1 | 5.42:1 |
| `muted` on `card` | 7.79:1 | 6.51:1 |
| `muted` on `card2` | 6.50:1 | 5.83:1 |
| `label` on `card` | 10.74:1 | 9.31:1 |
| `label` on `card2` | 8.96:1 | 8.35:1 |
| `accent-ink` on `card` | 10.89:1 | 6.35:1 |
| `accent-ink` on `card2` | 9.09:1 | 5.69:1 |
| `accent-ink` on `accent-soft` | 7.42:1 | 5.39:1 |
| `on-accent` on `accent` | 9.58:1 | 7.61:1 |
| `on-warm` on `warm` | 8.60:1 | 8.60:1 |
| `on-hero` on `hero` | 12.75:1 | 12.76:1 |
| `hero-muted` on `hero` | 8.28:1 | 8.29:1 |
| `rail-icon` on `rail` | 7.63:1 | 7.33:1 |
| `red` on `card` | 5.15:1 | 6.26:1 |
| `red` on `ink` | 5.84:1 | 5.21:1 |
| `orange` on `card` | 8.54:1 | 5.51:1 |
| `fg` on `rail` | 16.60:1 | — (rail is dark by day; it carries icons only) |

## Contrast measured on the rendered pages (153 pictures, worst spot)
| theme | text (needs 4.5:1) | large text and icons (needs 3:1) |
|---|---|---|
| Day before | 4.37:1 "Clear", loaded Review, desktop (**fails**) | 3.47:1 heart, Brew, tablet |
| **Day after** | **4.89:1** "My coffees", Brew coffee panel, desktop | **3.26:1** heart, Science, desktop |
| Night before | 4.73:1 "Clear", loaded Review, phone | 3.85:1 unlabelled icon, Review, tablet |
| **Night after** | **4.59:1** "Clear", loaded Review, phone | **3.57:1** unlabelled icon, Review, tablet |

Not counted: disabled controls, the Luci pet, and the word "Rest" in the Plan target card, which sits under the card's
"More below" fade by design (same before and after).
