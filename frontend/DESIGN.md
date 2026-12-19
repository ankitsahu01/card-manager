---
name: "VaultCard"
description: "An Apple-inspired personal card vault design system pairing crisp, high-clarity light surfaces with tactile, realistic physical payment cards."
---

## Overview

VaultCard is a personal payment card vault designed for fast, confident retrieval and management of Credit and Debit cards. Inspired by Apple Wallet and macOS/iOS Human Interface Guidelines, the system balances quiet, high-clarity neutral surfaces with rich, tactile physical card artifacts.

- **Audience:** Everyday consumers and power users managing multiple personal and business Credit and Debit cards who need instant access to card numbers without visual clutter.
- **Style:** Minimalist & Tactile — generous negative space, crisp 1px hairlines, subtle frosted header translucency, and realistic physical card finishes (titanium, obsidian, sapphire, emerald) with metallic EMV chips and embossed-style monospaced digits.
- **Polarity:** Light mode by default, with calibrated dark tokens available for future expansion.

## Colors

The palette anchors on Apple-inspired System Blue (`#0059B5` primary / `#0071E3` primary-container) for interactive focus and primary actions, resting on cool, airy off-white surfaces (`#F9F9FF` and `#FFFFFF`) that let the physical cards act as the hero visual elements.

- **Primary & Primary Container:** Used for primary actions ("Add Card"), active filter states, and focus rings.
- **Surfaces:** Layered neutral containers (`surface-container-lowest` `#FFFFFF` over `surface` `#F9F9FF`) create subtle separation without heavy borders.
- **Status:** `success` (`#15803D`) is reserved strictly for copy confirmation feedback ("Copied!").
- **Physical Card Finishes:** Dedicated card finish tokens (`card-obsidian`, `card-titanium`, `card-sapphire`, `card-emerald`) render realistic Credit and Debit card faces.

```yaml
colors:
  success: "#15803D"
  on-success: "#FFFFFF"
  card-obsidian: "#1C1C1E"
  card-obsidian-accent: "#2C2C2E"
  card-titanium: "#E5E7EB"
  card-titanium-accent: "#D1D5DB"
  card-sapphire: "#13294B"
  card-sapphire-accent: "#1E3A6E"
  card-emerald: "#11382D"
  card-emerald-accent: "#1B5242"
  card-gold: "#D4AF37"
  light:
    primary: "#0059B5"
    on-primary: "#FFFFFF"
    primary-container: "#0071E3"
    on-primary-container: "#FCFBFF"
    secondary: "#465E8B"
    on-secondary: "#FFFFFF"
    secondary-container: "#B4CCFF"
    on-secondary-container: "#3E5682"
    tertiary: "#9B3F00"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#C25100"
    on-tertiary-container: "#FFFAF9"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F9F9FF"
    on-background: "#181C23"
    surface: "#F9F9FF"
    surface-dim: "#D8D9E3"
    surface-bright: "#F9F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F2F3FD"
    surface-container: "#ECEDF7"
    surface-container-high: "#E6E8F2"
    surface-container-highest: "#E0E2EC"
    on-surface: "#181C23"
    surface-variant: "#DDE2F2"
    on-surface-variant: "#414753"
    outline: "#717785"
    outline-variant: "#C1C6D6"
    inverse-surface: "#2D3038"
    inverse-on-surface: "#EFF0FA"
    inverse-primary: "#ABC7FF"
  dark:
    primary: "#ABC7FF"
    on-primary: "#002F66"
    primary-container: "#0071E3"
    on-primary-container: "#FCFBFF"
    secondary: "#AEC7F9"
    on-secondary: "#14305A"
    secondary-container: "#2E4772"
    on-secondary-container: "#9DB5E7"
    tertiary: "#FFB693"
    on-tertiary: "#562000"
    tertiary-container: "#C25100"
    on-tertiary-container: "#FFFAF9"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#10131A"
    on-background: "#E0E2EC"
    surface: "#10131A"
    surface-dim: "#10131A"
    surface-bright: "#363941"
    surface-container-lowest: "#0B0E15"
    surface-container-low: "#181C23"
    surface-container: "#1C2027"
    surface-container-high: "#272A31"
    surface-container-highest: "#32353C"
    on-surface: "#E0E2EC"
    surface-variant: "#414753"
    on-surface-variant: "#C1C6D6"
    outline: "#8B919F"
    outline-variant: "#414753"
    inverse-surface: "#E0E2EC"
    inverse-on-surface: "#2D3038"
    inverse-primary: "#005CBB"
```

## Typography

A crisp, modern technical pairing: **Alata** for clean geometric headlines, **Instrument Sans** for highly legible interface copy and form controls, and **Spline Sans Mono** for tabular card numbers, expiry dates, and CVV codes.

```yaml
typography:
  display-lg:
    fontFamily: "Alata"
    fontSize: 36px
    fontWeight: 400
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Alata"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Alata"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Alata"
    fontSize: 22px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-lg:
    fontFamily: "Spline Sans Mono"
    fontSize: 18px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 1.5px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.5px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.5px
```

## Layout & Spacing

The portal uses a **Fixed-Max-Width Grid** (max `1120px`) centered in the viewport on desktop and a **Fluid Grid** with `16px` page margins on mobile. A strict `4px` / `8px` spacing scale governs all internal padding and grid gaps.

- **Desktop (>= 1024px):** 2-column card grid for stored Credit & Debit cards, or a clean split/drawer when adding a new card.
- **Tablet (640px – 1023px):** 2-column or responsive grid with `24px` gutters.
- **Mobile (< 640px):** Single-column stack where each physical card maintains its authentic `1.586:1` (ISO/IEC 7810 ID-1) aspect ratio cleanly without horizontal overflow.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on tonal surface layering (`surface` `#F9F9FF` → `surface-container-lowest` `#FFFFFF`) and ultra-subtle 1px hairline borders (`outline-variant`) rather than heavy drop shadows. Physical payment cards are the exception: they carry soft, diffused ambient shadows (`shadow-lg` / `shadow-xl`) and subtle inner specular highlights to feel like real anodized metal or matte polymer cards resting on a desk. Sticky top headers use translucent surface fill with `backdrop-blur-md` and a crisp bottom hairline.

## Shapes

Generous, Apple-inspired continuous-feel corner radii: `16px` (`lg`) for realistic physical payment cards (matching standard ID-1 card proportions), `20px` (`xl`) for modal sheets and form panels, `12px` (`md`) for form inputs, and `9999px` (`full`) for pill buttons, segmented filter tabs, and copy icon buttons.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, immediate, and purposeful. Copy buttons give instant visual confirmation (icon morphs to checkmark with `success` tint), card hover states lift subtly (`translateY(-2px)`), and the Add Card modal/sheet enters with a smooth deceleration curve.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Calm, clear, and trustworthy. No financial jargon or marketing fluff.
- **Capitalisation:** Sentence case for helper text and form placeholders; Title Case for section headings and primary action buttons ("Add Card", "Log Out", "Save Card").
- **Terminology:** Always refer to cards as **Credit** or **Debit** (never "Payment Instrument").
- **Formatting:** Card numbers are grouped in 4-digit blocks (`4532  8910  4421  9084`), expiry dates use `MM/YY`, and copy confirmations read `Copied` concisely.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
