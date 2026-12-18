# THANGAM POS V2 — Existing Features Inventory

**Audit Date:** 2026-12-18  
**Target Directory:** `C:\THANGAM POS V2`  

---

## 1. Feature Classification Matrix

Every existing feature observed in `src/` has been classified into the six required architectural categories:
- **Reusable:** Well-structured UI/utility ready for V2 with minimal cleanup.
- **Modernization Required:** Works functionally but has code-structure, config, or UX tech debt.
- **Backend Integration Required:** Currently browser-local only; requires API + DB persistence.
- **Redesign Required:** Core mechanism is structurally inadequate for multi-terminal/production POS.
- **Migration Required:** Data schemas, keys, or legacy identifiers must be migrated cleanly.
- **Incomplete / Unsafe:** Contains logic bugs, missing edge-case guards, or security/financial risks.

---

## 2. Detailed Feature Inventory

### 2.1 Menu, Categories & Product Catalog

| Feature | Location | Current Behavior | Classification | Notes / Gaps |
| :--- | :--- | :--- | :--- | :--- |
| **Category Navigation Rail** | `App.tsx`, `PosIcons.tsx` | 6 default categories (`Coffee`, `Tea`, `Juice`, `Smoothie`, `Bakery`, `Roasted Beans`), 8 fallback SVG icon keys (`coffee`, `tea`, `juice`, `smoothie`, `bakery`, `roasted-beans`, `snack`, `merch`) or uploaded custom image. | **Reusable** | Clean responsive grid (horizontal scroll on mobile, 6-col on tablet, vertical rail on desktop). |
| **2x5 Product Grid** | `App.tsx`, `PosIcons.tsx` | 60 default menu items (10/category) with 7 SVG product art styles (`coffee-bag`, `hot-cup`, `iced-cup`, `tea-cup`, `juice-glass`, `smoothie-cup`, `pastry`) or custom uploaded image. | **Reusable** | Displays active-size price badge and highlights selected item. |
| **Size Selection (`S/M/L`)** | `App.tsx`, `menuData.ts` | Supports `Small`, `Medium`, `Large` pricing per item when `category.hasSizes` is `true`; updates selected receipt line or sets `preferredSize` for next tap. | **Reusable** | Fixed to exactly 3 sizes (`ProductSize = 'Small' | 'Medium' | 'Large'`). Custom sizes (e.g., `250g`/`500g` beans) are not supported. |
| **Add-Ins & Modifiers** | `App.tsx`, `menuData.ts` | 4 modifiers (`No`, `Add`, `Lite`, `Extra`) across 26 hardcoded add-ins filtered by category (`ADD_INS`), falling back to `coffee` or `bakery` add-ins for custom categories. | **Incomplete / Unsafe** & **Redesign** | `ADD_INS` cannot be created/edited/deleted in `MenuManagerModal`; `Extra` charges the exact same flat price as `Add`/`Lite`; `No` sets price to `0`. |
| **Menu & Category Manager** | `MenuManagerModal.tsx`, `App.tsx` | Manager/Admin CRUD for categories (with `hasSizes` toggle and auto-scaling `0.85x`/`1.15x` prices) and menu items, live catalog search/filter, real-time sync to `open` orders, and "Restore Default Menu". | **Backend Integration** & **Modernization** | Hardcodes `$` in form labels (`Size Prices ($)`, `Unit Price ($)`, preview `$`); stores base64 images inside `localStorage`. |
| **Client-Side Image Upload** | `utils/imageUpload.ts` | Resizes uploaded images on `<canvas>` to `200px`/`240px`/`320px` WebP (`0.86`) or PNG fallback, returned as `data:` URL. | **Reusable** (UI) + **Backend Integration** | Should upload to object storage / media endpoint instead of storing base64 strings in `localStorage`. |

---

### 2.2 Order Creation, Calculation & Tender Processing

| Feature | Location | Current Behavior | Classification | Notes / Gaps |
| :--- | :--- | :--- | :--- | :--- |
| **Live Thermal Receipt Cart** | `ThermalReceipt.tsx`, `App.tsx` | Interactive receipt showing store crest, order #, register #, location, staff ID, customer, line items with add-ins, remove line/add-in, `Clear All`, subtotal/tax/discount/total, payment mode, pay code, barcode, timestamps. | **Reusable** (UI) + **Modernization** | Missing line-item quantity counter (`qty × price`), item notes, and split-check support. |
| **Order Search & Recall** | `OrderSummaryPanel.tsx` | Search by order number with autocomplete dropdown of all saved orders showing order total; loads any open or completed order onto the register. | **Backend Integration** | Searching/reloading a `completed` order puts it into active register view (`VOID` disabled, though items/tenders can still be mutated if tapped!). |
| **Customer Quick-Select & History** | `OrderSummaryPanel.tsx`, `App.tsx`, `menuData.ts` | Search customers by name/phone/digits, quick-create customer, attach/detach to order, view expandable `orderHistory` (capped at 30 records). | **Backend Integration** & **Migration** | `INITIAL_CUSTOMERS` has hardcoded `7/4/2023` dates that mismatch `INITIAL_ORDERS` (`relativeDate`); no customer edit/delete/loyalty points. |
| **Tax & Discount Controls** | `OrderSummaryPanel.tsx`, `menuData.ts` | Inline editable `Tax %` (persisted globally + per order) and `Disc %` (per order). | **Incomplete / Unsafe** | Discount is applied **after tax** (`(subtotal + tax) * discount%`), which violates standard pre-tax discount accounting. No role restriction on applying discounts. |
| **Dining Location Toggle** | `OrderSummaryPanel.tsx` | `DINING IN` vs `TAKE AWAY` toggle buttons persisted on the order. | **Reusable** | Clean and functional; could be extended with table numbers if needed. |
| **Tender / Payment Modes** | `OrderSummaryPanel.tsx`, `PrintReceiptModal.tsx` | `PaymentType` defines 7 modes: `Cash`, `Card` (`Visa/Master`), `Nets`, `QR`, `Cheque`, `Kiosk`, `Gift Card`. Selecting non-cash auto-fills `paidInput` with exact total if empty. | **Incomplete / Unsafe** | `OrderSummaryPanel` only renders **6** payment buttons (omits `Kiosk`), whereas `PrintReceiptModal`, `EodCheckoutModal`, and `SalesSummaryModal` include all 7. No split payments. |
| **Cash Register Keypad & Exact Tender** | `OrderSummaryPanel.tsx`, `App.tsx` | 3×4 touchscreen keypad (`0-9`, `.`, `C`), physical keyboard listener (`0-9`, `.`, `Backspace`, `C`/`Escape`), plus 1-tap `Order Total` row to fill exact tender. | **Reusable** | Note: `Escape` clears `paidInput` on the main screen (`handleKeypadPress('C')`), which may surprise cashiers. |
| **Order Lifecycle (`Next` / `Void`)** | `App.tsx`, `OrderSummaryPanel.tsx` | `NEXT ORDER` starts a sequential order and marks current non-empty `open` order as `completed`. `VOID ORDER` requires 2-step confirmation and permanently deletes `open` order from state/storage. | **Incomplete / Unsafe** & **Redesign** | `NEXT ORDER` marks unpaid orders (`paid < total`) as `completed`. `VOID ORDER` hard-deletes with zero audit trail and no manager PIN requirement. |

---

### 2.3 Receipt Printing & Audio Feedback

| Feature | Location | Current Behavior | Classification | Notes / Gaps |
| :--- | :--- | :--- | :--- | :--- |
| **Print Animation & Modal** | `App.tsx`, `ThermalReceipt.tsx`, `PrintReceiptModal.tsx` | Clicking `PRINT ORDER` triggers 680ms thermal scanline animation + Web Audio sound, opens `PrintReceiptModal` with 7-mode tender switcher, `Print Receipt`, and `Next Order`. | **Modernization** | `PRINT ORDER` sets `completed` only if `paid >= total`, whereas `Print Receipt` inside modal unconditionally marks `completed` and auto-advances after `250ms` timeout regardless of print cancel. |
| **Browser Print Stylesheet** | `index.css` | `@media print` hides `body *` and isolates `#printable-receipt` (84mm), `#printable-eod-report` (84mm), or `#printable-sales-report` (195mm). | **Redesign** | Works for browser print/PDF, but real café counters require ESC/POS / silent thermal printer bridge (WebUSB/WebSerial/local print daemon) + cash drawer kick. |
| **Deterministic Receipt Barcode** | `ThermalReceipt.tsx` | Generates SVG vertical bars from `getPaymentReferenceCode` (`{MODE}-R{REG}-{ORDER}`). | **Redesign** | Custom bit-width bar algorithm (`buildBarcodeBars`) is NOT a standard barcode symbology (e.g., Code 128) and will not scan on commercial POS barcode readers. |
| **Audio Feedback** | `utils/posSound.ts` | Web Audio API bandpass noise burst + 2-note sine chime on receipt print and EOD completion. | **Reusable** | Gracefully catches browser autoplay blocks; add user mute toggle in settings. |

---

### 2.4 Employee Shift, Opening Float, EOD & Sales Reporting

| Feature | Location | Current Behavior | Classification | Notes / Gaps |
| :--- | :--- | :--- | :--- | :--- |
| **Employee Shift Control** | `EmployeeShiftControl.tsx` | Role selector (`Staff`, `Manager`, `Super Admin`), User ID input (defaults `EMP-104`, `MGR-01`, `ADM-01`), live `HH:MM:SS` shift timer, popover with active shift + last 20 completed shifts. | **Redesign** & **Backend Integration** | **Critical security flaw:** No password/PIN verification; anyone can log in as `Super Admin` from the header dropdown. |
| **Opening Cash Float Modal** | `OpeningFloatModal.tsx` | Enforces `openingFloat > 0` before `staff` role check-in (with `$50`–`$500` quick presets); skipped for `manager`/`admin`. | **Reusable** (UI) + **Backend Integration** | Preset buttons hardcode numeric amounts (`50..500`) prefixed with currency symbol (unrealistic for currencies like `INR` or `JPY`). |
| **EOD Checkout & Denomination Counter** | `EodCheckoutModal.tsx` | Counts bills (`$100..$1`) and coins (`25¢..1¢`), computes `cashExpected = openingFloat + cashSales`, `Extra`/`Short`/`Balanced` variance, auto-closes Card/Online totals, generates printable EOD slip, logs up to 30 reports. | **Incomplete / Unsafe** & **Modernization** | **Critical bug:** Aggregates *all* completed orders in `orders` rather than filtering to orders since shift start / last EOD. Denominations hardcoded to US bills/coins. |
| **Manager Sales & Collection Summary** | `SalesSummaryModal.tsx` | Role-gated analytics (`Today`, `Weekly`, `Monthly`, `Custom Date`, User-Wise filter), Collection Summary table (matching EOD layout), KPI strip, Top Categories bar chart, Completed Orders drill-down, printable A4 report. | **Modernization** & **Backend Integration** | Reads `orders` directly from `localStorage` instead of props/API; contains inline unauthenticated Manager/Admin login gate; cash variance attribution adds full EOD variance to `Cash Collected`. |

---

### 2.5 Brand, Theme & Currency Settings

| Feature | Location | Current Behavior | Classification | Notes / Gaps |
| :--- | :--- | :--- | :--- | :--- |
| **Brand, Emblem & Theme Customizer** | `BrandSettingsModal.tsx`, `AnimatedBrandTitle.tsx` | Customize logo image (upload or SVG emblem text/color), store name/branch, POS title, 7 title animations (with `prefers-reduced-motion` support), 5 backdrop themes, `classic`/`showcase` header, welcome banner, synced to `document.title`. | **Reusable** + **Backend Integration** | Clean UX; needs backend persistence for multi-terminal consistency and removal of `FreddersEmblem` naming. |
| **Currency Manager & Switcher** | `CurrencySettingsModal.tsx`, `menuData.ts` | CRUD for currencies (`USD`, `SGD`, `MYR`, `INR`, `EUR`, `GBP`), active/inactive status, decimal places (`0`, `2`, `3`), symbol before/after, 1-click switch via module-level singleton `activeCurrencyConfig`. | **Redesign** & **Backend Integration** | Switching currency only swaps symbol/formatting **without FX conversion** and retroactively alters historical order/EOD display; `roundCurrency()` ignores `decimals` setting. |
