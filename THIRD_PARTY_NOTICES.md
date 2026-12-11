# Third-party notices

Kaffe's Bluetooth scale drivers (`src/brew/lib/scale/`) implement protocols documented by the projects below. Only protocol facts (UUIDs, byte layouts, command bytes) were taken, re-expressed as TypeScript. No code from GPL or AGPL projects was used.

## Decent Scale

The Decent Scale / Half Decent Scale driver follows the official "Decent Scale API" documentation by Decent Espresso, https://decentespresso.com/decentscale_api, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/. Attribution: Decent Espresso. Kaffe re-expressed the documented bytes as TypeScript and computed the checksums itself (the doc's command table lists 0E for tare, its text and the XOR give 0D).

## MIT-licensed sources

Each of the following is licensed under the MIT License. The notice below applies to each, with that project's own copyright line.

### BOOKOO Themis protocol documents (bookoo_mini_scale_protocols.md, bookoo_ultra_scale_protocols.md)

Used in `src/brew/lib/scale/bookoo.ts`.

Copyright (c) 2024 BooKoo

### aioacaia, https://github.com/zweckj/aioacaia

Used in `src/brew/lib/scale/acaia.ts`.

Copyright (c) 2026 Josef Zweck

### AcaiaEspressoIOT, https://github.com/FelixMau/AcaiaEspressoIOT

Used in `src/brew/lib/scale/acaia.ts`.

Copyright (c) 2023 Tate Mazer

### ha-difluid-microbalance, https://github.com/radecke/ha-difluid-microbalance

Used in `src/brew/lib/scale/difluid.ts`.

Copyright (c) 2026 radecke

### difluid-ble-guide, https://github.com/difluid-korea/difluid-ble-guide

Used in `src/brew/lib/scale/difluid.ts`.

Copyright (c) 2026 Vidastech Inc. (DiFluid Korea)

### DiFluid SDK demo, https://github.com/DiFluid/difluid-sdk-demo (docs/protocolMicrobalance.md)

Used in `src/brew/lib/scale/difluid.ts`.

Copyright (c) 2023 Shenzhen Digitizing Fluid Technology Co., Ltd.

### homeassistant_felicita_scale, https://github.com/miguelangel-nubla/homeassistant_felicita_scale

Used in `src/brew/lib/scale/felicita.ts`.

Copyright (c) 2025 Miguel Ángel Nubla

### MIT License text

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
