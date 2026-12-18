# Phase 1 — Stage 3: Financial Engine Corrections

**Date:** 2026-12-18  
**Branch:** `phase-1/stabilization`  
**Pre-Implementation Checkpoint:** Recorded before modifying any financial logic  
**Confirmed Rules:** Currency `INR (₹)` default · Preserve existing tax policy (`DEFAULT_TAX_PERCENT = 8.5`, tax-exclusive, no invented GST rate) · Multi-branch domain contracts  

---

## 1. Pre-Change Inspection of Existing Financial Logic

### 1.1 Existing Functions & Call Sites
| Function / Constant | Current Location | Current Behavior | Identified Deficiencies |
| :--- | :--- | :--- | :--- |
| `DEFAULT_CURRENCIES` / `activeCurrencyConfig` | `src/data/menuData.ts:34-103` | `DEFAULT_CURRENCIES[0]` is `USD ($)`. Mutable singleton `activeCurrencyConfig` defaults to `USD`; fallback symbol is `'$'`. | Defaults to USD instead of confirmed **INR (₹)**; mutates module state directly; falls back to `'$'`. |
| `roundCurrency(value)` | `src/data/menuData.ts:663-665` | `Math.round((value + Number.EPSILON) * 100) / 100`. | Uses binary floating-point scaling (e.g., `1.005` rounds to `1.00` instead of `1.01`); ignores `CurrencyConfig.decimals` (`0`, `2`, `3`). |
| `formatCurrencyWithConfig` / `formatCurrency` / `formatSignedCurrency` | `src/data/menuData.ts:667-698` | Formats value with `decimals` (`0..3`), `symbolPosition`, and symbol fallback `'$'`. | Uses binary float scaling before `.toFixed`; `formatSignedCurrency` always rounds to 2 decimals via `roundCurrency`. |
| `calculateLineTotal(line)` | `src/data/menuData.ts:700-703` | `roundCurrency(line.unitPrice + sum(addIns.price))`. | Binary float addition; no `quantity` support; hardcoded 2-decimal rounding. |
| `calculateOrderTotals(items, paidInput, taxPercent, discountPercent)` | `src/data/menuData.ts:714-753` | Computes `subtotal`, `tax = subtotal * tax%`, `preDiscountTotal = subtotal + tax`, `discountAmount = preDiscountTotal * discount%`, `total = preDiscountTotal - discountAmount`. | **1) Discount applied after tax** (`tax` is not reduced when order is discounted). **2) No service charge support.** **3) Binary float arithmetic.** **4) Ignores currency precision.** |
| UI & Component Call Sites | `App.tsx`, `OrderSummaryPanel.tsx`, `ThermalReceipt.tsx`, `EodCheckoutModal.tsx`, `SalesSummaryModal.tsx`, `MenuManagerModal.tsx` | All import `roundCurrency` / `calculateOrderTotals` / `formatCurrency` from `menuData.ts`; `MenuManagerModal.tsx` hardcodes `$` in 4 UI labels. | Scattered financial rounding across components; literal `$` UI labels ignore active currency (`INR ₹`). |

---

## 2. Expected Changes

1. **Create Dedicated Financial Domain Module (`src/domain/finance/`):**
   - `types.ts`: Decimal-safe financial contracts (`TaxMode`, `TaxPolicyConfig`, `ServiceChargeConfig`, `CurrencyDescriptor`, `BranchFinancialContext`, `OrderCalculationInput`, `OrderCalculationResult`, `LineCalculationResult`).
   - `money.ts`: Exact decimal string scaling to/from integer minor units (`toMinorUnits`, `fromMinorUnits`, `roundMoney`, `addMoney`, `subtractMoney`, `sumMoney`, `multiplyMoney`, `calculatePercentageAmount`, `parseMonetaryInput`, `formatMoney`, `formatSignedMoney`) supporting `0..3` configurable currency decimals with commercial half-away-from-zero rounding.
   - `calculator.ts`: Pure order calculation functions (`calculateLineItemTotals`, `calculateOrderFinancials`) implementing:
     1. Item modifiers & add-ins (`No` -> `0`, `Add`/`Lite`/`Extra` -> `addIn.price`, `quantity` support defaulting to `1`)
     2. Subtotal in integer minor units
     3. Pre-tax discount (`discountAmount` calculated on `subtotal`, producing `discountedSubtotal`)
     4. Optional service charge (`serviceChargePercent` if configured, default `0`)
     5. Tax calculation on the post-discount taxable base (preserving existing tax-exclusive policy & configured `taxPercent`, plus optional `taxMode: 'inclusive'` for future store policies)
     6. Grand total, paid amount, change, and `balanceDue` / `isPaidInFull`
   - `index.ts`: Barrel exports.
2. **Default Currency & Precision Alignment:**
   - Default `DEFAULT_CURRENCY_ID = 'inr'` (`INR ₹`) while preserving all 6 currencies in `DEFAULT_CURRENCIES`, existing menu prices, modifiers, and add-ins.
   - Respect active currency `decimals` across rounding, formatting, and order calculation.
   - Replace literal `'$'` fallback symbols and hardcoded `$` labels in `MenuManagerModal.tsx` with active currency symbol.
   - Preserve `Order` / `EodReport` optional `serviceChargePercent` and `serviceChargeAmount` fields cleanly without breaking existing `localStorage` data.
3. **Comprehensive Vitest Suite (`src/domain/finance/__tests__/`):**
   - Verify decimal edge cases (`0.1 + 0.2`, `1.005`), 0/2/3 currency decimals (`JPY`, `INR`, `BHD`), modifiers, pre-tax discounts, configured service charges, tax-exclusive vs tax-inclusive policies, and all 5 existing seed orders (`#4`–`#8`).

---

## 3. Implementation Log & Verification

*(To be updated upon completion of Stage 3 implementation, testing, and build verification.)*
