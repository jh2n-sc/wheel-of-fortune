# Orchestrator Handoff: Full-Graphics Phaser Play Mode & Animated Roulette/Letter Swap

> **Document Purpose:** Implementation spec, verification plan, test plan, and copy-paste handoff command for delegating the next phase of the **Classroom Wheel of Fortune (Preschool–Elementary TV Game Show)** to an executing coding agent.

---

## 1. Orchestrator Rules & Non-Negotiable Requirements

1. **Full-Graphics Play Mode (Zero HTML Clutter)**
   - Play Mode MUST fill the entire viewport (`100vw × 100vh`) with the animated **Phaser.js** TV game show canvas.
   - Remove the exposed HTML Teacher Control Dock, persistent top React header bar in Play Mode, and all raw HTML button grids/panels from the visible TV stage.
   - Every core live-show interaction (spinning the wheel, picking letters A–Z, selecting/switching active team podiums, viewing category/clue/scores, celebrating round wins) MUST be rendered inside **Phaser.js** with colorful, bouncy, kid-friendly animations.

2. **Compact Host Menu (No Button Clutter on Stage)**
   - Replace scattered utility buttons with a **single unobtrusive floating menu button** in one corner (e.g., top-left or top-right icon button, also toggled with `M` or `Escape`).
   - Clicking the menu button opens a clean slide-over / popover **Teacher Host Menu** containing all administrative controls:
     - Load `.json` Settings Pack (file picker + drag-and-drop onto stage)
     - Switch Stage Theme live (`Sunny Carnival`, `Jungle Safari`, `Under the Sea`, `Space Adventure`)
     - Round controls (`Previous Round`, `Next Round`, `Award Solve (+500)`, `Reveal 1 Hint Letter`, `Show/Hide Clue`)
     - Team controls (click team to set active turn, `+100` / `-100` manual score adjustment, `Reset Scores`)
     - Rules/Audio toggles (`Require Spin Before Consonant`, `Sound On/Off`, `Fullscreen TV`)
     - Navigation (`Back to Create Mode`)
   - Note: Keep the puzzle answer visible **only** inside the Teacher Host Menu (never printed in HTML on the TV screen where kids can read it!).

3. **Animated Roulette-to-Letters Stage Swap (Swing Choreography)**
   - The **Roulette Wheel** and the **Interactive A–Z Letter Board** MUST NOT permanently crowd the screen at the same time.
   - After a team spins and lands on a playable wedge (`POINTS`, `FREE_LETTER`, `DOUBLE_POINTS`):
     1. Show the celebratory wedge callout pop-up.
     2. **Swing Out Roulette**: Animate the roulette wheel smoothly off-stage using a playful pendulum/arc swing animation (rotation + arc translation + subtle scale down, `Back.easeIn` or `Cubic.easeIn`, ~450–550ms).
     3. **Swing In Letters**: Immediately swing/spring a colorful, oversized **Phaser.js Interactive A–Z Letter Board** into that exact stage zone (`Back.easeOut`, ~450–550ms) so the teacher (or kids pointing at the TV) has a big, joyful graphical alphabet right on stage.
   - After a letter is chosen (via clicking a Phaser letter tile or typing `A–Z` on the keyboard):
     1. Trigger the puzzle board letter-flip & star-burst animation (or gentle miss bounce/callout).
     2. **Swing Out Letters**: Swing the Phaser A–Z Letter Board off-stage (~400ms).
     3. **Swing In Roulette**: Swing the Roulette Wheel smoothly back onto center stage (~450ms, `Back.easeOut`) ready for the next spin!
   - If the wheel lands on a turn-ending wedge (`SKIP_TURN`, `OOPS_HALF`, `BANKRUPT`), keep the roulette on stage (no letter swap), play the callout + mascot reaction, switch active team podium, and remain ready to spin.
   - Provide a clean shortcut (`Tab` or a small in-canvas `"Letters"` / `"Wheel"` icon cue when `requireSpin` is off or when guessing a free vowel) so the teacher can also swing the Letter Board in on demand without spinning if desired.

---

## 2. Current Codebase Reference Map

| File | Current Role | Expected Change in This Phase |
| --- | --- | --- |
| `src/App.tsx` | Switches between `create` and `play` panels with a persistent top header bar. | Hide top React `<header>` when `activePanel === 'play'` so Play Mode is 100% full-viewport (`h-screen w-screen overflow-hidden`). |
| `src/components/PlayPanel.tsx` | Renders Play header bar, `PhaserStage`, and a large HTML Teacher Control Dock underneath. | Remove HTML header bar and HTML Teacher Dock/letter pad. Mount full-viewport `PhaserStage` (`100vw × 100vh`) + single corner **Host Menu** trigger & slide-over drawer + drag-and-drop `.json` handler. |
| `src/components/PhaserStage.tsx` | Mounts `Phaser.Game` (`1280×720`, `Phaser.Scale.FIT`) and forwards state/events. | Expand container to `w-full h-full` (full viewport), wire new scene callbacks (`onLetterClick`, `onTeamPodiumClick`, `onNextRoundClick`), and expose `swingToLetters()` / `swingToWheel()` triggers. |
| `src/phaser/ClassroomWheelScene.ts` | Phaser 3 scene with 4 themes, owl host, spinning wheel, puzzle board, podiums, and confetti. | Refactor stage layout to give the Puzzle Board prominence at top/center-top, add a dedicated **Phaser Interactive A–Z Letter Board container**, implement **pendulum/arc swing-out & swing-in choreography** between `wheelRoot` and `letterBoardContainer`, make team podiums clickable on canvas, and add a Phaser `"NEXT ROUND"` celebratory button on Round Solved. |
| `src/components/CreatePanel.tsx` | Teacher Game Builder with `.json` export/import. | Keep intact (no regression to Create workflow or `.json` schema). |
| `src/types/gamePack.ts` | `GamePack` schema, `parseGamePackJson()`, `downloadGamePackJson()`. | Keep schema backwards-compatible (`schemaVersion: 1`). |
| `src/data/presets.ts` | 4 generated stage artworks (`stage_carnival_kids`, `stage_jungle_kids`, `stage_ocean_kids`, `stage_space_kids`), `mascot_host_owl`, sample packs. | Reuse all existing imported local assets (never add broken external image URLs). |
| `src/utils/sound.ts` | Web Audio API synthesized sound engine. | Add optional gentle cartoon `"whoosh"` / swing sound effect (`playSwingWhoosh()`) for the roulette ↔ letter-board swap. |

---

## 3. Target Phaser Stage Architecture & State Machine

### 3.1 Stage Visual Sub-States (`StageViewMode`)
```ts
type StageViewMode =
  | 'WHEEL_ACTIVE'
  | 'SWINGING_TO_LETTERS'
  | 'LETTERS_ACTIVE'
  | 'SWINGING_TO_WHEEL'
  | 'ROUND_SOLVED';
```

### 3.2 Recommended 1280×720 Stage Layout (Balanced & Uncluttered)
- **Top Marquee (`y: 12..56`)**: Pack Title + Round Indicator.
- **Owl Mascot Host (`x: 1192, y: 84`)**: Circular golden-framed owl host with idle bob, happy jump, and sympathetic tilt.
- **Upper-Center Puzzle Board (`y: 68..310`, wide centered plaque `x: 120..1160`)**: Huge, crisp kids' letter tiles + Category header + optional Clue bar. Giving the puzzle board full horizontal width makes words ultra-readable across a classroom!
- **Lower-Center Dynamic Action Stage (`y: 320..580`)** — *mutually exclusive via swing animation*:
  - **Slot A — Spinning Wheel (`wheelRoot`)**: Centered prominently (or slightly offset) with marquee bulbs, cartoon clapper arrow, and interactive `SPIN!` hub. Swings in from left/bottom arc on `SWINGING_TO_WHEEL`, swings out left/bottom with pendulum tilt on `SWINGING_TO_LETTERS`.
  - **Slot B — Phaser Interactive Letter Picker (`letterBoardContainer`)**: Colorful chunky cartoon letter tiles (`A–Z`, with Vowels highlighted in sunny amber/gold and Consonants in crisp white/sky blue; already-used letters visibly stamped/dimmed). Swings in from right/bottom arc on `SWINGING_TO_LETTERS`, swings out on `SWINGING_TO_WHEEL`.
  - **Transition Guard**: Disable wheel spin & letter clicks while `stageViewMode` is `SWINGING_TO_LETTERS` or `SWINGING_TO_WHEEL` so rapid clicks never desynchronize tweens or state.
- **Bottom Team Podiums (`y: 595..708`)**: 1–4 colorful interactive podium cards (clicking a podium switches active turn cleanly; active team glows with `"YOUR TURN!"`).

### 3.3 Swing Animation Specification
- **Roulette Swing-Out**: Tween `wheelRoot` over `480ms` with `ease: 'Back.easeIn'` (`x: centerX - 680`, `y: centerY + 140`, `angle: -38`, `alpha: 0`), synced with a soft `soundEngine.playSwingWhoosh()`.
- **Letter Board Swing-In**: Starting at `(centerX + 680, centerY + 140, angle: 32, alpha: 0)`, tween to `(centerX, centerY, angle: 0, alpha: 1)` over `520ms` with `ease: 'Back.easeOut'`, starting `140ms` after wheel swing-out begins for crisp overlap.
- **Reverse Swap (Letters → Roulette)**: Mirror the exact motion (`letterBoardContainer` swings out right with `+32°` tilt; `wheelRoot` swings back in from left with elastic settle).
- Respect `window.matchMedia('(prefers-reduced-motion: reduce)')`: shorten transitions to a quick `120ms` opacity crossfade when reduced motion is preferred.

---

## 4. Verification Plan

Every phase of implementation MUST pass all four verification gates before sign-off:

### Gate A — Static & Build Integrity
1. Run TypeScript type check (`npm run lint` / `tsc --noEmit`) — **0 errors**.
2. Run production bundle build (`npm run build`) — **0 errors**, all Vite-imported artwork resolves cleanly.
3. Verify dev server boots and serves HTTP 200 on `0.0.0.0:3000`.
4. Confirm zero external/unverified image URLs exist in `src/` (only local generated assets or Phaser procedural graphics).

### Gate B — Full-Graphics Visual & UX Audit (Play Mode)
1. Confirm **zero HTML button docks, zero HTML letter pads, and zero visible top React nav bars** appear on the Play Mode canvas by default.
2. Confirm the Phaser canvas fills the viewport cleanly (`100vw × 100vh`) with zero unintended scrollbars on `1440×900`, `1280×720`, and `1920×1080` displays.
3. Confirm only **one compact corner Menu button** floats above the canvas; clicking it opens the Teacher Host Menu cleanly without breaking Phaser input or layout, and pressing `Escape` or clicking outside closes it.
4. Confirm the puzzle answer is **never** displayed on the TV screen outside the closed Teacher Host Menu.

### Gate C — Roulette ↔ Letter Board Swing Choreography Audit
1. At round start, **only the Roulette Wheel** occupies the action stage; the Phaser Letter Picker is off-stage (`alpha: 0`, non-interactive).
2. After landing on a cash/bonus wedge (`POINTS`, `FREE_LETTER`, `DOUBLE_POINTS`), the Roulette Wheel visibly swings off-stage and the Phaser Letter Picker swings cleanly into its place with no visual overlap or clipping against the Puzzle Board or Team Podiums.
3. After clicking a Phaser letter tile (or pressing `A–Z`), the hit/miss animation plays, the Letter Picker swings off-stage, and the Roulette Wheel swings back onto stage ready for the next turn.
4. During both swing transitions, clicking the wheel, clicking letters, or pressing `Space`/`A–Z` is cleanly ignored (no double-spins, no stuck off-screen wheel, no orphaned tweens).

### Gate D — Regression Check (Create Mode & JSON Persistence)
1. Switching from Play → Teacher Host Menu → `Back to Create Mode` opens the full Create panel cleanly with top navigation restored.
2. Exporting a `.json` pack from Create and importing that `.json` file inside Play Mode's Host Menu (and via drag-and-drop) loads the exact title, theme, teams, wedges, and puzzles.

---

## 5. Test Plan (Manual & Automated Scenarios)

| ID | Scenario | Steps | Expected Result |
| --- | --- | --- | --- |
| **TC-01** | Full-Graphics Play Boot | Open app in Play Mode on desktop (`1280×720` and `1440×900`). | Phaser TV stage fills viewport; no HTML header, no HTML keyboard, no scrollbars; single corner Menu button visible; Roulette Wheel visible on stage, Letter Board hidden off-stage. |
| **TC-02** | Host Menu Open/Close | Click corner Menu button (or press `M`). Then press `Escape` or click backdrop. | Slide-over Teacher Host Menu opens smoothly showing all teacher controls + private puzzle answer; closes cleanly returning focus to stage. |
| **TC-03** | Spin to Playable Wedge → Swing Swap | Press `Space` or click Phaser `SPIN!` hub until wheel lands on a `POINTS` wedge. | Wheel decelerates with peg ticks & clapper bounce; callout banner pops; Roulette swings smoothly off-stage; Phaser A–Z Letter Board swings smoothly into place. |
| **TC-04** | Pick Correct Letter (Click) | Click a letter present in the puzzle on the Phaser A–Z board. | Matching puzzle tiles flip open with star bursts & ascending chime; active team podium score increases with floating `+points`; Letter Board swings out; Roulette swings back in; same team keeps turn. |
| **TC-05** | Pick Wrong Letter (Keyboard) | Spin to playable wedge, wait for Letter Board swing-in, press a wrong consonant key (`Z` or `Q`). | Gentle cartoon miss sound + owl sympathetic wobble + callout; Letter Board swings out; Roulette swings back in; active turn advances to next team podium. |
| **TC-06** | Special Wedge: `FREE_LETTER` | Land on `FREE_LETTER`, then guess a letter not in the puzzle. | Letter Board swings in; missing letter does NOT advance the turn; Letter Board swings out and Roulette returns for the same team. |
| **TC-07** | Special Wedge: `SKIP_TURN` / `OOPS_HALF` / `BANKRUPT` | Land on `SKIP_TURN`, `OOPS_HALF`, or `BANKRUPT`. | Roulette stays on stage (does NOT swap to Letter Board); appropriate score adjustment + sound + owl reaction occurs; active turn advances to next team. |
| **TC-08** | Preschool Free Vowels vs Classic Vowel Cost | Test with `freeVowels: true` and `freeVowels: false` (`vowelCost: 150`). | When `freeVowels: true`, vowels cost 0 points; when `false`, vowel deducts `vowelCost` and prevents guessing if team score is insufficient. |
| **TC-09** | On-Demand Letter Access | In Host Menu toggle off `Require Spin`, or press `Tab` during `WHEEL_ACTIVE`. | Teacher can swing directly to Letters without spinning, and swing back to Wheel smoothly. |
| **TC-10** | Hint Letter & Clue Toggle | Open Host Menu → click `Reveal 1 Hint Letter` and toggle `Show/Hide Clue`. | One unrevealed puzzle letter flips open with sparkles on Phaser board; Clue banner smoothly shows/hides on Phaser board. |
| **TC-11** | Solve Round & Celebration | Reveal final letter OR click `Award Solve (+500)` in Host Menu. | All remaining tiles flip open; twin Phaser confetti cannons erupt; Victory Banner pops with winning team name & full phrase; Phaser `"Next Round"` button advances cleanly to Round 2 with Roulette back on stage. |
| **TC-12** | Live Theme Switch & Team Podium Click | Switch themes (`Carnival` → `Jungle` → `Ocean` → `Space`) in Host Menu; click a different team podium directly on canvas. | Backdrop art & ambient particles switch live without losing round progress; clicking a podium immediately highlights that team as `YOUR TURN!`. |
| **TC-13** | JSON Round-Trip (`Create` → `.json` → `Play`) | Go to `Create`, customize title/theme/teams/puzzles, click `Save to .json`, return to `Play`, load `.json` via Host Menu and via drag-and-drop. | Saved `.json` loads cleanly with all custom settings applied to the Phaser stage; invalid JSON shows a clear non-crashing error toast. |
| **TC-14** | Transition Spam / Input Lock Guard | Rapidly spam `Space`, mouse clicks, and `A–Z` keys while Roulette is spinning or mid-swing transition. | No duplicate spins, no frozen state, wheel and letter board never overlap on screen, and stage cleanly settles into active state. |

---

## 6. Commands & Prompt to Pass to the Next Agent

### Option A — Copy-Paste Agent Handoff Prompt
Pass the block below directly to the next coding agent:

```text
You are taking over implementation for this Classroom Wheel of Fortune (Phaser.js + React + Vite) repository.

Read `/AGENT_HANDOFF_PLAY_MODE.md` in full before editing any files, and follow EVERY requirement, architecture rule, verification gate, and test case documented there:

1. Convert Play Mode into a 100% full-viewport Phaser.js graphics stage (`100vw × 100vh`) with ZERO ugly HTML control docks, ZERO HTML letter pads, and ZERO persistent top React nav chrome during Play Mode.
2. Replace scattered UI controls with a single unobtrusive corner Host Menu button (also toggled with `M` / `Esc`) that opens a clean Teacher Host Menu drawer for `.json` loading, theme switching, round/hint/solve actions, team score adjustments, audio/fullscreen toggles, and returning to Create Mode.
3. Implement an animated pendulum/arc swing transition inside `src/phaser/ClassroomWheelScene.ts` so the Roulette Wheel swings smoothly off-stage after a playable spin and an interactive, colorful Phaser.js A–Z Letter Board swings smoothly into its place—then swings back to the Roulette Wheel after the letter guess resolves.
4. Keep Create Mode and `.json` save/load (`schemaVersion: 1`) 100% working and backwards-compatible, and reuse the existing local assets in `src/assets/images/`.
5. Run the verification commands (`npm run lint`, `npm run build`) and walk through all test cases (TC-01 through TC-14) in `/AGENT_HANDOFF_PLAY_MODE.md`, fixing any issues before reporting completion.
```

### Option B — Verification CLI Command Snippet (for Agent / CI)
```bash
# Run static typecheck, production build, and verify local dev server responds on port 3000
npm run lint && npm run build && curl -sS -o /dev/null -w "DEV_SERVER_HTTP_%{http_code}\n" http://127.0.0.1:3000
```
