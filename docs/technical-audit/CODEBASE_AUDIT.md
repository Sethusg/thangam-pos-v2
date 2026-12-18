# THANGAM POS V2 — Codebase Audit

**Audit Date:** 2026-12-18  
**Phase:** Phase 0 — Read-Only Codebase Audit & Verified Backup (No Source Modifications)  
**Target Directory:** `C:\THANGAM POS V2`  
**Stack:** React 19, TypeScript 7, Vite 8, Tailwind CSS v4, Lucide React  

---

## 1. Executive Summary

THANGAM POS V2 is a client-side single-page React + TypeScript point-of-sale web application originally scaffolded in Google AI Studio (evidenced by `.aistudio/`, `metadata.json`, `@google/genai`, and legacy `"Fredders"` identifiers) and customized for **Thangam Coffee Company**.

The UI and interactive cashier workflows (category browsing, menu grid, size/add-in modifiers, live thermal receipt preview, 7-mode tender selection, customer lookup, staff shift check-in with opening float, EOD denomination reconciliation, manager-gated sales summary, brand/theme customizer, and multi-currency UI switching) are well-crafted and run cleanly in the browser with zero console or runtime errors.

However, from an enterprise production-readiness standpoint, the codebase has **critical architectural, security, financial-integrity, and build-hygiene gaps**:
1. **Zero Backend & Zero Persistent Database:** All operational state (orders, menu catalog, shifts, EOD reports, customers, brand, currency, tax) lives exclusively in browser `localStorage` across 13 keys, with silent quota-error swallowing.
2. **Broken Clean `npm install`:** `npm install` fails out of the box with `ERESOLVE` due to a peer dependency mismatch between `esbuild@^0.25.0` and `vite@8.4.4`.
3. **Zero Real Authentication / Authorization:** Role switching (`Staff`, `Manager`, `Super Admin`) is an unauthenticated dropdown with no PIN, password, or server session.
4. **Critical Accounting & Shift-Isolation Bugs:** Tax is calculated *before* discount (`(subtotal + tax) * discount%`), `EodCheckoutModal` aggregates *all* historical completed orders instead of scoping to the active shift/register since the last EOD close, and `NEXT ORDER` / `Print Receipt` can mark unpaid orders (`paid < total`) as `completed`.
5. **Monolithic Root Component:** `src/App.tsx` is 2,571 lines long and mixes storage hydration, business logic, state mutations, and full layout rendering.

---

## 2. Repository & File Inventory

Prior to Phase 0, `C:\THANGAM POS V2` had **no Git repository**, **no `package-lock.json`**, and **no `node_modules`**.

### 2.1 Complete File Tree (Excluding `node_modules/`, `dist/`, `backups/`)

| Path | Size / Lines | Role |
| :--- | :--- | :--- |
| `package.json` | 36 lines | Project manifest, scripts, and dependencies |
| `tsconfig.json` | 28 lines | TypeScript compiler config (`noEmit: true`, `strict` not enabled) |
| `vite.config.ts` | 44 lines | Vite 8 + React + Tailwind v4 + custom `copy-unbundled-src-assets` plugin |
| `index.html` | 37 lines | HTML shell, PWA-like meta tags, Google Fonts CDN links |
| `metadata.json` | 6 lines | AI Studio app metadata (still references `"Fredders Coffee Shop & Café POS"`) |
| `.env.example` | 9 lines | Placeholder env vars (`GEMINI_API_KEY`, `APP_URL`) |
| `.gitignore` | 8 lines | Ignores `node_modules/`, `build/`, `dist/`, `coverage/`, `*.log`, `.env*` |
| `README.md` | 20 lines | Generic AI Studio local run instructions |
| `src/main.tsx` | 5 lines | React 19 `createRoot` entry point |
| `src/index.css` | 324 lines | Tailwind v4 `@theme`, `.pos-tile`/`.pos-panel`, animations, `@media print` rules |
| `src/App.tsx` | 2,571 lines | Monolithic root state store, LocalStorage persistence, layout, and modal host |
| `src/types/pos.ts` | 240 lines | Domain TypeScript types & interfaces |
| `src/data/menuData.ts` | 1,104 lines | Constants, 6 categories, 60 menu items, 26 add-ins, currency/tax/order helpers, seed data |
| `src/utils/imageUpload.ts` | 63 lines | Client-side Canvas image resize/WebP-PNG base64 compressor |
| `src/utils/posSound.ts` | 79 lines | Web Audio API thermal feed + register chime synthesizer |
| `src/components/AnimatedBrandTitle.tsx` | 104 lines | 7 brand title animation modes (`shimmer`, `wave`, `float`, `typewriter`, `pulse`, `marquee`, `none`) |
| `src/components/BrandSettingsModal.tsx` | 692 lines | Store logo upload, SVG emblem customizer, themes, header layout, welcome banner |
| `src/components/CurrencySettingsModal.tsx` | 762 lines | Currency CRUD, active/inactive toggle, 1-click POS currency switch |
| `src/components/EmployeeShiftControl.tsx` | 395 lines | Role selector (`staff`/`manager`/`admin`), User ID input, shift timer, recent shifts popover |
| `src/components/EodCheckoutModal.tsx` | 1,589 lines | US bill/coin denomination counter, variance calculation, EOD slip, EOD history log |
| `src/components/MenuManagerModal.tsx` | 1,227 lines | Category & menu item CRUD, image upload, artwork style/color presets, catalog reset |
| `src/components/OpeningFloatModal.tsx` | 239 lines | Mandatory opening till float prompt for `staff` role check-in |
| `src/components/OrderSummaryPanel.tsx` | 840 lines | Order search, register #, customer quick-select/history, tax/discount inputs, tender, keypad |
| `src/components/PosIcons.tsx` | 616 lines | Custom SVG emblem (`FreddersEmblem`), category icons, product art, add-in icons |
| `src/components/PrintReceiptModal.tsx` | 192 lines | Receipt print preview modal with 7-mode tender switcher and Next Order shortcut |
| `src/components/SalesSummaryModal.tsx` | 1,368 lines | Manager/Admin gated sales analytics (`Today`, `Weekly`, `Monthly`, `Custom`), user-wise breakdown |
| `src/components/ThermalReceipt.tsx` | 379 lines | 80mm-style thermal paper receipt preview/printable component + deterministic SVG barcode |
| `public/assets/aistudio/image_0a2ff01e.png` | 20,945 bytes | Unreferenced AI Studio image asset |
| `public/assets/aistudio/image_592fbb0b.png` | 389,372 bytes | Unreferenced AI Studio image asset |
| `public/assets/aistudio/image_8ba8de91.png` | 8,888 bytes | Unreferenced AI Studio image asset |
| `.aistudio/artifacts/.../media_1795151162702_9f680bfe.png` | 8,888 bytes | AI Studio workspace artifact cache |

---

## 3. Application Entry Point, Routing, and Layout Architecture

- **Entry Point:** `index.html` mounts `<div id="root"></div>` and loads `/src/main.tsx`, which renders `<App />` without `<React.StrictMode>`.
- **Routing:** **None.** Neither `react-router-dom` nor hash/history routing exists. Navigation relies on:
  - Responsive viewport state `mobileTab`: `'menu' | 'customize' | 'receipt' | 'checkout'` (4-tab bar on `< md`, 2-view toggle on `md..lg`, and simultaneous 5-column layout on `xl`).
  - Seven boolean/value modal states inside `App.tsx`: `showPrintModal`, `showSalesSummary`, `showMenuManager`, `showEodModal`, `showBrandModal`, `showCurrencyModal`, and `pendingStaffCheckIn`.
- **Responsive Design:** Tailwind CSS v4 breakpoints (`sm`, `md`, `lg`, `xl`) with custom `.pos-tile`, `.pos-tile-active`, `.pos-panel`, and `.receipt-paper` CSS classes in `src/index.css`.

---

## 4. Phase 0 Backup Verification

To ensure zero risk before any modernization work, two separate, clean Git backup repositories were created from the untouched original project files:

| Backup Type | Location | Git Branch & Commit | Contents | Secrets / Env Check |
| :--- | :--- | :--- | :--- | :--- |
| **Source-Code Backup** | `C:\THANGAM POS V2\backups\source-backup` | `main` @ `72438c0` | 24 files (`src/**`, `public/**`, `index.html`, `.gitignore`) | Verified clean — no `.env`, API keys, or `node_modules` |
| **Configuration Backup** | `C:\THANGAM POS V2\backups\config-backup` | `main` @ `8c41735` | 8 files (`.env.example`, `.gitignore`, `README.md`, `index.html`, `metadata.json`, `package.json`, `tsconfig.json`, `vite.config.ts`) | Verified clean — `.env.example` holds only placeholder strings |

*Note:* The initial sandboxed attempt to create `backups/` returned `UnauthorizedAccessException` (`Access to the path 'backups' is denied`) because `C:\THANGAM POS V2` is outside the default IDE workspace directory. Re-running with elevated filesystem access completed cleanly and `git status` on both repositories confirms `nothing to commit, working tree clean`.

---

## 5. Build, Lint, Dev Server & Browser Verification Results

Per Phase 0 rules, `package.json` and source files were **not modified**.

| Check | Command | Exit Code | Recorded Warnings & Errors |
| :--- | :--- | :--- | :--- |
| **Clean Install** | `npm install` | `1` (Failed) | **`ERESOLVE` peer conflict:** root `devDependencies.esbuild@^0.25.0` (`0.25.12`) conflicts with `vite@8.4.4` (`peerOptional esbuild@"^0.27.0 \|\| ^0.28.0"`). |
| **Workaround Install** | `npm install --legacy-peer-deps --no-package-lock` | `0` | Added 182 packages (189 audited, 0 vulnerabilities). Warnings: `npm warn deprecated node-domexception@1.0.0`; `install-scripts` warnings for `@google/genai@2.32.0`, `esbuild@0.25.12`, `protobufjs@7.6.6`, `esbuild@0.28.2`. |
| **TypeScript Lint** | `npm run lint` (`tsc --noEmit`) | `0` | Zero TypeScript errors or warnings (`typescript@7.1.2`, `strict` mode disabled in `tsconfig.json`). |
| **Production Build** | `npm run build` (`vite build`) | `0` | Built in `620ms` (`1675 modules` -> `dist/index.html` `1.94 kB`, CSS `61.95 kB`, JS `482.27 kB`). **Warning:** `__dirname` at `vite.config.ts:22:40` is unsupported by Vite's planned `configLoader: 'native'` (suggests `import.meta.dirname`). |
| **Dev Server** | `npm run dev` | Running | `VITE v8.4.4 ready in 185 ms` on `http://localhost:3000/`. Emits the same `vite.config.ts:22:40` `__dirname` warning. |
| **Live Browser Test** | `http://localhost:3000/` | Passed | HTTP `200 OK`, zero console errors, zero uncaught page errors, zero failed network requests across all 7 POS workflow tests. |

---

## 6. Architectural Classification Summary

| Category | Modules / Components | Assessment |
| :--- | :--- | :--- |
| **Reusable As-Is / Minor Polish** | `src/index.css`, `PosIcons.tsx` (rename `FreddersEmblem`), `AnimatedBrandTitle.tsx`, `OpeningFloatModal.tsx`, `ThermalReceipt.tsx` (replace barcode logic), `posSound.ts`, `imageUpload.ts` | Strong visual polish, responsive design, reduced-motion support, and clean component interfaces. |
| **Requires Modernization** | `App.tsx`, `vite.config.ts`, `package.json`, `tsconfig.json`, `metadata.json`, `EodCheckoutModal.tsx`, `MenuManagerModal.tsx` | Split 2,571-line `App.tsx` into domain contexts/stores/hooks; remove unused deps; fix `esbuild`/`vite` peer conflict; enable TS `strict`; update `vite.config.ts` to `import.meta.dirname`; localize denominations & currency labels. |
| **Requires Backend Integration** | Orders (`orders`), Shifts (`activeShift`, `shiftLog`), EOD Reports (`eodReports`), Menu/Categories/Add-ins, Customers, Tax/Currency/Brand Settings, Authentication | Must move from `localStorage` to transactional server API + relational DB with server-side RBAC, audit logging, and receipt numbering. |
| **Requires Redesign** | Authentication & RBAC (`EmployeeShiftControl`, `SalesSummaryModal` gate), Currency switching (needs FX rates or per-currency price books), Barcode generation (`buildBarcodeBars`), Thermal printing (`window.print()` -> ESC/POS bridge) | Current designs lack security, financial precision, and true hardware/multi-currency support. |
| **Requires Migration** | All 13 `localStorage` keys (unify `fredders_*` & `thangam_*` namespaces, migrate seed data, export/import utility for live terminals) | Need one-time client-to-backend migration tool and schema versioning. |
| **Incomplete / Unsafe** | Tax-before-discount calculation, un-scoped EOD order aggregation, unpaid order auto-completion, `Kiosk` missing from `OrderSummaryPanel`, uneditable `ADD_INS`, zero-auth role selector, silent `localStorage` write failures | High operational and financial risk if deployed to real store counters without remediation. |
