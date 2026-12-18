# THANGAM POS V2 — Data Storage Audit

**Audit Date:** 2026-12-18  
**Scope:** All browser `localStorage` keys, in-memory state hydration, image persistence, and data-loss risks  

---

## 1. Storage Architecture Overview

THANGAM POS V2 has **zero server-side persistence**. All transactional, configuration, customer, shift, and EOD data is stored synchronously in browser `localStorage` under **13 keys**, split inconsistently between legacy `"fredders_coffee_pos_*"` and `"thangam_coffee_pos_*"` prefixes.

---

## 2. Complete LocalStorage Key Inventory

| # | Key Name | Owner File | Data Type | Retention / Cap | Fallback on Missing / Corrupt JSON |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `fredders_coffee_pos_orders_v1` | `src/App.tsx` (also read directly in `SalesSummaryModal.tsx`) | `Order[]` | **Unbounded** | `INITIAL_ORDERS` (5 seed orders: `#4`–`#8`); auto-upgrades legacy `7/4/2023` unassigned seeds |
| 2 | `fredders_coffee_pos_tax_percent_v1` | `src/App.tsx` | `string` (float `0..100`) | Scalar | `DEFAULT_TAX_PERCENT` (`8.5`) |
| 3 | `fredders_coffee_pos_categories_v1` | `src/App.tsx` | `CategoryConfig[]` | Unbounded (includes base64 `imageUrl`) | `CATEGORIES` (6 default categories) |
| 4 | `fredders_coffee_pos_menu_items_v1` | `src/App.tsx` | `MenuItem[]` | Unbounded (includes base64 `imageUrl`) | `MENU_ITEMS` (60 default items) |
| 5 | `fredders_coffee_pos_active_shift_v1` | `src/App.tsx` | `ActiveShift` (`removeItem` on clock-out) | Single object | `null` |
| 6 | `fredders_coffee_pos_shift_log_v1` | `src/App.tsx` | `CompletedShift[]` | **Capped at 20** (`.slice(0, 20)`) | `[]` |
| 7 | `fredders_coffee_pos_eod_reports_v1` | `src/App.tsx` | `EodReport[]` | **Capped at 30** (`.slice(0, 30)`) | `[]` |
| 8 | `thangam_coffee_pos_brand_v1` | `src/App.tsx` | `BrandSettings` (includes base64 `logoImageUrl`) | Single object | `DEFAULT_BRAND_SETTINGS` (rewrites `"Fredders"` -> `"Thangam"`) |
| 9 | `thangam_coffee_pos_customers_v1` | `src/App.tsx` | `CustomerProfile[]` (`orderHistory` capped at 30) | **Unbounded** customer list | `INITIAL_CUSTOMERS` (3 seed profiles) |
| 10 | `thangam_coffee_pos_currencies_v1` | `src/App.tsx` | `CurrencyConfig[]` | Unbounded | `DEFAULT_CURRENCIES` (6 currencies; forces ≥1 active) |
| 11 | `thangam_coffee_pos_active_currency_v1` | `src/App.tsx` | `string` (currency `id`) | Scalar | First active currency (`'usd'`) |
| 12 | `fredders_coffee_pos_last_employee_id_v1` | `src/components/EmployeeShiftControl.tsx` | `string` | Scalar | Role default (`EMP-104`, `MGR-01`, `ADM-01`) |
| 13 | `thangam_coffee_pos_last_role_v1` | `src/components/EmployeeShiftControl.tsx` | `StaffRole` | Scalar | `'staff'` |

---

## 3. Data Schema & Coupling Analysis

### 3.1 Split Read/Write Ownership (`SalesSummaryModal` vs `App`)
- `App.tsx` holds `orders` in React state and syncs it via `useEffect` -> `localStorage.setItem(STORAGE_KEY, ...)`.
- However, `SalesSummaryModal.tsx` (`readOrdersFromStorage` at lines 122–131) bypasses React state and reads `localStorage.getItem(storageKey)` directly on mount/refresh, while `EodCheckoutModal.tsx` receives `orders` via props.
- If `localStorage.setItem` fails due to quota exhaustion, `App.tsx` React state and `SalesSummaryModal` silently diverge!

### 3.2 Base64 Image Storage Pressure
- `utils/imageUpload.ts` encodes uploaded category thumbnails (`200px`), menu item thumbnails (`240px`), and store logos (`320px`) as `data:image/webp` or `data:image/png` strings directly inside `CategoryConfig.imageUrl`, `MenuItem.imageUrl`, and `BrandSettings.logoImageUrl`.
- Uploading images for 60 menu items + 6 categories + 1 logo consumes substantial `localStorage` quota (~5 MB origin limit in Chrome/Edge), leaving minimal headroom for `orders` and `customers`.

### 3.3 Silent History Truncation & Unbounded Growth
- **Silent truncation:** `shiftLog` silently drops records beyond `20` entries (`App.tsx:1073, 1144`), `eodReports` silently drops reports beyond `30` entries (`App.tsx:1143`), and `CustomerProfile.orderHistory` drops orders beyond `30` (`App.tsx:1514`). For a busy café, 30 EOD reports or 20 shifts is less than 2–4 weeks of audit history.
- **Unbounded arrays:** `orders` and `customers` grow without archival or pagination, guaranteeing eventual `QuotaExceededError`.

### 3.4 Silent Write Failure (`QuotaExceededError`)
Every single `localStorage.setItem(...)` block in `App.tsx` (lines 488–586) and `EmployeeShiftControl.tsx` (lines 132–154) uses:
```ts
try {
  localStorage.setItem(...);
} catch {
  // Ignore quota errors
}
```
The cashier receives **no alert** when orders, payments, or EOD checkouts fail to persist. Refreshing the browser tab silently discards all unpersisted sales.

### 3.5 Legacy Seed & Normalization Inconsistencies
- `INITIAL_CUSTOMERS` (`menuData.ts:1057-1103`) has hardcoded `createdAt` / `orderHistory.timestamp` strings from `7/4/2023`, while `INITIAL_ORDERS` (`menuData.ts:833-838`) dynamically generates `relativeDate(...)` around `Date.now()`. Thus Order #7 in `INITIAL_ORDERS` (today at 11:32) conflicts with Priya Nair's `orderHistory` timestamp (`7/4/2023 15:34`).
- `INITIAL_ORDERS` Order #4 (`ord4-2`) records `Banana Muffin` at `unitPrice: 3.15`, whereas `MENU_ITEMS` lists `Banana Muffin` at `basePrice: 3.10`.
- `Order` records do **not** store `currencyCode` or `currencySymbol`, meaning changing the active currency retroactively re-labels every historical order and EOD report.

---

## 4. Data-Loss & Integrity Risks Summary

| Risk | Severity | Impact |
| :--- | :--- | :--- |
| Browser cache / site-data clear | **Critical** | Permanent loss of 100% of orders, EODs, customer profiles, custom menu, and brand logo. |
| `localStorage` 5 MB quota exceeded (silent catch) | **Critical** | New orders and EOD closings appear to succeed in memory, then vanish on page reload. |
| Multi-tab race condition | **High** | Opening the POS in two browser tabs causes last-writer-wins overwrites on `orders` and `activeShift` (no `storage` event listener). |
| Single-device silo | **High** | Kitchen display, second register, and manager back-office cannot share live orders, shifts, or reports. |
| `shiftLog` (20) / `eodReports` (30) caps | **Medium** | Historical payroll/shift and cash-variance logs silently roll off without export. |
| Unauthenticated `VOID ORDER` | **Medium** | Permanently deletes open order records from `orders` with no void log or reason code. |
