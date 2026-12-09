import { useState, useEffect, useCallback } from "react";
import {
  Task,
  TaskCategory,
  TaskDifficulty,
  UserStats,
  POINTS,
  MIN_RUN_SECONDS,
  runMinutes,
} from "@/types/task";
import { createTaskV2 } from "@/api/v2";
import { categoryLabel, SCORING_ON } from "@/lib/scoring";
import { ownedKey } from "@/lib/storage";

const TASKS_KEY = "focusplanner_tasks";
const STATS_KEY = "focusplanner_stats";

const defaultStats: UserStats = {
  points: 0,
  currentStreak: 0,
  longestStreak: 0,
  totalFocusMinutes: 0,
  totalTasksCompleted: 0,
  lastActiveDate: null,
};

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// Stand-ins for saved data that could not be fully read. They are not written
// back, so the stored copy survives until the person changes something.
const standIns = new WeakSet<object>();
function standIn<T extends object>(value: T) {
  standIns.add(value);
  return value;
}

function loadTasks(key: string): Task[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return standIn([]);
    const tasks = saved.filter(isObject) as unknown as Task[];
    return tasks.length === saved.length ? tasks : standIn(tasks);
  } catch {
    return standIn([]);
  }
}

function loadStats(key: string): UserStats {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { ...defaultStats };
    const saved = JSON.parse(raw);
    if (!isObject(saved)) return standIn({ ...defaultStats });
    const stats: Record<string, unknown> = { ...defaultStats, ...saved };
    let bad = false;
    for (const [field, fallback] of Object.entries(defaultStats)) {
      const v = stats[field];
      const ok = field === "lastActiveDate" ? v === null || typeof v === "string" : Number.isFinite(v);
      if (!ok) {
        stats[field] = fallback;
        bad = true;
      }
    }
    const result = stats as unknown as UserStats;
    return bad ? standIn(result) : result;
  } catch {
    return standIn({ ...defaultStats });
  }
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Local calendar date (toISOString would use UTC and shift days near midnight).
function getTodayStr() {
  return new Date().toLocaleDateString("en-CA");
}

// Calendar arithmetic, not "now minus 24 hours", which skips a day when the clocks change.
function getYesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString("en-CA");
}

export function useTaskStore() {
  // Fixed at mount, so this copy can never write into another account's data.
  const [keys] = useState(() => ({ tasks: ownedKey(TASKS_KEY), stats: ownedKey(STATS_KEY) }));
  const [tasks, setTasks] = useState<Task[]>(() => loadTasks(keys.tasks));
  const [stats, setStats] = useState<UserStats>(() => loadStats(keys.stats));

  useEffect(() => {
    if (!standIns.has(tasks)) localStorage.setItem(keys.tasks, JSON.stringify(tasks));
  }, [keys, tasks]);

  useEffect(() => {
    if (!standIns.has(stats)) localStorage.setItem(keys.stats, JSON.stringify(stats));
  }, [keys, stats]);

  // Keep up with other tabs, so one tab's copy never overwrites another's newer plan.
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === keys.tasks) setTasks(loadTasks(keys.tasks));
      if (e.key === keys.stats) setStats(loadStats(keys.stats));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [keys]);

  // ---------------------------
  // V1: local-only addTask (unchanged)
  // ---------------------------
  const addTask = useCallback(
    (
      task: Omit<
        Task,
        "id" | "status" | "elapsedSeconds" | "createdAt" | "updatedAt"
      >,
    ) => {
      const now = new Date().toISOString();
      const newTask: Task = {
        ...task,
        id: generateId(),
        status: "planned",
        elapsedSeconds: 0,
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => [...prev, newTask]);
      return newTask;
    },
    [],
  );

  // ---------------------------
  // V2: server-backed addTaskV2 — duration is derived from the start→end
  // window by the form; the backend requires 20–480 minutes.
  // ---------------------------
  const addTaskV2 = useCallback(
    async (
      task: Omit<
        Task,
        "id" | "status" | "elapsedSeconds" | "createdAt" | "updatedAt"
      > & { durationMinutes?: number; notes?: string },
    ) => {
      const now = new Date().toISOString();

      const title = task.title.trim();
      if (!title) throw new Error("title required");

      const date = task.date || getTodayStr();
      const startTime = task.startTime ?? null;

      const raw = Number(task.durationMinutes ?? task.estimatedMinutes);
      if (!Number.isFinite(raw)) throw new Error("duration required");
      const safeDurationMinutes = Math.min(480, Math.max(20, Math.floor(raw)));

      const category = task.category ?? "Study";
      const difficulty = task.difficulty ?? "Normal";

      // 1) Server create. With scoring off, skip it and make the id here.
      // ponytail: such a run has no server copy, so it goes unscored if scoring
      // is switched back on before it is run.
      const { taskId } = SCORING_ON
        ? await createTaskV2({
            title,
            date,
            startTime,
            durationMinutes: safeDurationMinutes,
            category,
            difficulty,
            notes: task.notes,
          })
        : { taskId: generateId() };

      // 2) Local add (use server id; keep local timer consistent with
      // the server-accepted minutes)
      const newTask: Task = {
        ...task,
        title,
        id: taskId,
        status: "planned",
        elapsedSeconds: 0,
        createdAt: now,
        updatedAt: now,
        estimatedMinutes: safeDurationMinutes,
      };

      setTasks((prev) => [...prev, newTask]);
      return newTask;
    },
    [],
  );

  const updateTask = useCallback((id: string, updates: Partial<Task>) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, ...updates, updatedAt: new Date().toISOString() }
          : t,
      ),
    );
  }, []);

  const deleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const startTask = useCallback(
    (id: string) => {
      updateTask(id, { status: "running" });
      setStats((prev) => ({
        ...prev,
        points: prev.points + POINTS.START_TASK,
      }));
    },
    [updateTask],
  );

  // Open-ended "quick focus": starts immediately, counts up, no planned end.
  const startQuickFocus = useCallback(
    (category: TaskCategory = "DeepWork", difficulty: TaskDifficulty = "Normal") => {
      const now = new Date().toISOString();
      const task: Task = {
        id: generateId(),
        title: `${categoryLabel(category)} session`,
        date: getTodayStr(),
        estimatedMinutes: 0,
        openEnded: true,
        category,
        difficulty,
        status: "running",
        elapsedSeconds: 0,
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => [...prev, task]);
      setStats((prev) => ({
        ...prev,
        points: prev.points + POINTS.START_TASK,
      }));
      return task;
    },
    [],
  );

  // An accidental start leaves no trace: an open run goes, a planned one returns to the plan.
  const discardRun = useCallback((id: string) => {
    setTasks((prev) =>
      prev.flatMap((t) => {
        if (t.id !== id) return [t];
        return t.openEnded ? [] : [{ ...t, status: "planned" as const, elapsedSeconds: 0, updatedAt: new Date().toISOString() }];
      }),
    );
    setStats((prev) => ({ ...prev, points: Math.max(0, prev.points - POINTS.START_TASK) }));
  }, []);

  // `seconds` comes from the timer: it calls this from an older render, whose
  // copy of the task does not have the final time.
  const completeTask = useCallback(
    (id: string, seconds: number) => {
      const task = tasks.find((t) => t.id === id);
      if (!task) return;
      if (seconds < MIN_RUN_SECONDS) return discardRun(id);

      const today = getTodayStr();
      const yesterday = getYesterdayStr();
      const focusMinutes = runMinutes(seconds);

      // A run counts on the day it was done, whichever day it was planned for.
      updateTask(id, { status: "done", date: today });

      setStats((prev) => {
        let newStreak = prev.currentStreak;
        if (prev.lastActiveDate === yesterday || prev.lastActiveDate === null) {
          newStreak = prev.currentStreak + 1;
        } else if (prev.lastActiveDate !== today) {
          newStreak = 1;
        }

        let pointsEarned =
          POINTS.COMPLETE + (newStreak > 1 ? POINTS.STREAK_BONUS : 0);

        // On-time bonus: completed within scheduled window
        if (task.startTime && task.endTime) {
          const now = new Date();
          const [eh, em] = task.endTime.split(":").map(Number);
          const endDate = new Date();
          endDate.setHours(eh, em, 0);
          if (now <= endDate) pointsEarned += POINTS.ON_TIME_BONUS;
        }

        return {
          ...prev,
          points: prev.points + pointsEarned,
          currentStreak: newStreak,
          longestStreak: Math.max(prev.longestStreak, newStreak),
          totalFocusMinutes: prev.totalFocusMinutes + focusMinutes,
          totalTasksCompleted: prev.totalTasksCompleted + 1,
          lastActiveDate: today,
        };
      });
    },
    [tasks, updateTask, discardRun],
  );

  const failTask = useCallback(
    (id: string, seconds: number) => {
      if (seconds < MIN_RUN_SECONDS) return discardRun(id);
      updateTask(id, { status: "failed" });
      setStats((prev) => ({
        ...prev,
        points: Math.max(0, prev.points + POINTS.QUIT_EARLY),
      }));
    },
    [updateTask, discardRun],
  );

  const getTasksForDate = useCallback(
    (date: string) => {
      return tasks.filter((t) => t.date === date);
    },
    [tasks],
  );

  const getTodayTasks = useCallback(() => {
    return getTasksForDate(getTodayStr());
  }, [getTasksForDate]);

  const getRunningTask = useCallback(() => {
    return tasks.find((t) => t.status === "running") || null;
  }, [tasks]);

  // A streak ends once a whole day goes by without a finished run. The stored count
  // only changes on the next finish, so work out what to show here.
  const streakAlive = (stats.lastActiveDate ?? "") >= getYesterdayStr();

  return {
    tasks,
    stats: streakAlive ? stats : { ...stats, currentStreak: 0 },

    // V1
    addTask,
    updateTask,
    deleteTask,
    startTask,
    startQuickFocus,
    completeTask,
    failTask,

    // selectors
    getTasksForDate,
    getTodayTasks,
    getRunningTask,

    // V2 additive
    addTaskV2,
  };
}
