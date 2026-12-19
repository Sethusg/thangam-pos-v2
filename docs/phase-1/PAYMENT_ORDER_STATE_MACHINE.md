# THANGAM POS V2 — Phase 1 Stage 4: Payment & Order State Machine

**Date:** 2026-12-19  
**Branch:** `phase-1/stabilization`  
**Previous Checkpoint:** `b7c74d8` (Stage 3: Financial Engine Corrections)  
**Currency / Tax Policy Preserved:** INR (`₹`), `DEFAULT_TAX_PERCENT = 8.5` (unchanged)

---

## 1. Objectives & Requirements Covered

Stage 4 replaces implicit/ad-hoc order status handling with an explicit, deterministic payment and order state machine (`src/domain/orders/`) integrated into `src/App.tsx`, `src/components/OrderSummaryPanel.tsx`, `src/components/ThermalReceipt.tsx`, and `src/components/PrintReceiptModal.tsx`:

1. **Explicit Order & Payment State Machine:**
   - Order lifecycle states (`OrderStatus`): `'open' | 'completed' | 'voided' | 'cancelled' | 'refunded'`.
   - Derived & persisted payment states (`PaymentStatus`): `'unpaid' | 'partial' | 'paid' | 'refunded'`.
   - Lock enforcement via `isOrderLocked` for terminal/non-open orders (`completed`, `voided`, `cancelled`, `refunded`).
2. **Prevent Unpaid / Partial Order Completion:**
   - `validateOrderPayment` and `completeOrderWithPayment` reject completion when items are absent or outstanding balance remains (`DUE ₹...`).
   - Clicking `DUE ...` surfaces the remaining balance message (`Collect remaining balance ...`) without changing order status.
3. **Receipt Printing Never Mutates Payment Status:**
   - `handlePrintOrder`, `handleConfirmBrowserPrint`, and `recordReceiptPrint` record print timestamps/audit entries without changing `status` or `paymentStatus`.
   - `PrintReceiptModal.tsx` renders live payment status via `derivePaymentStatus(order, totals)`.
4. **Completed Transaction Protection:**
   - Once completed (`COMPLETED`), `ensureCurrentOrderMutable` blocks item additions/removals, clears, discount/tax edits, dining-mode changes, register/customer edits, and tender modifications.
   - `OrderSummaryPanel.tsx` disables mutating controls and `ThermalReceipt.tsx` hides `Clear All` / item-removal actions (`canMutateLines = !printable && !orderLocked`).
5. **Outstanding Balance Validation & Duplicate Payment Prevention:**
   - `validateOrderPayment` rejects duplicate capture via `hasCapturedTx` (`order.paymentTransactions?.some((tx) => tx.status === 'captured')`) and idempotency keys (`buildPaymentIdempotencyKey`).
   - Removed pre-capture `paymentStatus: 'paid'` writes from `handleChangePaymentType`, `handleKeypadPress`, and `handleFillExactAmount` in `src/App.tsx`.
   - Added startup sanitization in `loadSavedOrders()` for any persisted `open` orders carrying stale `paymentStatus: 'paid'` without a captured `paymentTransactions` record.
6. **Audit Trail for Adjustments, Prints, Voids/Cancellations, and Refunds:**
   - `OrderAuditEntry` records transaction/order reference, `OrderAuditAction`, ISO timestamp, and reason where applicable, persisted under `ORDER_AUDIT_STORAGE_KEY` (`orderAuditLog`) and created via `createOrderAuditEntry`.
   - `voidOrCancelOrder` soft-voids orders (`voided` / `cancelled`) while retaining them in order history and `Search Order`.
   - `refundCompletedOrder` transitions `completed` orders to `refunded` and requires a non-empty refund reason.

---

## 2. Changed & Added Files

- **Added Domain Module (`src/domain/orders/`):**
  - `src/domain/orders/types.ts`
  - `src/domain/orders/stateMachine.ts`
  - `src/domain/orders/index.ts`
  - `src/domain/orders/__tests__/stateMachine.test.ts`
- **Modified Application & Components:**
  - `src/types/pos.ts` — Added `OrderStatus`, `PaymentStatus`, `OrderAuditAction`, `OrderAuditEntry`, `PaymentTransaction`; extended `Order`, `ActiveShift`, `CompletedShift`, and `EodReport` contracts for auditability and upcoming shift/multi-branch alignment.
  - `src/App.tsx` — Integrated state machine guards (`ensureCurrentOrderMutable`), `ORDER_AUDIT_STORAGE_KEY` / `orderAuditLog`, `handleCompleteOrder`, `handleNextOrder`, `handleVoidOrder`, `handleRefundOrder`, `handlePrintOrder`, `handleConfirmBrowserPrint`, tender-entry cleanup, and `loadSavedOrders()` sanitization.
  - `src/components/OrderSummaryPanel.tsx` — Added status badge (`OPEN · unpaid/partial/paid`, `COMPLETED`, `VOIDED`, `CANCELLED`, `REFUNDED`), `COMPLETE ORDER` / `DUE ...` button, `REFUND ORDER` with mandatory reason validation, `VOID ORDER` with optional reason, and locked-state control disabling.
  - `src/components/ThermalReceipt.tsx` — Added status header and `canMutateLines = !printable && !orderLocked` guard.
  - `src/components/PrintReceiptModal.tsx` — Updated payment status display using `derivePaymentStatus(order, totals)`.

---

## 3. Verification Results

### 3.1 Automated Tests, Type-Check & Build

Executed in `C:\THANGAM POS V2` after the final `src/App.tsx` edit:

- **`npm test` (`vitest run`):**
  - `src/domain/finance/__tests__/money.test.ts` — 7 passed
  - `src/domain/finance/__tests__/calculator.test.ts` — 8 passed
  - `src/domain/orders/__tests__/stateMachine.test.ts` — 9 passed
  - **Total:** 3 test files passed, **24/24 tests passed** (210ms)
- **`npm run lint` (`tsc --noEmit`):** Exit code 0 (0 TypeScript errors)
- **`npm run build` (`tsc --noEmit && vite build`):** Exit code 0 (`1682 modules transformed`, built in 591ms; `dist/assets/index-s3MQpHy2.js` 500.04 kB, gzip 132.92 kB)

### 3.2 Live Browser Verification (`http://localhost:3000/`)

Verified against the Vite dev server (`http://localhost:3000/`) with 0 console errors, 0 uncaught page errors, and 35/35 HTTP 200 network responses:

1. **Unpaid & Partial Completion Prevention + Print Isolation (Order #13):**
   - Added 3× `Espresso - Medium` (`Subtotal ₹10.50`, `Tax (8.5%) ₹0.89`, `Order Total ₹11.39`).
   - Status showed `OPEN · unpaid`; clicking `DUE ₹11.39` showed `"Collect remaining balance ₹11.39 before completing Order #13."` and kept order open.
   - `PRINT ORDER` modal showed `"Take Away · Cash [CSH] · Unpaid / unpaid (Due ₹11.39)"` and receipt `"OPEN · UNPAID"`; closing left Order #13 `OPEN · unpaid`.
   - Partial tender `₹10.00` updated status to `OPEN · partial` and button to `DUE ₹1.39`; completion remained blocked.
2. **Full Tender → Completion → Lock & Duplicate Payment Prevention (Order #13):**
   - Entering `₹15.00` cash (`Change ₹3.61`) switched status to `OPEN · paid` and enabled `COMPLETE ORDER`.
   - Clicking `COMPLETE ORDER` transitioned Order #13 to `COMPLETED` (`completed · paid`) with toast `"Order #13 paid (₹11.39) & completed"`.
   - Item removals (`Clear All`, `Remove Espresso`) were hidden, mutating controls and keypad were disabled, clicking menu items was blocked with toast, and `COMPLETE ORDER` / `DUE ...` were removed to prevent duplicate payment.
3. **Refund Completed Order & Mandatory Reason (Order #13):**
   - Blank refund reason was rejected with toast `"Enter a refund reason before issuing a refund."`.
   - Submitting `"Customer returned wrong drink"` transitioned Order #13 to `REFUNDED` (`refunded · refunded`) with toast `"Refunded Order #13 (₹11.39) · Audit logged"`.
4. **Soft-Void Open Order & Search Retention (Order #14):**
   - Voiding Order #14 with reason `"Test cashier cancellation"` transitioned it to `voided` (`VOIDED`, retained in `Search Order` and locked on reload).

---

## 4. Known Limitations & Remaining Risks

1. **Client-Side Persistence Only (Phase 1 Scope):** Orders, `paymentTransactions`, and `orderAuditLog` are stored in browser `localStorage` until Phase 2 introduces the NestJS + PostgreSQL backend and server-side idempotency/audit enforcement.
2. **Cashier Exact-Tender Interaction Note:** During browser testing, clicking the `Order Total` label did not auto-populate exact tender (`15` was entered on the keypad); tender input still works via keypad and `handleFillExactAmount` should be checked/streamlined if one-tap exact tender UX on total click is expected.
3. **Vite Bundle Chunk Warning:** `dist/assets/index-s3MQpHy2.js` is `500.04 kB` (just above Vite's 500 kB default threshold); code splitting (`App.tsx` modularization) is deferred to Stage 7.
4. **Shift / Register Scoping & INR Denominations:** Orders still need shift/register binding, scoped historical EOD aggregation, closed-shift protection, and INR cash denomination counting (`₹500` down to `₹1`), which are queued for **Stage 6**.
5. **Unauthenticated Role Switching:** Role-escalation guardrails belong to **Stage 5** and were intentionally not modified in Stage 4.
