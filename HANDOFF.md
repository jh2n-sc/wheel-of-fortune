# Orchestrator Handoff Plan — Classroom Wheel of Fortune (v2.0 UX & Light Mode Overhaul)

> **Document Role:** Master Architecture, Implementation Roadmap, Test Specification, Verification Plan, and Engineering Guidelines.  
> **Target Codebase:** Classroom Wheel of Fortune (`wheel-of-fortune`, React 19 + Vite 6 + TypeScript 5.8 + Tailwind CSS v4 + Phaser 4 + Capacitor 6 Android).  
> **Current App Version:** `1.0.0` (`package.json`), Android App ID `com.classroom.wheeloffortune` (`capacitor.config.ts`).

---

## 1. Executive Summary & Product Goals

This overhaul reorganizes the application around a teacher's real classroom workflow—**manage saved games in one place, build new games through a guided step-by-step form, default to a crisp classroom-friendly Light Mode, expose app preferences & version metadata in a dedicated Settings screen, and project a fullscreen TV-first Player Demo with general classroom rules instead of click-here hand-holding.**

### Summary of Core Product Changes

| Area | Current Behavior | Target Behavior |
| :--- | :--- | :--- |
| **Navigation & Landing** | Separate `Create` and `Saved` tabs in bottom dock; defaults to `Create`. | Unified **`Saved Games`** tab (default landing view) containing the **`+ Create Game`** button. Floating bottom dock has 4 items: **`Saved Games`**, **`Demo`**, **`Settings`**, **`Play`**. |
| **Game Creation Flow** | Single-screen tabbed editor with `Save .json` & `Save to App` side by side. | Dedicated **4-Step Wizard Form** launched from `Saved Games`: **1. Show & Theme → 2. Teams & Rules → 3. Puzzle Rounds → 4. Wheel Builder**. |
| **Saving & `.json` Export** | Manual choice between `Save .json` and `Save to App` inside Create screen. | **Automatic in-app save** on wizard completion (and draft autosave) directly into the app library (`savedPacksStorage.ts`). **`.json` export is NOT default** and lives exclusively inside the **`Saved Games`** library cards after creation. |
| **Visual Theme** | Dark-navy (`bg-slate-950`) across all app screens. | **Light Mode by default** (`bg-slate-50` canvas, `bg-white` cards, dark slate typography, sunlit gold/royal blue accents) across all HTML/React screens, with proper Tailwind v4 `@custom-variant dark` support toggleable in Settings. *(Phaser TV stage remains vibrant studio dark for classroom projection.)* |
| **App Settings & Info** | No dedicated Settings screen; only a header Sound toggle. | New **`Settings`** screen with Appearance (`Light` / `Dark` / `System`), Audio & Motion preferences, New Game Defaults, Demo TV Fullscreen default toggle, Library data management, and **Version Number & Application Information**. |
| **Demo Mode** | Embedded 16:9 stage with animated `"CLICK HERE TO SPIN!"` SVG arrows. | **Remove all "Click Here" tutorial pointers.** Opens in **Fullscreen TV Mode by default** with a clean, classroom-readable **"How to Play (For Players)"** rules briefing + live demo show that teachers can project directly to students. |

---

## 2. Architecture & Phase-by-Phase Implementation Plan

Execute phases in order so each phase leaves the build green (`npm run lint`, `npm run build`, `npm test`).

---

### Phase 1: Foundation — Light Mode Dual-Theme System, App Version Injection & Settings Persistence

#### 1.1 Inject App Version from `package.json`
- **Files:** `vite.config.ts`, `src/vite-env.d.ts` (create if missing), `src/constants/appInfo.ts` (new).
- **Design:**
  - Read `package.json` version in `vite.config.ts` and expose `__APP_VERSION__` (and optional `__BUILD_DATE__`) via Vite `define`.
  - Provide a safe fallback (`'1.0.0'`) in `src/constants/appInfo.ts` so Vitest/jsdom tests run cleanly even if Vite `define` is bypassed.
  - Export structured metadata from `src/constants/appInfo.ts`:
    - `APP_NAME`: `'Wheel of Fortune'`
    - `APP_SUBTITLE`: `'Classroom Edition'`
    - `APP_VERSION`: `typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0'`
    - `APP_BUNDLE_ID`: `'com.classroom.wheeloffortune'`
    - `APP_DESCRIPTION`: Concise classroom overview.
    - `detectRuntimePlatform()`: `'Android App'` (when Capacitor native / Android bridge detected) vs. `'Web App'`.

#### 1.2 App Settings Persistence Layer
- **File:** `src/utils/appSettingsStorage.ts` (new).
- **Storage Key:** `classroom_wof_app_settings_v1`
- **Schema (`AppSettings`):**
  ```ts
  export type AppThemeMode = 'light' | 'dark' | 'system';

  export interface AppSettings {
    themeMode: AppThemeMode;               // default: 'light'
    soundEnabled: boolean;                 // default: true
    reducedMotion: boolean;                // default: false
    demoFullscreenByDefault: boolean;      // default: true
    defaultAgeLevel: AgePreset;            // default: 'early-elementary'
    defaultStageTheme: StageThemeId;       // default: 'carnival'
    defaultFreeVowels: boolean;            // default: false
    defaultVowelCost: number;              // default: 150
  }
  ```
- **API:** `loadAppSettings()`, `saveAppSettings(patch)`, `resetAppSettings()`, `resolveEffectiveTheme(mode)` (handles `prefers-color-scheme: dark` safely when `mode === 'system'`).
- Must gracefully handle corrupt JSON, missing fields (merge with defaults), and unavailable `localStorage`.

#### 1.3 Tailwind v4 Light-First Dual-Theme Setup
- **Files:** `src/index.css`, `index.html`, `capacitor.config.ts` (note: keep Android/Capacitor config compatible with existing `tests/androidBuild.test.ts` or update test deliberately if changing `backgroundColor`).
- **Critical Tailwind v4 Rule:**
  - Add `@custom-variant dark (&:where(.dark, .dark *));` **immediately below `@import "tailwindcss";`** in `src/index.css`.
  - NEVER use `!important` CSS inversion hacks.
  - Sync `document.documentElement.classList.toggle('dark', effectiveTheme === 'dark')` inside `App.tsx` via `useEffect`, and apply matching light-first base classes (`bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100`).
- **Light Mode Design Tokens (60-30-10 Discipline):**
  - **60% Canvas:** `bg-slate-50` (`#F8FAFC`) in Light, `dark:bg-slate-950` in Dark.
  - **30% Structural Surfaces:** `bg-white border border-slate-200/90 shadow-sm` in Light, `dark:bg-slate-900/90 dark:border-slate-800` in Dark.
  - **Inputs:** `bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:ring-amber-500/20` in Light; `dark:bg-slate-950 dark:border-slate-700 dark:text-white` in Dark.
  - **10% Focal Accent:** Warm classroom gold (`bg-amber-400 hover:bg-amber-300 text-slate-950` for primary CTAs) + deep indigo/blue (`bg-indigo-600 text-white` or `text-indigo-700`) for secondary links/step indicators. Ensure all text contrast is **≥ 4.5:1 WCAG AA** (never pale amber text on white backgrounds — use `text-amber-800` or `text-amber-700` on light surfaces!).

---

### Phase 2: Navigation Restructuring & Unified `Saved Games` Hub

#### 2.1 App Shell & Floating Bottom Navbar (`src/App.tsx`)
- **Active Panel State:**
  ```ts
  type ActivePanel = 'saved' | 'create_wizard' | 'demo' | 'settings' | 'play';
  ```
- **Initial Launch Routing:**
  - `?view=tv` or `?view=host` / `?view=remote` → `'play'` (unchanged direct URL bypass).
  - Normal app launch → **`'saved'`** (the unified **Saved Games** hub).
- **Floating Bottom Navbar** (visible on `'saved'`, `'settings'`, and non-fullscreen `'demo'`; hidden on `'create_wizard'`, `'play'`, and fullscreen `'demo'`):
  - Centered frosted pill dock (`fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[min(calc(100%-1.5rem),440px)] rounded-[28px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-white/12 shadow-[0_14px_38px_rgba(15,23,42,0.14)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.75)]`).
  - **4 Destinations (`grid-cols-4 gap-1`):**
    1. **`Saved Games`** (label `Games` or `Saved Games` with single-line fit — use `Saved` or `Saved Games` depending on viewport width, with accessible name `Saved Games`).
    2. **`Demo`** (opens Classroom Player Demo in Fullscreen TV mode by default).
    3. **`Settings`** (opens App Settings & Version Info).
    4. **`Play`** (standout warm-gold CTA button launching the currently selected saved game straight to the Play stage).
- **Slim Non-Sticky Top Brand Strip:**
  - Displays App Logo (`app_logo.jpg`), wordmark (`Wheel of Fortune`), optional `TV Ready` indicator when Android external display is connected, and quick Sound toggle button. Styled cleanly in Light Mode (`text-slate-900 dark:text-white`).

#### 2.2 Unified `Saved Games` Screen (`src/components/SavedSettingsPanel.tsx` → optionally keep export name or alias `SavedGamesPanel`)
- **First-Run Seeding Experience:**
  - If `savedPacks` is empty on first launch, still display a crisp empty-state hero with **`+ Create New Game`**, **`Import .json`**, and quick **"Load Starter Pack"** cards (or allow playing the active starter pack right from the Launch Deck) so a teacher can start in 1 tap.
- **Top Action Header:**
  - Title: **`Saved Games`** with clean unboxed count metadata (`N saved games`).
  - Primary CTA button right in the header: **`+ Create Game`** (opens `CreateGameWizard` initialized with defaults from `AppSettings`!).
  - Secondary subtle button: **`Import .json`** (imports an external `.json` game file directly into the in-app library).
- **Display-Aware Launch Deck:**
  - Highlights the currently selected saved game with its illustrated Stage Theme thumbnail, title, puzzle count, team count, and vowel rule.
  - When `externalDisplayConnected === true`: primary emerald CTA **`Other Display Detected — Play Game`** + secondary **`Play Here`**.
  - When `externalDisplayConnected === false`: primary gold CTA **`Play Here`** (plus quiet single-screen mode explanation).
- **Saved Games List Cards (Light Mode):**
  - Clean white cards (`bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-800`) with theme thumbnail preview, title, unboxed metadata (`N puzzles · N teams · Theme · Saved date`), and 3 clear actions per card:
    - **`Edit`** → Opens `CreateGameWizard` pre-populated with that saved game and bound to its `savedEntryId` (so saving updates it in place).
    - **`Export .json`** → Downloads the `.json` file (**explicitly here on the Saved Games screen**, not default during creation).
    - **`Delete`** → Removes from the in-app library (with clear accessible label `Delete <Title>`).

---

### Phase 3: Step-by-Step Create Game Wizard Form (`src/components/CreatePanel.tsx` / `CreateGameWizard`)

Refactor `CreatePanel.tsx` from a 4-tab workspace into a dedicated, distraction-free **4-Step Guided Setup Form** with full Light Mode styling.

#### 3.1 Wizard Shell & Step Flow
- **Entry Modes:**
  - `mode: 'create'` (fresh game initialized from `AppSettings` defaults + 1 starter puzzle & 2 teams, `editingSavedId = null`).
  - `mode: 'edit'` (loaded from an existing `SavedPackEntry`, `editingSavedId = entry.id`).
- **Top Wizard Header (Non-overlapping, safe-area aware):**
  - Left: **`Cancel`** / **`← Saved Games`** button (returns to `Saved Games` without losing already-saved games).
  - Center/Title: **`Create New Game`** or **`Edit Game`** + live step subtitle (`Step 1 of 4 · Show & Theme`).
  - **Visual 4-Step Progress Bar (Interactive Stepper):**
    1. **`Show & Theme`**
    2. **`Teams & Rules`**
    3. **`Puzzle Rounds`**
    4. **`Wheel Builder`**
  - Users advance via **`Next →`** / **`← Back`** buttons at the bottom, and can also tap any already-visited step (or any step when editing an existing game) in the stepper to jump directly.

#### 3.2 Exact Step Contents & Per-Step Validation
1. **Step 1 — `Show & Theme`:**
   - **Quick-Start Templates (Optional collapsible/compact strip):** Allow pre-filling the wizard from any `SAMPLE_PACKS` preset with 1 tap.
   - **TV Marquee Title** (`#pack-title`, required non-empty fallback to `'Untitled Classroom Show'`).
   - **Age Level Preset** (`Preschool (Ages 3–5)`, `Grades 1–2 (Ages 6–8)`, `Grades 3–5 (Ages 8–11)`).
   - **TV Stage Backdrop Gallery** (2×2 full-bleed `aspect-video` illustrated theme cards with crisp selection ring).
2. **Step 2 — `Teams & Rules`:**
   - **Classroom Teams (1–4)** with live Mini Scoreboard Podium Preview, custom color picker + swatches, `Add Team`, `Remove <Team>`.
   - **Game Rules:** Tactile toggle switches for `Paid Vowels (A, E, I, O, U)` + `#vowel-cost` input (50–500 pts), `Auto-Reveal First Letter`, and `Show Teacher Clue on TV`.
3. **Step 3 — `Puzzle Rounds`:**
   - `Add Puzzle Round`, per-round Category, Hidden Word/Phrase (uppercase sanitized), Kid-Friendly Clue, reorder Up/Down, Delete (min 1 round), and **Live Illuminated Mini TV Board Preview**.
   - **Step Validation Gate:** Proceeding from Step 3 → Step 4 (or saving) requires at least 1 puzzle containing at least one `A–Z` letter; show an inline accessible error banner (`role="alert"`) if empty.
4. **Step 4 — `Wheel Builder`:**
   - Sticky **Live SVG Wheel Preview** + `Preschool Preset` / `Classic Preset` buttons + 6–16 customizable wheel slices (`Add Slice`, color, label, type, points, `Remove wheel slice`).
   - **Final Review Strip:** Compact summary of the game (`Title · N teams · N puzzles · N wheel slices · Theme`).

#### 3.3 Automatic In-App Save Behavior (No Default `.json` Export)
- **Remove** `Save .json` and `Open .json` buttons from the wizard header/footer so teachers are never confused by file download dialogs when creating a game.
- **Sticky Bottom Wizard Footer:**
  - Steps 1–3: **`← Back`** (disabled or `Cancel` on Step 1) and primary **`Next: <Next Step Name> →`**.
  - Step 4: **`← Back`**, optional secondary **`Save & Play`**, and primary **`Save Game`** button.
- **What happens on `Save Game`:**
  1. Validates puzzle list (strips empty blank puzzles if other valid puzzles exist; blocks if zero valid puzzles).
  2. Calls `savePackToLibrary(cleanPack, editingSavedId ?? undefined)` — **automatically saves inside the mobile/web app's persistent library** (`SAVED_PACKS_STORAGE_KEY`).
  3. Sets the newly saved entry as selected in **`Saved Games`** and displays a clear confirmation status banner: `"Saved '<Title>' to Saved Games. You can play it now or export as .json anytime."`
  4. Navigates cleanly back to **`Saved Games`**.
- **Silent Draft Recovery:** While filling out the wizard, changes are also saved to `DRAFT_STORAGE_KEY` so accidental reloads preserve work until saved or discarded.

---

### Phase 4: New Settings & Application Information Screen (`src/components/SettingsPanel.tsx`)

Create a clean, Light-Mode-first Settings page structured into clear grouped sections with zero clutter:

1. **Appearance & Display**
   - **Theme Mode Segmented Control:** `Light` (Default) | `Dark` | `System`.
   - **Reduce Stage Animations** toggle (persisted to `reducedMotion`, respected in UI transitions).
2. **Audio**
   - **Sound Effects** toggle (synced with `soundEngine` and top bar quick mute).
3. **Classroom Defaults (Applied to Newly Created Games)**
   - **Default Age Level Preset** (`Preschool`, `Grades 1–2`, `Grades 3–5`).
   - **Default TV Stage Theme** (`Carnival`, `Ocean`, `Space`, `Jungle`).
   - **Default Vowel Pricing** (`Paid Vowels` toggle + default `Vowel Cost` numeric input).
4. **Demo & External Display**
   - **Open Demo in Fullscreen TV Mode by Default** toggle (default: `true`).
   - **Display Status Row:** Shows current display mode (`Single-Screen Mode` vs. `External TV Display Connected`).
5. **Library & Backup**
   - **Export All Saved Games (`.json`)** (optional bulk backup if user wants to move packs to another device).
   - **Reset App Preferences** (inline two-tap confirmation — NEVER `window.confirm`!).
6. **About & Application Information**
   - App Logo (`app_logo.jpg`), **Wheel of Fortune — Classroom Edition**.
   - **Version:** `v{APP_VERSION}` (live from `package.json`).
   - **Platform / Runtime:** `Web App` or `Android App (Capacitor)`.
   - **Package / Bundle ID:** `com.classroom.wheeloffortune`.
   - **Storage Mode:** `Saved locally on this device (Offline Ready)`.
   - Short plain-language summary of dual-screen classroom projection support & open classroom use.

---

### Phase 5: Classroom Fullscreen TV Demo with Player Rules (`src/components/TutorialDemoPanel.tsx`)

Completely replace the old click-here interactive tutorial pointers with a **Classroom-Ready Fullscreen TV Demo** designed to teach students how to play **as players in a classroom**.

#### 5.1 Remove All "Click Here" Mechanics
- Delete `StagePointerOverlay`, `getLetterStageCoords`, `activeGoal`, `suggestedConsonant`, `suggestedVowel`, `Hints On/Off`, and the bouncing `"Click here to Solve!"` tooltip completely.

#### 5.2 Fullscreen TV Mode by Default
- When the user enters **Demo** (and `settings.demoFullscreenByDefault === true`):
  - Renders in **Full-Viewport TV Mode** (`fixed inset-0 z-50 h-[100dvh] w-screen bg-slate-950 flex flex-col overflow-hidden`) — hiding the top brand bar and floating bottom navbar immediately so the demo fills 100% of the classroom TV / screen!
  - If `demoFullscreenByDefault` is enabled and the user taps the **`Enter Fullscreen`** button (or when entering Demo from a direct user click gesture in supported browsers), invoke `document.documentElement.requestFullscreen?.().catch(() => {})` gracefully so it expands into true OS/browser fullscreen on laptops/TVs without throwing errors in iframes or mobile Safari.
  - Provide a clean, unobtrusive top-right **Floating Teacher Control Pill** on the TV Demo:
    - **`Player Rules`** (toggles the Classroom Rules Briefing overlay on/off)
    - **`Fullscreen` / `Exit Fullscreen`** (toggles browser Fullscreen API)
    - **`Teacher Controls`** (collapsible compact bar for `Correctly Guessed (+500)`, `Wrong (-200)`, `Reveal Hint`, `Theme`, `Next Round`, `Reset`)
    - **`Exit Demo`** (exits fullscreen if active and returns cleanly to `Saved Games`)
- When `settings.demoFullscreenByDefault === false`, the Demo opens in an embedded framed Light Mode layout with a prominent **`Go Fullscreen TV`** button.

#### 5.3 Classroom Player Rules Briefing ("How to Play — For Students")
- Displayed cleanly over the demo stage on launch (dismissible with **`Start Demo Round →`** and reopenable anytime via **`Player Rules`**).
- Written in **big, warm, kid-friendly, classroom-projector-readable language** aimed directly at **students/players** (not software instructions!):
  - **Headline:** `How to Play Classroom Wheel of Fortune!`
  - **4 Clear Player Rule Cards (readable from across a classroom):**
    1. **1. Spin the Wheel** — Your team spins to land on point values (`100–500 pts`) or exciting bonus slices (`Star x2`, `Free Letter`). Watch out for `Skip Turn` and `Oops! -50%`!
    2. **2. Call Out a Consonant** — Pick a consonant (`B, C, D...`). Every matching letter flips open and earns `(Wheel Points × Matching Letters)`!
    3. **3. Buy a Vowel** — Need a vowel (`A, E, I, O, U`)? Spend `150 pts` to unlock it and help crack the secret phrase!
    4. **4. Solve the Puzzle!** — Know the hidden answer? Raise your hand and guess! A right answer wins **`+500 bonus points`** and a confetti celebration!
  - **Action Buttons:**
    - Primary CTA: **`Start Demo Round`** (closes briefing and reveals the live interactive Phaser demo stage ready for the class to play a sample round!).
    - Secondary button: **`Switch Theme`** or **`Exit Demo`**.

#### 5.4 Android Dual-Screen Consideration for Demo
- If `externalDisplayConnected === true`, show a subtle banner option in the Demo briefing/toolbar allowing the teacher to launch the Demo pack directly onto the connected external TV display (via the existing `PlayPanel` / `launchTarget: 'external'` flow) so students see the TV demo cleanly while the teacher holds controls.

---

## 3. File-by-File Change Map

| File | Action | Purpose |
| :--- | :--- | :--- |
| `vite.config.ts` | Modify | Read `package.json` version and inject `__APP_VERSION__` via `define`. |
| `src/vite-env.d.ts` | Create / Modify | Declare `declare const __APP_VERSION__: string;`. |
| `src/constants/appInfo.ts` | Create | Centralized app name, version, bundle ID, platform detector, and info metadata. |
| `src/utils/appSettingsStorage.ts` | Create | Persistent `AppSettings` storage (`themeMode`, `soundEnabled`, `demoFullscreenByDefault`, new-game defaults). |
| `src/index.css` | Modify | Add `@custom-variant dark (&:where(.dark, .dark *));` right below `@import "tailwindcss";`. |
| `src/App.tsx` | Modify | Default to `'saved'`, wire `AppSettings` + `.dark` class sync, 4-tab Light-first floating bottom dock (`Saved Games`, `Demo`, `Settings`, `Play`), wizard route (`'create_wizard'`), and fullscreen demo shell handling. |
| `src/components/SavedSettingsPanel.tsx` | Modify | Redesign into Light-first **`Saved Games`** hub with prominent **`+ Create Game`** CTA, `Import .json`, Display-Aware Launch Deck, and per-card `Edit`, `Export .json`, `Delete` actions. |
| `src/components/CreatePanel.tsx` | Modify | Refactor into 4-step Light-first **Create / Edit Game Wizard** (`Show & Theme → Teams & Rules → Puzzle Rounds → Wheel Builder`) with automatic in-app saving (`Save Game`) and zero default `.json` export buttons. |
| `src/components/SettingsPanel.tsx` | Create | Light-first **Settings & App Information** screen (theme toggle, audio, new-game defaults, demo fullscreen default, library tools, version & app info). |
| `src/components/TutorialDemoPanel.tsx` | Modify | Remove all "Click Here" SVG overlays; build **TV Fullscreen-by-Default Classroom Demo** with student-facing **How to Play** rules briefing + collapsible teacher demo controls. |
| `src/components/PlayPanel.tsx` | Minor check | Ensure `onBackToMenu` / `onGoToCreate` cleanly route back to `'saved'` / `'create_wizard'` and exit fullscreen cleanly when leaving. |
| `tests/appMenuFlow.test.tsx` | Modify | Update navigation tests for unified `Saved Games` default landing, 4-tab bottom dock, wizard save-to-app flow, Settings tab, and fullscreen Demo flow. |
| `tests/createPanel.test.tsx` | Modify | Update assertions from dark-only tabbed editor to Light-first 4-step wizard (`Show & Theme → Teams & Rules → Puzzle Rounds → Wheel Builder`) + automatic in-app save + removal of default `.json` export in wizard. |
| `tests/savedSettingsPanel.test.tsx` | Modify | Verify Light Mode surfaces, `+ Create Game` CTA, `Export .json` on saved cards, and dual-screen launch deck parity. |
| `tests/settingsPanel.test.tsx` | Create | Test theme switching (`Light` / `Dark` / `System`), settings persistence, version number display, and app info rendering. |
| `tests/tutorialDemoPanel.test.tsx` | Create | Test fullscreen-by-default demo mode, absence of `"CLICK HERE"` pointers, player-facing rules briefing, toggling rules card, and live demo play actions. |

---

## 4. Comprehensive Test Cases Specification

### Suite 1: Unified Navigation & `Saved Games` Hub (`TC-NAV-*`, `TC-SAVE-*`)
- **TC-NAV-01 (Default Landing):** Launching `<App />` at `/` renders the **`Saved Games`** screen directly (NOT Play stage, NOT Main Menu, NOT Create Wizard).
- **TC-NAV-02 (Bottom Dock Composition):** Floating bottom navbar renders exactly 4 destinations: **`Saved Games`**, **`Demo`**, **`Settings`**, **`Play`**. Neither a separate `Create` nav tab nor a `Menu` nav tab exists in the bottom navbar.
- **TC-NAV-03 (Create Entry Point):** Clicking **`+ Create Game`** inside `Saved Games` transitions to the 4-step Create Game Wizard and hides the floating bottom navbar so the wizard footer has unobstructed space.
- **TC-NAV-04 (Direct URL Bypass):** Visiting `/?view=tv` or `/?view=host` still bypasses `Saved Games` and mounts `PlayPanel` directly without the bottom navbar.
- **TC-SAVE-01 (Automatic In-App Save):** Completing the wizard and clicking **`Save Game`** persists the pack into `localStorage` (`classroom_wof_saved_packs_v1`), does NOT trigger a `.json` file download, returns to **`Saved Games`**, and renders the new game at the top of the library list.
- **TC-SAVE-02 (Edit Updates In Place):** Clicking **`Edit`** on an existing saved game opens the wizard populated with that game's title/teams/puzzles/wedges. Saving updates that exact entry in place (library count stays unchanged; updated title appears first).
- **TC-SAVE-03 (Opt-In `.json` Export from Saved Games):** Clicking **`Export .json`** on a saved game card invokes `downloadGamePackJson(entry.pack)`.
- **TC-SAVE-04 (`.json` Import to Library):** Importing a valid `.json` file via **`Import .json`** on `Saved Games` adds it to the in-app library and selects it in the Launch Deck.
- **TC-SAVE-05 (External Display Parity):** With `externalDisplayConnected === true`, the Launch Deck shows both **`Other Display Detected — Play Game`** and **`Play Here`**; when `false`, only **`Play Here`** appears.

### Suite 2: 4-Step Create Game Wizard (`TC-WIZ-*`)
- **TC-WIZ-01 (Exact Step Sequence):** Wizard progresses strictly in order: **Step 1 (`Show & Theme`) → Step 2 (`Teams & Rules`) → Step 3 (`Puzzle Rounds`) → Step 4 (`Wheel Builder`)** using `Next` and `Back` buttons.
- **TC-WIZ-02 (Step 1 Controls):** Supports starter pack loading, `#pack-title` editing, age preset selection, and illustrated TV Stage Theme selection.
- **TC-WIZ-03 (Step 2 Controls):** Supports adding/removing teams within `1..4` bounds, color swatches, `Paid Vowels` toggle + `#vowel-cost` numeric input, `Auto-Reveal First Letter`, and `Show Teacher Clue on TV`.
- **TC-WIZ-04 (Step 3 Validation & Preview):** Supports adding/editing/reordering/deleting puzzle rounds (min 1), uppercase phrase sanitization, live mini tile preview, and blocks advancing/saving with an accessible `role="alert"` message if no puzzle has letters `A–Z`.
- **TC-WIZ-05 (Step 4 Wheel & Final Save):** Renders live SVG wheel preview with `<path>` per slice, `Preschool Preset` / `Classic Preset`, add/remove slices (`6..16`), and shows **`Save Game`** (no default `Save .json` download button inside the wizard).
- **TC-WIZ-06 (Cancel Safety):** Clicking **`Cancel`** returns to `Saved Games` without corrupting or overwriting saved entries in `savedPacksStorage`.

### Suite 3: Light Mode & Dual-Theme System (`TC-THEME-*`)
- **TC-THEME-01 (Light Mode Default):** Fresh launch has `document.documentElement.classList.contains('dark') === false` and uses Light Mode surfaces (`bg-slate-50`, `bg-white`) across `App`, `Saved Games`, `Create Wizard`, and `Settings`.
- **TC-THEME-02 (Tailwind v4 Directive Check):** `src/index.css` declares `@custom-variant dark (&:where(.dark, .dark *));` directly below `@import "tailwindcss";` and contains zero `!important` light/dark inversion hacks.
- **TC-THEME-03 (Switch to Dark & Persist):** Selecting **`Dark`** in Settings adds `.dark` to `<html>`, persists `themeMode: 'dark'` to `classroom_wof_app_settings_v1`, and restores `.dark` on remount.
- **TC-THEME-04 (System Theme):** Selecting **`System`** follows `window.matchMedia('(prefers-color-scheme: dark)')` cleanly.

### Suite 4: Settings & Application Information (`TC-SET-*`)
- **TC-SET-01 (Version & App Info Rendering):** Settings screen displays App Name (`Wheel of Fortune`), Version (`v1.0.0` matching `package.json`), Bundle ID (`com.classroom.wheeloffortune`), runtime platform (`Web App` / `Android App`), and local offline storage notice.
- **TC-SET-02 (New Game Defaults Applied):** Changing `Default Stage Theme`, `Default Age Level`, or `Default Vowel Cost` in Settings and then clicking **`+ Create Game`** initializes the new wizard with those exact defaults.
- **TC-SET-03 (Sound Sync):** Toggling Sound Effects in Settings updates both `AppSettings` and `soundEngine.setEnabled(...)`.
- **TC-SET-04 (Demo Fullscreen Toggle):** Toggling `Open Demo in Fullscreen TV Mode by Default` persists and controls whether entering `Demo` launches in full-viewport TV mode or embedded view.
- **TC-SET-05 (Safe Inline Reset):** Resetting preferences uses an inline two-tap confirmation (never `window.confirm` or `window.alert`).

### Suite 5: Classroom Fullscreen TV Demo (`TC-DEMO-*`)
- **TC-DEMO-01 (No Click-Here Hand-Holding):** Demo screen contains ZERO `"CLICK HERE"`, `"CLICK 'N' HERE"`, or pulsing arrow pointer text/overlays.
- **TC-DEMO-02 (Fullscreen TV Default):** Entering `Demo` with default settings mounts in full-viewport TV mode (`fixed inset-0` / `h-[100dvh] w-screen`), hiding the floating bottom navbar and top brand strip.
- **TC-DEMO-03 (Player Rules Classroom Briefing):** Displays student-facing classroom game rules (`Spin the Wheel`, `Call Out a Consonant`, `Buy a Vowel`, `Solve the Puzzle`) readable as a classroom briefing, with a **`Start Demo Round`** button that reveals the live `PhaserStage`.
- **TC-DEMO-04 (Toggle Rules & Fullscreen Controls):** Teacher toolbar allows reopening **`Player Rules`**, toggling browser **`Fullscreen`**, awarding **`Correctly Guessed (+500)`**, marking **`Wrong (-200)`**, revealing a **`Hint`**, advancing rounds, and **`Exit Demo`** back to `Saved Games`.
- **TC-DEMO-05 (Embedded Fallback When Preference Off):** When `demoFullscreenByDefault` is set to `false` in Settings, `Demo` opens inline with a **`Go Fullscreen TV`** button to expand on demand.

### Suite 6: Existing Regressions (`TC-REG-*`)
- `tests/savedPacksStorage.test.ts` — 100% pass (storage format remains backward compatible!).
- `tests/androidPresenterBridge.test.tsx` — 100% pass (Android dual-screen auto-switch and message relay untouched!).
- `tests/appLogoAndIcons.test.ts` — 100% pass (logo assets & Android icons untouched!).
- `tests/mainMenuPanel.test.tsx` — Retain file or cleanly deprecate only if explicitly requested; keep passing.

---

## 5. Verification Plan

Run every gate below before considering implementation complete:

### Automated Gates
1. **TypeScript Static Check (Lint):**
   ```bash
   npm run lint
   ```
   *Pass criteria:* Exit code `0`, zero TypeScript errors or unused imports.
2. **Unit & Component Test Suite:**
   ```bash
   npm test
   ```
   *Pass criteria:* 100% of web/React/storage/bridge suites pass. *(Note: `tests/androidBuild.test.ts` test `C3` checks for a locally compiled `android/app/build/outputs/apk/debug/app-debug.apk` binary and is only expected to pass after running `npm run android:apk` in an environment with Android SDK installed.)*
3. **Production Bundle Verification:**
   ```bash
   npm run build
   ```
   *Pass criteria:* Clean Vite production bundle in `dist/`, zero warnings about broken asset imports or missing globals.

### Manual Browser & Responsive QA Checklist
- [ ] **Desktop (1440×900) — Light Mode:** Verify crisp contrast on `Saved Games`, all 4 steps of `Create Game Wizard`, and `Settings`. Check zero horizontal scrollbars, zero clipped labels, and clean bottom clearance above the floating dock.
- [ ] **Mobile Touch (390×844) — Light & Dark Modes:** Verify every interactive button is `≥ 44px` tall, bottom dock stays centered and respects `env(safe-area-inset-bottom)`, wizard bottom bar does not collide with inputs, and switching Light ↔ Dark in Settings updates every surface cleanly without dark-on-dark or white-on-white contrast bugs.
- [ ] **Wizard End-to-End:** Click `+ Create Game` → fill Steps 1, 2, 3, 4 → click `Save Game` → confirm NO `.json` download prompt fires → confirm new game appears in `Saved Games` → reload browser → confirm game persists → click `Export .json` on that card → confirm valid `.json` file downloads.
- [ ] **Classroom TV Demo:** Click `Demo` in bottom dock → confirm full-viewport TV mode opens immediately with the student-facing **How to Play** rules card → click `Start Demo Round` → spin wheel, pick consonant, buy vowel, solve puzzle → click `Player Rules` to verify it reopens cleanly → click `Fullscreen` button → click `Exit Demo` to return smoothly to `Saved Games`.
- [ ] **Play Stage Regression:** Launch a saved game via `Play` → confirm pure Phaser 16:9 stage renders with zero HTML overlays or bottom dock bleed-through, sound works, and returning from Play lands cleanly back on `Saved Games`.

---

## 6. General Engineering Instructions & Guardrails

1. **No Inline Styles or Extra CSS Files:** Use Tailwind CSS v4 utilities in JSX and keep global rules solely in `src/index.css`. For dynamic team/wedge colors, render SVG `<circle>`/`<rect>` fills rather than inline `style={{ backgroundColor }}`.
2. **Never Use Browser Dialogs:** Never call `window.alert()`, `window.confirm()`, `window.prompt()`, or `window.open()` (breaks iframe & Capacitor WebView UX). Always use inline confirmation states or status banners (`role="status"` / `role="alert"`).
3. **Preserve Pure Phaser Play Mode:** Do NOT render the floating bottom navbar or HTML chrome over active `PlayPanel` single-screen or TV stage views (`activePanel === 'play'`).
4. **Backward-Compatible Local Storage:** Keep `SAVED_PACKS_STORAGE_KEY` (`classroom_wof_saved_packs_v1`) and `GamePack` `schemaVersion: 1` strictly compatible so existing saved teacher packs and exported `.json` files continue loading seamlessly.
5. **Dual-Theme Contrast Discipline:** Every surface, border, input, badge, and button in HTML views MUST specify both Light Mode default classes and `dark:*` pairs. Never leave hardcoded `text-white` on a Light Mode white card or hardcoded `bg-slate-950` inputs inside a Light Mode form without `bg-white dark:bg-slate-950`.
6. **Touch & Mobile Ergonomics:** Keep `min-h-[44px]`, `touch-manipulation`, `select-none`, `active:scale-[0.97]`, and `env(safe-area-inset-*)` padding across all interactive controls, with `pb-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))]` on all pages where the floating bottom dock is visible.
7. **Fullscreen API Safety:** Wrap `requestFullscreen()` and `exitFullscreen()` in feature checks and `.catch(() => {})` so unsupported mobile browsers or sandboxed iframes fall back silently to full-viewport CSS (`fixed inset-0 h-[100dvh] w-screen`) without console errors.
8. **Typography & Anti-Clutter Restraint:** Preserve the project's configured `Fredoka` (display), `Plus Jakarta Sans` (body), and `JetBrains Mono` (`tabular-nums`) fonts. Render metadata as clean unboxed text with `·` separators rather than pill-badge clusters.
9. **Clean Execution Discipline:** Update or add Vitest tests alongside each phase rather than leaving test fixes to the end. Run `npm run lint`, `npm test`, and `npm run build` as the final verification gate before concluding implementation.
