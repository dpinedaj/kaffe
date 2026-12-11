# Bluetooth scales

One **Connect scale** button (brew timer header or Kitchen card) works with several Bluetooth scales: live grams, a bar of scale vs expected, a pour hint ("Pour a bit faster", "Slow down", "On track", "Stop") and a Tare button. Optional **Start timer on first pour**.

| Scale | Status |
| --- | --- |
| BOOKOO Themis (Mini and Ultra) | Built from the official protocol spec |
| Decent Scale / Half Decent Scale | Community-tested (official API doc; service UUID inferred) |
| Acaia (Lunar, Pearl S, Pyxis, ...; new-style only) | Community-tested (service UUID inferred) |
| DiFluid Microbalance / Microbalance Ti | Community-tested |
| Felicita (Arc, Parallel, Incline) | Community-tested |

"Community-tested" means built from open-source community protocol notes and not yet confirmed on real hardware by the maintainer. **Do you own one of these scales? Please open a GitHub issue and tell us whether connect, live weight and tare worked** (add `?scale=debug` to the URL to see the raw bytes). Sources and licences: [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

- Needs Web Bluetooth: **Chrome or Edge on desktop or Android** only (not iOS Safari, not Firefox). Elsewhere the button explains this and the timer works as before.
- Privacy: readings go from the scale to the page and nowhere else. Nothing leaves the device.

Protocol code lives in `src/brew/lib/scale/` (one file per brand, each with tests).
