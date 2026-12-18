# THANGAM POS V2 — Dependency Audit

**Audit Date:** 2026-12-18  
**Manifest:** `C:\THANGAM POS V2\package.json`  
**Lockfile Present:** None (`package-lock.json` is missing from source repo)  

---

## 1. Critical Dependency Findings

### 1.1 Clean `npm install` Failure (`ERESOLVE`)
Running `npm install` on the untouched `package.json` fails immediately with exit code `1`:

```text
npm error code ERESOLVE
npm error ERESOLVE could not resolve
npm error Found: esbuild@0.25.12 (dev esbuild@"^0.25.0" from root)
npm error Could not resolve dependency:
npm error peerOptional esbuild@"^0.27.0 || ^0.28.0" from vite@8.4.4
npm error Conflicting peer dependency: esbuild@0.28.2
```

**Root Cause:** `package.json` explicitly pins `"esbuild": "^0.25.0"` in `devDependencies` while `"vite": "^8.3.0"` resolves to `vite@8.4.4`, which requires `peerOptional esbuild@"^0.27.0 || ^0.28.0"`. Only `npm install --legacy-peer-deps` succeeds without editing `package.json`.

### 1.2 Build Warning (`vite.config.ts`)
Both `npm run dev` and `npm run build` emit:
```text
(!) Your Vite config uses features that are unsupported by configLoader: 'native', which is planned to become the default in a future major version of Vite:
  - __dirname (vite.config.ts:22:40). Use `import.meta.dirname` instead
Set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to suppress this warning.
```

### 1.3 Install & Audit Telemetry (`--legacy-peer-deps --no-package-lock`)
- **Packages installed:** 182 added, 189 audited in 13s.
- **Known npm audit vulnerabilities:** `0 vulnerabilities` reported.
- **Deprecation warning:** `npm warn deprecated node-domexception@1.0.0: Use your platform's native DOMException instead`.
- **Lifecycle scripts warning:** 4 packages define install scripts (`@google/genai@2.32.0`, `esbuild@0.25.12`, `protobufjs@7.6.6`, `esbuild@0.28.2`).

---

## 2. Complete Package-by-Package Audit

### 2.1 `dependencies` (10 Declared)

| Package | Declared Range | Resolved (`npm ls`) | Used in `src/`? | Audit Assessment & Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| `react` | `^19.0.1` | `19.3.1` | Yes (all `.tsx`) | **Keep.** Core runtime. |
| `react-dom` | `^19.0.1` | `19.3.1` | Yes (`main.tsx`) | **Keep.** Core runtime. |
| `lucide-react` | `^0.546.0` | `0.546.0` | Yes (all components) | **Keep.** Icon library; tree-shaken in Vite build. |
| `vite` | `^8.3.0` | `8.4.4` | Build tool only | **Move to `devDependencies`.** Should not be a production runtime dependency. |
| `@tailwindcss/vite` | `^4.3.3` | `4.3.5` | `vite.config.ts` only | **Move to `devDependencies`.** Build-time CSS plugin. |
| `@vitejs/plugin-react` | `^6.1.1` | `6.3.1` | `vite.config.ts` only | **Move to `devDependencies`.** Build-time React plugin. |
| `@google/genai` | `^2.4.0` | `2.32.0` | **No (0 imports)** | **Remove.** Unused AI Studio template dependency (also triggers `node-domexception` deprecation and `protobufjs` postinstall). |
| `express` | `^4.21.2` | `4.22.3` | **No (0 imports)** | **Remove** (unless Phase 2+ chooses Express for backend). Currently no `server.ts`/`server.js` exists. |
| `dotenv` | `^17.2.3` | `17.4.2` | **No (0 imports)** | **Remove** from frontend package. |
| `motion` | `^12.23.24` | `12.43.0` | **No (0 imports)** | **Remove** (all animations currently use pure CSS `@keyframes` in `src/index.css`) or adopt intentionally if needed later. |

### 2.2 `devDependencies` (9 Declared)

| Package | Declared Range | Resolved (`npm ls`) | Used? | Audit Assessment & Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| `@types/react` | `^19.3.0` | `19.3.4` | Yes (`tsc`) | **Keep.** |
| `@types/react-dom` | `^19.3.0` | `19.3.0` | Yes (`tsc`) | **Keep.** |
| `@types/node` | `^22.14.0` | `22.20.8` | Yes (`vite.config.ts`) | **Keep.** |
| `tailwindcss` | `^4.3.3` | `4.3.5` | Yes (`src/index.css`) | **Keep.** |
| `typescript` | `^7.0.2` | `7.1.2` | Yes (`npm run lint`) | **Review.** `typescript@7.1.2` is the Go-based native preview (`tsgo` / TS 7); verify IDE & CI compatibility or pin stable TS 5.x/7.x intentionally with `"strict": true`. |
| `esbuild` | `^0.25.0` | `0.25.12` | Transitive (`vite`) | **Remove or upgrade to `^0.28.0`.** Direct cause of `npm install` `ERESOLVE` failure with `vite@8.4.4`. |
| `autoprefixer` | `^10.4.21` | `10.7.1` | **No** | **Remove.** Tailwind v4 via `@tailwindcss/vite` handles prefixing natively via Lightning CSS; there is no `postcss.config.*`. |
| `tsx` | `^4.21.0` | `4.23.16` | **No** | **Remove.** Unused TypeScript runner left from AI Studio template (also pulls a second copy of `esbuild@0.28.2`). |
| `@types/express` | `^4.17.21` | `4.17.25` | **No** | **Remove.** Unused without Express server code. |

---

## 3. Scripts & Configuration Hygiene

| Item | Current Value | Issue |
| :--- | :--- | :--- |
| `package.json` `"name"` | `"react-example"` | Generic placeholder; rename to `"thangam-pos-v2"` during modernization. |
| `package.json` `"version"` | `"0.0.0"` | Unversioned; adopt semantic versioning (`2.0.0`). |
| `scripts.clean` | `"rm -rf dist server.js"` | Fails on Windows PowerShell/CMD (`rm` is not native CMD), and `server.js` does not exist. |
| `scripts.lint` | `"tsc --noEmit"` | Type-check only; **no ESLint / Prettier / test runner (`vitest`)** configured. |
| `scripts.build` | `"vite build"` | Does **not** run `tsc --noEmit` prior to bundling (`vite build` skips type checking). |
| `tsconfig.json` | `"strict"` omitted | `strict`, `noUnusedLocals`, `noUnusedParameters` are all disabled; `"paths": { "@/*": ["./*"] }` maps to project root rather than `./src/*`. |
| `vite.config.ts` | `copy-unbundled-src-assets` | References `__dirname` (deprecated for native config loader) and attempts to copy non-existent `src/assets`. |
| `index.html` | Google Fonts `<link>` | External runtime dependency on `fonts.googleapis.com`; breaks offline café font rendering (`Outfit`, `Playfair Display`, `IBM Plex Mono`). |
| Lockfile | Missing | No `package-lock.json` committed; builds are non-deterministic across machines. |
