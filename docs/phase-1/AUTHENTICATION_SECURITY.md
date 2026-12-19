# THANGAM POS V2 — Phase 1 Stage 5: Authentication, Authorization & Role Security

**Date:** 2026-12-19  
**Branch:** `phase-1/stabilization`  
**Previous Checkpoint:** `9547f22` (Stage 6: Employee Shift & EOD Corrections)  
**Tax / Menu Policy Preserved:** INR (`₹`), `DEFAULT_TAX_PERCENT = 8.5`, existing catalog prices and modifiers untouched.

---

## 1. Security Audit of Prior Implementation

Inspection of the pre-Stage-5 codebase identified five critical authentication and authorization flaws:

1. **Unauthenticated Self-Assigned Role Escalation (`EmployeeShiftControl.tsx` & `SalesSummaryModal.tsx`):**
   - `EmployeeShiftControl.tsx` exposed `<select aria-label="User role">` (`staff`, `manager`, `admin`) and `LAST_ROLE_KEY` in `localStorage`, letting any user select `Manager` or `Super Admin` with zero password/PIN verification.
   - `SalesSummaryModal.tsx` exposed an inline `Select Authorized Role` (`Manager` / `Super Admin`) form calling `onQuickManagerLogin` without any credentials.
2. **Client-Trusted `localStorage` Role Persistence (`App.tsx`):**
   - `loadActiveShift()` read `fredders_coffee_pos_active_shift_v1` directly from `localStorage` and derived `isManagerOrSuperAdmin` from `activeShift.role`. Editing `"role":"staff"` to `"role":"admin"` in DevTools granted full administrative privileges across page reloads.
3. **Coarse 3-Role Model (`staff | manager | admin`):**
   - Lacked distinct `Cashier`, `Senior Cashier`, `Supervisor`, `Manager`, and `Super Admin` permissions and discount/void/refund separation.
4. **Unprotected Action Handlers (`App.tsx`):**
   - Menu CRUD, price edits, default catalog reset, tax adjustments, discounts, voids, refunds, EOD closure, brand settings, and currency settings relied primarily on hiding header buttons rather than enforcing permissions inside every handler.
5. **Missing Security Audit Trail:**
   - Failed logins, role-tampering events, denied permissions, supervisor overrides, and account changes were not logged.

---

## 2. Implemented Security Architecture (`src/domain/auth/`)

### 2.1 Cryptographic Credential & Session Seal (`src/domain/auth/crypto.ts`)
- Synchronous FIPS 180-4 `sha256Hex` + `constantTimeEqual`.
- Per-user salted PIN hashes (`hashPin`, `verifyPin`, stored as `salt$sha256(salt:pin)`). Plaintext PINs are never persisted in employee records or `localStorage`.
- Signed session integrity digest (`signSessionPayload`, `verifySessionSignature`) binding `sessionId | employeeId | role | branchId | issuedAt | expiresAt`.

### 2.2 5-Role Granular RBAC Matrix (`src/domain/auth/permissions.ts`)

| Role | Label | Allowed Capabilities | Exclusive / Blocked Boundaries |
|---|---|---|---|
| `cashier` | Cashier | `pos:operate`, `shift:open_own`, `shift:eod_own` | Blocked from discounts (`0%` max), voids, refunds, tax/price edits, menu/employee/shift management, reports, brand/currency settings |
| `senior_cashier` | Senior Cashier | Cashier + `order:discount` (up to `20%`), `order:void` | Blocked from `>20%` discounts, refunds, tax/price edits, shift quick-logout, menu/employee/reports/settings |
| `supervisor` | Supervisor | Senior Cashier + `order:refund`, `order:discount` (`100%`), `shift:manage`, `eod:override`, `security:override` | Blocked from tax overrides, price/menu changes, employee management, sales summary, brand/currency settings |
| `manager` | Manager | Supervisor + `order:tax_override`, `price:modify`, `menu:manage`, `reports:sales_summary`, `employee:manage` (non-admin), `settings:brand`, `security:audit_view` | Blocked from Super Admin exclusives: `settings:currency`, `menu:reset_defaults`, `employee:manage_admins` |
| `super_admin` | Super Admin | All 19 permissions including `settings:currency`, `menu:reset_defaults`, `employee:manage_admins` | Full system access |

Legacy stored role values (`'staff'`, `'admin'`) remain compatible via `normalizeRbacRole` (`staff → cashier`, `admin → super_admin`) so historical orders, shifts, and EOD reports stay valid.

### 2.3 Centralized Auth Service & Tamper Detection (`src/domain/auth/authService.ts`)
- **`authenticateEmployee`:** Accepts **only** `employeeId` and `pin` (zero client role parameter). Resolves `role` strictly from the verified `EmployeeRecord[]` directory (`createDefaultEmployees` seeds `EMP-104`, `EMP-108`, `SUP-01`, `MGR-01`, `ADM-01` with salted SHA-256 PIN hashes).
- **`verifyAuthSession`:** Re-verifies `integrityHash`, expiry (`DEFAULT_SESSION_TTL_MS`), active employee status, `session.role === employee.role`, and `activeShift.role === employee.role`. Any mismatch triggers `tampered_role`; `App.tsx` strips both `authSession` and `activeShift` on startup/reload or runtime change and logs `session_tampering_detected`.
- **`authorizeOperation`:** Centralized gate used across UI visibility and inside every protected handler.
- **`authorizeSupervisorOverride`:** Validates Supervisor/Manager/Super Admin PIN for a single action (`order:void`, `order:refund`, `order:discount`, `order:tax_override`) without escalating or replacing the active Cashier session.
- **`manageEmployeeAccount`:** Requires `employee:manage` for lower tiers and `employee:manage_admins` (`super_admin` only) for creating, modifying, or assigning `manager` or `super_admin` roles (`role_escalation_blocked` otherwise).

### 2.4 Protected UI & Handler Controls
- **`EmployeeShiftControl.tsx` & `SalesSummaryModal.tsx`:** Removed role dropdown and unauthenticated role-picker completely; replaced with verified `Employee ID` + `PIN` sign-in.
- **`App.tsx`:** Added `requirePermission` and `authorizeWithOptionalOverride` guards inside every sensitive handler: `handleCompleteOrder`, `handleClearReceipt`, `handleChangeTaxPercent`, `handleChangeDiscountPercent`, `handleVoidOrder`, `handleRefundOrder`, `handleClockOut`, `handleCompleteEodCheckout`, `handleAddCategory`, `handleUpdateCategory`, `handleDeleteCategory`, `handleAddMenuItemToCatalog`, `handleUpdateMenuItemInCatalog`, `handleDeleteMenuItemFromCatalog`, `handleResetDefaultMenu`, `handleSaveBrand`, `handleResetBrand`, `handleSaveEmployee`, and all currency handlers (`handleSelectActiveCurrency`, `handleAddCurrency`, `handleUpdateCurrency`, `handleToggleCurrencyActive`, `handleDeleteCurrency`, `handleResetDefaultCurrencies`).
- **`AuthorizationOverrideModal.tsx`:** Prompts Supervisor/Manager PIN when an authenticated Cashier triggers an override-eligible POS action.
- **`StaffSecurityModal.tsx`:** Manager/Super Admin interface for managing staff roles/PINs/active status and inspecting `securityAuditLog` (`thangam_pos_v2_security_audit_v1`).
- **`MenuManagerModal.tsx` & `EodCheckoutModal.tsx`:** `Restore Default Menu` gated to `canResetDefaults` (`super_admin`); `Quick Logout` gated to `shift:manage` (`supervisor`+).

---

## 3. Verification Results

### 3.1 Automated Security Tests, Type-Check & Build

- **`npm test` (`vitest run`):**
  - `src/domain/finance/__tests__/money.test.ts` — 7 passed
  - `src/domain/finance/__tests__/calculator.test.ts` — 8 passed
  - `src/domain/orders/__tests__/stateMachine.test.ts` — 9 passed
  - `src/domain/eod/__tests__/shiftEod.test.ts` — 7 passed
  - `src/domain/auth/__tests__/rbacSecurity.test.ts` — 9 passed (authentication, wrong/missing/inactive credentials, all 5 roles & permission matrix, browser `localStorage` `session.role` / `activeShift.role` tampering & expiry checks, direct invocation of protected handlers for all sensitive operations, role-escalation rejection against Manager & Cashier, and Supervisor override without Cashier escalation)
  - **Total:** 5 test files passed, **40/40 tests passed** (`268ms`)
- **`npm run lint` (`tsc --noEmit`):** Exit code **0** (0 errors)
- **`npm run build` (`tsc --noEmit && vite build`):** Exit code **0** (`1691 modules transformed`, built in `718ms`; `dist/assets/index-ChiTmriv.js` `552.67 kB`, gzip `145.97 kB`)

### 3.2 Live Browser Security Verification (`http://localhost:3000/`)

Verified against `http://localhost:3000/` with **0 console errors**, **0 uncaught page errors**, and **42/42 HTTP 200 network requests**:

1. **No Self-Assigned Role Dropdown & Unauthenticated Blocking:** Confirmed `select[aria-label="User role"]` absent (`0`), all 5 management buttons hidden (`0`), wrong PIN (`EMP-104` / `9999`) rejected (`Invalid PIN for EMP-104.`), and unauthenticated `VOID ORDER` / payment tender blocked (`Authentication required. Sign in with your Employee ID and PIN.`).
2. **Cashier (`EMP-104`) + Supervisor Override (`SUP-01`):** Cashier checked in with `₹500` float (`EMP-104 · Cashier`, 0 admin buttons visible). Triggering `VOID ORDER` opened `Supervisor / Manager Authorization`; self-override with `EMP-104` failed; override with `SUP-01` succeeded and voided Order `#20` while keeping active header session strictly as `EMP-104 · Cashier`. Completed Cashier EOD (`Drawer Balanced ₹0.00`).
3. **Manager (`MGR-01`) Privilege Boundary & Role Escalation Block:** Signed in without float; saw `Home & Logo`, `Manage Menu`, `Sales Summary`, and `Staff & Security` while `Currency` (`₹ INR`) remained hidden (`0`). Attempting to promote `EMP-104` to `Super Admin` was blocked (`Only Super Admin may create, modify, or assign Manager or Super Admin roles.`); `MGR-01` and `ADM-01` edit buttons showed `Admin Only` (`disabled: true`). `Security Audit` displayed 11 logged security events (`login_failed`, `permission_denied`, `override_denied`, `override_granted`, `eod_closed`, `login_success`, `role_escalation_blocked`).
4. **Super Admin (`ADM-01`):** Signed in with `9090`, verified all 5 privileged buttons including `Currency` (`₹ INR`) and `Restore Default Menu`, and verified clean `Quick Logout`.

---

## 4. Known Limitations & Remaining Risks (Phase 1 Scope)

1. **Client-Side Execution Boundary (Critical until Phase 2):** Because Phase 1 has no NestJS/PostgreSQL backend yet, `SESSION_SEAL_KEY` and seeded employee hashes exist in the client bundle and browser `localStorage`. While casual state editing (`session.role` / `activeShift.role`) is reliably caught and revoked, a determined attacker with DevTools script-debugging access can inspect client code or extract the client seal key. **Phase 2 mitigation:** Move credential verification, bcrypt/argon2 hashing, HTTP-only JWT sessions, and RBAC enforcement to NestJS guards + PostgreSQL `users`, `roles`, and `security_audit_logs`.
2. **Default Seed PINs:** Initial seeded staff PINs (`1040`, `1080`, `2020`, `4040`, `9090`) are deterministic for Phase 1 migration testing and must be rotated / replaced with per-branch admin provisioning in Phase 2.
3. **Rate Limiting / Account Lockout:** Failed login attempts are audited (`login_failed`) but not yet rate-limited across progressive lockouts; server-side throttling belongs in Phase 2 NestJS auth endpoints.
4. **Code Modularization (`App.tsx`):** `App.tsx` remains monolithic (`dist/assets/index-ChiTmriv.js` `552.67 kB`); modularizing into feature hooks/modules is queued for **Stage 7**.
