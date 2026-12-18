# Phase 1 — Stage 3: Financial Engine Corrections

**Date:** 2026-12-18  
**Project Directory:** `C:\THANGAM POS V2`  
**Branch:** `phase-1/stabilization`  
**Pre-Implementation Checkpoint:** `5d03320`  
**Confirmed Business Rules:** Currency `INR (₹)` default · Preserve existing tax policy (`DEFAULT_TAX_PERCENT = 8.5`, tax-exclusive, no invented GST rate) · Decimal-safe monetary math · Configurable currency precision · Multi-branch contracts  

---

## 1. Pre-Change Inspection & Expected Changes Summary

### 1.1 Prior Deficiencies Audited
1. **Discount Applied After Tax:** `calculateOrderTotals` in `src/data/menuData.ts` previously computed `tax` on `subtotal`, summed `subtotal + tax`, and then subtracted `discountPercent` from `(subtotal + tax)`, leaving tax unadjusted on discounted orders.
2. **Floating-Point Precision Loss:** `roundCurrency()` used `Math.round((value + Number.EPSILON) * 100) / 100`, which mis-rounds binary floats like `1.005` (`1.00` instead of `1.01`), accumulates IEEE-754 drift (`0.1 + 0.2`), and ignored `CurrencyConfig.decimals` (`0`, `2`, `3`).
3. **USD Default & Hardcoded `$` Labels:** `DEFAULT_CURRENCIES[0]` (`USD`) was the default currency, `getActiveCurrencySymbol()` fell back to `'$'`, and `MenuManagerModal.tsx` hardcoded `$` in price labels.
4. **No Service Charge or Multi-Branch Domain Contract:** Order calculation lacked a configurable service-charge hook and branch/currency context types for Phase 2 NestJS + PostgreSQL integration.

---

## 2. Implemented Architecture & Changed Files

### 2.1 New Financial Domain Module (`src/domain/finance/`)
| File | Purpose |
| :--- | :--- |
| `src/domain/finance/types.ts` | Pure TypeScript domain contracts: `CurrencyPrecision`, `TaxMode` (`'exclusive' \| 'inclusive'`), `TaxPolicyConfig`, `ServiceChargeConfig`, `BranchFinancialContext` (multi-branch contract for Phase 2 NestJS + PostgreSQL), `OrderCalculationInput`, `OrderCalculationResult`, `LineCalculationResult`. |
| `src/domain/finance/money.ts` | Decimal-safe `BigInt` + string-shifted minor-unit engine (`scaleDecimalToInteger`, `toMinorUnits`, `fromMinorUnits`, `roundMoney`, `addMoney`, `subtractMoney`, `sumMoney`, `multiplyMoney`, `divideRoundHalfAway`, `calculatePercentageMinorUnits`, `calculatePercentageAmount`, `extractInclusiveTaxMinorUnits`, `parseMonetaryInput`, `formatMoney`, `formatSignedMoney`) supporting `0..3` currency decimals with commercial half-away-from-zero rounding. |
| `src/domain/finance/calculator.ts` | Pure order engine (`calculateLineItemTotals`, `calculateOrderFinancials`) handling item modifiers/add-ins (`No` = `0`, `Add`/`Lite`/`Extra` = `price`), quantity multipliers, pre-tax discounts, optional service charges (taxable or non-taxable), tax (`exclusive` or `inclusive`), grand total, change, and balance due. |
| `src/domain/finance/index.ts` | Clean barrel export. |
| `src/domain/finance/__tests__/money.test.ts` | 7 unit tests covering IEEE-754 traps, `0`/`2`/`3` decimal precisions, `BigInt` percentage/inclusive tax math, `INR (₹)` formatting, and input sanitization. |
| `src/domain/finance/__tests__/calculator.test.ts` | 8 unit tests covering INR default, catalog preservation, modifiers/quantities, pre-tax discount math, service charges, inclusive tax, precision edge cases, and all 5 seeded orders (`#4`–`#8`). |

### 2.2 Updated POS Modules
| File | Changes Made |
| :--- | :--- |
| `src/types/pos.ts` | Added optional `quantity` on `OrderLineItem`, optional `branchId`, `serviceChargePercent`, `currencyCode` on `Order`, and extended `OrderTotals` with `discountedSubtotal`, `taxableBase`, `serviceChargePercent`, `serviceChargeAmount`, `grandTotal`, `balanceDue`, `isPaidInFull`, `precision`, `taxMode`. |
| `src/data/menuData.ts` | Set `DEFAULT_CURRENCY_ID = 'inr'` (`INR ₹`) and `DEFAULT_ACTIVE_CURRENCY`; replaced float math in `roundCurrency`, `formatCurrencyWithConfig`, `formatCurrency`, `formatSignedCurrency`, `calculateLineTotal`, and `calculateOrderTotals` with `src/domain/finance/` calls; preserved `DEFAULT_TAX_PERCENT = 8.5` and all 6 categories, 60 menu items, 25 add-ins, and seed orders unchanged. |
| `src/App.tsx` | Defaulted fresh currency resolution and currency reset to `DEFAULT_ACTIVE_CURRENCY` (`inr`); wired `activeCurrency.decimals` (`activePrecision`) and `serviceChargePercent` into `totals`, keypad decimal validation, exact tender auto-fill, category sizing scale, and EOD variance/net cash calculations. |
| `src/components/OrderSummaryPanel.tsx` | Reordered summary rows to show `Subtotal` -> `Disc` -> optional `Svc` (when configured > 0) -> `Tax` -> `Order Total`; passed `saved.serviceChargePercent ?? 0` in order search preview. |
| `src/components/ThermalReceipt.tsx` | Reordered receipt totals to display `Subtotal` -> optional `Discount` -> optional `Service Charge` (when > 0) -> `Tax` -> `Total`. |
| `src/components/MenuManagerModal.tsx` | Replaced 4 hardcoded `$` price labels/preview strings with `getActiveCurrencySymbol()` / `formatCurrency()`. |
| `src/components/CurrencySettingsModal.tsx` | Replaced `'$'` and `'$ USD'` fallbacks with `getActiveCurrencySymbol()` and `DEFAULT_ACTIVE_CURRENCY`. |
| `src/components/OpeningFloatModal.tsx` | Enforced active currency `decimals` on float input and preset formatting. |
| `src/components/EodCheckoutModal.tsx` | Passed `order.serviceChargePercent ?? 0` into `calculateOrderTotals`. |
| `src/components/SalesSummaryModal.tsx` | Passed `order.serviceChargePercent ?? 0` into `calculateOrderTotals`. |

---

## 3. Calculation Examples (Verified)

### Example A — Pre-Tax Discount (Exclusive Tax Policy, `INR ₹`, `2` Decimals)
- **Inputs:** Item subtotal `₹100.00`, `discountPercent = 10%`, `taxRatePercent = 8.5%` (existing configured default), `serviceChargePercent = 0%`, `paidInput = "100"`
- **Before Stage 3 (Buggy Post-Tax Discount):**
  - `tax = 100.00 × 8.5% = ₹8.50`
  - `preDiscountTotal = ₹108.50`
  - `discountAmount = 108.50 × 10% = ₹10.85`
  - `total = ₹97.65` (tax stayed `₹8.50` on a `₹90.00` net sale)
- **After Stage 3 (Corrected Pre-Tax Discount):**
  - `subtotal = ₹100.00`
  - `discountAmount = 100.00 × 10% = ₹10.00`
  - `discountedSubtotal = taxableBase = ₹90.00`
  - `tax = 90.00 × 8.5% = ₹7.65`
  - `grandTotal = ₹97.65`
  - `change = 100.00 - 97.65 = ₹2.35`

### Example B — Live Browser Verification on Order #8 (`INR ₹`, `8.5%` Tax, `10%` Discount)
- **Order #8 Subtotal:** `₹36.54`
- **10% Discount:** `-₹3.65` (`3654 × 100000 / 1000000 = 365.4 -> 365` paise)
- **Taxable Base:** `36.54 - 3.65 = ₹32.89`
- **Tax (8.5% of ₹32.89):** `₹2.80` (`3289 × 85000 / 1000000 = 279.565 -> 280` paise)
- **Grand Total:** `32.89 + 2.80 = ₹35.69`

### Example C — Configured Service Charge (`5%`)
- **Inputs:** Subtotal `₹200.00`, `discountPercent = 10%`, `serviceChargePercent = 5%`, `taxRatePercent = 10%`
- **Non-taxable service charge (`serviceChargeTaxable = false`, default):**
  - `discountedSubtotal = ₹180.00`, `serviceChargeAmount = ₹9.00`, `taxableBase = ₹180.00`, `tax = ₹18.00`, `grandTotal = ₹207.00`
- **Taxable service charge (`serviceChargeTaxable = true`):**
  - `taxableBase = ₹189.00`, `tax = ₹18.90`, `grandTotal = ₹207.90`

---

## 4. Verification Results

| Check | Command / Target | Outcome | Details |
| :--- | :--- | :--- | :--- |
| **Clean Install** | `npm ci` | **Passed (`0`)** | `added 74 packages, and audited 81 packages in 7s`, `0 vulnerabilities` |
| **Unit Tests** | `npm test` (`vitest run`) | **Passed (`0`)** | `2` files, **`15 passed (15)`** (`money.test.ts`: 7, `calculator.test.ts`: 8) in `353ms` |
| **Type Check** | `npm run lint` (`tsc --noEmit`) | **Passed (`0`)** | Zero TypeScript errors |
| **Production Build** | `npm run build` | **Passed (`0`)** | `1679 modules transformed`, `built in 573ms` (`dist/assets/index-BA7Dv0yp.js 487.21 kB`) |
| **Browser Verification** | `http://localhost:3000/` | **Passed** | HTTP `200`, `0` console/page/network errors across 32 requests; verified `INR (₹)` switching, pre-tax discount math on `OrderSummaryPanel` & `ThermalReceipt`, modifiers/sizes/keypad/exact tender, `PrintReceiptModal`, `MenuManagerModal` dynamic `(₹)` labels, `SalesSummaryModal`, and `EodCheckoutModal`. |

---

## 5. Unresolved Tax-Policy & Multi-Branch Questions for Business Sign-Off

1. **Tax Mode (Exclusive vs Inclusive):** Existing POS behavior adds tax on top of menu prices (`taxMode: 'exclusive'`, `DEFAULT_TAX_PERCENT = 8.5`). For Indian café GST operations, should menu prices remain **tax-exclusive** or switch to **GST-inclusive** pricing (`taxMode: 'inclusive'`) per branch, and what is the official default GST percentage (e.g., `5%` for restaurant/café service vs `12%`/`18%` for packaged roasted beans/merchandise)?
2. **Category-Level / HSN Tax Rates:** Should different categories (e.g., `Coffee`/`Bakery` vs `Roasted Beans`) support per-category/per-item GST rates instead of a single order-wide `taxRatePercent`?
3. **Service Charge Policy:** The engine now supports configurable `serviceChargePercent` and `serviceChargeTaxable` flags (currently defaulting to `0%` / `false`). Should branches be allowed to configure a café service charge, and if enabled, is GST charged on the service charge (`serviceChargeTaxable: true`)?
4. **Menu Base Price Scale vs INR:** Per Stage 3 rules, existing menu prices (`2.35`–`17.00`) were preserved untouched while switching default currency to `INR (₹)`. Confirm whether actual INR café menu prices will be imported/updated during menu setup or data migration.
5. **EOD Cash Denominations (Deferred to Stage 4):** `EodCheckoutModal.tsx` still displays hardcoded US denominations (`$100..$1` + `25¢..1¢`) and `"Counts US bills & coins"` footer text—queued for Stage 4 Shift & EOD Business Logic corrections (INR notes/coins `₹500, ₹200, ₹100, ₹50, ₹20, ₹10, ₹5, ₹2, ₹1`).
