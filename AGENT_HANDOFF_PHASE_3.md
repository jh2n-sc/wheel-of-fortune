# Orchestrator Handoff (Phase 3): Correctly / Incorrectly Guessed Verdict Controls, Reveal Answer & Dual-Screen / Split-Screen Presenter Mode

> **Document Purpose:** Implementation spec, architecture protocol, verification plan, test plan, and copy-paste handoff command for Phase 3 of **Classroom Wheel of Fortune (Phaser.js + React + Vite)**.
> **Rule:** Preserve **2× HiDPI (`STAGE_RENDER_SCALE = 2`, `2560×1440` backing canvas, `resolution: STAGE_RENDER_SCALE` on ALL Phaser text)**, **Pure Phaser Play Mode**, **Spotlight Roulette collapse/expand layout**, and **Unified `#FACC15` Team Podium Score Colors** across every new feature!

---

## 1. Orchestrator Rules & Non-Negotiable Requirements

### 1.1 Solve Verdict & Reveal Controls (Correctly Guessed / Incorrectly Guessed / Reveal)
During a live classroom TV game show, kids shout out a full-puzzle guess aloud. The teacher needs fast, crystal-clear verdict buttons instead of only a single `"Award Solve (+500)"` action:

1. **`✓ Correctly Guessed (+500)`** (Emerald button):
   - Reveals all unrevealed letters on the TV Puzzle Board immediately.
   - Awards the solve bonus (`+500` pts) to the currently active team (triggering floating `+500!` score feedback).
   - Plays the celebration fanfare (`playWinFanfare`), expands the Puzzle Board + Team Podiums to full size, makes the Owl Mascot celebrate, launches confetti + `"ROUND SOLVED!"` victory overlay.
   - Auto-closes the in-stage Host Menu (when in Single-Screen mode) so kids immediately see the full celebration.
2. **`✕ Incorrect Guess (-200)`** (Rose/Red button):
   - Deducts a penalty (`-200` pts, clamped to a minimum of `0` so scores never go negative) from the currently active team.
   - **Does NOT reveal any puzzle letters** (keeps the puzzle secret for the next team!).
   - Plays a kid-friendly miss sound (`playMissSound`), triggers a sympathetic Owl Mascot wobble/reaction, shows floating `-200!` feedback near the active team's podium, and flashes a clear TV callout banner (e.g., `"NOT QUITE! -200 PTS"` / subtitle `"Turn passes to [Next Team]!"`).
   - Clears `activeSpinSlice`, advances `activeTeamIndex` to the next team, and—if the stage was on `LETTERS_ACTIVE`—smoothly swings back to Spotlight Roulette (`WHEEL_ACTIVE`) for the next team's turn.
   - Auto-closes the in-stage Host Menu (when in Single-Screen mode) so the class sees the dramatic miss & turn handoff.
3. **`Reveal Answer (No Pts)`** (Amber/Slate utility button):
   - Reveals all remaining letters on the TV Puzzle Board **without awarding bonus points** to any team (useful when the class is stumped and the teacher wants to show the answer and teach the word before moving to the next round).
   - Marks `roundSolved = true` (disabling further guesses on that round), expands the Puzzle Board cleanly, shows a gentle `"ANSWER REVEALED!"` callout (no point burst), and lets the teacher click `Next Round →`.

- **Where these controls must appear:**
  - Inside the pure Phaser **`HostMenuOverlay.ts`** (Left Column under `ROUND CONTROLS`, replacing the lone `Award Solve (+500)` row with side-by-side `✓ Correctly Guessed (+500)` and `✕ Incorrect Guess (-200)` buttons, and placing `Reveal 1 Hint (N)` + `Reveal Answer` cleanly alongside each other so zero buttons overflow the `960×580` modal).
  - Directly accessible in the **Teacher Laptop Console (`?view=host`)** and **Split-Screen Presenter Mode** (see Section 1.2) so the teacher can click them with **one click** without ever covering the kids' TV screen!

---

### 1.2 Dual-Screen & Split-Screen Presenter Mode (Teacher Laptop vs. Projected TV)
Teachers present this game on a classroom TV / projector connected as a second display (extended desktop) while controlling the game privately on their laptop. Kids must **NEVER** see the teacher's Host Menu or the secret puzzle answer on the projected screen.

Implement **real-time multi-window & split-screen presenter support** with **ZERO `window.open()` or `window.alert()` calls** (strictly forbidden by runtime/iframe sandbox rules):

1. **Three Seamless Display Modes (URL Query `?view=` + Live Toggle):**
   - **Mode 1 — Single-Screen Mode (Default, `/`):**
     - Preserves the existing 100% pure Phaser Play Mode (`ClassroomWheelScene` + corner Menu button + `HostMenuOverlay`) and HTML Create Mode (`CreatePanel`).
   - **Mode 2 — Projected TV Display (`/?view=tv`):**
     - Opens straight into **100% pure Phaser TV Stage (`ClassroomWheelScene`)** with **NO corner Host Menu button (`hideHostMenuButton: true`)**, **NO Host Menu overlay**, **NO private puzzle answer**, and **NO HTML UI**—pure full-viewport `2×` HiDPI animated game show graphics built for the classroom TV/projector.
     - Automatically syncs live in real time with the Teacher Laptop Console via **`BroadcastChannel('classroom-wof-sync-v1')`** (with `localStorage` `storage`-event fallback for browsers/contexts where BroadcastChannel is isolated).
     - Runs the full Phaser wheel spin animation, swing choreography, tile flips, confetti, owl reactions, and TV audio (or respects mute toggle) in response to commands from the Teacher Laptop Console.
   - **Mode 3 — Teacher Laptop Console (`/?view=host`) & In-App Split-Screen Toggle:**
     - **Dedicated Teacher Console (`/?view=host`)**: Full-viewport **Phaser-rendered Teacher Control Board** (`src/phaser/HostConsoleScene.ts` rendered at `STAGE_RENDER_SCALE = 2` so ALL of Play Mode stays 100% Phaser.js while Create Mode remains the only HTML page!). Displays:
       - **Top Status Strip**: Pack title, Round `X / Y`, **Live TV Sync Indicator** (`TV Connected` in emerald when a `?view=tv` tab responded to heartbeat within the last 5s, or `No TV Tab Yet — Open TV Screen` in amber), `Split-Screen` toggle, `Copy TV Link`, and `Open TV Tab` action.
       - **Private Secret Answer & Status Card**: Always visible privately to the teacher (Category, full Puzzle Phrase, Clue text, current live reveal mask like `B _ N _ N _`, active spin slice, and next-step teacher prompt).
       - **Primary Stage Action Deck (1-Click Remote Control)**:
         - Big **`SPIN WHEEL!`** trigger button (remotely spins the TV wheel and locks until result returns!)
         - **`✓ Correctly Guessed (+500)`** (emerald)
         - **`✕ Incorrect Guess (-200)`** (rose)
         - **`Reveal 1 Hint (N)`** & **`Reveal Answer (No Pts)`**
         - **`Show / Hide Clue`** & **`Swing Wheel / Letters`**
       - **Interactive Phaser A–Z Remote Letter Pad**: Lets the teacher tap any unguessed letter directly on her laptop—immediately flipping the letter on the projected TV stage!
       - **Right Panel**: Teams & Live Scores (`-100` / `+100` / click to set turn / `Reset Scores`), Round Navigation (`← Prev` / `Next →`), Live Stage Theme chips (`Carnival`, `Jungle`, `Ocean`, `Space`), Settings (`Require Spin`, `TV Sound`, `Host Sound`), `Load .json Pack`, and `← Create Mode`.
     - **Same-Tab Split-Screen Mode** *(for single-window testing, ultrawide monitors, or screen-sharing one region)*:
       - Toggled right from the Phaser Host Menu (`Split-Screen Mode`) or Teacher Console (`Split View`).
       - Splits the viewport cleanly side-by-side:
         - **Left Pane (~42–45% width)**: Live **Phaser Teacher Console** (private answer, Spin, Correctly/Incorrectly Guessed, Reveal, A–Z remote letters, Teams & Scores, Themes).
         - **Right Pane (~55–58% width)**: Live **Projected TV Stage** (`ClassroomWheelScene` with `hideHostMenuButton: true`—zero menus, pure kids TV graphics!).
       - Both panes stay 100% synchronized in real time via the exact same state/command bridge!

2. **Safe Tab Launch Without `window.open()`:**
   - **CRITICAL CONSTRAINT:** Never call `window.open()` or `window.alert()`.
   - To let the teacher open the Projected TV Screen in a second tab/window (to drag onto the classroom TV/projector):
     1. Provide a **`Copy TV Screen URL`** button inside Phaser (copies `${window.location.origin}${window.location.pathname}?view=tv` using `navigator.clipboard.writeText(...)` and shows a Phaser confirmation toast `"Copied TV Screen URL! Paste in a new tab & drag to TV."`).
     2. Also provide a real hidden/overlay-anchored **`<a href="?view=tv" target="_blank" rel="noopener noreferrer">`** trigger (click-forwarded or cleanly positioned ONLY when the teacher clicks `"Open TV Tab"`—never `window.open()`, and remember: `?view=tv` itself MUST remain 100% pure Phaser with zero visible HTML elements!). If an anchor element is used on the Host side, keep it visually invisible (`sr-only` / triggered programmatically via `tvLinkRef.current?.click()` from the Phaser `"Open TV Tab"` button—just like the hidden `<input type="file">` pattern already used in `PlayPanel.tsx`!).

---

## 2. Current Codebase Reference Map

| File | Current State | Phase 3 Action |
| --- | --- | --- |
| `src/App.tsx` | Switches between `create` and `play` modes; loads/saves draft pack in `localStorage`. | Parse URL search param `?view=tv` or `?view=host` on mount; route `?view=tv` straight to TV-only Play Mode, `?view=host` straight to Teacher Console Mode, and default `/` to normal Create/Play flow (with live Split-Screen toggle inside Play Mode). |
| `src/utils/presenterSync.ts` *(new module)* | Does not exist yet. | Typed `BroadcastChannel('classroom-wof-sync-v1')` + `localStorage` fallback sync engine with heartbeat (`PING`/`PONG`), full state snapshot sync (`SYNC_STATE`), host-to-TV commands (`CMD_SPIN`, `CMD_LETTER`, `CMD_CALLOUT`, `CMD_CELEBRATE`, `CMD_SYMPATHIZE`, `CMD_SWING`), and TV-to-host wheel outcome (`TV_SPIN_RESULT`, `TV_READY`). |
| `src/components/PlayPanel.tsx` | Owns live match state (`teams`, `roundIndex`, `guessedLetters`, `activeSpinSlice`, `roundSolved`, `stageView`, etc.), keyboard shortcuts, and single `PhaserStage`. | 1) Add `handleIncorrectGuess(penalty = 200)` and `handleRevealAnswerNoPoints()` alongside `awardRoundSolved(500)`.<br>2) Support `presenterMode: 'single' \| 'tv' \| 'host' \| 'split'` prop/state.<br>3) Wire `presenterSync` so Host broadcasts authoritative state & commands to TV, and TV renders state + runs spin physics + sends `TV_SPIN_RESULT` back.<br>4) Add hidden `<a ref={tvLinkRef} href="?view=tv" target="_blank" rel="noopener noreferrer" className="hidden" />` + clipboard copy helper (NO `window.open()`!). |
| `src/components/PhaserStage.tsx` | Mounts `Phaser.Game` (`2560×1440`) with `ClassroomWheelScene`. | Accept `hideHostMenuButton?: boolean` (true on TV & Split-Screen right pane) and forward new callbacks (`onIncorrectGuess`, `onRevealAnswer`, `onToggleSplitScreen`, `onCopyTvUrl`, `onOpenTvTab`) + `tvConnected` status into Phaser. |
| `src/phaser/ClassroomWheelScene.ts` | Pure Phaser TV stage (`1280×720` logical, `STAGE_RENDER_SCALE = 2`) with Spotlight Roulette, swing choreography, and `HostMenuOverlay`. | 1) Respect `hideHostMenuButton` so TV / Split-Screen right pane hides the corner menu icon and blocks menu opening completely.<br>2) Add `triggerSympathizeAndDeduct(teamIndex, penalty, headline, subtitle)` visual feedback (owl sympathetic wobble + floating `-200!` red/coral score burst near active team podium + TV callout).<br>3) Ensure `triggerSpin()` can be invoked remotely from Host commands and reliably notifies `onSpinComplete(slice)` so TV & Host stay 100% in sync. |
| `src/phaser/HostMenuOverlay.ts` | Pure Phaser 2-column Host Menu (`960×580`, `depth: 65`). Currently has only `Award Solve (+500)` at `y: 44`. | 1) Replace `Award Solve (+500)` at `y: 44` with side-by-side **`✓ Correctly Guessed (+500)`** (emerald) and **`✕ Incorrect Guess (-200)`** (rose).<br>2) Split `y: 88` into side-by-side **`Reveal 1 Hint (N)`** and **`Reveal Answer (No Pts)`**.<br>3) Add a compact **Presenter / Split-Screen** action row in the Right Column (`Split-Screen Mode`, `Open TV Tab`, `Copy TV Link`, plus real `TV Connected` badge when a TV tab is live). |
| `src/phaser/HostConsoleScene.ts` + `src/components/HostConsoleStage.tsx` *(new modules)* | Do not exist yet. | Dedicated full-canvas pure Phaser (`STAGE_RENDER_SCALE = 2`) **Teacher Laptop Console** used for both `?view=host` and the left pane of Split-Screen Mode—giving 1-click access to Secret Answer, Spin, Correctly/Incorrectly Guessed, Reveal, A–Z Remote Letter Pad, Teams/Scores, Round Controls, Themes, and TV Sync controls. |
| `src/utils/sound.ts` | Web Audio SFX (`playTick`, `playRevealDing`, `playMissSound`, `playWinFanfare`, `playPenaltySound`, etc.). | Reuse `playMissSound` / `playPenaltySound` cleanly for `Incorrect Guess (-200)` and add a gentle neutral chime for `Reveal Answer (No Pts)` if not already present. |

---

## 3. Detailed Architecture & Sync Protocol Spec

### 3.1 Real-Time Sync Protocol (`src/utils/presenterSync.ts`)

Use a single deterministic **Host-Authoritative State + TV-Authoritative Spin Physics** protocol so both tabs never fight or desync:

```ts
export const PRESENTER_CHANNEL_NAME = 'classroom-wof-sync-v1';
export const PRESENTER_STORAGE_KEY = 'classroom_wof_sync_bridge_v1';

export interface SyncedGameSnapshot {
  pack: GamePack;
  liveTheme: StageThemeId;
  roundIndex: number;
  teams: TeamState[];
  activeTeamIndex: number;
  guessedLetters: string[];
  activeSpinSlice: WheelSlice | null;
  roundSolved: boolean;
  roundRevealOnly: boolean; // true when revealed without points
  showClue: boolean;
  requireSpinBeforeLetter: boolean;
  stageView: 'WHEEL' | 'LETTERS';
  isSpinning: boolean;
  soundEnabled: boolean;
  teacherPrompt: string;
  callout: { headline: string; subtitle: string; tone: 'gold' | 'green' | 'red' | 'blue' } | null;
  revision: number;
  timestamp: number;
}

export type PresenterSyncMessage =
  | { type: 'TV_HELLO'; senderId: string; timestamp: number }
  | { type: 'HOST_HELLO'; senderId: string; timestamp: number }
  | { type: 'SYNC_STATE'; senderId: string; snapshot: SyncedGameSnapshot }
  | { type: 'CMD_SPIN'; senderId: string; commandId: string }
  | { type: 'TV_SPIN_STARTED'; senderId: string; commandId: string }
  | { type: 'TV_SPIN_RESULT'; senderId: string; commandId: string; slice: WheelSlice }
  | { type: 'CMD_EFFECT'; senderId: string; commandId: string; effect:
      | { kind: 'REVEAL_LETTERS'; letter: string; matchCount: number; pointsEarned: number; teamIndex: number }
      | { kind: 'MISS_LETTER'; letter: string }
      | { kind: 'WRONG_SOLVE'; teamIndex: number; penalty: number; nextTeamName: string }
      | { kind: 'CORRECT_SOLVE'; teamIndex: number; bonus: number }
      | { kind: 'REVEAL_ONLY' }
      | { kind: 'SCORE_BURST'; teamIndex: number; delta: number }
    };
```

**Key Sync Rules (Preventing Bugs & Desync):**
1. **Deduplication & Self-Ignore:** Every tab generates a unique `senderId` (`crypto.randomUUID()` or random string) and ignores messages where `msg.senderId === mySenderId`. Every command has a `commandId` so `BroadcastChannel` + `localStorage` fallback never double-fires the same command.
2. **Late-Join TV Tab:** When a `?view=tv` tab loads (or reloads), it immediately emits `TV_HELLO`. The Host tab responds immediately with a full `SYNC_STATE` snapshot—so opening the TV tab mid-game catches up to the exact round, revealed tiles, scores, theme, and stage view within `< 100ms`.
3. **Spin Ownership When TV Is Connected:**
   - When the teacher clicks **`SPIN WHEEL!`** on the Host Console (`?view=host`):
     - If a `?view=tv` tab is connected: Host sets `isSpinning = true` and emits `CMD_SPIN`. The TV tab runs the exact Phaser roulette physics (`ClassroomWheelScene.triggerSpin()`), and when the wheel settles, the TV tab emits `TV_SPIN_RESULT` with the landed `WheelSlice`. Host applies the exact wedge outcome (points / skip / bankrupt / free spin) and broadcasts updated `SYNC_STATE` back to the TV!
     - If **no** `?view=tv` tab is connected (offline / teacher testing Host Console solo): Host runs a clean deterministic fallback timer (`~900ms`) to pick a random slice from `pack.wheelSlices` so the console never deadlocks!
     - In **Same-Tab Split-Screen Mode**: Both panes live inside the same `PlayPanel` React instance—Host Console calls `tvStageRef.current?.triggerSpin()` directly with zero latency and zero duplicate spin loops!
4. **Audio Ownership in Dual-Screen / Split-Screen:**
   - Default TV tab (`?view=tv`) plays game show SFX so sound comes from the classroom TV/speakers (and respects the Host's `Sound: ON/OFF` toggle synced in `SYNC_STATE`).
   - In Same-Tab Split-Screen Mode, only the right TV Phaser canvas plays SFX (so sound effects never echo/double-play).

---

### 3.2 Exact `HostMenuOverlay.ts` Layout Update (Zero Overflow in `960 × 580`)

#### Left Column (`ROUND CONTROLS`, `x: -452..-12`, `width: 440`, `halfW: 214`):
- `y: 4` → `[ ← Prev Round ]` (`halfW`) | `[ Next Round → ]` (`halfW`)
- `y: 44` → **`[ ✓ Correctly Guessed (+500) ]`** (`halfW`, emerald `0x10b981`, border `0x6ee7b7`, text `#062F25`) | **`[ ✕ Incorrect Guess (-200) ]`** (`halfW`, rose `0xe11d48`, border `0xfda4af`, text `#FFF1F2`)
- `y: 88` → **`[ Hint Letter (${remainingHintCount} left) ]`** (`halfW`, sky `0x0369a1`) | **`[ Reveal Answer (No Pts) ]`** (`halfW`, amber-slate `0x92400e`, border `0xfbbf24`, text `#FEF3C7`)
- `y: 128` → `[ Show/Hide Clue ]` (`halfW`) | `[ Swing to Letters / Wheel (Tab) ]` (`halfW`)
- `y: 169..245` → `LIVE STAGE THEME` (unchanged 2×2 grid of 4 theme chips).

#### Right Column (`TEAMS`, `PRESENTER / SPLIT-SCREEN`, `SETTINGS & PACK`, `x: +12..+452`, `width: 440`):
- Keep 1–4 Team Rows compact (`rowHeight: 36`, vertical pitch `42px` instead of `48px`, freeing `24px` cleanly at the bottom!).
- Add a sleek **`PRESENTER & DUAL-SCREEN`** bar right above Settings/Pack:
  - **`[ Split-Screen Mode ]`** (or `Exit Split-Screen` when active — indigo/violet highlight)
  - **`[ Open TV Screen ↗ ]`** (triggers hidden `<a href="?view=tv" target="_blank" rel="noopener noreferrer">` — NO `window.open()`)
  - **`[ Copy TV Link ]`** (copies `?view=tv` URL to clipboard & shows Phaser toast)
  - Live pill/dot status text right on the section header: `● TV Connected` (emerald `#4ADE80`) when a `?view=tv` window is synced, or `○ Single Screen` (slate `#94A3B8`) when none is open.

---

### 3.3 Incorrect Guess Penalty & Reveal Rules

| Action | Active Team Score | Puzzle Board Tiles | Round Status | Stage Transition & Audio/Mascot |
| --- | --- | --- | --- | --- |
| **`✓ Correctly Guessed (+500)`** | `score + 500` | Reveals ALL letters | `roundSolved = true` | Expands board + podiums, Owl celebrates, confetti burst, `playWinFanfare()`, `"ROUND SOLVED!"` overlay. |
| **`✕ Incorrect Guess (-200)`** | `Math.max(0, score - 200)` | **NO change (stays hidden!)** | Stays active (`roundSolved = false`) | Clears `activeSpinSlice`, advances `activeTeamIndex` to next team, Owl sympathetic wobble, floating `"-200!"` badge on active podium, `"NOT QUITE! -200 PTS"` callout (`"Turn passes to [Next Team]!"`), `playMissSound()`, swings back to Roulette if currently on Letters. |
| **`Reveal Answer (No Pts)`** | **No change (`+0`)** | Reveals ALL letters | `roundSolved = true` | Expands board + podiums, clears `activeSpinSlice`, gentle `"ANSWER REVEALED!"` callout (no confetti/win bonus), ready for `Next Round →`. |

- Disable all three buttons once `roundSolved === true` (and disable `Incorrect Guess` while wheel is mid-spin so turns cannot double-advance).

---

## 4. Verification Plan

Every change MUST pass all 5 verification gates before completion:

### Gate A — Build, Lint & 2× HiDPI Preservation
1. `npm run lint` (`tsc --noEmit`) passes with **0 errors**.
2. `npm run build` passes with **0 errors**.
3. `STAGE_RENDER_SCALE = 2` (`2560×1440` backing canvas, `cameras.main.setZoom(2)`, `resolution: STAGE_RENDER_SCALE` on ALL Phaser text objects—including `HostMenuOverlay.ts` and `HostConsoleScene.ts`) is preserved.

### Gate B — Solve Verdict & Reveal Logic Audit
1. Confirm `✓ Correctly Guessed (+500)` reveals all tiles, awards `+500` to active team, fires confetti + fanfare, and sets `roundSolved = true`.
2. Confirm `✕ Incorrect Guess (-200)` deducts `200` (floored at `0` — never negative!), reveals **zero** tiles, advances `activeTeamIndex` to the next team, triggers sympathetic owl wobble + `-200` visual/audio feedback, and returns from Letters to Roulette Spotlight cleanly.
3. Confirm `Reveal Answer (No Pts)` reveals all tiles with **zero** score change to any team and marks `roundSolved = true`.

### Gate C — Dual-Screen Sync & TV Privacy Audit (`?view=tv` ↔ `?view=host`)
1. Open `/?view=tv` and confirm **ZERO** Host Menu button, **ZERO** private answer leak, and **ZERO** visible HTML UI exist on the TV display.
2. Open `/?view=host` in a second tab on the same origin and verify live `TV Connected` indicator lights up automatically via `BroadcastChannel` handshake.
3. Verify every host action (Spin Wheel, Pick Letter A–Z, Correctly Guessed, Incorrect Guess, Reveal Answer, Hint Letter, Clue Toggle, Theme Change, Score `-100`/`+100`, Reset Scores, Prev/Next Round, Load `.json` Pack) updates the `?view=tv` tab in real time (`< 100ms`) with zero desync.
4. Reload the `?view=tv` tab mid-round and verify it immediately catches up via `TV_HELLO` → `SYNC_STATE`.

### Gate D — Same-Tab Split-Screen Audit
1. Toggle `Split-Screen Mode` from Play Mode and verify left pane shows the private Teacher Console (with secret answer + all controls) while right pane shows the clean Projected TV Stage (with corner Host Menu button hidden).
2. Verify all actions from the left pane immediately drive animations, wheel spins, tile flips, and score bursts on the right TV pane without duplicate audio.
3. Toggle `Exit Split-Screen` and verify seamless return to full-viewport Single-Screen Phaser Play Mode.

### Gate E — Security, Sandbox & Regression Audit
1. Confirm **zero** occurrences of `window.open` or `window.alert` across the entire `src/` directory.
2. Confirm **Create Mode (`CreatePanel.tsx`)** and `.json` save/load (`schemaVersion: 1`) remain 100% functional with zero regressions.
3. Confirm **Unified Team Podium Score Color (`#FACC15`)** and **Spotlight Roulette collapse/expand layout** remain intact on both Single-Screen and TV displays.

---

## 5. Test Plan

| ID | Test Case | Steps | Expected Result |
| --- | --- | --- | --- |
| **TC-301** | Correctly Guessed (+500) | Start Round 1 (`Red Stars` at `0 pts`). Open Host Menu (or Host Console) and click `✓ Correctly Guessed (+500)`. | All puzzle tiles reveal; `Red Stars` increases by `+500`; Board & Podiums expand; Owl celebrates with confetti & fanfare; round marked solved. |
| **TC-302** | Incorrect Guess (-200) With Points | Give `Red Stars` `400 pts`, then click `✕ Incorrect Guess (-200)`. | `Red Stars` drops to `200 pts` (`-200` burst shown); NO puzzle letters are revealed; Owl wobbles sympathetically; callout shows `"NOT QUITE! -200 PTS"` + `"Turn passes to Blue Rockets!"`; active turn switches to `Blue Rockets`. |
| **TC-303** | Incorrect Guess Floor at Zero | With active team at `0 pts` (or `100 pts`), click `✕ Incorrect Guess (-200)`. | Score clamps cleanly at `0` (never `-100` or `-200`); turn still advances to the next team; puzzle stays unrevealed. |
| **TC-304** | Incorrect Guess During Letter Time | Spin onto a `POINTS` wedge (entering `LETTERS_ACTIVE`), then click `✕ Incorrect Guess (-200)`. | Points deduct, turn advances, `activeSpinSlice` clears, and Letter Board smoothly swings away while Giant Spotlight Roulette swings back in for the next team. |
| **TC-305** | Reveal Answer (No Points) | Mid-round with `Red Stars` at `300 pts`, click `Reveal Answer (No Pts)`. | All puzzle tiles open cleanly; ALL teams keep exact prior scores (`+0`); Board expands; `"ANSWER REVEALED!"` banner shows; verdict buttons disable; `Next Round →` advances normally. |
| **TC-306** | Phaser Host Menu Layout & Zero Overflow | Open Phaser Host Menu (`M` or top-left button) with 4 teams loaded at `1280×720` and smaller viewports. | All Left & Right column controls (`Correctly Guessed`, `Incorrect Guess`, `Hint`, `Reveal Answer`, `4 Teams`, `Split-Screen / TV` controls, `Themes`, `Settings`) fit cleanly inside `960×580` with crisp 2× text and zero clipping/overlap. |
| **TC-307** | TV Screen Privacy (`/?view=tv`) | Navigate directly to `/?view=tv`. | Renders 100% pure Phaser animated TV stage; corner Menu button is hidden; pressing `M` does NOT open Host Menu; private puzzle answer is never shown anywhere on screen. |
| **TC-308** | Dual-Tab Live Sync Handshake (`?view=host` + `?view=tv`) | Open `/?view=host` in Tab A and `/?view=tv` in Tab B. | Tab A displays `TV Connected`; Tab B immediately mirrors Tab A's pack, round, theme, teams, and revealed letters within `< 100ms`. |
| **TC-309** | Remote Spin Sync (Host → TV → Host) | In Dual-Tab mode, click `SPIN WHEEL!` on Tab A (`?view=host`). | Tab B (`?view=tv`) visibly spins the giant Spotlight Roulette wheel; once settled, Tab A receives `TV_SPIN_RESULT`, updates the exact landed slice, and Tab B swings to Letters (or advances turn on `SKIP_TURN`/`BANKRUPT`). |
| **TC-310** | Remote Letters, Verdicts & Themes Sync | From Tab A (`?view=host`), click letters `A`/`E`/`S`, toggle Clue, switch theme to `Space`, click `+100`, click `✕ Incorrect Guess`, then `✓ Correctly Guessed`, then `Next Round →`. | Every single action animates live on Tab B (`?view=tv`) with identical scores, tiles, theme, and round state. |
| **TC-311** | Late-Join / TV Reload Recovery | Mid-round (some letters revealed, scores non-zero), reload Tab B (`/?view=tv`). | Tab B emits `TV_HELLO`, receives `SYNC_STATE` from Tab A, and restores the exact mid-round board, scores, theme, and active team automatically. |
| **TC-312** | Same-Tab Split-Screen Mode | In Single-Screen Play Mode, open Host Menu → click `Split-Screen Mode`. | Viewport splits cleanly: left pane shows interactive Phaser Teacher Console (with secret answer), right pane shows clean TV Stage (no menu button). Spin, letter clicks, Correctly/Incorrectly Guessed, and Reveal work live with no doubled SFX. |
| **TC-313** | Copy TV Link & Safe Open TV Tab (No `window.open`) | Click `Copy TV Link` and `Open TV Screen ↗` from Host Menu / Host Console; also grep codebase for `window.open`. | `Copy TV Link` copies `?view=tv` URL and shows Phaser toast; `Open TV Screen ↗` uses real `<a target="_blank" rel="noopener noreferrer">`; `grep -rn "window\.open\|window\.alert" src/` returns zero matches. |
| **TC-314** | Create Mode & JSON Pack Regression | Return to Create Mode, edit puzzles/teams, save `.json`, re-load `.json` inside Host Console / Host Menu. | JSON loads cleanly and immediately syncs the new pack to any connected `?view=tv` tab. |

---

## 6. Commands & Prompt to Pass to the Next Agent

### Option A — Copy-Paste Agent Handoff Prompt
Pass the block below directly to the next coding agent:

```text
You are executing Phase 3 of the Classroom Wheel of Fortune (Phaser.js + React + Vite) application.

Read `/AGENT_HANDOFF_PHASE_3.md` in full before editing any files and implement every requirement:

1. Solve Verdict & Reveal Controls:
   - Add three clear teacher round-verdict actions in `PlayPanel.tsx`, `HostMenuOverlay.ts`, and the Teacher Console:
     a) `✓ Correctly Guessed (+500)` (emerald): reveals all puzzle tiles, awards +500 pts to active team, expands board/podiums, triggers confetti + Owl celebration + win fanfare.
     b) `✕ Incorrect Guess (-200)` (rose/red): deducts 200 pts from active team (clamped at >= 0), does NOT reveal any puzzle tiles, plays miss SFX, triggers sympathetic Owl wobble + floating `-200!` burst + TV callout (`NOT QUITE! -200 PTS` / `Turn passes to [Next Team]!`), advances turn to next team, and swings back to Roulette Spotlight if currently on Letters.
     c) `Reveal Answer (No Pts)`: reveals all puzzle tiles with zero score change and marks the round solved so the teacher can proceed to Next Round.

2. Dual-Screen & Split-Screen Presenter Mode (Teacher Laptop vs. Projected TV):
   - Create `src/utils/presenterSync.ts` using `BroadcastChannel('classroom-wof-sync-v1')` with `localStorage` `storage`-event fallback, heartbeat (`TV_HELLO`/`HOST_HELLO`), full `SYNC_STATE` snapshots, remote commands (`CMD_SPIN`, `CMD_EFFECT`), and TV spin outcomes (`TV_SPIN_RESULT`).
   - Support URL query modes in `src/App.tsx` & `src/components/PlayPanel.tsx`:
     a) `/?view=tv` (Projected TV Display): 100% pure Phaser `ClassroomWheelScene` with `hideHostMenuButton: true` (no corner menu button, no `M` menu trigger, no private answer ever shown), live-synced to the Teacher Console.
     b) `/?view=host` (Teacher Laptop Console): Dedicated 100% Phaser-rendered Teacher Console (`src/phaser/HostConsoleScene.ts` + `src/components/HostConsoleStage.tsx` at `STAGE_RENDER_SCALE = 2`) displaying the private answer, live TV connection status, `SPIN WHEEL!`, `Correctly Guessed (+500)`, `Incorrect Guess (-200)`, `Reveal Answer`, `Hint`, `Clue`, remote Phaser A–Z letter pad, team turn/score controls, themes, JSON pack loader, and `Open TV Screen` / `Copy TV Link`.
     c) In-App `Split-Screen Mode` toggle (accessible from Phaser Host Menu and Host Console): splits the viewport side-by-side with the Phaser Teacher Console on the left and the clean Projected TV Stage (`hideHostMenuButton: true`) on the right, synced live with single-source audio.
   - CRITICAL: NEVER call `window.open()` or `window.alert()`. Use `navigator.clipboard.writeText(...)` for Copy TV Link and a hidden `<a href="?view=tv" target="_blank" rel="noopener noreferrer">` element for `Open TV Screen`.

3. Preserve all prior guarantees:
   - Keep `STAGE_RENDER_SCALE = 2` (`2560×1440`, `resolution: STAGE_RENDER_SCALE` on all Phaser text).
   - Keep Spotlight Roulette collapse/expand choreography, unified `#FACC15` team score colors, pure Phaser Play Mode, and HTML Create Mode + `.json` save/load intact.

4. Run `npm run lint && npm run build` and verify all test cases (`TC-301` through `TC-314`) plus the forbidden-API check in `/AGENT_HANDOFF_PHASE_3.md`.
```

### Option B — Verification CLI Command Snippet
```bash
# Confirm no window.open/window.alert usage, new presenter modules exist, TypeScript & production build pass, and dev server is live
! grep -rnE "window\.(open|alert)" src/ && test -f src/utils/presenterSync.ts && npm run lint && npm run build && curl -sS -o /dev/null -w "DEV_SERVER_HTTP_%{http_code}\n" http://127.0.0.1:3000
```
