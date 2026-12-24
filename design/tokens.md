# Kaffe design tokens (restyle v6, "Honey latte", proposed)

Values come from `design/restyle.css`; "today" is `src/index.css`. Type, spacing, sizes and card radii do not change.

## Colour
| token | night today | night new | day today | day new |
|---|---|---|---|---|
| `--color-ink` | `#060a09` | `#080402` | `#e6eee9` | `#ebdfce` |
| `--color-card` | `#111816` | `#24160d` | `#ffffff` | `#fff8ee` |
| `--color-card2` | `#19221f` | `#3b2618` | `#eff5f2` | `rgb(255 238 214 / .8)` |
| `--color-line` | `#24302c` | `#533823` | `#dbe5e0` | `rgb(122 72 30 / .2)` |
| `--color-fg` | `#ecf3ef` | `#fff3e4` | `#10221d` | `#29180c` |
| `--color-muted` | `#93a49e` | `#d3b79b` | `#566761` | `#4b3321` |
| `--color-label` | `#b4c2bd` | `#e8d2ba` | `#3f4f49` | `#442d1b` |
| `--color-accent` | `#6fe0b8` | `#f0ae55` | `#3fcf9c` | `#e89a3c` |
| `--color-on-accent` | `#062a20` | `#2a1400` | `#062a20` | `#2a1400` |
| `--color-accent-ink` | `#6fe0b8` | `#ffc16e` | `#137a58` | `#6c3204` |
| `--color-accent-soft` | `#173a2f` | `#4a2c12` | `#dcf5ea` | `#fbdcae` |
| `--color-hero` | `#103a30` | `#4a2410` | `#0f3b31` | `#4a2613` |
| `--color-hero-muted` | `#b5d3c8` | `#f1d3b4` | `#b5d3c8` | `#fbe6d2` |
| `--color-warm` | `#f7a35c` | `#ff9a52` | `#f7a35c` | `#ff9a52` |
| `--color-on-warm` | `#2b1400` | `#2b1000` | `#2b1400` | `#2b1000` |
| `--color-rail` | `#0c1311` | `#1c1009` | `#0f3b31` | `#3a1f10` |
| `--color-rail-icon` | `#7fa597` | `#d9b291` | `#9cc7b8` | `#e6c3a2` |
| `--color-red` | `#ff453a` | `#ff6a61` | `#c9372c` | `#9a231a` |
| `--color-orange` | `#ff9f0a` | `#ff9f0a` | `#a35200` | `#8f4700` |

Blue, green, purple, teal and pink tones are unchanged (they carry meaning).

## Logo and icon (approved exception to "Restyle only")
| asset | tile | bean |
|---|---|---|
| In-app, day (`design/icons/logo-day.svg`) | `#dc9c58` | `#321a0b` |
| In-app, night (`design/icons/logo-night.svg`) | `#f1d9bb` | `#2a170b` |
| Installed, tab, share (`design/icons/app-icon.svg`, recommended option 3) | `#7a5038` | `#fbeedb` |

## Material
| token | night | day |
|---|---|---|
| backdrop `--scene` | amber, rust and honey light on near-black | tan, mocha, honey and rose-tan light on latte |
| `--panel` (cards) | `rgb(48 29 17 / .76)` | `rgb(255 248 236 / .6)` |
| `--panel-solid` (long text) | `rgb(36 22 13 / .92)` | `rgb(255 249 240 / .88)` |
| `--lg-bg` (bars) | `rgb(62 38 22 / .5)` | `rgb(253 245 234 / .56)` |
| `--lg-menu` | `rgb(52 32 18 / .66)` | `rgb(255 249 241 / .8)` |
| `--lg-sheet-head` to `--lg-sheet-body` | `.46` to `.95` | `.8` to `.95` |
| `--lg-lift` (behind menus, sheet headers) | `saturate(150%)` | `saturate(125%) brightness(1.9)` |
| `--lg-blur` | 22 px, phone 14 px | the same |
| `--focus` (2 px ring) | `#ffc16e` | `#6c3204` (on banner and rail `#ffc16e`) |

## Token contrast (computed on solid colours)
| pair | night | day |
|---|---|---|
| `fg` on `ink` | 18.66:1 | 12.99:1 |
| `fg` on `card` | 16.05:1 | 16.19:1 |
| `fg` on `card2` | 13.00:1 | 15.00:1 |
| `muted` on `ink` | 10.71:1 | 8.90:1 |
| `muted` on `card` | 9.21:1 | 11.10:1 |
| `muted` on `card2` | 7.46:1 | 10.28:1 |
| `label` on `card` | 12.01:1 | 12.16:1 |
| `label` on `card2` | 9.73:1 | 11.27:1 |
| `accent-ink` on `card` | 10.96:1 | 9.50:1 |
| `accent-ink` on `card2` | 8.88:1 | 8.81:1 |
| `accent-ink` on `accent-soft` | 7.89:1 | 7.61:1 |
| `on-accent` on `accent` | 9.09:1 | 7.61:1 |
| `on-warm` on `warm` | 8.49:1 | 8.49:1 |
| `on-hero` on `hero` | 13.54:1 | 13.31:1 |
| `hero-muted` on `hero` | 9.49:1 | 11.00:1 |
| `rail-icon` on `rail` | 9.51:1 | 9.17:1 |
| `red` on `card` | 6.26:1 | 7.57:1 |
| `red` on `ink` | 7.28:1 | 6.08:1 |

## Contrast measured on the rendered pages (153 pictures, worst spot)
| theme | text (needs 4.5:1) | large text and icons (needs 3:1) |
|---|---|---|
| Day today | 4.37:1 "Clear", loaded Review (**fails**) | 3.47:1 heart, Brew, tablet |
| **Day new** | **4.90:1** "Plan", Roast Live, computer | **3.94:1** unlabelled icon, Review, phone |
| Night today | 4.73:1 "Clear", loaded Review, phone | 3.85:1 unlabelled icon, Review, tablet |
| **Night new** | **4.54:1** menu note "Profiles and formats follow this machine", phone | **3.12:1** unlabelled icon, Review, phone |

Not counted: disabled controls, the Luci pet, and the word "Rest" under the Plan card's "More below" fade (same today).
