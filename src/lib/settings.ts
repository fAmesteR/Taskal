// Shared app settings - persisted in localStorage under the existing key.
// Extracted from pages/Settings.tsx so non-page code (FocusTimer) can read it.

export const SETTINGS_KEY = "focusplanner_settings";

export interface AppSettings {
  defaultDuration: number;
  sounds: boolean;
  /** Pomodoro cycles: split focus into blocks with timed breaks. Off by default. */
  pomodoroEnabled: boolean;
  /** Auto-start breaks and the next block (reference behavior). */
  pomodoroAutoBreak: boolean;
  /** UI theme preference */
  theme: "dark" | "light" | "system";
  /** Sound volume 0-100 */
  soundVolume: number;
  /** Show streaks widget on home screen */
  showStreaks: boolean;
  /** Show confetti animation on task completion */
  showConfetti: boolean;
}

export const defaultSettings: AppSettings = {
  defaultDuration: 25,
  sounds: true,
  pomodoroEnabled: false,
  pomodoroAutoBreak: true,
  theme: "light",
  soundVolume: 70,
  showStreaks: true,
  showConfetti: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const settings: AppSettings = { ...defaultSettings, ...(raw ? JSON.parse(raw) : null) };
    // The theme becomes a class name, and a bad one stops the app before it renders.
    if (!["dark", "light", "system"].includes(settings.theme)) settings.theme = defaultSettings.theme;
    return settings;
  } catch {
    return { ...defaultSettings };
  }
}