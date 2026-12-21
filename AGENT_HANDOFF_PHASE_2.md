# Orchestrator Handoff (Phase 2): 100% Phaser Host Menu, Spotlight Roulette Layout & Unified Podium Scores

> **Document Purpose:** Implementation spec, verification plan, test plan, and copy-paste handoff command for Phase 2 of **Classroom Wheel of Fortune (Phaser.js + React + Vite)**.
> **Rule:** Keep the 2× HiDPI (`STAGE_RENDER_SCALE = 2`, `2560×1440` backing canvas, `addText()` supersampling) work intact across every new Phaser UI element!

---

## 1. Orchestrator Rules & Non-Negotiable Requirements

1. **Pure Phaser.js Play Mode — Move the Host Menu Into Phaser (HTML Only for Create Mode)**
   - **Create Mode (`CreatePanel.tsx`)** is the **ONLY** panel allowed to render HTML UI.
   - **Play Mode (`PlayPanel.tsx`)** MUST render **100% of its visible UI inside Phaser.js**:
     - The floating corner **Host Menu trigger button** (top-left on canvas) MUST be a Phaser interactive button (with hover/press bounce).
     - The **Teacher Host Menu** itself MUST be rendered natively in Phaser.js (using a dedicated Phaser container at high depth `depth: 60+` or a parallel `Phaser.Scene` launched over `ClassroomWheelScene`), with smooth animated entrance/exit (`Back.easeOut` / `Quad.easeIn`), dimmed canvas backdrop (`pointerdown` closes menu & blocks clicks to game objects underneath), and crisp `STAGE_RENDER_SCALE` (`2×`) text.
     - The **JSON Drag-and-Drop Overlay** and **Load Status Toast** MUST also be rendered inside Phaser.js (triggered via methods on `PhaserStageHandle`).
     - The **ONLY** HTML element permitted inside `PlayPanel.tsx` is a single hidden `<input type="file" accept=".json,application/json" className="hidden" />` used strictly to invoke the browser's native file picker when the Phaser `"Load .json Pack"` button is clicked (plus the drag/drop listeners on the root canvas container).
   - Remove `src/components/HostMenuDrawer.tsx` once all its controls are ported into Phaser.

2. **Roulette Spotlight Layout — Collapse/Shrink Puzzle, Hints & Points During Roulette Time**
   - Currently, the Puzzle Board (`bh: 240`), Clue bar, and full-size Team Podiums stay permanently expanded, cramping the Roulette Wheel down to `radius: 128`.
   - Implement a **dynamic spotlight layout** that animates smoothly between **Roulette Time** and **Letter Time**:
     - **During Roulette Time (`WHEEL_ACTIVE` & while spinning)**:
       - **Puzzle Board collapses/shrinks smoothly** into a compact top strip (`scale ~0.58–0.64`, tucked high under the top marquee around `y: 56..162`) so the class can still glance at letter progress without stealing stage height.
       - **Clue/Hint bar collapses/hides** smoothly (`alpha: 0`, collapsed height) during Roulette Time so the wheel has full visual breathing room.
       - **Team Points Podiums compact down** smoothly (`scale ~0.82`, tucked lower near `y: 668`) so they stay readable while giving the wheel center-stage dominance.
       - **Roulette Wheel becomes BIG & THE HIGHLIGHT**: Scale up the Roulette Wheel geometry substantially (outer rim radius `~195–208px`, slice radius `~180–192px`, large readable slice labels `18–26px`, prominent glowing `SPIN!` hub `radius ~46`, plus a **radiant animated spotlight glow / rotating sunburst rays** behind the wheel!). Center it prominently at `(640, 392)`!
     - **During Letter Time (`LETTERS_ACTIVE`) & Round Solved (`ROUND_SOLVED`)**:
       - As the giant Roulette Wheel swings off-stage (`SWINGING_TO_LETTERS`), simultaneously tween:
         - **Puzzle Board** expands smoothly back to full hero size (`scale: 1.0`, full width/height) and smoothly reveals the **Clue/Hint bar** (when `showClue` is enabled).
         - **Team Points Podiums** expand smoothly back up (`scale: 1.0`, `y: 652`) so score awards and floating `+points!` bursts stand out.
         - **Phaser A–Z Letter Board** swings into the lower-center zone (`y: 448`) right beneath the expanded Puzzle Board.
       - When returning to Roulette Time (`SWINGING_TO_WHEEL`), mirror the exact synchronized choreography: Letter Board swings out → Puzzle Board & Clue smoothly collapse/shrink + Podiums compact → Giant Spotlight Roulette Wheel swings back into center stage!
     - Provide a clean in-canvas toggle button on the collapsed puzzle strip (or `Tab`) if the teacher wants to peek/expand letters anytime.

3. **Fix Team Points Color Inconsistency ("Red Stars" Bug)**
   - **Root Cause Found in `src/phaser/ClassroomWheelScene.ts` (lines 1674 & 1697–1702)**:
     - Currently, `isActive` flips the podium body from dark navy (`0x0f172a`) to white (`0xffffff`) and flips `scoreText` color from yellow (`#FACC15`) to dark navy (`#0F172A`). Because Team 1 (`Red Stars`) starts active, its points look black/navy while `Blue Rockets` and `Green Frogs` have yellow/gold points.
   - **Required Fix**:
     - **ALL teams (active AND inactive) MUST use the exact same podium card base and score color** (e.g., deep studio navy card `0x0f172a` with bright crisp golden-yellow `#FACC15` points text on every team—never inverting the active team's score color!).
     - Communicate the active turn using **non-color-inverting highlights**: a thick glowing golden border (`0xfacc15`), subtle outer spotlight halo, slightly larger scale (`1.05`), and the bouncing `"YOUR TURN!"` plaque above the active team's podium.

---

## 2. Current Codebase Reference Map

| File | Current State | Phase 2 Action |
| --- | --- | --- |
| `src/components/HostMenuDrawer.tsx` | HTML/React slide-over menu + HTML floating corner button. | **Port all controls to Phaser (`HostMenuOverlay` / `HostMenuScene`), then delete this HTML component.** |
| `src/components/PlayPanel.tsx` | Mounts `PhaserStage`, `HostMenuDrawer`, HTML drag-drop banner, and HTML toast notice. | Remove `HostMenuDrawer`, HTML drag-drop overlay, and HTML toast. Keep only the full-screen container, drag/drop event listeners, hidden `<input type="file">`, keyboard shortcuts, and `PhaserStage` bindings. |
| `src/components/PhaserStage.tsx` | Mounts `Phaser.Game` at `2560×1440` (`STAGE_RENDER_SCALE = 2`) with `ClassroomWheelScene`. | Forward Host Menu state/callbacks (`isHostMenuOpen`, `teacherPrompt`, `soundEnabled`, `isFullscreen`, `isDraggingJson`, `loadNotice`, and all menu action handlers) into Phaser. |
| `src/phaser/ClassroomWheelScene.ts` | `1280×720` logical world scaled `2×` via `cameras.main.setZoom(2)`. Has small wheel (`r=128`), permanently expanded puzzle board (`bh=240`), inverted active team score color. | 1) Enlarge Roulette Wheel (`r ~200`) + add animated spotlight glow behind wheel.<br>2) Make Puzzle Board, Clue bar, and Team Podiums dynamically tween between **Roulette Focus** (compact/collapsed) and **Letter Focus** (expanded).<br>3) Unify team score text color (`#FACC15` on dark navy body) across all teams.<br>4) Add Phaser Host Menu trigger button, Phaser 2-column Teacher Host Menu modal, Phaser Drag-Drop overlay, and Phaser Toast banner (all using `addText` at `resolution: STAGE_RENDER_SCALE`). |
| `src/phaser/HostMenuOverlay.ts` *(recommended new module)* | Does not exist yet. | Clean modular Phaser UI controller instantiated inside `ClassroomWheelScene` (at `depth: 50–70`) so `ClassroomWheelScene.ts` stays readable and maintainable. |
| `src/components/CreatePanel.tsx` | HTML Teacher Game Builder with `.json` save/load. | **Keep as HTML/React** (no regression). |

---

## 3. Detailed Phaser Architecture & Visual Spec

### 3.1 Coordinated Stage Focus Geometry (`1280×720` Logical World)

| Stage Element | Roulette Time (`WHEEL_ACTIVE` / Spinning) | Letter Time (`LETTERS_ACTIVE` / `ROUND_SOLVED`) |
| --- | --- | --- |
| **Top Marquee Bar** | `y: 10..48` (`scale: 1`) | `y: 10..48` (`scale: 1`) |
| **Puzzle Board Container** *(anchor top-center `(640, 58)`)* | **Compact / Collapsed:** `scale: 0.56`, `y: 56` (occupies `y: 56..168`), **Clue bar collapsed (`alpha: 0`, hidden)** so tiles remain readable as a sleek status bar. | **Expanded Hero:** `scale: 1.0`, `y: 62` (occupies `y: 62..302`), **Clue bar smoothly fades in** (`alpha: 1`) when `showClue === true`. |
| **Spotlight Roulette Wheel** | **Hero Centerpiece:** Outer rim radius **`202px`** (slice radius `188px`), centered at `(640, 392)` (spans `y: 188..596`), backed by a soft **rotating golden starburst/spotlight aura** (`alpha: 0.28`), 24 chasing bulbs, large `SPIN!` hub (`r=46`), large readable slice text (`16px–26px`). | Swings off-stage lower-left (`x: -140, y: 580, angle: -38, scale: 0.82, alpha: 0, visible: false`). Spotlight aura fades out. |
| **Phaser A–Z Letter Board** | Swings off-stage lower-right (`x: 1420, y: 580, angle: 32, scale: 0.86, alpha: 0, visible: false`). | Centered at `(640, 444)` (`960 × 244`, `scale: 1, alpha: 1`), crisp chunky A–Z tiles directly beneath the expanded Puzzle Board. |
| **Team Points Podiums** | **Compact Strip:** `scale: 0.84`, centered vertically at `y: 668` (spans `y: 628..708`). **Unified `#FACC15` points color on ALL teams.** | **Full Podiums:** `scale: 1.0`, centered vertically at `y: 652` (spans `y: 604..700`). **Unified `#FACC15` points color on ALL teams.** |
| **Phaser Corner Menu Button** | Top-left `(38, 34)`, `depth: 50`, rounded cartoon icon badge (`44×44`) with 3 hamburger bars + subtle `"MENU"` tooltip on hover. | Same position `(38, 34)`, `depth: 50`. |

> **Important Pivot Tip:** Anchor `boardContainer` at `(640, 62)` (drawing its children relative to `x: -bw/2..+bw/2, y: 0..bh`) and `podiumsContainer` at `(640, 652)` (drawing podium cards relative to `0, 0`). That way, tweening `boardContainer.scale` (`1.0 <-> 0.56`) and `podiumsContainer.scale` (`1.0 <-> 0.84`) + `y` (`652 <-> 668`) scales cleanly from center-top / center-bottom with **zero position jump or clipping**!

### 3.2 Pure Phaser Teacher Host Menu (`src/phaser/HostMenuOverlay.ts`)
Build a crisp, zero-scrollbar **2-Column Phaser Studio Overlay (`960 × 580`, centered at `640, 360`, `depth: 65`)** rendered entirely with Phaser `Graphics`, `Container`, and `addText(..., { resolution: STAGE_RENDER_SCALE })`:
- **Full-Stage Input-Blocking Dimmer (`1280 × 720`, `0x020617`, `alpha: 0.72`, `depth: 60`)**: Interactive so clicking outside closes the menu AND clicks cannot leak through to the wheel, letters, or podiums underneath.
- **Header Row**: `"TEACHER HOST MENU"` + Pack Title + `Round X / Y` + crisp `"✕ CLOSE (Esc)"` Phaser button.
- **Left Column (`width: 440`)**:
  1. **Private Host Answer Box** (amber-bordered dark plaque): Category + Full Puzzle Phrase + Live Teacher Status Prompt. *(Only instantiated/visible while menu is open so it never leaks onto the TV stage!)*
  2. **Round Controls**: `← Prev Round`, `Next Round →`, `Award Solve (+500)`, `Reveal 1 Hint Letter (N left)`, `Show/Hide Clue`, `Swing Wheel / Letters (Tab)`.
  3. **Live Stage Theme Picker**: 4 colorful Phaser theme chips (`Carnival`, `Jungle`, `Ocean`, `Space`) with active golden highlight.
- **Right Column (`width: 440`)**:
  1. **Teams & Live Score Control** (1–4 rows): Team color swatch + clickable team name (sets active turn, shows `"TURN"` badge) + live score (`#FACC15`) + interactive `-100` and `+100` Phaser buttons + `"Reset Scores"` button.
  2. **Settings & Audio Toggles**: `Require Spin: ON/OFF`, `Sound: ON/OFF`, `Fullscreen TV`.
  3. **Pack & Navigation Actions**: `"Load .json Settings Pack"` (triggers hidden `<input type="file">`) and `"← Back to Create Mode"`.
- **Every Phaser menu button** must have `useHandCursor: true`, hover brightness/scale feedback, and disabled styling when unavailable (e.g., `Prev Round` on Round 1, `Award Solve` when already solved).

### 3.3 Phaser Drag-Drop Overlay & Toast Banner (`depth: 75`)
- **Drag-Drop Overlay**: Shown in Phaser while dragging a `.json` file over the window (`"Drop your .json game pack anywhere to load!"`).
- **Toast Banner**: Crisp rounded Phaser notification at bottom-center (`y: 676`) auto-fading after 4s for JSON load success/errors.

---

## 4. Verification Plan

Every change MUST pass all 5 verification gates before completion:

### Gate A — Build, Lint & HiDPI Preservation
1. `npm run lint` (`tsc --noEmit`) passes with **0 errors**.
2. `npm run build` passes with **0 errors**.
3. `STAGE_RENDER_SCALE = 2` (`2560×1440` backing canvas, `cameras.main.setZoom(2)`, `resolution: STAGE_RENDER_SCALE` on ALL new Phaser text objects—including every label inside the Phaser Host Menu!) is preserved.

### Gate B — Zero-HTML Play Mode DOM Audit
1. Inspect `PlayPanel.tsx` and rendered Play Mode DOM: confirm **ZERO visible HTML elements** exist in Play Mode (no `<button>`, no `<header>`, no HTML drawer, no HTML toast, no HTML drop overlay)—ONLY the Phaser `<canvas>` mount div and the hidden `<input type="file" className="hidden" />`.
2. Confirm `HostMenuDrawer.tsx` is deleted (not imported anywhere).
3. Confirm Create Mode (`CreatePanel.tsx`) still renders its full HTML settings studio with `.json` export/import intact.

### Gate C — Roulette Spotlight & Collapse/Expand Choreography Audit
1. In `WHEEL_ACTIVE`: confirm the Roulette Wheel is dramatically larger (`outer radius >= 195px`) with spotlight aura/glow, the Puzzle Board is smoothly scaled down to its compact top strip (`scale ~0.56–0.64`) with Clue hidden, and Team Podiums are compacted at the bottom with **zero overlap** between Puzzle Board, Wheel, and Podiums.
2. On playable spin completion (`SWINGING_TO_LETTERS` → `LETTERS_ACTIVE`): confirm Roulette swings off-stage while Puzzle Board smoothly expands to `scale: 1.0`, Clue fades in (if enabled), Team Podiums expand to `scale: 1.0`, and Phaser A–Z Letter Board swings in cleanly underneath—still with **zero overlap**.
3. After letter resolution (`SWINGING_TO_WHEEL` → `WHEEL_ACTIVE`): confirm Letter Board swings out, Puzzle Board & Clue smoothly collapse back to compact strip, Podiums compact, and Giant Roulette swings back into spotlight center stage.

### Gate D — Unified Team Points Color Audit
1. Verify across all 1–4 teams (including `Red Stars` when active on Round 1) that **every team's `PTS` score text renders in the exact same color** (`#FACC15` on dark studio body) whether active or inactive.
2. Verify active team distinction remains crystal clear via golden border/glow + `"YOUR TURN!"` plaque + subtle scale lift.

### Gate E — Phaser Host Menu Functional Audit
1. Verify clicking the Phaser corner Menu button or pressing `M`/`Esc` opens/closes the Phaser Host Menu cleanly.
2. Verify clicks inside the open Phaser Host Menu NEVER pass through to the wheel, letters, or podiums underneath.
3. Verify every single control in the Phaser Host Menu executes its real action (Load `.json`, Theme switch, Prev/Next Round, Award Solve, Hint Letter, Clue toggle, Swing toggle, Team turn switch, `-100`/`+100`, Reset Scores, Require Spin, Sound, Fullscreen, Back to Create Mode).

---

## 5. Test Plan

| ID | Test Case | Steps | Expected Result |
| --- | --- | --- | --- |
| **TC-201** | Zero-HTML Play DOM | Open Play Mode and inspect DOM tree under `PlayPanel`. | Only the Phaser canvas container and hidden `<input type="file">` exist; zero HTML buttons, menus, or toasts. |
| **TC-202** | Roulette Spotlight Scale & Collapse | Load Play Mode (`WHEEL_ACTIVE`). | Roulette Wheel is giant & centered with spotlight glow; Puzzle Board is compact at top with Clue hidden; Team Podiums are compact at bottom; zero visual overlap. |
| **TC-203** | Unified Team Score Colors | Observe `Red Stars` (active), `Blue Rockets`, and `Green Frogs` on Round 1, then click `Blue Rockets` podium to switch turns. | ALL teams display points in the exact same `#FACC15` gold color on dark podium cards at all times; golden border + `"YOUR TURN!"` smoothly moves to `Blue Rockets`. |
| **TC-204** | Spin → Expand Puzzle + Swing to Letters | Click giant `SPIN!` hub (or press `Space`) and land on a `POINTS` wedge. | Giant Roulette swings off-stage; Puzzle Board smoothly expands to full size; Clue appears; Team Podiums expand; Phaser A–Z Letter Board swings in below the Puzzle Board. |
| **TC-205** | Letter Guess → Collapse Puzzle + Swing to Roulette | Click a Phaser letter tile (or press `A–Z`). | Tile flips with stars (or miss animation); Letter Board swings out; Puzzle Board & Clue smoothly collapse back; Podiums compact; Giant Spotlight Roulette swings back in. |
| **TC-206** | Turn-Ending Wedges Stay in Roulette Focus | Land on `SKIP_TURN`, `OOPS_HALF`, or `BANKRUPT`. | Stage stays in Roulette Spotlight mode (giant wheel stays centered, puzzle stays compact), turn advances with consistent score colors. |
| **TC-207** | Phaser Host Menu Open/Close & Input Isolation | Click Phaser top-left Menu button; click around menu panel and backdrop; press `M` and `Esc`. | Phaser 2-column Host Menu pops in smoothly; clicking menu or dimmer does NOT spin wheel or click podiums behind it; `Esc`/`M`/backdrop/`✕` closes cleanly. |
| **TC-208** | Private Answer Privacy | Close Host Menu and inspect stage; then open Host Menu. | Puzzle answer is completely hidden when menu is closed, and clearly readable inside the Phaser Host Menu's Host-Only box when open. |
| **TC-209** | Phaser Menu — Round, Hint, Clue & Solve Actions | Inside Phaser Host Menu test `Next Round`, `Prev Round`, `Reveal 1 Hint Letter`, `Show/Hide Clue`, `Award Solve (+500)`. | All actions update Phaser stage immediately; `Award Solve` closes menu (or reveals board) and launches full confetti celebration with expanded Puzzle Board. |
| **TC-210** | Phaser Menu — Teams & Score Controls | Inside Phaser Host Menu click a team row, click `+100`, `-100`, and `Reset Scores`. | Active team switches, scores update both inside menu and on stage podiums (with floating `+100!` animation), Reset zeroes all scores. |
| **TC-211** | Phaser Menu — Theme, Audio, Spin Rule & Fullscreen | Inside Phaser Host Menu toggle themes (`Carnival`/`Jungle`/`Ocean`/`Space`), `Sound`, `Require Spin`, and `Fullscreen TV`. | Backdrop/particles swap live, audio mutes/unmutes, spin rule updates, fullscreen toggles cleanly. |
| **TC-212** | Phaser Menu — Load `.json` & Drag-Drop | Click Phaser `"Load .json Settings Pack"` button to open file picker, AND drag-drop a `.json` file onto the canvas. | Phaser drag-drop banner appears while dragging; valid `.json` loads pack and shows Phaser success toast; invalid `.json` shows Phaser error toast without crashing. |
| **TC-213** | Phaser Menu — Back to Create Mode (HTML Only There) | Click `"← Back to Create Mode"` inside Phaser Host Menu, edit pack, click `"Play on TV Stage"`. | Create Mode opens cleanly in HTML/React; returning to Play restores pure Phaser TV stage with edited pack. |
| **TC-214** | HiDPI Crispness & Rapid Input Guard | Check menu text & giant wheel text sharpness on Retina/HiDPI display; spam `Space`/clicks during collapse/expand transitions. | All text is 2× supersampled crisp (zero blur); rapid clicks during transitions never freeze or desync collapsed/expanded states. |

---

## 6. Commands & Prompt to Pass to the Next Agent

### Option A — Copy-Paste Agent Handoff Prompt
Pass the block below directly to the next coding agent:

```text
You are executing Phase 2 of the Classroom Wheel of Fortune (Phaser.js + React + Vite) application.

Read `/AGENT_HANDOFF_PHASE_2.md` in full before editing any files and implement every requirement:

1. Pure Phaser Play Mode (Move Host Menu to Phaser): Replace the HTML `HostMenuDrawer.tsx` (and HTML corner menu button, HTML drag-drop overlay, and HTML load toast in `PlayPanel.tsx`) with native Phaser.js graphics UI (e.g., `src/phaser/HostMenuOverlay.ts` rendered inside `ClassroomWheelScene` with `STAGE_RENDER_SCALE = 2` crisp text). Delete `HostMenuDrawer.tsx`. Only Create Mode (`CreatePanel.tsx`) should render HTML UI—keep only a hidden `<input type="file">` in `PlayPanel.tsx` to trigger OS `.json` selection.
2. Roulette Spotlight Layout: During Roulette Time (`WHEEL_ACTIVE` & spinning), smoothly collapse/shrink the Puzzle Board into a compact top strip, hide/collapse the Clue bar, compact the bottom Team Podiums, and make the Roulette Wheel MUCH larger (`outer radius ~200px`) and the glowing centerpiece of the stage. When swinging to Letter Time (`LETTERS_ACTIVE`) or `ROUND_SOLVED`, smoothly expand the Puzzle Board, Clue bar, and Team Podiums back to full prominence alongside the Phaser A–Z Letter Board.
3. Fix Team Points Color Bug: In `ClassroomWheelScene.ts` (`rebuildTeamPodiums`), stop inverting the active team's podium card/score color so `"Red Stars"` (and every active team) uses the exact same golden `#FACC15` points color on dark podium cards as all other teams, highlighting the active team only via golden border/glow, scale, and the `"YOUR TURN!"` plaque.
4. Preserve the 2× HiDPI (`2560×1440`, `STAGE_RENDER_SCALE = 2`, `addText`) rendering across all existing and new Phaser elements.
5. Run `npm run lint && npm run build` and verify every test case (`TC-201` through `TC-214`) in `/AGENT_HANDOFF_PHASE_2.md`.
```

### Option B — Verification CLI Command Snippet
```bash
# Confirm HostMenuDrawer is removed, TypeScript passes, production build succeeds, and dev server is live
test ! -f src/components/HostMenuDrawer.tsx && npm run lint && npm run build && curl -sS -o /dev/null -w "DEV_SERVER_HTTP_%{http_code}\n" http://127.0.0.1:3000
```
