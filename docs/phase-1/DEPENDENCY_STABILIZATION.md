# Phase 1 — Stage 2: Dependency and Build Stabilization

**Date:** 2026-12-18  
**Branch:** `phase-1/stabilization`  
**Baseline Commit:** `6960cca`  
**Node.js:** `v24.22.1` | **npm:** `11.19.1`  

---

## 1. Root-Cause Resolution (`ERESOLVE` Peer Conflict)

In Phase 0, running `npm install` failed with `ERESOLVE` because `package.json` pinned `"esbuild": "^0.25.0"` in `devDependencies`, while `"vite": "^8.3.0"` (`vite@8.4.4`) declared `peerOptional esbuild@"^0.27.0 || ^0.28.0"`.

Verification of `npm view vite@8.4.4 peerDependencies peerDependenciesMeta` and `npm ls vite @vitejs/plugin-react @tailwindcss/vite esbuild --all` confirmed:
1. Vite 8 (`8.4.4`) uses Rolldown/Oxc internally and declares `esbuild` strictly as an optional peer (`^0.27.0 || ^0.28.0`).
2. Zero files in `src/` or `vite.config.ts` import `esbuild`.
3. `@tailwindcss/vite@4.3.5` (`peer vite: ^5.2.0 || ^6 || ^7 || ^8`), `@vitejs/plugin-react@6.3.1` (`peer vite: ^8.0.0`), and `vitest@4.1.12` (`peer vite: ^6.0.0 || ^7.0.0 || ^8.0.0-0`) all resolve cleanly to a **single deduped `vite@8.4.4`** with **zero `esbuild` conflict** and **no `--legacy-peer-deps` required**.

---

## 2. Package Changes (`package.json` & `package-lock.json`)

### 2.1 Removed Genuinely Unused Packages (Verified 0 Imports Across `src/` & Configs)

| Package | Former Section | Reason Removed |
| :--- | :--- | :--- |
| `@google/genai` (`^2.4.0`) | `dependencies` | Residual AI Studio dependency; 0 imports in `src/`; triggered deprecated `node-domexception@1.0.0` |
| `express` (`^4.21.2`) | `dependencies` | 0 imports; no backend server exists in Phase 1 (NestJS deferred to Phase 2) |
| `@types/express` (`^4.17.21`) | `devDependencies` | Unused without `express` |
| `dotenv` (`^17.2.3`) | `dependencies` | 0 imports in `src/` or Vite config |
| `motion` (`^12.23.24`) | `dependencies` | 0 imports; all UI animations use CSS `@keyframes` in `src/index.css` |
| `tsx` (`^4.21.0`) | `devDependencies` | Unused script runner; pulled a duplicate `esbuild@0.28.2` |
| `autoprefixer` (`^10.4.21`) | `devDependencies` | Redundant with `@tailwindcss/vite` v4 (Lightning CSS) and no `postcss.config` |
| `esbuild` (`^0.25.0`) | `devDependencies` | Unused directly; caused `ERESOLVE` conflict with `vite@8.4.4` |

### 2.2 Reclassified Build Tools (`dependencies` -> `devDependencies`)
- `vite` (`^8.3.0` -> `8.4.4`)
- `@vitejs/plugin-react` (`^6.1.1` -> `6.3.1`)
- `@tailwindcss/vite` (`^4.3.3` -> `4.3.5`)

### 2.3 Added Test Runner (`devDependencies`)
- `vitest` (`^4.1.0` -> `4.1.12`), verified compatible with `vite@8.4.4` and `@types/node@22.20.8`.

### 2.4 Retained Core Packages
- `dependencies`: `react@19.3.1`, `react-dom@19.3.1`, `lucide-react@0.546.0`
- `devDependencies`: `@types/node@22.20.8`, `@types/react@19.3.4`, `@types/react-dom@19.3.0`, `tailwindcss@4.3.5`, `typescript@7.1.2`

---

## 3. Build, Config & Script Fixes

1. **`vite.config.ts` (`__dirname` -> `import.meta.dirname`):** Replaced `__dirname` at lines 22 and 33 with `import.meta.dirname` (natively supported on Node `v24.22.1`), eliminating the Vite native `configLoader` warning.
2. **Windows-Compatible `clean` Script:** Replaced `"rm -rf dist server.js"` with cross-platform Node `fs.rmSync`:
   ```json
   "clean": "node -e \"const fs = require('fs'); for (const p of ['dist', 'coverage']) fs.rmSync(p, { recursive: true, force: true });\""
   ```
3. **Type-Checked Production Build & Test Scripts:** Updated `"build"` to `"tsc --noEmit && vite build"`, kept `"lint": "tsc --noEmit"`, and added `"test": "vitest run"` / `"test:watch": "vitest"`.
4. **Package Metadata:** Updated `"name"` to `"thangam-pos-v2"` and `"version"` to `"2.0.0"`.
5. **`.gitignore`:** Added `backups/`, `.aistudio/`, and `*.tsbuildinfo`.

---

## 4. Verification Results

| Check | Outcome | Observed Output |
| :--- | :--- | :--- |
| Clean `npm install` (no flags) | **Passed (0)** | `added 74 packages, and audited 81 packages in 12s`, `0 vulnerabilities`, `0 warnings` |
| Clean `npm ci` (after deleting `node_modules`) | **Passed (0)** | `added 74 packages, and audited 81 packages in 8s`, `0 vulnerabilities` |
| Vite Plugin & `esbuild` Tree Check | **Passed (0)** | Single deduped `vite@8.4.4` across `@tailwindcss/vite@4.3.5`, `@vitejs/plugin-react@6.3.1`, `vitest@4.1.12`; no conflicting `esbuild` |
| `npm run clean` (Windows) | **Passed (0)** | Cleanly removed `dist` / `coverage` with zero errors |
| `npm run lint` (`tsc --noEmit`) | **Passed (0)** | Zero TypeScript errors |
| `npm run build` (`tsc --noEmit && vite build`) | **Passed (0)** | `1675 modules transformed`, `built in 777ms`, **zero Vite `__dirname` warnings** (`dist/index.html` `1.94 kB`, CSS `62.48 kB`, JS `482.27 kB`) |
| `npm run dev` startup check | **Passed (0)** | `VITE v8.4.4 ready in 194 ms`, HTTP `200` on `http://localhost:3000/`, **zero warnings** |

---

## 5. Confirmed Business Configuration Recorded for Stage 3+
- **Currency:** `INR (₹)`
- **Tax Policy:** Preserve existing tax policy and configuration; do not invent a tax percentage.
- **Business Scope:** Multi-branch.
- **Financial Calculations:** Untouched in Stage 2 (deferred to Stage 3 upon approval).
