# Menswear Wardrobe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a personal, mobile-first, local-first menswear digital wardrobe and creative outfit studio on macOS (`0.0.0.0:3000`, manual start) powered at zero extra API cost by the user's Antigravity Pro quota via both official `agy -p` headless CLI (web one-tap) and a globally symlinked Antigravity App stylist skill sharing the same local SQLite database.

**Architecture:** A Next.js (App Router + TypeScript + Tailwind CSS) monolith running locally on Apple Silicon macOS using Node v26's built-in `node:sqlite` behind `StorageRepository` and `MediaStore` abstractions. Garment photos are normalized and cut out locally in ~0.3s via a compiled Swift helper calling Apple Vision (`VNGenerateForegroundInstanceMaskRequest`). All AI work flows through a shared menswear styling spec (`prompts/stylist-system.md`), strict JSON Schemas, and a programmatic zero-hallucination `garment_id` validator shared identically by the web `AgyCliProvider` and the Antigravity App helper `scripts/wardrobe-cli.mjs`.

**Tech Stack:** Node.js `v26.12.1` (`node:sqlite`), npm `11.20.0`, Next.js (App Router, React 19, TypeScript), Tailwind CSS, Zod, Vitest, Apple Swift `6.4.4` (`Vision` + `CoreImage`), `qrcode`, `lucide-react`, Open-Meteo (free no-key weather), Antigravity CLI (`agy`).

**Spec:** [2026-12-25-menswear-wardrobe-design.md](../specs/2026-12-25-menswear-wardrobe-design.md)

---

## User Review Required

> [!IMPORTANT]
> 本计划包含两项涉及项目目录之外的操作，均已按你在评审阶段的选择纳入：
> 1. **Milestone 0（Task 0）人机协同节点**：需要在你的 Mac 上安装官方 `agy` CLI，并由你**交互式完成一次 `agy login` 浏览器登录**，以便现场实测真实看图与 JSON Schema 输出，确保交付当天手机网页的一键 AI 按钮即可直接用上你的 Pro 额度。
> 2. **Task 8 全局技能软链**：会在 `~/.gemini/config/skills/wardrobe-stylist` 创建一个指向项目内 `.gemini/skills/wardrobe-stylist` 的软链接，这样你在 Antigravity App 任意对话中不用切换工作区也能直接聊穿搭。
> 3. **项目目录**：工程将建在 `<PROJECT_DIR>`（建议执行时将该目录设为活跃工作区）；服务严格**手动启动**，不写入 `~/Library/LaunchAgents/`。

---

## Global Constraints

- Host environment: Apple Silicon Mac (`arm64`, macOS 27.2.1), Node.js `v26.12.1` (`node:sqlite`), npm `11.20.0`, `/usr/bin/swiftc` (Swift `6.4.4`).
- Project root: `<PROJECT_DIR>` (configurable via `WARDROBE_HOME` env var for tests and CLI).
- Server binds manually to `0.0.0.0:3000` (`npm run dev` / `npm start`); zero `launchd` / LaunchAgent installation.
- Phone LAN access must work over plain HTTP (`http://<Mac>.local:3000` and `http://<LAN-IP>:3000`): photo capture MUST use `<input type="file" accept="image/*">`, never HTTPS-only `getUserMedia` or `SharedArrayBuffer`.
- Visual outfit output is strictly Option A (real-photo editorial flat-lay Lookbook card on `#F7F5F0` paper + structured stylist commentary); no AI try-on image generation in v1.
- External third-party API providers are interface-only (`AIProvider`) in v1; no external API key UI or HTTP vision client in Settings.
- Regular outfits MUST contain 100% existing `status = 'active'` garments enforced programmatically by ID validation; wardrobe gap suggestions only run on explicit user click (`POST /api/outfits/[id]/gap`).
- Official documented `agy` CLI (`agy login`, `agy -p --output-format json --json-schema`) and Antigravity App tools only; never inspect or spoof internal credentials.
- Home LAN defaults to passwordless entry with optional `WARDROBE_PASSCODE` env guard.

---

## Review Focus

1. **iPhone HEIC / EXIF-rotated / oversized uploads & ambiguous cutout fallback**: Real phone camera uploads may be HEIC, 90°-rotated JPEG, >8 MB, or shot on busy backgrounds where Apple Vision yields no mask -> Pipeline must normalize orientation/format to <=1600px JPEG and fall back cleanly to `use_cutout = false` without failing intake. *(Pinned in Task 3)*
2. **Hallucinated, duplicate, or non-active `garment_id` in outfit outputs**: Either `agy -p` or `app_chat` may return a non-existent ID, duplicate ID, or an `in_laundry`/`archived`/`pending` garment -> Validator rejects it; `AgyCliProvider` retries once with explicit violation feedback and fails cleanly if still invalid; `wardrobe-cli.mjs` exits non-zero without mutating SQLite. *(Pinned in Tasks 2, 4, 8)*
3. **Concurrent, stalled, missing, or unauthenticated `agy -p` executions**: Rapid double-taps on phone must not spawn parallel `agy` processes; hung processes must be killed at timeout; missing CLI / expired login / malformed stdout must map to typed errors (`AGY_NOT_INSTALLED`, `AGY_NOT_AUTHENTICATED`, `AGY_TIMEOUT`, `AGY_INVALID_OUTPUT`). *(Pinned in Task 4)*
4. **Empty or incomplete wardrobe during outfit generation**: New users with <2 active garments (or all bottoms in laundry) tapping "今日穿搭" must receive a clear actionable 422 message rather than burning Pro quota on an impossible prompt or crashing Lookbook layout. *(Pinned in Tasks 2, 5)*
5. **Global Skill invoked from unrelated `cwd` & concurrent SQLite access**: Antigravity App running `wardrobe-cli.mjs` from `/` or `/tmp` while Next.js serves requests must resolve the exact `menswear-wardrobe/data` path and avoid `SQLITE_BUSY` via `WAL` + `busy_timeout = 5000`. *(Pinned in Tasks 1, 8)*

---

## File Structure Map

```text
<PROJECT_DIR>/
├── docs/superpowers/
│   ├── specs/2026-12-25-menswear-wardrobe-design.md
│   └── plans/2026-12-25-menswear-wardrobe-plan.md
├── native/
│   └── cutout.swift                        # Apple Vision cutout + EXIF/HEIC JPEG normalizer
├── bin/
│   └── cutout                              # Compiled native macOS binary (gitignored, built by script)
├── prompts/
│   └── stylist-system.md                   # Shared 《柴犬绅士》 menswear styling canon
├── schemas/
│   ├── garment-analysis.schema.json
│   ├── outfit-recommendation.schema.json
│   ├── body-assessment.schema.json
│   └── gap-analysis.schema.json
├── scripts/
│   ├── build-cutout.mjs                    # Compiles native/cutout.swift -> bin/cutout
│   ├── verify-agy.mjs                      # Live agy CLI smoke test (`npm run verify:agy`)
│   └── wardrobe-cli.mjs                    # Unified CLI for Antigravity App Skill
├── .gemini/skills/wardrobe-stylist/
│   └── SKILL.md                            # Symlinked to ~/.gemini/config/skills/wardrobe-stylist
├── data/                                   # Gitignored runtime DB & images
│   ├── wardrobe.db
│   └── images/{originals,cutouts,profile}/
├── src/
│   ├── lib/
│   │   ├── domain/
│   │   │   ├── types.ts                    # Canonical TS interfaces, enums, Zod schemas
│   │   │   ├── validator.ts                # Zero-hallucination & readiness validators
│   │   │   └── idle-ranker.ts              # Unworn / neglected item ranking & season helper
│   │   ├── storage/
│   │   │   ├── db.ts                       # node:sqlite WAL setup & idempotent migrations
│   │   │   ├── repository.ts               # StorageRepository interface + SqliteStorageRepository
│   │   │   ├── media-store.ts              # MediaStore interface + LocalMediaStore
│   │   │   └── index.ts                    # Factory resolving WARDROBE_HOME
│   │   ├── media/
│   │   │   └── cutout-service.ts           # Invokes bin/cutout with timeout & fallback
│   │   ├── ai/
│   │   │   ├── provider.ts                 # AIProvider interface + AIProviderError
│   │   │   ├── prompt-builder.ts           # Builds compact closet + wear_logs + profile prompts
│   │   │   ├── agy-cli-provider.ts         # Serial queue + agy -p runner + hallucination retry
│   │   │   └── index.ts                    # Provider singleton
│   │   ├── weather/
│   │   │   └── open-meteo.ts               # Free today/tomorrow forecast + offline fallback
│   │   ├── network/
│   │   │   └── lan-info.ts                 # .local + IPv4 + QR data URL generator
│   │   └── auth/
│   │       └── optional-passcode.ts        # Optional WARDROBE_PASSCODE guard
│   ├── components/
│   │   ├── nav/BottomTabs.tsx
│   │   ├── wardrobe/{GarmentCard.tsx,GarmentEditor.tsx}
│   │   ├── add/QuickIntakeFlow.tsx
│   │   ├── outfits/{lookbookLayout.ts,LookbookCanvas.tsx,exportLookbookPng.ts,OutfitCard.tsx,WearLogModal.tsx}
│   │   └── profile/{ProfileForm.tsx,SystemStatusPanel.tsx}
│   └── app/
│       ├── layout.tsx, globals.css
│       ├── page.tsx                        # Tab 1: Outfit Studio (盘活闲置 & 今日/明日穿搭)
│       ├── wardrobe/page.tsx               # Tab 2: Wardrobe grid
│       ├── wardrobe/[id]/page.tsx          # Garment detail & "围绕这件搭一套"
│       ├── add/page.tsx                    # Tab 3: 15s Quick Intake
│       ├── profile/page.tsx                # Tab 4: Body profile, insights, QR & engine status
│       └── api/
│           ├── images/[...path]/route.ts
│           ├── garments/route.ts
│           ├── garments/[id]/route.ts
│           ├── garments/[id]/analyze/route.ts
│           ├── garments/analyze-pending/route.ts
│           ├── profile/route.ts
│           ├── outfits/route.ts
│           ├── outfits/generate/route.ts
│           ├── outfits/[id]/route.ts
│           ├── outfits/[id]/gap/route.ts
│           ├── wear-logs/route.ts
│           ├── weather/route.ts
│           └── system/status/route.ts
└── tests/
    ├── storage.test.ts
    ├── domain-rules.test.ts
    ├── cutout-service.test.ts
    ├── agy-provider.test.ts
    ├── api-routes.test.ts
    ├── lookbook-layout.test.ts
    └── wardrobe-cli.test.ts
```

---

## Tasks

### Task 0 (Milestone 0): Workspace Scaffold & Live `agy` CLI Verification

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`
- Create: `docs/superpowers/specs/2026-12-25-menswear-wardrobe-design.md`, `docs/superpowers/plans/2026-12-25-menswear-wardrobe-plan.md`
- Create: `src/lib/ai/agy-probe-config.ts` (verified CLI flags & envelope parser assumptions recorded from live Milestone 0 probe)

**Interfaces:**
- Produces: `AGY_CLI_CONFIG` (`{ binary: string; readOnlyArgs: string[]; jsonOutputArgs: string[]; defaultTimeoutMs: number; }`) in `src/lib/ai/agy-probe-config.ts`; initialized git repo with `npm test`, `npm run typecheck`, `npm run build` scripts.

- [ ] **Step 1: Initialize project directory, git repo, and copy spec & plan**
  - Create `<PROJECT_DIR>`, run `git init`, create `.gitignore` ignoring `node_modules/`, `.next/`, `data/`, `bin/cutout`, `.env*`.
  - Copy the approved design doc and this plan into `docs/superpowers/specs/` and `docs/superpowers/plans/`.

- [ ] **Step 2: Scaffold Next.js App Router + TypeScript + Tailwind CSS + Vitest**
  - Install runtime deps (`next`, `react`, `react-dom`, `zod`, `lucide-react`, `qrcode`) and dev deps (`typescript`, `@types/node`, `@types/react`, `@types/qrcode`, `tailwindcss`, `@tailwindcss/postcss`, `vitest`, `@vitejs/plugin-react`).
  - Configure `package.json` scripts: `dev` (`next dev -H 0.0.0.0 -p 3000`), `build`, `start` (`next start -H 0.0.0.0 -p 3000`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `build:cutout` (`node scripts/build-cutout.mjs`), `verify:agy` (`node scripts/verify-agy.mjs`).
  - Configure `next.config.ts` with `images: { unoptimized: true }`.

- [ ] **Step 3: Install official `agy` CLI and complete human-in-the-loop OAuth login**
  - Run `curl -fsSL https://antigravity.google/cli/install.sh | bash` (or check PATH updates in `~/.zshrc` / `~/.local/bin`).
  - Ask the user to run `agy login` once in their terminal/browser to authenticate their Google AI Pro account.
  - Verify auth with: `agy login --status`
  - Expected: exit code `0`.

- [ ] **Step 4: Run live `agy -p` probe (read-only image inspection + `--json-schema`)**
  - Create a tiny temporary solid-color PNG inside the project workspace, then invoke:
    `agy -p "Read <temp_png_path> and describe its dominant color as JSON." --mode plan --output-format json --json-schema '{"type":"object","properties":{"color":{"type":"string"}},"required":["color"]}'`
  - Verify: (a) exits `0` without hanging on interactive permission prompts, (b) stdout parses as JSON with `status: "SUCCESS"` and `structured_output.color`, (c) does not write files. If `--mode plan` or another documented flag differs in practice (e.g. `--settings` read-only override), adjust and record the exact verified flags in `src/lib/ai/agy-probe-config.ts`. Remove the temp PNG.

- [ ] **Step 5: Verify scaffold builds and commit**
  - Run: `npm run typecheck && npm test`
  - Expected: TypeScript passes; Vitest runs cleanly (`--passWithNoTests` or baseline check).
  - Commit: `git add . && git commit -m "chore: scaffold menswear wardrobe project and record verified agy CLI flags"`

---

### Task 1: Domain Types, SQLite Schema & Storage Abstraction

**Files:**
- Create: `src/lib/domain/types.ts`
- Create: `src/lib/storage/db.ts`
- Create: `src/lib/storage/repository.ts`
- Create: `src/lib/storage/media-store.ts`
- Create: `src/lib/storage/index.ts`
- Test: `tests/storage.test.ts`

**Interfaces:**
- Consumes: Node built-in `node:sqlite` (`DatabaseSync`), `zod`.
- Produces:
  - Types & Zod schemas in `src/lib/domain/types.ts`: `Garment`, `CreateGarmentInput`, `UpdateGarmentInput`, `GarmentFilter`, `UserProfile`, `UpdateProfileInput`, `Outfit`, `CreateOutfitInput`, `WearLog`, `CreateWearLogInput`, `StylistRationale`, `GapSuggestion`, `GarmentAnalysisResult`, `BodyAssessmentResult`.
  - `openDatabase(dbPath: string): DatabaseSync` in `src/lib/storage/db.ts`.
  - `StorageRepository` interface & `SqliteStorageRepository` class in `src/lib/storage/repository.ts`:
    - `listGarments(filter?: GarmentFilter): Garment[]`
    - `getGarment(id: string): Garment | null`
    - `createGarment(input: CreateGarmentInput): Garment`
    - `updateGarment(id: string, patch: UpdateGarmentInput): Garment | null`
    - `deleteGarment(id: string): boolean`
    - `getProfile(): UserProfile`
    - `updateProfile(patch: UpdateProfileInput): UserProfile`
    - `listOutfits(limit?: number): Outfit[]`
    - `getOutfit(id: string): Outfit | null`
    - `createOutfit(input: CreateOutfitInput): Outfit`
    - `updateOutfit(id: string, patch: { is_favorite?: boolean; gap_suggestion?: GapSuggestion | null }): Outfit | null`
    - `deleteOutfit(id: string): boolean`
    - `listWearLogs(limit?: number): WearLog[]`
    - `createWearLog(input: CreateWearLogInput): WearLog`
  - `MediaStore` interface & `LocalMediaStore` in `src/lib/storage/media-store.ts`:
    - `saveBuffer(bucket: "originals" | "cutouts" | "profile", filename: string, buf: Buffer): Promise<string>` (returns relative path like `originals/abc.jpg`)
    - `resolveAbsolutePath(relativePath: string): string` (throws on path traversal `..`)
    - `deleteFile(relativePath: string): Promise<void>`
  - `resolveWardrobeHome(): string`, `getStorage(): { repo: StorageRepository; media: MediaStore; dbPath: string }` in `src/lib/storage/index.ts`.

- [ ] **Step 1: Write failing tests in `tests/storage.test.ts`**

```ts
// Key test cases & assertions:
// 1. "initializes schema idempotently and seeds default 柴犬绅士 profile"
//    - openDatabase twice on same path succeeds; getProfile().style_preferences contains "柴犬绅士"
// 2. "supports full garment CRUD, filtering by category/status/season, and sorting by least_worn"
//    - create 3 garments (active/in_laundry/pending), assert filtered lengths and sort order
// 3. "createWearLog atomically increments wear_count and updates last_worn_at for every garment"
//    - log wear with 2 garment_ids -> assert wear_count === 1 and last_worn_at === worn_date on both
// 4. "enables WAL + busy_timeout and resolves WARDROBE_HOME from unrelated cwd" (Review Focus #5)
//    - open 2 connections to same temp DB, assert PRAGMA journal_mode === "wal", interleave writes & reads without SQLITE_BUSY
//    - set WARDROBE_HOME to temp dir while checking resolveAbsolutePath rejects "../escape.jpg"
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/storage.test.ts`
  - Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `types.ts`, `db.ts`, `repository.ts`, `media-store.ts`, `index.ts`**
  - Define exact column schemas matching Section 5.4 of `wardrobe-design.md`.
  - Enable `PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;`.
  - Seed singleton `user_profile` (`id = 1`) with default *柴犬绅士* classic menswear / Smart Casual baseline text when empty.
  - Wrap `createWearLog` inside `BEGIN ... COMMIT` transaction updating `wear_logs` and each referenced `garments` row (`wear_count = wear_count + 1`, `last_worn_at = MAX(COALESCE(last_worn_at, ''), worn_date)`).
  - Resolve `WARDROBE_HOME` from `process.env.WARDROBE_HOME || "<PROJECT_DIR>"`.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `npx vitest run tests/storage.test.ts`
  - Expected: PASS (all 4 test suites green).

- [ ] **Step 5: Commit**
  - Run: `git add src/lib/domain/types.ts src/lib/storage tests/storage.test.ts && git commit -m "feat: add domain types, SQLite WAL repository, and local media store"`

---

### Task 2: Domain Rules — Zero-Hallucination Validator & Idle-Garment Ranker

**Files:**
- Create: `src/lib/domain/validator.ts`
- Create: `src/lib/domain/idle-ranker.ts`
- Test: `tests/domain-rules.test.ts`

**Interfaces:**
- Consumes: `Garment`, `Outfit`, `Season`, `GarmentCategory` from `src/lib/domain/types.ts`.
- Produces:
  - `validateOutfitGarments(garmentIds: string[], wardrobe: Garment[]): { ok: true; resolvedGarments: Garment[] } | { ok: false; violations: string[] }` in `src/lib/domain/validator.ts`.
  - `checkWardrobeReadiness(wardrobe: Garment[], anchorGarmentId?: string): { ready: true; activeGarments: Garment[] } | { ready: false; reason: string; missingCategories: GarmentCategory[] }` in `src/lib/domain/validator.ts`.
  - `inferSeasonFromTemp(tempC: number | null | undefined, date?: Date): Season` in `src/lib/domain/idle-ranker.ts`.
  - `rankIdleGarments(wardrobe: Garment[], options?: { season?: Season; limit?: number }): Garment[]` in `src/lib/domain/idle-ranker.ts`.

- [ ] **Step 1: Write failing tests in `tests/domain-rules.test.ts`**

```ts
// Key test cases & assertions:
// 1. "rejects hallucinated, duplicate, in_laundry, archived, and pending garment IDs" (Review Focus #2)
//    - validateOutfitGarments(["real-active", "fake-id"], wardrobe) -> ok: false, violations mentions "fake-id"
//    - validateOutfitGarments(["real-active", "laundry-id"], wardrobe) -> ok: false, violations mentions "in_laundry"
//    - validateOutfitGarments(["real-active", "real-active"], wardrobe) -> ok: false, violations mentions duplicate
//    - validateOutfitGarments(["real-active", "pending-id"], wardrobe) -> ok: false, violations mentions "pending"
// 2. "checkWardrobeReadiness reports missing bottom or <2 active analyzed garments" (Review Focus #4)
//    - only 1 active top (bottom is in_laundry) -> ready: false, missingCategories includes "bottom", reason in Chinese
//    - anchorGarmentId is in_laundry -> ready: false
// 3. "rankIdleGarments orders by wear_count ASC, last_worn_at ASC NULLS FIRST, created_at ASC and filters season"
//    - unworn winter coat excluded when season === "summer"; 0-wear older shirt ranks above 0-wear newer shirt and above 2-wear shirt
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/domain-rules.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `validator.ts` and `idle-ranker.ts`**
  - `checkWardrobeReadiness` requires at least 2 `status === "active" && ai_status !== "pending"` garments AND at least one upper piece (`outerwear`/`top`/`inner`) plus one `bottom`; if `anchorGarmentId` is passed, ensures it is active and analyzed.
  - `inferSeasonFromTemp`: `< 10` -> `winter`, `10..17` -> `autumn` (or `spring` by month), `18..24` -> `spring`, `>= 25` -> `summer`.

- [ ] **Step 4: Run test to verify pass**
  - Run: `npx vitest run tests/domain-rules.test.ts`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add src/lib/domain/validator.ts src/lib/domain/idle-ranker.ts tests/domain-rules.test.ts && git commit -m "feat: add zero-hallucination outfit validator and idle garment ranker"`

---

### Task 3: Native Apple Vision Cutout & Image Normalization Helper (`bin/cutout`)

**Files:**
- Create: `native/cutout.swift`
- Create: `scripts/build-cutout.mjs`
- Create: `src/lib/media/cutout-service.ts`
- Test: `tests/cutout-service.test.ts`

**Interfaces:**
- Consumes: `MediaStore` from `src/lib/storage/media-store.ts`.
- Produces:
  - Compiled binary `bin/cutout <inputPath> <normalizedJpegOut> <cutoutPngOut>` outputting single-line JSON `{ originalWidth, originalHeight, cutoutSuccess, cutoutWidth?, cutoutHeight?, reason? }`.
  - `processUploadedImage(rawBuffer: Buffer, originalExt: string, media: MediaStore, garmentId: string, opts?: { binaryPath?: string; timeoutMs?: number }): Promise<{ originalImagePath: string; cutoutImagePath: string | null; useCutout: boolean; warning?: string }>` in `src/lib/media/cutout-service.ts`.

- [ ] **Step 1: Write failing tests in `tests/cutout-service.test.ts`**

```ts
// Key test cases & assertions:
// 1. "builds native bin/cutout and extracts a transparent cropped PNG for a clear subject image"
//    - generate a clean synthetic PNG (dark jacket-like rectangle on white background) -> run processUploadedImage
//    - assert originalImagePath ends with ".jpg" and exists; if cutoutSuccess true, cutoutImagePath ends with ".png" and has PNG magic bytes
// 2. "normalizes oversized/EXIF-rotated input to <=1600px JPEG and falls back gracefully when cutout mask fails" (Review Focus #1)
//    - feed a uniform flat-color image (no foreground subject) -> assert processUploadedImage succeeds (does NOT throw), originalImagePath saved, useCutout === false, warning populated
//    - feed invalid/missing binaryPath -> assert graceful fallback saving raw image with useCutout === false
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/cutout-service.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `native/cutout.swift`, `scripts/build-cutout.mjs`, and `src/lib/media/cutout-service.ts`**
  - In `native/cutout.swift`:
    - Load image with `CIImage(contentsOf: url, options: [.applyOrientationProperty: true])` (handles iPhone HEIC, JPEG, PNG, WebP, and EXIF rotation natively).
    - Downscale proportionally if `max(width, height) > 1600` and write web-safe JPEG (`0.88` quality) to `<normalizedJpegOut>`.
    - Run `VNGenerateForegroundInstanceMaskRequest` on the normalized `CIImage`; if `results.first` has `allInstances` non-empty, generate masked `CVPixelBuffer`, trim transparent margins (leaving 4% padding), and write transparent PNG to `<cutoutPngOut>`. Otherwise emit `cutoutSuccess: false` with reason while still keeping exit code `0`.
  - In `scripts/build-cutout.mjs`: compile via `swiftc -O native/cutout.swift -o bin/cutout -framework Vision -framework CoreImage -framework ImageIO -framework Foundation`.
  - In `cutout-service.ts`: write incoming upload to temp file, invoke `bin/cutout` with 15s timeout, move outputs into `MediaStore` (`originals/<id>.jpg`, `cutouts/<id>.png`), clean up temp file, and degrade gracefully to `useCutout = false` on any cutout error.

- [ ] **Step 4: Build binary and run tests to verify pass**
  - Run: `npm run build:cutout && npx vitest run tests/cutout-service.test.ts`
  - Expected: `bin/cutout` compiles with zero errors; tests PASS.

- [ ] **Step 5: Commit**
  - Run: `git add native/cutout.swift scripts/build-cutout.mjs src/lib/media/cutout-service.ts tests/cutout-service.test.ts && git commit -m "feat: add Apple Vision local cutout and HEIC/EXIF normalization service"`

---

### Task 4: Shared Menswear Prompt, JSON Schemas & `AgyCliProvider`

**Files:**
- Create: `prompts/stylist-system.md`
- Create: `schemas/garment-analysis.schema.json`
- Create: `schemas/outfit-recommendation.schema.json`
- Create: `schemas/body-assessment.schema.json`
- Create: `schemas/gap-analysis.schema.json`
- Create: `src/lib/ai/provider.ts`
- Create: `src/lib/ai/prompt-builder.ts`
- Create: `src/lib/ai/agy-cli-provider.ts`
- Create: `src/lib/ai/index.ts`
- Create: `scripts/verify-agy.mjs`
- Test: `tests/agy-provider.test.ts`

**Interfaces:**
- Consumes: `AGY_CLI_CONFIG` (Task 0), domain types (Task 1), `validateOutfitGarments` (Task 2).
- Produces:
  - `AIProviderErrorCode = "AGY_NOT_INSTALLED" | "AGY_NOT_AUTHENTICATED" | "AGY_TIMEOUT" | "AGY_INVALID_OUTPUT" | "HALLUCINATION_VALIDATION_FAILED"` & `AIProviderError` class in `src/lib/ai/provider.ts`.
  - `AIProvider` interface in `src/lib/ai/provider.ts`:
    - `checkHealth(): Promise<{ available: boolean; authenticated: boolean; version?: string; errorCode?: AIProviderErrorCode; message: string }>`
    - `analyzeGarment(input: { imageAbsolutePath: string; userNotes?: string; modelOverride?: string }): Promise<GarmentAnalysisResult>`
    - `generateOutfits(input: { mode: OutfitMode; profile: UserProfile; wardrobe: Garment[]; recentFeedback: WearLog[]; anchorGarment?: Garment; occasion?: string; temperatureC?: number | null; weatherDesc?: string | null; extraPrompt?: string; modelOverride?: string }): Promise<GeneratedOutfitDraft[]>`
    - `assessBody(input: { photoAbsolutePaths: string[]; profile: UserProfile; modelOverride?: string }): Promise<BodyAssessmentResult>`
    - `analyzeGap(input: { outfit: Outfit; profile: UserProfile; wardrobe: Garment[]; modelOverride?: string }): Promise<GapSuggestion>`
  - `AgyCliProvider` class (accepting injectable `execRunner` for deterministic unit tests) in `src/lib/ai/agy-cli-provider.ts`.

- [ ] **Step 1: Write failing tests in `tests/agy-provider.test.ts`**

```ts
// Key test cases & assertions:
// 1. "parses agy --output-format json envelope structured_output for garment analysis"
//    - mocked runner returns { status: "SUCCESS", structured_output: { name: "深蓝牛津纺衬衫", ... } } -> returns validated GarmentAnalysisResult
// 2. "retries once with violation feedback when agy returns hallucinated or in_laundry garment_id" (Review Focus #2)
//    - first mocked call returns fake ID -> second mocked call receives correction prompt mentioning fake ID and returns valid active IDs -> succeeds
//    - when both attempts return invalid IDs -> throws AIProviderError with code "HALLUCINATION_VALIDATION_FAILED"
// 3. "serializes concurrent calls, kills timed-out calls, and maps auth/install failures" (Review Focus #3)
//    - fire two analyzeGarment calls via Promise.all -> assert maxInFlight === 1
//    - runner times out -> throws AIProviderError("AGY_TIMEOUT")
//    - ENOENT -> throws AIProviderError("AGY_NOT_INSTALLED"); stderr "authentication required" -> throws AIProviderError("AGY_NOT_AUTHENTICATED")
// 4. "prompt-builder injects profile, compact wardrobe summary, and last 10 wear_logs feedback"
//    - assert built prompt contains style_preferences, recent wear feedback note, and exact garment IDs
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/agy-provider.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Author `prompts/stylist-system.md`, the 4 JSON Schemas, and implement `provider.ts`, `prompt-builder.ts`, `agy-cli-provider.ts`, `index.ts`, `scripts/verify-agy.mjs`**
  - In `prompts/stylist-system.md`: codify the *柴犬绅士* menswear principles (silhouette/proportion adjustment for user's body shape, 3-color & tonal layering, hard/soft fabric texture contrast, formality dress-up/dress-down ladder, tier progression `classic_safe` -> `smart_elevated` -> `creative_mix`, strict owned-only ID discipline, concrete Chinese styling tips).
  - In `agy-cli-provider.ts`: use `AGY_CLI_CONFIG` verified in Task 0, run calls through an internal Promise FIFO queue (`enqueue()`), spawn `agy` with `cwd: resolveWardrobeHome()`, validate `structured_output` with Zod + `validateOutfitGarments` (1 automatic retry on ID violation), and clean up child process on timeout.
  - In `scripts/verify-agy.mjs`: checks `agy --version`, `agy login --status`, and runs a quick live structured JSON roundtrip.

- [ ] **Step 4: Run unit tests and live `verify:agy` smoke check**
  - Run: `npx vitest run tests/agy-provider.test.ts && npm run verify:agy`
  - Expected: Unit tests PASS; live `verify:agy` prints `OK`.

- [ ] **Step 5: Commit**
  - Run: `git add prompts schemas src/lib/ai scripts/verify-agy.mjs tests/agy-provider.test.ts && git commit -m "feat: add menswear stylist prompt, JSON schemas, and serialized AgyCliProvider"`

---

### Task 5: Weather Service, LAN Discovery & Complete REST API Routes

**Files:**
- Create: `src/lib/weather/open-meteo.ts`
- Create: `src/lib/network/lan-info.ts`
- Create: `src/lib/auth/optional-passcode.ts`
- Create: `src/app/api/images/[...path]/route.ts`
- Create: `src/app/api/garments/route.ts`
- Create: `src/app/api/garments/[id]/route.ts`
- Create: `src/app/api/garments/[id]/analyze/route.ts`
- Create: `src/app/api/garments/analyze-pending/route.ts`
- Create: `src/app/api/profile/route.ts`
- Create: `src/app/api/outfits/route.ts`
- Create: `src/app/api/outfits/generate/route.ts`
- Create: `src/app/api/outfits/[id]/route.ts`
- Create: `src/app/api/outfits/[id]/gap/route.ts`
- Create: `src/app/api/wear-logs/route.ts`
- Create: `src/app/api/weather/route.ts`
- Create: `src/app/api/system/status/route.ts`
- Test: `tests/api-routes.test.ts`

**Interfaces:**
- Consumes: `getStorage` (Task 1), `checkWardrobeReadiness`, `rankIdleGarments` (Task 2), `processUploadedImage` (Task 3), `getAIProvider` (Task 4).
- Produces: Complete JSON REST API consumed by Tasks 6 & 7:
  - `GET/POST /api/garments`, `GET/PATCH/DELETE /api/garments/[id]`, `POST /api/garments/[id]/analyze`, `POST /api/garments/analyze-pending`
  - `GET/PATCH/POST /api/profile` (supports updating fields, uploading reference photo, and `{ action: "assess" }`)
  - `GET /api/outfits` (`{ outfits, idleCandidates }`), `POST /api/outfits/generate`, `GET/PATCH/DELETE /api/outfits/[id]`, `POST /api/outfits/[id]/gap`
  - `GET/POST /api/wear-logs`
  - `GET /api/weather?city=...&day=today|tomorrow`
  - `GET /api/system/status` (`{ lan, agy, globalSkillInstalled, stats }`)
  - `GET /api/images/[...path]`

- [ ] **Step 1: Write failing integration tests in `tests/api-routes.test.ts`**

```ts
// Key test cases & assertions (using temp WARDROBE_HOME + injected mock AIProvider):
// 1. "rejects /api/outfits/generate with 422 and Chinese guidance when wardrobe is incomplete" (Review Focus #4)
//    - empty DB -> POST /api/outfits/generate -> status 422, json.code === "WARDROBE_NOT_READY"
// 2. "runs full lifecycle: upload garment -> analyze -> generate outfits -> log wear -> verify wear_count & idle order -> gap analysis"
//    - verify outfits returned include hydrated garment objects; wear log increments wear_count; gap endpoint populates gap_suggestion without modifying regular generation
// 3. "blocks path traversal on /api/images/[...path]"
//    - GET /api/images/../../wardrobe.db -> status 400 or 403
// 4. "open-meteo returns offline fallback cleanly when fetch fails"
//    - mocked fetch reject -> GET /api/weather -> status 200, { available: false }
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/api-routes.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement helper services and all REST Route Handlers**
  - `open-meteo.ts`: free Open-Meteo geocoding + 2-day forecast (`today` index `0`, `tomorrow` index `1`), 30-min in-memory cache, returns `{ available: false }` cleanly offline.
  - `lan-info.ts`: reads `os.hostname()` (normalizing `.local` suffix), first non-internal IPv4 address from `os.networkInterfaces()`, and generates a data-URL QR code pointing to `http://<hostname>.local:3000` (falling back to IPv4 if hostname unavailable).
  - `optional-passcode.ts`: checks `process.env.WARDROBE_PASSCODE`; if unset, immediately allows; if set, requires matching `x-wardrobe-passcode` header or `wardrobe_passcode` cookie.
  - Every route validates input with Zod and maps `AIProviderError` to structured JSON `{ error, code }` with proper HTTP status (`503` for `AGY_NOT_INSTALLED`/`AGY_NOT_AUTHENTICATED`, `504` for `AGY_TIMEOUT`, `422` for validation/readiness).

- [ ] **Step 4: Run integration tests and typecheck**
  - Run: `npx vitest run tests/api-routes.test.ts && npm run typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add src/lib/weather src/lib/network src/lib/auth src/app/api tests/api-routes.test.ts && git commit -m "feat: add REST API routes, Open-Meteo weather, and LAN QR discovery"`

---

### Task 6: Mobile-First Editorial UI — Navigation, Wardrobe, 15s Quick Intake & Profile/System

**Files:**
- Create: `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/components/nav/BottomTabs.tsx`
- Create: `src/components/wardrobe/GarmentCard.tsx`
- Create: `src/components/wardrobe/GarmentEditor.tsx`
- Create: `src/app/wardrobe/page.tsx`
- Create: `src/app/wardrobe/[id]/page.tsx`
- Create: `src/components/add/QuickIntakeFlow.tsx`
- Create: `src/app/add/page.tsx`
- Create: `src/components/profile/ProfileForm.tsx`
- Create: `src/components/profile/SystemStatusPanel.tsx`
- Create: `src/app/profile/page.tsx`

**Interfaces:**
- Consumes: REST API endpoints from Task 5; `Garment`, `UserProfile` types from Task 1.
- Produces: Complete mobile-first 4-tab shell (`BottomTabs`), Wardrobe grid + detail editor, 15s Quick Intake flow (`<input type="file" accept="image/*">`, instant cutout preview, AI recognize vs pending queue), and Profile + LAN QR + `agy` health settings screen.

- [ ] **Step 1: Build editorial theme (`globals.css`, `layout.tsx`) and `BottomTabs.tsx`**
  - Set editorial menswear tokens: studio paper `#F7F5F0`, card white `#FFFFFF`, hairline `#E5E0D8`, ink `#1C1B19`, muted `#6E6961`, cognac accent `#8B5E3C`, racing green `#2F4538`.
  - Fixed mobile bottom bar (`搭配` `/`, `衣橱` `/wardrobe`, `录入` `/add`, `档案` `/profile`) with safe-area padding (`pb-[env(safe-area-inset-bottom)]`) and top rail on wide desktop screens.

- [ ] **Step 2: Build Quick Intake (`/add` + `QuickIntakeFlow.tsx`)**
  - Uses plain `<input type="file" accept="image/*">` (works over plain HTTP LAN on iPhone/Android).
  - Step flow: pick/snap photo -> immediately uploads & shows local Apple Vision cutout preview with toggle 「使用抠图 / 使用原图」 -> single-line text input for tactile/fit note -> two clear actions: 「AI 识别并预览」 (runs `/api/garments/[id]/analyze` then opens inline quick-review editor) OR 「先存为待识别，继续拍下一件」 (resets camera picker in 1 tap for fast batch intake).
  - Shows a banner when `pending` garments exist with one-tap 「批量 AI 识别」 and note that Antigravity App can also process them.

- [ ] **Step 3: Build Wardrobe Grid & Detail (`/wardrobe`, `/wardrobe/[id]`)**
  - Filter pills: Category (`全部/外套/上衣/内搭/下装/鞋履/配饰`), Status (`可用/在洗/收纳/待识别`), Season; Sort (`最少穿优先/最近录入/最常穿`).
  - `GarmentCard`: warm studio tile displaying cutout/original photo, name, subtle wear-count pill (`0次未穿` highlighted), laundry badge.
  - Detail page: cutout/original switch, one-tap status toggles (`扔进洗衣机` / `洗好了` / `换季收纳`), editable tags/notes (`GarmentEditor`), related past outfits list, and primary CTA 「围绕这件搭一套」 linking to `/?mode=anchor&garmentId=<id>`.

- [ ] **Step 4: Build Profile, Insights & System Status (`/profile`)**
  - `ProfileForm`: height/weight, body shape & proportions, flattering goals chips + custom input, skin undertone, *柴犬绅士* style preferences textarea, dislikes, city; optional upload of 1–2 full-body reference photos + 「AI 评估体型与肤色」 button.
  - `SystemStatusPanel`: wardrobe stats (total, by category, top idle list), LAN `.local` URL + IPv4 + inline QR code image for phone scanning, `agy` CLI live status badge + 「重新检测」 button + optional per-task model name fields (NO external API key form), and Antigravity App global skill quick prompt cheat sheet.

- [ ] **Step 5: Verify TypeScript & Next.js production build, then commit**
  - Run: `npm run typecheck && npm run build`
  - Expected: Zero TS/build errors.
  - Commit: `git add src/app src/components && git commit -m "feat: add mobile-first editorial UI for wardrobe, quick intake, and profile"`

---

### Task 7: Outfit Studio, Lookbook Flat-Lay Collage & Wear Feedback

**Files:**
- Create: `src/components/outfits/lookbookLayout.ts`
- Create: `src/components/outfits/LookbookCanvas.tsx`
- Create: `src/components/outfits/exportLookbookPng.ts`
- Create: `src/components/outfits/OutfitCard.tsx`
- Create: `src/components/outfits/WearLogModal.tsx`
- Create: `src/app/page.tsx`
- Test: `tests/lookbook-layout.test.ts`

**Interfaces:**
- Consumes: REST API endpoints (`/api/outfits`, `/api/outfits/generate`, `/api/outfits/[id]`, `/api/outfits/[id]/gap`, `/api/wear-logs`, `/api/weather`), `Garment`, `Outfit` types.
- Produces:
  - Pure deterministic slot calculator `computeLookbookSlots(garments: Garment[]): LookbookSlot[]` in `src/components/outfits/lookbookLayout.ts`.
  - Editorial Lookbook flat-lay component (`LookbookCanvas`), client-side PNG exporter (`exportLookbookPng`), `OutfitCard`, `WearLogModal`, and Home Outfit Studio (`src/app/page.tsx`).

- [ ] **Step 1: Write failing tests in `tests/lookbook-layout.test.ts`**

```ts
// Key test cases & assertions:
// 1. "computes non-overlapping normalized [0..1] slots for 2-item, 3-item, 4-item, and 6-item outfits"
//    - 2 items (top + bottom): both within bounds [0,1], top.y < bottom.y, no overlap
//    - 4 items (outerwear + inner + bottom + footwear): outerwear & inner side-by-side upper zone, bottom lower-left, footwear lower-right
//    - 6 items (outerwear + top + inner + bottom + footwear + accessory): all 6 assigned valid positive width/height within canvas bounds
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/lookbook-layout.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `lookbookLayout.ts`, `LookbookCanvas.tsx`, `exportLookbookPng.ts`, `OutfitCard.tsx`, `WearLogModal.tsx`, and `src/app/page.tsx`**
  - `LookbookCanvas`: renders a clean `4:5` magazine flat-lay card on `#F7F5F0` using `computeLookbookSlots`, soft natural drop-shadow (`filter: drop-shadow(...)`) on transparent cutouts, subtle corner captions, clickable to view garment detail.
  - `exportLookbookPng`: draws the `#F7F5F0` editorial card, cutouts at the exact `computeLookbookSlots` boxes, Chinese title + tier badge + top styling tip onto an offscreen 2x `<canvas>`, triggers PNG download.
  - `OutfitCard`: displays tier badge (`稳妥经典` / `进阶层次` / `创意混搭`), `LookbookCanvas`, collapsible/clean structured rationale (`核心概念` / `体型修饰` / `色彩材质` / `穿着细节`), action bar (`穿了这套`, `收藏`, `保存拼图`, `缺什么能更好搭？`), and renders `gap_suggestion` inline once requested.
  - `src/app/page.tsx`:
    - Top mode tabs: 「盘活闲置」 (auto-displays horizontal strip of top idle garments + picker for any garment, also reads `?mode=anchor&garmentId=...`) and 「今日/明日穿搭」 (toggle `今天 / 明天` auto-fetching Open-Meteo weather with offline temperature chips `<10℃ / 10~18℃ / 18~25℃ / >25℃` + weather chips `晴 / 阴 / 雨`, occasion pills, optional free-text note).
    - Clear step-based loading state during `agy -p` generation ("AI 造型师正在翻看你的衣橱并构思搭配，约需 5–15 秒…").
    - History Lookbook feed showing both `web_agy` and `app_chat` outfits (tagged subtly with source badge).

- [ ] **Step 4: Run tests and production build**
  - Run: `npx vitest run tests/lookbook-layout.test.ts && npm run typecheck && npm run build`
  - Expected: PASS with zero errors.

- [ ] **Step 5: Commit**
  - Run: `git add src/components/outfits src/app/page.tsx tests/lookbook-layout.test.ts && git commit -m "feat: add Outfit Studio, Lookbook flat-lay renderer, PNG export, and wear feedback"`

---

### Task 8: Antigravity App Global Skill (`wardrobe-stylist`), Unified CLI & End-to-End Verification

**Files:**
- Create: `scripts/wardrobe-cli.mjs`
- Create: `.gemini/skills/wardrobe-stylist/SKILL.md`
- Create: `README.md`
- Symlink: `~/.gemini/config/skills/wardrobe-stylist` -> `<PROJECT_DIR>/.gemini/skills/wardrobe-stylist`
- Test: `tests/wardrobe-cli.test.ts`

**Interfaces:**
- Consumes: `SqliteStorageRepository` (Task 1), `validateOutfitGarments`, `rankIdleGarments` (Task 2), `prompts/stylist-system.md` (Task 4).
- Produces:
  - CLI commands in `scripts/wardrobe-cli.mjs`: `status`, `profile`, `list-pending`, `list-wardrobe [--active-only]`, `list-idle [--season ...]`, `list-feedback [--limit 10]`, `update-garment <id> --json '<payload>'`, `save-outfit --json '<payload>'` (hard-enforces `validateOutfitGarments`, tags `source: "app_chat"`), `log-wear --json '<payload>'`.
  - Globally discoverable Antigravity App Skill `wardrobe-stylist` using absolute paths to `scripts/wardrobe-cli.mjs`, `prompts/stylist-system.md`, and `data/images/`.

- [ ] **Step 1: Write failing tests in `tests/wardrobe-cli.test.ts`**

```ts
// Key test cases & assertions:
// 1. "executes from unrelated cwd (/tmp) using WARDROBE_HOME and completes pending -> active -> save-outfit -> log-wear" (Review Focus #5)
//    - spawn `node <abs>/scripts/wardrobe-cli.mjs` with cwd: "/tmp", env: { WARDROBE_HOME: tempDir }
//    - verify list-pending, update-garment, save-outfit (source === "app_chat"), and log-wear incrementing wear_count
// 2. "rejects save-outfit with non-zero exit when any garment_id is missing or in_laundry" (Review Focus #2)
//    - spawn save-outfit with nonexistent ID -> exit code !== 0, stderr explains violation, outfits table remains empty
```

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npx vitest run tests/wardrobe-cli.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `scripts/wardrobe-cli.mjs`, `.gemini/skills/wardrobe-stylist/SKILL.md`, `README.md`, and create global symlink**
  - Ensure `scripts/wardrobe-cli.mjs` uses pure Node (no build step required, or loads compiled TS / shares plain ESM SQLite + validation module so `node <PROJECT_DIR>/scripts/wardrobe-cli.mjs` runs instantaneously on Node 26!). Note: Node v26 supports native TypeScript type-stripping (`node --experimental-strip-types` / default strip types in Node 23.6+ & 26!) — verify `node scripts/wardrobe-cli.mjs status` works out of the box from `/tmp`!
  - In `.gemini/skills/wardrobe-stylist/SKILL.md`: include clear trigger description (when user mentions 穿搭 / 衣橱 / 盘活闲置 / 识别新衣服 / 明天穿什么), exact absolute paths to `scripts/wardrobe-cli.mjs` and `prompts/stylist-system.md`, and step-by-step workflow for (a) batch analyzing pending garment photos via `read_file`, (b) generating & saving outfits into SQLite so they appear immediately in the phone Lookbook UI, (c) multi-turn tweaking of an existing outfit.
  - Create symlink: `mkdir -p ~/.gemini/config/skills && ln -sfn <PROJECT_DIR>/.gemini/skills/wardrobe-stylist ~/.gemini/config/skills/wardrobe-stylist`.

- [ ] **Step 4: Run full automated suite & live end-to-end verification**
  - Run: `npm test && npm run typecheck && npm run build && npm run verify:agy && ls -la ~/.gemini/config/skills/wardrobe-stylist`
  - Expected: Every test suite green, build succeeds, live `agy` smoke test passes, global symlink resolves cleanly.

- [ ] **Step 5: Commit**
  - Run: `git add scripts/wardrobe-cli.mjs .gemini/skills/wardrobe-stylist/SKILL.md README.md tests/wardrobe-cli.test.ts && git commit -m "feat: add unified wardrobe CLI and globally symlinked Antigravity App stylist skill"`

---

## Verification Plan

### Automated Tests
```bash
cd <PROJECT_DIR>
npm run build:cutout
npm test
npm run typecheck
npm run build
npm run verify:agy
```

### Manual Verification (Browser & Phone Wi-Fi Walkthrough)
1. **Desktop & Mobile Viewport Verification**: Start `npm start` (`0.0.0.0:3000`), inspect all 4 tabs (`/`, `/wardrobe`, `/add`, `/profile`) at mobile (`390×844`) and desktop viewports to confirm zero layout overflow, clean `#F7F5F0` editorial Lookbook rendering, and PNG export.
2. **Phone LAN Camera Intake**: Scan the QR code on `/profile` from iPhone/Android on the same home Wi-Fi (`http://<Mac>.local:3000`), tap `录入`, snap 2–3 real garments -> confirm ~0.3s local cutout preview -> add 1-line note -> tap `AI 识别并预览` -> confirm live `agy -p` returns accurate Chinese tags & saves to wardrobe.
3. **Outfit Studio & Zero-Hallucination Check**: Toggle one garment to `在洗`, then generate both `盘活闲置` and `明日穿搭` outfits -> confirm real-photo Lookbook collage renders cleanly, zero in-laundry or invented items appear, `穿了这套` increments wear count, and `缺什么能更好搭？` only runs on click.
4. **Global Antigravity App Skill Sync**: Open a brand-new Antigravity App conversation (without switching workspace), ask “帮我看看衣橱里有哪些待识别或闲置的衣服，给一套柴犬绅士风的搭配写进 Lookbook” -> refresh web UI -> confirm the new Lookbook card appears immediately with the `App 对话` badge.
