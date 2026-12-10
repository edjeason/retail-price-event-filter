# Retail Price Event Filter & Shelf-Tag Checklist (Offline Desktop & Mobile Store Tool)

Offline-first automation tool that parses concatenated **ACC Supermarket `ERP Price Event — PRICE EVENT LISTING`** plain-text reports and filters price adjustments for a specific **Store ID**, producing both a **mobile-ready shelf-tag floor checklist** and a **print-ready PDF checklist**.

## Problem Solved
Head office distributes price adjustment reports as large plain-text (`.txt`) files opened in Notepad. A single file contains multiple concatenated `ERP Price Event` reports separated by `*** END OF REPORT ***`, each targeting a different list of `SELECTED STORES:`. Store managers and supervisors previously scanned these files by eye, leading to missed updates and POS-vs-shelf-tag price discrepancies.

## Design & Architecture
1. **Zero-Internet Single-File Distribution (`build.js` → `dist/retail-price-filter.html`)**:
   - Single self-contained HTML file with zero external dependencies (no CDN fonts, scripts, or internet required). Works offline in Edge, Chrome, iOS Safari, and Android Chrome.
2. **Multi-Report & Multi-Page Parser (`src/parser.js`)**:
   - Splits concatenated reports delimited by `*** END OF REPORT ***`.
   - Handles multi-page events (`Page 1`, `Page 2`, ...) without duplicating event headers.
   - Extracts all store IDs from multi-line `SELECTED STORES:` blocks using exact token matching (so store `715` never matches `1715`), and supports `CHAIN`/all-store events.
   - Classifies every item as **Increase (`UP`)**, **Decrease (`DOWN`)**, **Multi-buy (`MLT_CHANGE`)**, or **Unchanged (`SAME`)**, and flags **Permanent (`99/99/99`)** vs. **Promo** events.
3. **Achromatic Ledger UI & Mobile Floor Mode (`src/app.js`, `src/styles.css`)**:
   - **Desktop & Print**: High-precision hairline operational table with right-aligned tabular numerals, semantic color strictly on price deltas, and a formal `@media print` checklist with `[ ]` floor boxes and supervisor sign-off.
   - **Mobile Floor Checklist (`< 768px`)**: Touch-native **Shelf-Tag Cards** with `44×44px` hit targets, `16px` non-zooming inputs (`inputmode="numeric"`), `viewport-fit=cover` + `env(safe-area-inset-*)`, capability-gated hover (`@media (hover: hover) and (pointer: fine)`), horizontal scroll-snap filter pills, a sticky thumb-zone progress & Print/PDF dock, and an undoable reset toast.

## Development Commands
```powershell
# Run parser tests
node --test tests/parser.test.js

# Rebuild single-file offline HTML bundle
node build.js
```
