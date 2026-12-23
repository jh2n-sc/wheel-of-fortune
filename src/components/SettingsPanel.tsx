import React, { useEffect, useId, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Download,
  GraduationCap,
  HardDrive,
  Info,
  Monitor,
  MonitorPlay,
  Moon,
  Package,
  Palette,
  RotateCcw,
  Smartphone,
  Sun,
  Tag,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import {
  APP_BUNDLE_ID,
  APP_NAME,
  APP_SUBTITLE,
  APP_VERSION,
  detectRuntimePlatform,
} from '../constants/appInfo';
import { STAGE_THEMES } from '../data/presets';
import type { AgePreset, StageThemeId } from '../types/gamePack';
import type { AppSettings, AppThemeMode } from '../utils/appSettingsStorage';
import { VOWEL_COST_MAX, VOWEL_COST_MIN, clampVowelCost } from '../utils/showSessionRules';
import appLogoUrl from '../assets/images/app_logo.jpg';

export interface SettingsPanelProps {
  settings: AppSettings;
  externalDisplayConnected: boolean;
  savedPackCount: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onExportAllSavedPacks: () => void;
}

/** Press feedback and paint-only transitions shared by every control on this page. */
const PRESSABLE =
  'min-h-[44px] touch-manipulation select-none active:scale-[0.97] transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-150';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:focus-visible:outline-emerald-400';

const FOCUS_RING_DANGER =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 dark:focus-visible:outline-rose-400';

const FIELD_LABEL = 'block text-sm font-semibold text-slate-900 dark:text-slate-100';

const FIELD_INPUT =
  'min-h-[44px] touch-manipulation rounded-xl border border-slate-200/90 bg-white px-3 text-base text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100';

const HINT_TEXT = 'mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400';

const SECONDARY_BUTTON = `flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800 ${PRESSABLE} ${FOCUS_RING}`;

const DANGER_BUTTON = `flex items-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 dark:hover:bg-rose-500 ${PRESSABLE} ${FOCUS_RING_DANGER}`;

const THEME_OPTIONS: { value: AppThemeMode; label: string; Icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

const AGE_LEVEL_OPTIONS: { value: AgePreset; label: string }[] = [
  { value: 'preschool', label: 'Preschool (Ages 3–5)' },
  { value: 'early-elementary', label: 'Grades 1–2 (Ages 6–8)' },
  { value: 'elementary', label: 'Grades 3–5 (Ages 8–11)' },
];

/** Stage themes come from the same registry the wizard and stages use. */
const STAGE_THEME_OPTIONS: { value: StageThemeId; label: string }[] = Object.values(
  STAGE_THEMES
).map((theme) => ({ value: theme.id, label: theme.name }));

/** One-line product summary; the storage row states the offline behaviour. */
const ABOUT_SUMMARY =
  'A projector-friendly classroom game show with dual-screen TV hosting, saved rounds for every class, and playful stage animations.';

interface SectionProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  children: React.ReactNode;
}

const SettingsSection: React.FC<SectionProps> = ({
  icon: Icon,
  title,
  description,
  children,
}) => (
  <section className="ui-card rounded-2xl bg-white dark:bg-slate-900">
    <header className="flex items-center gap-3 px-5 pt-5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <Icon className="size-4" strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
        {description ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
        ) : null}
      </div>
    </header>
    <div className="divide-y divide-slate-200/90 px-5 dark:divide-slate-800">{children}</div>
  </section>
);

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onToggle }) => {
  const labelId = useId();
  const descriptionId = useId();

  return (
    <div className="flex items-start justify-between gap-4 py-4">
      <div className="min-w-0">
        <p id={labelId} className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {label}
        </p>
        <p id={descriptionId} className={HINT_TEXT}>
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        onClick={onToggle}
        className={`flex w-14 shrink-0 items-center justify-end rounded-xl ${PRESSABLE} ${FOCUS_RING}`}
      >
        <span
          aria-hidden="true"
          className={`flex h-7 w-12 items-center rounded-full p-0.5 ring-1 ring-inset transition-[background-color,box-shadow] duration-150 ease-[var(--ease-out)] ${
            checked
              ? 'bg-emerald-600 ring-emerald-600 dark:bg-emerald-500 dark:ring-emerald-500'
              : 'bg-slate-200 ring-slate-500 dark:bg-slate-800 dark:ring-slate-500'
          }`}
        >
          <span
            className={`block size-6 rounded-full bg-white shadow-sm transition-transform duration-150 ease-[var(--ease-out)] dark:bg-slate-100 ${
              checked ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </span>
      </button>
    </div>
  );
};

interface InfoRowProps {
  icon: LucideIcon;
  label: string;
  value: string;
  mono?: boolean;
}

const InfoRow: React.FC<InfoRowProps> = ({ icon: Icon, label, value, mono = false }) => (
  <div className="flex items-start justify-between gap-3">
    <dt className="flex shrink-0 items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <Icon className="size-3.5" strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
      {label}
    </dt>
    <dd
      className={`min-w-0 text-right text-xs font-medium text-slate-900 dark:text-slate-100 ${
        mono ? 'break-all font-mono tabular-nums' : ''
      }`}
    >
      {value}
    </dd>
  </div>
);

/**
 * Light-first Settings and Application Information screen. Every preference is
 * owned by the caller through `onUpdateSettings`, so the panel stays stateless
 * apart from the inline reset confirmation.
 */
export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  externalDisplayConnected,
  savedPackCount,
  onUpdateSettings,
  onResetSettings,
  onExportAllSavedPacks,
}) => {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  // The field keeps its own text so multi-digit typing ("1" -> "15" -> "150")
  // is never rewritten mid-keystroke by the committed number.
  const [vowelCostInput, setVowelCostInput] = useState(() =>
    String(settings.defaultVowelCost)
  );
  const ageLevelId = useId();
  const stageThemeId = useId();
  const vowelCostId = useId();

  const runtimePlatform = detectRuntimePlatform();

  useEffect(() => {
    setVowelCostInput(String(settings.defaultVowelCost));
  }, [settings.defaultVowelCost]);

  const handleAgeLevelChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    onUpdateSettings({ defaultAgeLevel: event.target.value as AgePreset });
  };

  const handleStageThemeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    onUpdateSettings({ defaultStageTheme: event.target.value as StageThemeId });
  };

  const commitVowelCost = (raw: string) => {
    const clamped = clampVowelCost(raw, settings.defaultVowelCost);
    onUpdateSettings({ defaultVowelCost: clamped });
    setVowelCostInput(String(clamped));
  };

  const handleVowelCostChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    setVowelCostInput(next);

    const parsed = Number(next);
    if (
      next.trim() !== '' &&
      Number.isFinite(parsed) &&
      parsed >= VOWEL_COST_MIN &&
      parsed <= VOWEL_COST_MAX
    ) {
      // Valid, complete values commit instantly; partial typing waits for blur.
      onUpdateSettings({ defaultVowelCost: Math.round(parsed) });
    }
  };

  const handleVowelCostBlur = () => {
    commitVowelCost(vowelCostInput);
  };

  const handleVowelCostKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    commitVowelCost(vowelCostInput);
  };

  const handleConfirmReset = () => {
    onResetSettings();
    setConfirmResetOpen(false);
  };

  return (
    <main className="relative min-h-[100dvh] w-full overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))] sm:px-6">
        <header className="mb-5">
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Preferences are stored on this device and take effect immediately.
          </p>
        </header>

        <div className="flex flex-col gap-4">
          <SettingsSection icon={Palette} title="Appearance & Display">
            <div className="py-4">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Theme Mode</p>
              <p className={HINT_TEXT}>Light is the classroom default; System follows the device.</p>
              <div
                role="group"
                aria-label="Theme mode"
                className="mt-3 rounded-2xl bg-slate-100 p-1 dark:bg-slate-950 sm:max-w-md"
              >
                <div className="grid grid-cols-3 gap-1">
                  {THEME_OPTIONS.map(({ value, label, Icon }) => {
                    const isActive = settings.themeMode === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => onUpdateSettings({ themeMode: value })}
                        className={`flex items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold ${PRESSABLE} ${FOCUS_RING} ${
                          isActive
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <Icon
                          className="size-4"
                          strokeWidth={2}
                          absoluteStrokeWidth
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <ToggleRow
              label="Reduce Stage Animations"
              description="Keeps every wheel, tile, and banner change a quick fade with no movement."
              checked={settings.reducedMotion}
              onToggle={() => onUpdateSettings({ reducedMotion: !settings.reducedMotion })}
            />
          </SettingsSection>

          <SettingsSection icon={Volume2} title="Audio">
            <ToggleRow
              label="Sound Effects"
              description="Spins, letter reveals, and the celebration fanfare."
              checked={settings.soundEnabled}
              onToggle={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
            />
          </SettingsSection>

          <SettingsSection
            icon={GraduationCap}
            title="Classroom Defaults"
            description="Applied to newly created games"
          >
            <div className="py-4">
              <label htmlFor={ageLevelId} className={FIELD_LABEL}>
                Default Age Level Preset
              </label>
              <select
                id={ageLevelId}
                value={settings.defaultAgeLevel}
                onChange={handleAgeLevelChange}
                className={`mt-2 w-full ${FIELD_INPUT} ${FOCUS_RING}`}
              >
                {AGE_LEVEL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className={HINT_TEXT}>Sets starting puzzle difficulty and wheel wedges.</p>
            </div>

            <div className="py-4">
              <label htmlFor={stageThemeId} className={FIELD_LABEL}>
                Default TV Stage Theme
              </label>
              <select
                id={stageThemeId}
                value={settings.defaultStageTheme}
                onChange={handleStageThemeChange}
                className={`mt-2 w-full ${FIELD_INPUT} ${FOCUS_RING}`}
              >
                {STAGE_THEME_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              {/* Illustrated quick-pick, matching the wizard's theme cards. */}
              <div
                role="group"
                aria-label="Theme swatches"
                className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {STAGE_THEME_OPTIONS.map((option) => {
                  const isActive = settings.defaultStageTheme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onUpdateSettings({ defaultStageTheme: option.value })}
                      className={`flex flex-col gap-1.5 rounded-xl border bg-white p-1.5 text-xs font-semibold ${PRESSABLE} ${FOCUS_RING} ${
                        isActive
                          ? 'border-amber-500 text-slate-900 ring-2 ring-amber-500/40 dark:border-amber-400 dark:text-white dark:ring-amber-400/40'
                          : 'border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800'
                      }`}
                    >
                      <img
                        src={STAGE_THEMES[option.value].imageUrl}
                        alt=""
                        draggable={false}
                        className="h-10 w-full rounded-lg object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                      />
                      <span className="truncate pb-0.5">{option.label}</span>
                    </button>
                  );
                })}
              </div>

              <p className={HINT_TEXT}>{STAGE_THEMES[settings.defaultStageTheme].tagline}</p>
            </div>

            <ToggleRow
              label="Paid Vowels"
              description="Teams spend points to reveal a vowel instead of getting them free."
              checked={!settings.defaultFreeVowels}
              onToggle={() =>
                onUpdateSettings({ defaultFreeVowels: !settings.defaultFreeVowels })
              }
            />

            <div className="py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label htmlFor={vowelCostId} className={FIELD_LABEL}>
                    Default Vowel Cost
                  </label>
                  <p className={HINT_TEXT}>
                    Points a team spends per vowel, from {VOWEL_COST_MIN} to {VOWEL_COST_MAX}.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <input
                    id={vowelCostId}
                    type="number"
                    inputMode="numeric"
                    min={VOWEL_COST_MIN}
                    max={VOWEL_COST_MAX}
                    step={50}
                    value={vowelCostInput}
                    onChange={handleVowelCostChange}
                    onBlur={handleVowelCostBlur}
                    onKeyDown={handleVowelCostKeyDown}
                    className={`${FIELD_INPUT} ${FOCUS_RING} w-24 text-center font-mono tabular-nums`}
                  />
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    pts
                  </span>
                </div>
              </div>
            </div>
          </SettingsSection>

          <SettingsSection icon={MonitorPlay} title="Demo & External Display">
            <ToggleRow
              label="Open Demo in Fullscreen TV Mode by Default"
              description="The demo fills the whole screen so the class can read it from across the room."
              checked={settings.demoFullscreenByDefault}
              onToggle={() =>
                onUpdateSettings({ demoFullscreenByDefault: !settings.demoFullscreenByDefault })
              }
            />

            <div className="flex items-center gap-2.5 py-4">
              <span
                aria-hidden="true"
                className={`size-2 shrink-0 rounded-full ${
                  externalDisplayConnected
                    ? 'bg-emerald-600 dark:bg-emerald-400'
                    : 'bg-slate-400 dark:bg-slate-600'
                }`}
              />
              <p className="min-w-0 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {externalDisplayConnected
                  ? 'External TV Display Connected'
                  : 'Single-Screen Mode'}
              </p>
              {externalDisplayConnected ? (
                <Tv
                  className="ml-auto size-4 shrink-0 text-slate-500 dark:text-slate-400"
                  strokeWidth={2}
                  absoluteStrokeWidth
                  aria-hidden="true"
                />
              ) : (
                <Monitor
                  className="ml-auto size-4 shrink-0 text-slate-500 dark:text-slate-400"
                  strokeWidth={2}
                  absoluteStrokeWidth
                  aria-hidden="true"
                />
              )}
            </div>
          </SettingsSection>

          <SettingsSection icon={Download} title="Library & Backup">
            <div className="py-4">
              <button
                type="button"
                onClick={onExportAllSavedPacks}
                className={`${SECONDARY_BUTTON} w-full justify-between`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Download
                    className="size-4 shrink-0"
                    strokeWidth={2}
                    absoluteStrokeWidth
                    aria-hidden="true"
                  />
                  <span className="truncate">Export All Saved Games (.json)</span>
                </span>
                <span
                  aria-hidden="true"
                  className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                >
                  {savedPackCount}
                </span>
              </button>
              <p className={HINT_TEXT}>
                {savedPackCount === 1
                  ? '1 saved game is ready to copy to another device.'
                  : `${savedPackCount} saved games are ready to copy to another device.`}
              </p>
            </div>

            <div className="py-4">
              {confirmResetOpen ? (
                <div className="animate-banner-enter rounded-xl border border-rose-200/90 bg-rose-50 p-4 dark:border-rose-900/70 dark:bg-rose-950/40">
                  <p role="status" className="text-sm font-semibold text-rose-900 dark:text-rose-100">
                    Reset every preference to its defaults?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-800 dark:text-rose-200/90">
                    Theme, audio, and classroom defaults return to factory values. Saved games stay
                    in your library.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmReset}
                      className={`${DANGER_BUTTON} flex-1 sm:flex-none`}
                    >
                      Confirm Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetOpen(false)}
                      className={`${SECONDARY_BUTTON} flex-1 sm:flex-none`}
                    >
                      <X
                        className="size-4"
                        strokeWidth={2}
                        absoluteStrokeWidth
                        aria-hidden="true"
                      />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className={`${SECONDARY_BUTTON} w-full justify-center`}
                >
                  <RotateCcw
                    className="size-4"
                    strokeWidth={2}
                    absoluteStrokeWidth
                    aria-hidden="true"
                  />
                  <span>Reset App Preferences</span>
                </button>
              )}
            </div>
          </SettingsSection>

          <SettingsSection icon={Info} title="About & Application Information">
            <div className="py-4">
              <div className="flex items-center gap-3">
                <img
                  src={appLogoUrl}
                  alt="Wheel of Fortune logo"
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  className="size-16 shrink-0 rounded-2xl object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                />
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                    {APP_NAME}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {APP_SUBTITLE}
                  </p>
                </div>
              </div>

              <dl className="mt-4 space-y-2.5 border-t border-slate-200/90 pt-4 dark:border-slate-800">
                <InfoRow icon={Tag} label="Version" value={`v${APP_VERSION}`} />
                <InfoRow
                  icon={runtimePlatform === 'Android App' ? Smartphone : Monitor}
                  label="Platform"
                  value={runtimePlatform}
                />
                <InfoRow icon={Package} label="Package" value={APP_BUNDLE_ID} mono />
                <InfoRow
                  icon={HardDrive}
                  label="Storage"
                  value="Saved locally on this device (Offline Ready)"
                />
              </dl>

              <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {ABOUT_SUMMARY}
              </p>
            </div>
          </SettingsSection>
        </div>
      </div>
    </main>
  );
};
