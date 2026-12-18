# THANGAM POS V2 — Migration & Security Risks

**Audit Date:** 2026-12-18  
**Target Directory:** `C:\THANGAM POS V2`  

---

## 1. Risk Register

| ID | Risk Title | Category | Severity | Evidence / Source | Mitigation Strategy |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **R-01** | **Unauthenticated Role Escalation (`Manager` / `Super Admin`)** | Security | **Critical** | `EmployeeShiftControl.tsx:241-250`, `SalesSummaryModal.tsx:666-753` — any user can select `Manager` or `Super Admin` and click Login with zero password/PIN. | Implement server-backed authentication (PIN + staff badge for terminal unlock; password/MFA + JWT/HTTP-only session cookie for Manager/Admin actions). |
| **R-02** | **Client-Only Financial State & Tamperable `localStorage`** | Security / Data Integrity | **Critical** | `App.tsx:85-95, 488-586` — orders, prices, discounts, tax rates, and EOD totals can be altered in DevTools or wiped by clearing browser data. | Move canonical order, payment, shift, and EOD ledger to backend relational database with append-only financial transactions and server-side price/tax calculation. |
| **R-03** | **Silent Data Loss on `localStorage` Quota Exhaustion** | Data Loss | **Critical** | `App.tsx:488-586`, `imageUpload.ts` — all `setItem` calls swallow exceptions silently; base64 images + unbounded `orders` & `customers` will hit the ~5 MB browser quota. | Store images on server/object storage URLs; persist orders/customers to IndexedDB (offline queue) + backend database; surface storage errors visibly. |
| **R-04** | **EOD Double-Counting Across Shifts & Dates** | Financial Integrity | **Critical** | `EodCheckoutModal.tsx:180-182` — aggregates all `completed` orders ever stored rather than scoping to the active shift / unclosed register batch. | Introduce `shiftId` and `eodReportId` foreign keys on `Order`; scope EOD calculation strictly to orders in the active shift/register since last EOD close. |
| **R-05** | **Discount Calculated After Tax** | Compliance / Accounting | **High** | `menuData.ts:731-736` — computes `discountAmount` on `subtotal + tax` rather than pre-tax `subtotal`. | Rework `calculateOrderTotals` (and server pricing engine) to apply discounts pre-tax (configurable tax-inclusive vs tax-exclusive mode per store). |
| **R-06** | **Unpaid Orders Marked `completed`** | Financial Integrity | **High** | `App.tsx:1626-1637` (`handleNextOrder`), `App.tsx:1784-1793` (`handleConfirmBrowserPrint`) — complete orders even when `paid < total`. | Enforce tender validation before completion (`paid >= total` or explicit `unpaid`/`tab` status) and lock completed orders against post-close edits. |
| **R-07** | **Broken Clean `npm install` (`ERESOLVE`)** | Build / CI | **High** | `package.json:20,30` — `esbuild@^0.25.0` conflicts with `vite@8.4.4` (`peerOptional esbuild@"^0.27.0 \|\| ^0.28.0"`). | Remove explicit `esbuild@^0.25.0` (or align to `^0.28.0`), clean up unused deps, move build tools to `devDependencies`, and commit `package-lock.json`. |
| **R-08** | **Multi-Tab Race Conditions & No Multi-Terminal Sync** | Concurrency / Data Loss | **High** | `App.tsx` — two open tabs overwrite each other's `localStorage` keys; multiple registers cannot share order numbers or customer profiles. | Back all state with server APIs, optimistic concurrency / idempotency keys, and unique server-allocated order numbers per store/register. |
| **R-09** | **Currency Switching Without FX or Historical Snapshot** | Financial Integrity | **Medium** | `menuData.ts:91-103` — switching currency swaps symbol on all catalog prices and historical orders without conversion or currency snapshots. | Store `currencyCode` + `decimals` snapshot on every `Order` and `EodReport`; maintain per-currency price books or explicit FX conversion rules. |
| **R-10** | **Silent Truncation of Shift & EOD Logs** | Audit / Compliance | **Medium** | `App.tsx:1073, 1143, 1514` — hard caps of 20 shifts, 30 EOD reports, and 30 customer history items. | Persist unlimited history in backend DB with paginated API queries and CSV/PDF export. |
| **R-11** | **Un-Audited Permanent Order Voiding** | Fraud / Compliance | **Medium** | `App.tsx:1668-1670` — `VOID ORDER` filters the order out of state permanently with no void record, timestamp, user ID, or reason. | Soft-delete / transition to `status: 'voided'` with `voidedBy`, `voidedAt`, `voidReason`, and manager PIN approval for non-empty orders. |
| **R-12** | **Hardcoded US Denominations & `$` Labels** | Localization / UX | **Medium** | `EodCheckoutModal.tsx:50-61, 1575`, `MenuManagerModal.tsx:828-829, 905, 967` — US bills/coins and literal `$` strings appear even when `INR`, `SGD`, `MYR`, or `EUR` is active. | Parameterize denomination tables per `CurrencyConfig` and replace all literal `$` labels with active currency symbol. |
| **R-13** | **External Google Fonts & Browser-Only Printing** | Offline / Hardware | **Medium** | `index.html:27-30`, `App.tsx:1836` — external CDN fonts fail offline; `window.print()` with `250ms` auto-close timer cannot drive ESC/POS thermal printers or cash drawers reliably. | Self-host fonts (`@fontsource/*` or local WOFF2), remove `250ms` forced modal close, and add optional ESC/POS / local print-agent adapter. |
| **R-14** | **Non-Standard Receipt Barcode & Missing `Kiosk` Button** | Operational UX | **Low** | `ThermalReceipt.tsx:32-60` (`buildBarcodeBars`), `OrderSummaryPanel.tsx:717-725` (`Kiosk` omitted). | Replace custom bar renderer with standard Code 128 SVG generator; add `Kiosk` tender button or make enabled tender modes configurable. |

---

## 2. Backward-Compatibility & Migration Concerns

1. **Dual LocalStorage Key Prefix Migration:** Existing terminals have mixed `fredders_coffee_pos_*` (8 keys) and `thangam_coffee_pos_*` (5 keys) storage keys. A V2 migration utility must read both prefixes, validate/sanitize schemas, and export/upload existing orders, customers, menu catalog, brand settings, and currencies to the new backend without losing data on live terminals.
2. **Seed Data Cleanup:** `INITIAL_CUSTOMERS` (`7/4/2023`) and `INITIAL_ORDERS` (`Banana Muffin` `$3.15` vs `$3.10`) must be separated from production initialization so fresh store deployments start with clean tables and intentional onboarding/seeding scripts.
3. **Strict TypeScript Adoption:** Turning on `"strict": true` in `tsconfig.json` and migrating from `typescript@7.1.2` (preview) or aligning `tsconfig` paths (`@/*` -> `./src/*`) may surface hidden nullability issues in `App.tsx`, `EodCheckoutModal.tsx`, and `SalesSummaryModal.tsx`.
