import { useState, useEffect, useRef } from "react";
import { Pause, Play, Check, SkipForward, Coffee, NotebookPen, X, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Task } from "@/types/task";
import { useFocusGuard } from "@/hooks/useFocusGuard";
import { usePomodoro } from "@/hooks/usePomodoro";
import { loadSettings } from "@/lib/settings";
import { playCompletionSound, playStartSound } from "@/lib/effects";
import { categoryLabel, LAP_SECONDS, SCORING_ON } from "@/lib/scoring";
import type { SessionResult } from "@/api/v2sessions";
import { Track } from "@/components/Track";
import { gsap, useGSAP, MOTION_OK } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface RunSummary {
  taskId: string;
  title: string;
  category: Task["category"];
  difficulty: Task["difficulty"];
  openEnded: boolean;
  plannedMinutes: number;
  elapsedSeconds: number;
  outcome: "finished" | "gaveUp";
  localIntegrity: number;
  switches: number;
  awaySeconds: number;
  /** Server verdicts for every session in this run (one per pomodoro block). Empty = unverified. */
  results: Promise<SessionResult[]>;
}

interface FocusTimerProps {
  task: Task;
  onComplete: (id: string, elapsedSeconds: number) => void;
  onFail: (id: string, elapsedSeconds: number) => void;
  onTick: (id: string, elapsedSeconds: number) => void;
  onNote?: (id: string, note: string) => void;
  /** Wait for a tap before counting: for a run this page did not start. */
  startPaused?: boolean;
  onSessionStart?: (taskId: string, opts?: { blockMinutes?: number }) => Promise<{ sessionId: string }>;
  onSessionEnd?: (sessionId: string) => Promise<SessionResult | void>;
  onFinish?: (summary: RunSummary) => void;
}

const TONE = {
  good: { text: "text-success", bar: "bg-success" },
  watch: { text: "text-warning", bar: "bg-warning" },
  risk: { text: "text-destructive", bar: "bg-destructive" },
};

function formatTime(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function FocusTimer({ task, onComplete, onFail, onTick, onNote, startPaused, onSessionStart, onSessionEnd, onFinish }: FocusTimerProps) {
  const [elapsed, setElapsed] = useState(task.elapsedSeconds);
  // ponytail: pomodoro phase and block count are not saved, so a reload restarts the block.
  const [paused, setPaused] = useState(!!startPaused);
  const [finished, setFinished] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionStarting, setSessionStarting] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [sessionNote, setSessionNote] = useState(task.sessionNote ?? "");
  const [confirmEnd, setConfirmEnd] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const baseElapsedRef = useRef(task.elapsedSeconds);
  const resumeAtRef = useRef<number>(Date.now());
  const lastReportedRef = useRef(task.elapsedSeconds);

  // Mirror of sessionId for interval/async closures — state alone goes stale
  // inside the timer interval (it's created before the session id arrives).
  const sessionIdRef = useRef<string | null>(null);
  const setSession = (id: string | null) => {
    sessionIdRef.current = id;
    setSessionId(id);
  };

  // Pomodoro (off by default; read once per mounted timer)
  const settingsRef = useRef(loadSettings());
  const cfg = settingsRef.current;
  const blockSeconds = Math.max(60, cfg.defaultDuration * 60);
  const pom = usePomodoro({ enabled: cfg.pomodoroEnabled, autoBreak: cfg.pomodoroAutoBreak });
  const inBreak = pom.enabled && pom.phase !== "focus";
  // The task clock only runs during an active focus phase
  const inFocusRun = !pom.enabled || (pom.phase === "focus" && !pom.idle);
  const blockStartRef = useRef(task.elapsedSeconds);
  const boundaryFiredRef = useRef(false);

  const openEnded = !!task.openEnded;
  const totalSeconds = task.estimatedMinutes * 60;
  const remaining = Math.max(0, totalSeconds - elapsed);

  // During breaks/idle the guard is fully inactive — break-time tab switches
  // must not leak into the next block's integrity.
  const guard = useFocusGuard({ sessionId, active: !finished && inFocusRun, paused, elapsedSeconds: elapsed });
  const integrityPct = Math.round(guard.integrity * 100);

  const sessionFailedRef = useRef(false);
  const finalizingRef = useRef<Promise<void>>(Promise.resolve());
  const resultsRef = useRef<Promise<SessionResult | null>[]>([]);

  async function ensureSessionStarted() {
    // No session means no heartbeat, no end call and no results either.
    if (!SCORING_ON || !onSessionStart) return;
    if (sessionIdRef.current || sessionStarting || sessionFailedRef.current) return;

    let opts: { blockMinutes: number } | undefined;
    if (pom.enabled) {
      // A pomodoro block is its own server session, sized to the block (or the
      // task's remaining time if smaller). Below the server's 20-min floor no
      // session can earn points — run the block locally without one.
      const remainingSec = openEnded ? Infinity : Math.max(0, totalSeconds - baseElapsedRef.current);
      const sec = Math.min(blockSeconds, remainingSec);
      if (sec < 20 * 60) return;
      opts = { blockMinutes: Math.floor(sec / 60) };
    }

    setSessionStarting(true);
    try {
      // The server abandons any still-live session on start; let the previous
      // block's end land first (skipping a break can start the next block early).
      await finalizingRef.current;
      const res = await onSessionStart(task.id, opts);
      setSession(res.sessionId);
    } catch {
      sessionFailedRef.current = true;
      toast.warning("Couldn't reach the server", {
        description: "Your timer still runs, but this run won't earn league points.",
      });
    } finally {
      setSessionStarting(false);
    }
  }

  /** Ends the live session (if any) and resolves with the server's verdict. */
  function finalizeSession(): Promise<SessionResult | null> {
    // Read via ref: the timer interval's closure holds a stale sessionId state.
    const sid = sessionIdRef.current;
    if (!onSessionEnd || !sid) return Promise.resolve(null);
    sessionIdRef.current = null; // guard against double-end (timer + click)
    const verdict = (async () => {
      try {
        await guard.flush();
        return (await onSessionEnd(sid)) || null;
      } catch {
        return null; // local UX preserved
      }
    })();
    finalizingRef.current = verdict.then(() => undefined);
    resultsRef.current.push(verdict);
    return verdict;
  }

  function finishRun(outcome: RunSummary["outcome"]) {
    if (finished) return;
    setFinished(true);
    void finalizeSession();
    onFinish?.({
      taskId: task.id,
      title: task.title,
      category: task.category,
      difficulty: task.difficulty,
      openEnded,
      plannedMinutes: task.estimatedMinutes,
      elapsedSeconds: lastReportedRef.current,
      outcome,
      localIntegrity: guard.integrity,
      switches: guard.switchCount,
      awaySeconds: guard.blockedSeconds,
      results: Promise.all(resultsRef.current).then((r) => r.filter((x): x is SessionResult => !!x)),
    });
    if (outcome === "finished") {
      playCompletionSound();
      onComplete(task.id, lastReportedRef.current);
    } else {
      onFail(task.id, lastReportedRef.current);
    }
  }

  useEffect(() => {
    if (paused || finished || !inFocusRun) return;
    ensureSessionStarted();
    resumeAtRef.current = Date.now();

    const id = setInterval(() => {
      let next = baseElapsedRef.current + Math.floor((Date.now() - resumeAtRef.current) / 1000);
      // After a sleep or a throttled tab the clock jumps; stop at the end of the run or block.
      if (!openEnded) next = Math.min(next, totalSeconds);
      if (pom.enabled) next = Math.min(next, blockStartRef.current + blockSeconds);
      if (next === lastReportedRef.current) return;
      const prev = lastReportedRef.current;
      lastReportedRef.current = next;
      setElapsed(next);
      onTick(task.id, next);

      if (!openEnded && next >= totalSeconds) {
        clearInterval(id);
        finishRun("finished");
        return;
      }

      // Open runs are laps of 20 minutes; the first one unlocks points.
      if (openEnded && !pom.enabled) {
        const lap = Math.floor(next / LAP_SECONDS);
        if (lap > Math.floor(prev / LAP_SECONDS)) {
          toast.success(SCORING_ON && lap === 1 ? "Lap 1 done. This run now earns points." : `Lap ${lap} done. Keep going.`);
        }
      }

      // Pomodoro block boundary (task completion above wins the tie)
      if (pom.enabled && !boundaryFiredRef.current && next - blockStartRef.current >= blockSeconds) {
        boundaryFiredRef.current = true;
        clearInterval(id);
        playCompletionSound();
        void finalizeSession().then((r) => {
          if (r?.score) toast.success(`Block scored: +${r.score.finalScore.toLocaleString()} points`);
        });
        setSession(null);
        pom.completeBlock();
        toast.success("Focus block complete", { description: "Break time. You've earned it." });
      }
    }, 500);

    return () => {
      clearInterval(id);
      baseElapsedRef.current = lastReportedRef.current;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, finished, inFocusRun, task.id, totalSeconds]);

  // Another tab may be running this clock; while paused here, follow it.
  useEffect(() => {
    if (!paused || task.elapsedSeconds <= lastReportedRef.current) return;
    baseElapsedRef.current = lastReportedRef.current = blockStartRef.current = task.elapsedSeconds;
    setElapsed(task.elapsedSeconds);
  }, [paused, task.elapsedSeconds]);

  // The next block can start on its own, so say when a break is over.
  const wasBreakRef = useRef(false);
  useEffect(() => {
    if (wasBreakRef.current && !inBreak) playStartSound();
    wasBreakRef.current = inBreak;
  }, [inBreak]);

  // New focus block: anchor its start and re-arm the boundary + session retry
  useEffect(() => {
    if (pom.enabled && pom.phase === "focus") {
      blockStartRef.current = baseElapsedRef.current;
      boundaryFiredRef.current = false;
      sessionFailedRef.current = false;
    }
  }, [pom.enabled, pom.phase]);

  const prevSwitchesRef = useRef(guard.switchCount);
  useEffect(() => {
    if (guard.switchCount > prevSwitchesRef.current) {
      prevSwitchesRef.current = guard.switchCount;
      if (SCORING_ON) toast.warning("You left the run", { description: "Time away lowers integrity. Below 75% the run isn't scored." });
    }
  }, [guard.switchCount]);

  // "End run" needs a second tap within 3 seconds.
  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(t);
  }, [confirmEnd]);

  // Day turns to night: the stadium lights come up.
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.fromTo(
          root.current,
          { autoAlpha: 0, filter: "brightness(1.8)" },
          { autoAlpha: 1, filter: "brightness(1)", duration: 0.6, ease: "power2.out", clearProps: "filter" },
        );
      });
    },
    { scope: root },
  );

  // Pomodoro display: the dial shows the current phase (block or break).
  const blockElapsed = Math.max(0, elapsed - blockStartRef.current);
  const blockRemaining = Math.max(0, blockSeconds - blockElapsed);
  const digitsSeconds = inBreak ? pom.breakRemaining : pom.enabled ? blockRemaining : openEnded ? elapsed : remaining;
  const trackValue = inBreak
    ? pom.breakTotal > 0 ? pom.breakRemaining / pom.breakTotal : 0
    : pom.enabled
      ? Math.min(1, blockElapsed / blockSeconds)
      : openEnded
        ? elapsed / LAP_SECONDS
        : totalSeconds > 0 ? Math.min(1, elapsed / totalSeconds) : 0;
  const bricksFilled = pom.blocksCompleted === 0 ? 0 : pom.blocksCompleted % 4 === 0 ? 4 : pom.blocksCompleted % 4;

  const lapLabel = paused
    ? "Paused"
    : pom.enabled
      ? inBreak ? (pom.phase === "long" ? "Long break" : "Short break") : `Block ${pom.blocksCompleted + 1}`
      : openEnded ? `Lap ${Math.floor(elapsed / LAP_SECONDS) + 1}` : "Planned run";
  const unlocked = elapsed >= LAP_SECONDS;
  const subClock = inBreak
    ? pom.idle ? "Break ready" : "Switching apps is fine on a break"
    : pom.enabled
      ? "left in this block"
      : openEnded
        ? !SCORING_ON ? "focused so far" : unlocked ? "Points unlocked" : "Points unlock at 20:00"
        : `left of ${task.estimatedMinutes} min`;

  const tone = TONE[integrityPct >= 90 ? "good" : integrityPct >= 75 ? "watch" : "risk"];
  const integrityNote = inBreak
    ? "Integrity isn't tracked on a break."
    : paused
      ? "Paused. Paused time lowers integrity, by up to 25 points."
      : guard.switchCount > 0
        ? `Away ${guard.switchCount} ${guard.switchCount === 1 ? "time" : "times"}, ${guard.blockedSeconds} s in total. Below 75% the run isn't scored.`
        : "Stay in the app. Leaving it lowers integrity, and below 75% the run isn't scored.";

  const titleText = paused ? "Paused, Taskal" : inBreak ? `${formatTime(pom.breakRemaining)} break, Taskal` : `${formatTime(digitsSeconds)} focus, Taskal`;
  useEffect(() => {
    document.title = titleText;
    return () => { document.title = "Taskal"; };
  }, [titleText]);

  const handleTogglePause = async () => {
    if (paused) {
      await ensureSessionStarted();
      playStartSound();
    }
    setPaused(!paused);
  };

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={`Focus run: ${task.title}`}
      className="night fixed inset-0 z-[60] overflow-y-auto bg-background text-foreground"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col gap-3.5 px-5 pb-[calc(28px+env(safe-area-inset-bottom))] pt-[calc(20px+env(safe-area-inset-top))]">
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="self-start rounded-full bg-secondary px-2.5 py-1 text-[13px] font-semibold text-secondary-foreground">
              {categoryLabel(task.category)}{task.difficulty === "DeepFocus" ? ", deep focus" : ""}
            </span>
            <p className="truncate text-[17px] font-semibold">{task.title}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => setShowNotes(true)}
              aria-label="Session notes"
              className="grid h-11 w-11 place-items-center rounded-[14px] border-[1.5px] border-input"
            >
              <NotebookPen className="h-[18px] w-[18px]" aria-hidden />
            </button>
            <button
              onClick={() => (confirmEnd ? finishRun("gaveUp") : setConfirmEnd(true))}
              className={cn(
                "h-11 rounded-[14px] border-[1.5px] px-4 text-sm font-bold transition-colors",
                confirmEnd ? "border-destructive bg-destructive text-destructive-foreground" : "border-input",
              )}
            >
              {confirmEnd ? "Tap again to end" : "End run"}
            </button>
          </div>
        </header>

        <Track
          value={trackValue}
          loop={openEnded && !pom.enabled}
          runnerColor={inBreak ? "#3DDC84" : "#FF6A2B"}
          className="aspect-[268/448] h-[min(468px,calc(100dvh-390px))] min-h-[280px] self-center"
        >
          <span className="text-[15px] font-bold text-muted-foreground">{lapLabel}</span>
          <span role="timer" className="font-num text-[clamp(56px,10dvh,84px)] leading-none">{formatTime(digitsSeconds)}</span>
          <span className={cn("max-w-[180px] text-sm font-semibold", SCORING_ON && openEnded && unlocked && !pom.enabled ? "text-[#FF8A57]" : "text-muted-foreground")}>
            {subClock}
          </span>
          {pom.enabled && (
            <span className="mt-2 flex gap-1.5" role="img" aria-label={`${pom.blocksCompleted} focus blocks done this cycle`}>
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cn("h-1.5 w-6 rounded-full", i < bricksFilled ? "bg-primary" : "bg-muted")} />
              ))}
            </span>
          )}
        </Track>

        {SCORING_ON && (
          <section aria-label="Integrity" className="flex flex-col gap-2.5 rounded-[20px] border border-border bg-card px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex items-center gap-1.5 text-[15px] font-bold">
                <ShieldCheck className="h-4 w-4" aria-hidden /> Integrity
              </span>
              <span className={cn("font-num text-3xl leading-none", tone.text)}>{integrityPct}%</span>
            </div>
            <div className="relative h-2 rounded-full bg-muted">
              <div
                className={cn("h-full origin-left rounded-full transition-transform duration-500", tone.bar)}
                style={{ transform: `scaleX(${guard.integrity})` }}
              />
              <span aria-hidden className="absolute -bottom-[3px] -top-[3px] left-3/4 w-0.5 rounded-sm bg-foreground/55" />
            </div>
            <p className="text-[13px] text-muted-foreground">{integrityNote}</p>
          </section>
        )}

        <div className="mt-auto flex gap-3">
          {pom.enabled && pom.idle ? (
            <button
              onClick={pom.begin}
              className="flex h-16 flex-1 items-center justify-center gap-2.5 rounded-[20px] border border-input bg-secondary text-[17px] font-bold"
            >
              {inBreak ? <Coffee className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}
              {inBreak ? "Start break" : "Start next block"}
            </button>
          ) : inBreak ? (
            <button
              onClick={pom.skipBreak}
              className="flex h-16 flex-1 items-center justify-center gap-2.5 rounded-[20px] border border-input bg-secondary text-[17px] font-bold"
            >
              <SkipForward className="h-5 w-5" aria-hidden /> Skip break
            </button>
          ) : (
            <button
              onClick={handleTogglePause}
              disabled={sessionStarting}
              aria-label={paused ? "Resume run" : "Pause run"}
              className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] border border-input bg-secondary disabled:opacity-45"
            >
              {paused ? <Play className="h-6 w-6 fill-current" aria-hidden /> : <Pause className="h-6 w-6 fill-current" aria-hidden />}
            </button>
          )}
          <button
            onClick={() => finishRun("finished")}
            className="flex h-16 flex-1 items-center justify-center gap-2.5 rounded-[20px] bg-[#3D5AFE] text-[17px] font-bold text-white"
          >
            <Check className="h-5 w-5" strokeWidth={2.4} aria-hidden /> Finish run
          </button>
        </div>
      </div>

      {showNotes && (
        <div className="absolute inset-0 z-10 flex flex-col gap-3 bg-background px-5 pb-7 pt-[calc(20px+env(safe-area-inset-top))]">
          <div className="mx-auto flex w-full max-w-md items-center justify-between">
            <h2 className="font-num text-[32px] leading-none">Session notes</h2>
            <button onClick={() => setShowNotes(false)} aria-label="Close notes" className="grid h-11 w-11 place-items-center rounded-[14px] border-[1.5px] border-input">
              <X className="h-[18px] w-[18px]" aria-hidden />
            </button>
          </div>
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3">
            <label htmlFor="run-scratch" className="text-sm text-muted-foreground">
              Park stray thoughts here so they don't pull you out of the run. The clock keeps going.
            </label>
            <textarea
              id="run-scratch"
              value={sessionNote}
              onChange={(e) => { setSessionNote(e.target.value); onNote?.(task.id, e.target.value); }}
              autoFocus
              className="min-h-[220px] flex-1 resize-none rounded-[18px] border border-input bg-card p-4 text-[15px] outline-none focus:border-primary"
            />
            <button onClick={() => setShowNotes(false)} className="h-14 rounded-2xl bg-[#3D5AFE] text-base font-bold text-white">
              Back to the run
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
