# THANGAM POS V2 — Implementation Roadmap & Migration Plan

**Audit Date:** 2026-12-18  
**Status:** Proposed Plan (Awaiting User Approval — Do Not Start Phase 1 Yet)  

---

## 1. Guiding Principles

1. **Preserve Working UX:** Keep the tactile warm-espresso POS visual identity, 5-column desktop / responsive tablet-mobile layout, receipt styling, animations, and sound feedback intact.
2. **Zero Data Loss:** Build an explicit `localStorage` export/migration bridge so existing terminal data (menu, brand, currencies, orders, customers, EOD history) migrates safely.
3. **Incremental, Verifiable Phases:** Each phase delivers testable improvements with automated unit/integration tests and clean builds.

---

## 2. Phased Migration Roadmap

### Phase 1 — Stabilization, Dependency Hygiene & Code Modularization (Frontend Foundation)
**Goal:** Fix build/dependency issues, eliminate silent bugs, and decompose the 2,571-line `App.tsx` without breaking any existing feature.

- **1.1 Dependency & Build Cleanup:**
  - Remove unused packages (`@google/genai`, `express`, `@types/express`, `dotenv`, `motion`, `tsx`, `autoprefixer`).
  - Move `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite` to `devDependencies`.
  - Resolve `esbuild` peer conflict (`vite@8.4.4` compatible), replace `__dirname` with `import.meta.dirname` in `vite.config.ts`, update `metadata.json` & `package.json` (`name`, `version`, cross-platform `clean` script, `build` running `tsc --noEmit && vite build`), and generate a deterministic `package-lock.json`.
  - Self-host fonts (`Outfit`, `Playfair Display`, `IBM Plex Mono`) for offline resilience and remove unused `.aistudio/` / `public/assets/aistudio/` artifacts after confirming.
- **1.2 TypeScript & Testing Harness:**
  - Enable `"strict": true` in `tsconfig.json`; add ESLint + Vitest + React Testing Library.
  - Rename `FreddersEmblem` -> `StoreEmblem` (keep alias during transition).
- **1.3 State & Business-Logic Extraction:**
  - Extract pure domain calculation & currency formatting module (`src/domain/pricing.ts`, `src/domain/reconciliation.ts`) with full unit test coverage.
  - Decompose `App.tsx` into modular hooks/contexts (`usePosOrders`, `useMenuCatalog`, `useShiftAndEod`, `useSettingsStore`, `useCustomerStore`).
  - Unify `localStorage` keys under versioned `thangam_pos_v2_*` with one-time migration from all 13 legacy `fredders_*` / `thangam_*` keys and visible quota-error notifications.
- **1.4 Fix Immediate Logic Bugs:**
  - Apply discounts **pre-tax** (`subtotal - discount` -> `tax` -> `total`), with configurable tax-inclusive/exclusive flag.
  - Respect active currency `decimals` in `roundCurrency()`.
  - Prevent `NEXT ORDER` / `Print Receipt` from marking unpaid orders (`paid < total`) as `completed`, and lock finalized orders from mutation.
  - Scope `EodCheckoutModal` strictly to the active shift / unclosed register orders (`shiftId` / `eodId` linkage).
  - Fix hardcoded `$` labels in `MenuManagerModal`, parameterize currency-specific cash denominations, add `Kiosk` button in `OrderSummaryPanel` (or configurable tender buttons), and upgrade receipt barcode to standard Code 128.

---

### Phase 2 — Backend Architecture, Database & Authentication
**Goal:** Replace browser-only `localStorage` with a secure multi-terminal backend API and relational database.

- **2.1 Backend & Database Setup:**
  - Select and scaffold backend service (e.g., Node/TypeScript Fastify/Express + Prisma/PostgreSQL, or Django REST + PostgreSQL/MySQL depending on deployment preference) with schema migrations.
  - Core tables: `stores`, `registers`, `users` (hashed PIN/password + role RBAC), `categories`, `menu_items`, `add_ins`, `customers`, `orders`, `order_items`, `order_item_add_ins`, `payments` (supports split tender), `shifts`, `eod_reports`, `audit_logs`, `store_settings`, `currencies`.
- **2.2 Authentication & RBAC:**
  - Replace unauthenticated role dropdown with Staff PIN quick-switch + Manager/Admin credential verification, JWT/session cookies, and server-side RBAC enforcement.
  - Require manager authorization + reason code for order voids, refunds, price overrides, and manual discounts.
- **2.3 Media & Settings Storage:**
  - Move custom logo, category, and menu item images from base64 `localStorage` strings to server/object storage URLs.

---

### Phase 3 — Frontend-to-Backend Integration & Offline Resilience
**Goal:** Wire the React POS terminal to live APIs while keeping counter speed and offline continuity.

- **3.1 API Client & Sync Layer:**
  - Integrate typed API client + React Query (or equivalent) with optimistic UI updates for sub-50ms tactile tap response.
  - Implement IndexedDB offline transaction queue + background sync for internet blips at the café counter, with clear online/sync-status indicator in the header.
- **3.2 Legacy Data Migration Utility:**
  - Build a one-click "Import Legacy Browser Data" wizard for Phase 0/V1 terminals to upload existing menu customizations, customer profiles, and historical orders into the new database.
- **3.3 Server-Driven Reporting & Exports:**
  - Move `SalesSummaryModal` and `EodCheckoutModal` aggregations to server-side SQL queries (supporting unlimited history, multi-register/multi-store filtering, CSV/PDF export, and X/Z-report compliance).

---

### Phase 4 — Hardware Integration, Advanced POS Features & Production Hardening
**Goal:** Prepare for full commercial café deployment.

- **4.1 Thermal Printer & Hardware Support:**
  - Add ESC/POS thermal receipt + kitchen ticket (KOT) printing option (WebUSB / WebSerial / local print bridge) alongside browser print fallback, plus cash-drawer kick pulse.
- **4.2 Extended Café Operations:**
  - Line-item quantities (`2× Latte`) and kitchen notes, split payments (Cash + Card/QR), refunds/credit notes (`Refund by Cheque` / tender refund), inventory/stock tracking hooks, and optional loyalty points.
- **4.3 Observability & Automated E2E Testing:**
  - Add Playwright E2E regression suite covering full order-to-EOD lifecycle, structured error logging, automated DB backups, and CI/CD pipeline (`lint`, `typecheck`, `unit`, `build`, `e2e`).

---

## 3. Immediate Next Step (Pending Approval)

1. Review all 7 reports in `docs/technical-audit/`.
2. Confirm Phase 1 scope & backend technology preference (Node/TypeScript + PostgreSQL vs Python/Django) before any code changes begin.
3. **Phase 1 will only begin after explicit user approval.**
