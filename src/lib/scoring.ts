import type { TaskCategory, TaskDifficulty } from "@/types/task";

/**
 * Leagues need Cloud Functions and database reads, neither of which the launch has.
 * Off unless a build sets VITE_SCORING=on: no scoring calls, no league or points UI.
 */
export const SCORING_ON = import.meta.env.VITE_SCORING === "on";

// Client mirror of functions/src/v2/functions.ts, used for previews and result breakdowns.
// The server stays authoritative; these numbers only explain what it did.
export const CATEGORY_MULT: Record<TaskCategory, number> = {
  DeepWork: 1.3,
  Study: 1.2,
  Workout: 1.1,
  Reading: 1.0,
  Admin: 0.9,
};
export const DIFF_MULT: Record<TaskDifficulty, number> = { Normal: 1, DeepFocus: 1.2 };
export const MIN_SESSION_MIN = 20;
export const DAILY_CAP_MIN = 360;
export const INTEGRITY_THRESHOLD = 0.75;
export const COMPLETION_RATIO = 0.9;
export const LAP_SECONDS = 20 * 60;

export const CATEGORIES: { value: TaskCategory; label: string }[] = [
  { value: "DeepWork", label: "Deep work" },
  { value: "Study", label: "Study" },
  { value: "Workout", label: "Workout" },
  { value: "Reading", label: "Reading" },
  { value: "Admin", label: "Admin" },
];

export function categoryLabel(c?: TaskCategory) {
  return CATEGORIES.find((x) => x.value === c)?.label ?? "Deep work";
}

export function streakMult(days: number) {
  return days >= 15 ? 1.15 : days >= 8 ? 1.1 : days >= 4 ? 1.05 : 1;
}

/** Best-case points for a run at 100% integrity. */
export function maxPoints(minutes: number, cat: TaskCategory, diff: TaskDifficulty, streakDays: number) {
  return Math.floor(minutes * 10 * CATEGORY_MULT[cat] * DIFF_MULT[diff] * streakMult(streakDays));
}
