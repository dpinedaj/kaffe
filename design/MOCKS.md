# Kaffe Design Mocks (v1 — Live App Captures)

Captured from the live Kaffe app (`v1.5.0`) on desktop (1280x800), tablet (iPad Pro 11), and phone (Pixel 7). Because Kaffe is an existing, fully functioning static PWA, baseline mocks were captured directly from the live app using Playwright browser automation against the running dev server, establishing ground truth across every screen, state, and device.

## Screens and States Summary

| Screen | State | Description | Captured Devices |
|--------|-------|-------------|------------------|
| `welcome` | `default` | Main onboarding screen ("What brings you to Kaffe?") with quick-start buttons ("I roast coffee", "I brew coffee", "Language") and footer details. | desktop, tablet, phone |
| `welcome` | `style` | Brew preference setup ("How do you like to brew?") offering "Quick & easy" vs "Dial in every cup" options with language selector. | desktop, tablet, phone |
| `brew` | `default` | Main brewing workspace showing recipe selection, ratio calculators, and brewer option cards. | desktop, tablet, phone |
| `brew` | `timer` | Active brewing step-by-step timer interface for V60 showing countdown, step instructions, and action bar controls. | desktop, tablet, phone |
| `roast-plan` | `default` | Roast Workspace Plan tab for Kaffelogic Nano 7 profile generation, level adjustments, and target temperature curves. | desktop, tablet, phone |
| `roast-review` | `empty` | Roast Workspace Review tab initial dropzone state awaiting `.kpro`, `.klog`, or `.alog` file imports. | desktop, tablet, phone |
| `roast-review` | `loaded` | Roast Workspace Review tab with sample profile (`example-profile-a.kpro`) and log (`example-align-a.klog`) loaded, showing metrics, track comparison, and multi-axis chart. | desktop, tablet, phone |
| `roast-library` | `default` | Roast Workspace Library tab listing local profile management and storage controls. | desktop, tablet, phone |
| `science` | `default` | In-app science documentation ("How Kaffe works") explaining brewing physics, extraction math, and roasting kinetics. | desktop, tablet, phone |

## Design Tells Summary

```
design_tells: live app capture mode (27 screenshots produced in design/screens/v1/)
No static prototype HTML files (design/prototype/*.html) required; screens captured directly from production React SPA.
```

## Screen Artifacts Directory Structure

```
design/screens/v1/
├── brew--default--desktop.png
├── brew--default--phone.png
├── brew--default--tablet.png
├── brew--timer--desktop.png
├── brew--timer--phone.png
├── brew--timer--tablet.png
├── capture-log.json
├── roast-library--default--desktop.png
├── roast-library--default--phone.png
├── roast-library--default--tablet.png
├── roast-plan--default--desktop.png
├── roast-plan--default--phone.png
├── roast-plan--default--tablet.png
├── roast-review--empty--desktop.png
├── roast-review--empty--phone.png
├── roast-review--empty--tablet.png
├── roast-review--loaded--desktop.png
├── roast-review--loaded--phone.png
├── roast-review--loaded--tablet.png
├── science--default--desktop.png
├── science--default--phone.png
├── science--default--tablet.png
├── welcome--default--desktop.png
├── welcome--default--phone.png
├── welcome--default--tablet.png
├── welcome--style--desktop.png
├── welcome--style--phone.png
└── welcome--style--tablet.png
```
