import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronRight, Play, Plus } from "lucide-react";
import { useTaskStore } from "@/hooks/useTaskStore";
import { DatePickerStrip, localDateStr } from "@/components/DatePickerStrip";
import { TaskForm, pill } from "@/components/TaskForm";
import { TaskList } from "@/components/TaskList";
import { FocusTimer, type RunSummary } from "@/components/FocusTimer";
import { RunResult } from "@/components/RunResult";
import { Track } from "@/components/Track";
import { AvatarBadge } from "@/components/AvatarBadge";
import { startSessionV2, startQuickSessionV2, endAndReadSessionV2 } from "@/api/v2sessions";
import { runMinutes, TaskCategory } from "@/types/task";
import { loadAvatar } from "@/lib/avatar";
import { loadSettings } from "@/lib/settings";
import { CATEGORIES, DAILY_CAP_MIN, SCORING_ON } from "@/lib/scoring";
import { ordinal, standing, useLiveEntries, useServerUser, weekNumber } from "@/lib/league";
import { useRise } from "@/lib/motion";
import { cn } from "@/lib/utils";

function Flame() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5c.6 3.6 5 5.4 5 10a5 5 0 0 1-10 0c0-2.2 1.1-3.7 2.2-4.7.2 1.7 1.1 2.8 2.2 3.2 0-3.4-.4-6 .6-8.5z" fill="#FF6A2B" />
    </svg>
  );
}

const Index = () => {
  const { stats, addTaskV2, startTask, startQuickFocus, completeTask, failTask, deleteTask, updateTask, getTasksForDate, getRunningTask } =
    useTaskStore();
  const navigate = useNavigate();
  const serverUser = useServerUser();
  // With scoring off the server's tier, streak and minutes go stale, so use this device's.
  const server = SCORING_ON ? serverUser : null;
  const tier = server?.leagueTier ?? null;
  const { entries } = useLiveEntries(tier);
  const me = tier ? standing(entries, tier) : null;

  // Re-render as time passes: Start buttons open on time and "today" follows midnight.
  const [, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const today = localDateStr();
  const [pickedDate, setPickedDate] = useState<string | null>(null); // null: today
  const selectedDate = pickedDate ?? today;
  // A run found running (after a reload, or from another tab) waits paused.
  const startedHere = useRef<string | null>(null);
  const [quickCategory, setQuickCategory] = useState<TaskCategory>("DeepWork");
  const [planOpen, setPlanOpen] = useState(false);
  const [result, setResult] = useState<RunSummary | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useRise(root);

  const dayTasks = getTasksForDate(selectedDate);
  const runningTask = getRunningTask();
  const showStreak = loadSettings().showStreaks;
  const streak = server?.streakDays ?? stats.currentStreak;

  const localToday = getTasksForDate(today)
    .filter((t) => t.status === "done")
    .reduce((n, t) => n + runMinutes(t.elapsedSeconds), 0);
  const todayMin = server ? server.scoredToday : localToday;

  const handleTick = useCallback((id: string, elapsedSeconds: number) => updateTask(id, { elapsedSeconds }), [updateTask]);

  const handleSessionStart = useCallback(
    async (taskId: string, opts?: { blockMinutes?: number }) => {
      const running = getRunningTask();
      if (opts?.blockMinutes) {
        return startQuickSessionV2(running?.category ?? "DeepWork", running?.difficulty ?? "Normal", opts.blockMinutes);
      }
      if (running?.id === taskId && running.openEnded) {
        return startQuickSessionV2(running.category ?? "DeepWork", running.difficulty ?? "Normal");
      }
      return startSessionV2(taskId);
    },
    [getRunningTask],
  );

  // Show the run's verdict, and stamp the server's points onto the task once known.
  const handleFinish = useCallback(
    (summary: RunSummary) => {
      setResult(summary);
      summary.results.then((rs) => {
        if (!rs.length) return;
        const pts = rs.filter((r) => r.status === "ended").reduce((n, r) => n + (r.score?.finalScore ?? 0), 0);
        updateTask(summary.taskId, { points: pts });
      });
    },
    [updateTask],
  );

  const weekLine = !SCORING_ON
    ? new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : tier ? `Week ${weekNumber()} in the ${tier} league` : `Week ${weekNumber()}`;
  const capNote = server
    ? `${Math.max(0, DAILY_CAP_MIN - todayMin)} minutes left in today's scoring cap`
    : `Up to ${DAILY_CAP_MIN} scored minutes a day`;

  let teaserTitle = "";
  let teaserSub = "";
  if (tier) {
    if (me) {
      teaserTitle = `${ordinal(me.me.rank)} in ${tier} this week`;
      teaserSub =
        me.up === 0 ? "Top league. Every point defends your spot." : me.inZone ? "In the promotion zone. Hold it until Sunday." : `${me.gap.toLocaleString()} points to the promotion zone`;
    } else {
      teaserTitle = `${tier} league, week ${weekNumber()}`;
      teaserSub = "Finish a scored run to get on the board.";
    }
  }

  const planHeading =
    selectedDate === today
      ? "Today's plan"
      : `Plan for ${new Date(`${selectedDate}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`;

  return (
    <div ref={root} className="min-h-screen pb-28">
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-5 pb-8 pt-6">
        <header data-rise className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h1 className="font-num text-[44px] leading-none">{new Date().toLocaleDateString("en-US", { weekday: "long" })}</h1>
            <p className="text-sm text-muted-foreground">{weekLine}</p>
          </div>
          <div className="flex items-center gap-2">
            {showStreak && streak > 0 && (
              <span
                aria-label={`${streak}-day streak`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-streak-soft px-3 text-sm font-bold text-streak-ink"
              >
                <Flame />
                {streak} {streak === 1 ? "day" : "days"}
              </span>
            )}
            <button onClick={() => navigate("/profile")} aria-label="Open your profile" className="rounded-full">
              <AvatarBadge config={loadAvatar()} className="h-11 w-11" emojiClassName="text-xl" />
            </button>
          </div>
        </header>

        <section data-rise aria-label="Start a focus run" className="flex flex-col gap-[18px] rounded-[28px] border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted-foreground">{server ? "Scored today" : "Focused today"}</p>
              <p className="font-num text-[72px] leading-[0.9]">
                {todayMin}
                <span className="text-[26px] font-bold text-muted-foreground"> {SCORING_ON ? `of ${DAILY_CAP_MIN} min` : "min"}</span>
              </p>
              {SCORING_ON && <p className="text-[13px] text-muted-foreground">{capNote}</p>}
            </div>
            {SCORING_ON && <Track value={todayMin / DAILY_CAP_MIN} theme="day" lane={22} runner={false} className="h-[97px] w-[58px] shrink-0" />}
          </div>

          <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                onClick={() => setQuickCategory(c.value)}
                aria-pressed={quickCategory === c.value}
                className={cn("h-11 rounded-full border-[1.5px] px-4 text-sm font-semibold transition-colors", pill(quickCategory === c.value))}
              >
                {c.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => { startedHere.current = startQuickFocus(quickCategory).id; }}
            disabled={!!runningTask}
            className="shadow-cta flex h-[60px] items-center justify-center gap-2.5 rounded-[18px] bg-primary text-[17px] font-bold text-primary-foreground transition-transform active:scale-[0.98] disabled:opacity-45"
          >
            <Play className="h-5 w-5 fill-current" aria-hidden />
            Start focusing
          </button>
          <p className="text-[13px] text-muted-foreground">
            {SCORING_ON
              ? "An open run. It starts earning points once you finish the first 20-minute lap."
              : "An open run. Finish when you're done."}
          </p>
        </section>

        {tier && (
          <button
            data-rise
            onClick={() => navigate("/leaderboard")}
            className="flex items-center gap-3.5 rounded-[22px] border border-border bg-card px-4 py-3.5 text-left"
          >
            <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-foreground font-num text-[28px] text-background">
              {me ? me.me.rank : "–"}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-bold">{teaserTitle}</span>
              <span className="text-[13px] text-muted-foreground">{teaserSub}</span>
            </span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
          </button>
        )}

        <section data-rise aria-labelledby="plan-h" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="plan-h" className="text-lg font-bold">{planHeading}</h2>
            <button
              onClick={() => setPlanOpen(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-[14px] bg-secondary px-3.5 text-sm font-bold text-secondary-foreground"
            >
              <Plus className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden />
              Plan a run
            </button>
          </div>
          <DatePickerStrip selectedDate={selectedDate} onSelect={(d) => setPickedDate(d === localDateStr() ? null : d)} />
          <TaskList
            tasks={dayTasks}
            onStart={(id) => { startedHere.current = id; startTask(id); }}
            onDelete={deleteTask}
            runningTaskId={runningTask?.id ?? null}
          />
        </section>
      </main>

      <TaskForm selectedDate={selectedDate} onAdd={addTaskV2} open={planOpen} onOpenChange={setPlanOpen} streakDays={streak} />

      {runningTask && !result && (
        <FocusTimer
          key={runningTask.id}
          task={runningTask}
          onComplete={completeTask}
          onFail={failTask}
          onTick={handleTick}
          onNote={(id, sessionNote) => updateTask(id, { sessionNote })}
          startPaused={startedHere.current !== runningTask.id}
          onSessionStart={handleSessionStart}
          onSessionEnd={endAndReadSessionV2}
          onFinish={handleFinish}
        />
      )}
      {result && <RunResult summary={result} onClose={() => setResult(null)} />}
    </div>
  );
};

export default Index;
