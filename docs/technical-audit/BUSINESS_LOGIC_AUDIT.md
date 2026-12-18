# THANGAM POS V2 — Business Logic Audit

**Audit Date:** 2026-12-18  
**Scope:** Order calculation, tax/discount math, payment & tender rules, shift & opening float workflow, EOD reconciliation, and sales summary aggregation  

---

## 1. Order Calculation & Pricing Logic (`src/data/menuData.ts`)

### 1.1 Line-Item Calculation (`calculateLineTotal`, lines 700–703)
```ts
const addInsTotal = line.addIns.reduce((sum, a) => sum + a.price, 0);
return roundCurrency(line.unitPrice + addInsTotal);
```
- **Observation:** `OrderLineItem` has **no `quantity` field** (`types/pos.ts:78-86`); each tap adds a separate line (`quantity = 1`).
- **Modifier Pricing (`App.tsx:751`):**
  ```ts
  const effectivePrice = activeModifier === 'No' ? 0 : addIn.price;
  ```
  - `No`: `$0.00`
  - `Add`, `Lite`, `Extra`: all charge `1 × addIn.price` (`Extra` does not charge a double/surcharge rate).

### 1.2 Subtotal, Tax, Discount, Total, Change (`calculateOrderTotals`, lines 714–753)
```ts
const subtotal = roundCurrency(items.reduce((sum, item) => sum + calculateLineTotal(item), 0));
const tax = roundCurrency(subtotal * (safeTaxPercent / 100));
const preDiscountTotal = roundCurrency(subtotal + tax);
const discountAmount = roundCurrency(preDiscountTotal * (safeDiscountPercent / 100));
const total = roundCurrency(Math.max(0, preDiscountTotal - discountAmount));
const change = roundCurrency(paid - total);
```

#### **CRITICAL FINDING #1: Discount Applied After Tax**
- `discountAmount` is computed on `subtotal + tax` (`preDiscountTotal`), NOT on `subtotal` before tax.
- **Example:** `$10.00` subtotal, `8.5%` tax (`$0.85`), `10%` discount:
  - **Current POS:** `tax = $0.85`, `discountAmount = $1.09` (`10%` of `$10.85`), `total = $9.76`. Tax collected remains `$0.85` on a discounted `$9.00` net sale (effective `9.44%` tax).
  - **Standard POS Accounting (pre-tax discount):** `discount = $1.00`, discounted subtotal = `$9.00`, `tax = $0.77`, `total = $9.77`.
- **Risk:** Tax over-remittance / statutory tax reporting mismatch in GST/VAT/sales-tax jurisdictions.

#### **FINDING #2: Rounding Ignores Active Currency Decimals**
- `roundCurrency` (`menuData.ts:663-665`) hardcodes 2 decimal places (`* 100 / 100`), even if a currency in `CurrencySettingsModal` is configured with `decimals: 0` (e.g., JPY) or `decimals: 3` (e.g., BHD/KWD).

---

## 2. Order Lifecycle & Payment State Machine (`src/App.tsx`)

### 2.1 Tender Auto-Fill (`handleChangePaymentType`, lines 871–895)
- Selecting any non-cash `PaymentType` (`Card`, `Nets`, `QR`, `Cheque`, `Gift Card`, `Kiosk`) when `paidInput === ''` and `total > 0` auto-populates `paidInput` with `total.toFixed(2)`.
- **Gap:** If a cashier selects `Card`, then adds one more item to the order, `paidInput` stays frozen at the old lower total instead of clearing or updating, leaving an unpaid balance.

### 2.2 Order Completion Gaps (`handleNextOrder`, `handlePrintOrder`, `handleConfirmBrowserPrint`)
1. **`NEXT ORDER` (`App.tsx:1596-1652`):** Any `open` order with `items.length > 0` is transitioned to `status: 'completed'` **without checking `paid >= total`**. An order with `$0.00` paid (`paidInput === ''`) becomes `completed` and enters revenue reports.
2. **`PRINT ORDER` (`App.tsx:1725-1773`):** Only marks `status: 'completed'` if `totals.paid >= totals.total`.
3. **`Print Receipt` inside modal (`handleConfirmBrowserPrint`, `App.tsx:1775-1847`):** Unconditionally sets `status: 'completed'` even when `totals.paid < totals.total`, and uses `window.setTimeout(finalizeAndCloseReceipt, 250)` alongside `afterprint`—which closes the receipt and opens a fresh order even if the cashier cancels the browser print dialog.
4. **Completed Order Mutability:** Loading a `completed` order via `Search Order` or `Sales Summary` disables `VOID ORDER`, but **does NOT lock** adding items, removing items, changing size/add-ins, editing tax/discount, or changing payment type on the supposedly finalized receipt!
5. **`Kiosk` Payment Mode Missing from Main UI:** `PaymentType` includes `'Kiosk'`, and `PrintReceiptModal`, `EodCheckoutModal`, and `SalesSummaryModal` all display `Kiosk`, but `OrderSummaryPanel.tsx` (lines 717–725) only shows 6 payment buttons (`Cash`, `Card`, `Nets`, `QR`, `Cheque`, `Gift Card`), making `Kiosk` unreachable from the main register screen.

---

## 3. Employee Shift & Opening Float Logic

- **Staff (`role === 'staff'`):** Clicking `Check In` opens `OpeningFloatModal` (`App.tsx:1017-1023`), enforcing `openingFloat > 0`. Presets are fixed at `[50, 100, 150, 200, 300, 500]` regardless of currency scale.
- **Manager / Super Admin (`role === 'manager' | 'admin'`):** Logs in immediately without opening float (`App.tsx:1025-1030`), unlocking the 4 header management buttons (`Currency`, `Home & Logo`, `Manage Menu`, `Sales Summary`).
- **Role Security Gap:** `EmployeeShiftControl` and the `SalesSummaryModal` gate allow switching to `Manager` or `Super Admin` with **zero authentication** (no password, PIN, or user directory validation).
- **Order Attribution:** `activeShift.employeeId` and `activeShift.role` are stamped onto newly created orders and upon `NEXT ORDER` / `PRINT ORDER` completion (`App.tsx:1619-1620, 1630-1631, 1740-1741`). Orders initialized before login retain `employeeId: undefined` until completed by a logged-in user.

---

## 4. End-of-Day (EOD) Cash Reconciliation Logic (`EodCheckoutModal.tsx`)

### 4.1 **CRITICAL FINDING #3: Un-Scoped Global Order Aggregation**
In `EodCheckoutModal.tsx` lines 179–182:
```ts
const completed = orders.filter(
  (o) => o.status === 'completed' && o.items.length > 0
);
```
`EodCheckoutModal` sums **every completed order in `localStorage` across all dates, all registers, and all prior shifts**!
- It does **not** filter by `o.completedAt >= activeShift.clockInAt`, `o.employeeId === activeShift.employeeId`, `o.registerNumber === registerNumber`, or orders not yet included in a previous `EodReport`.
- **Consequence:** During live verification, when `EMP-104` ran EOD right after clocking in (`$100.00` float, 0 new orders rung up), `EodCheckoutModal` included seed orders `#4` (10 days ago), `#5` (2 days ago), `#6` (today), `#7` (today), and `#8` (`$63.25` Cash Sales, `$112.94` Total Revenue). A second shift immediately afterward would double-count the exact same `$112.94` revenue!

### 4.2 Hardcoded US Denominations & Cents Math
- `DENOMINATION_SPECS` (`EodCheckoutModal.tsx:50-61`) hardcodes US bills/coins (`$100, $50, $20, $10, $5, $1, 25¢, 10¢, 5¢, 1¢`), and `buildGreedyDenominationCounts` multiplies by `100` (`cents`).
- When another currency is active (e.g., `INR ₹` or `SGD S$` or `0`-decimal currencies), bills substitute `currencySymbol` (`₹100`) while coins remain `25¢`, `10¢`, `5¢`, `1¢`, and the footer still reads `"Counts US bills & coins"`.

### 4.3 Collection Summary & Variance Formula
- `expectedCashInDrawer = openingFloat + metrics.cashSales`
- `cashVariance = cashCounted - expectedCashInDrawer`
- `netCashCollected = cashCounted - openingFloat`
- Card (`Visa/Master`) and Online (`Nets`, `QR`, `Cheque`, `Kiosk`, `Gift Card`) are treated as auto-settled (`collected = income`, `$0.00` variance).

---

## 5. Sales Summary Reporting Logic (`SalesSummaryModal.tsx`)

- **Date Filtering:** Supports `Today` (00:00:00–23:59:59.999 local), `Weekly` (last 7 days), `Monthly` (1st of month to today), and `Custom Date` (`From`–`To`), using `parseOrderTimestampMs(order)`.
- **User-Wise Attribution (`userSummaryRows`, lines 340–383):**
  - Groups `periodOrders` by `order.employeeId` (fallback `'UNASSIGNED'`) and `periodEodReports` by `rep.employeeId`.
  - Adds `rep.cashVariance` to `entry.collected` and to the `Cash` row's `collected` column (`lines 436-442`).
  - **Edge Case:** For non-cash orders, `collected` uses `totals.paid` if `paidInput` is entered, else `totals.total` (`lines 295-300`). If a cashier tapped `Card` on a `$10` order, later added a `$5` pastry (leaving `paidInput` at `"10.00"`), and clicked `NEXT ORDER`, `SalesSummaryModal` would report a `-$5.00` non-cash shortage even though `EodCheckoutModal` auto-closes Card to `$15.00`.

---

## 6. Currency Logic (`menuData.ts`, `CurrencySettingsModal.tsx`)

- `setActiveCurrencyConfig(activeCurrency)` mutates a **module-level singleton** during `App` render (`App.tsx:454`).
- Switching currencies (e.g., `USD $` -> `INR ₹`) **does not convert prices or historical totals**; it only changes the formatting prefix/suffix and decimal display (`$5.35` displays as `₹5.35`).
- In `MenuManagerModal.tsx` (lines 828–829, 905, 967), labels still hardcode `$` instead of `getActiveCurrencySymbol()`.
