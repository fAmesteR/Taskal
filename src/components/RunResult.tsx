import { useEffect, useRef, useState } from "react";
import type { RunSummary } from "@/components/FocusTimer";
import { MIN_RUN_SECONDS, runMinutes } from "@/types/task";
import type { SessionResult } from "@/api/v2sessions";
import { categoryLabel, COMPLETION_RATIO, INTEGRITY_THRESHOLD, MIN_SESSION_MIN, SCORING_ON } from "@/lib/scoring";
import { triggerConfetti } from "@/lib/effects";
import { gsap, useGSAP, EASE, MOTION_OK, reducedMotion } from "@/lib/motion";

interface Row { k: string; v: string }

function reasonFor(r: SessionResult): string {
  if (r.status === "invalid") return "This run was flagged by the integrity check, so it isn't scored.";
  if (r.actualMinutes < MIN_SESSION_MIN)
    return `Runs shorter than ${MIN_SESSION_MIN} minutes aren't scored. This one lasted ${r.actualMinutes} min. Finish the first lap next time.`;
  if (r.plannedMinutes > 0 && r.actualMinutes / r.plannedMinutes < COMPLETION_RATIO)
    return `You stopped before 90% of the planned ${r.plannedMinutes} minutes, so the run isn't scored.`;
  if (r.integrity < INTEGRITY_THRESHOLD)
    return `Integrity fell to ${Math.round(r.integrity * 100)}%. Runs below 75% aren't scored. Stay in the app to keep it high.`;
  return "The server didn't score this run.";
}

function clock(secs: number) {
  const m = Math.floor(secs / 60), s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function RunResult({ summary, onClose }: { summary: RunSummary; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const pointsEl = useRef<HTMLParagraphElement>(null);
  // With scoring off there is no verdict to wait for.
  const [results, setResults] = useState<SessionResult[] | null>(SCORING_ON ? null : []);

  useEffect(() => {
    let live = true;
    summary.results.then((r) => live && setResults(r)).catch(() => live && setResults([]));
    return () => { live = false; };
  }, [summary]);

  const scored = (results ?? []).filter((r) => r.status === "ended" && r.score);
  const points = scored.reduce((n, r) => n + (r.score?.finalScore ?? 0), 0);
  const ok = scored.length > 0;
  const pending = results === null;
  const unverified = results !== null && results.length === 0;

  let headline = "Checking your run";
  let reason = "";
  let rows: Row[] = [];
  const tooShort = summary.elapsedSeconds < MIN_RUN_SECONDS;
  if (!SCORING_ON) {
    headline = tooShort ? "Too short to count" : summary.outcome === "finished" ? "Run done" : "Run ended";
    reason = tooShort ? "Runs under a minute aren't saved." : `${runMinutes(summary.elapsedSeconds)} min focused`;
  } else if (!pending) {
    if (ok && scored.length === 1) {
      const s = scored[0].score!;
      const capped = Math.round(s.basePoints / 10) < scored[0].actualMinutes;
      rows = [
        { k: `Base, ${Math.round(s.basePoints / 10)} min × 10`, v: s.basePoints.toLocaleString() },
        ...(capped ? [{ k: "Daily cap reached", v: `${scored[0].actualMinutes - Math.round(s.basePoints / 10)} min unscored` }] : []),
        { k: `${categoryLabel(summary.category)} bonus`, v: `× ${s.categoryMultiplier.toFixed(1)}` },
        ...(s.difficultyMultiplier !== 1 ? [{ k: "Deep focus", v: `× ${s.difficultyMultiplier.toFixed(1)}` }] : []),
        { k: `Integrity ${Math.round(scored[0].integrity * 100)}%`, v: `× ${scored[0].integrity.toFixed(2)}` },
        { k: "Streak", v: `× ${s.streakMultiplier.toFixed(2)}` },
      ];
    } else if (ok) {
      rows = scored.map((r, i) => ({ k: `Block ${i + 1}, ${r.actualMinutes} min`, v: `+${(r.score?.finalScore ?? 0).toLocaleString()}` }));
    } else {
      rows = [
        { k: "Focused time", v: clock(summary.elapsedSeconds) },
        { k: "Integrity", v: `${Math.round((results?.[0]?.integrity ?? summary.localIntegrity) * 100)}%` },
        { k: "Times away", v: String(summary.switches) },
      ];
    }
    headline = ok ? "Run scored" : unverified ? "Not verified" : "Not scored";
    reason = unverified
      ? "We couldn't reach the server, so this run didn't earn league points. It still counts toward your streak and stats on this device."
      : ok ? "" : reasonFor(results![results!.length - 1]);
  }

  // Result reveal: headline, then the points count up and pop, then the breakdown.
  useGSAP(
    () => {
      if (pending) return;
      // With scoring off, finishing is the thing to celebrate.
      if (!SCORING_ON && summary.outcome === "finished" && !tooShort) triggerConfetti();
      if (ok && pointsEl.current) {
        const counter = { n: 0 };
        const write = () => { if (pointsEl.current) pointsEl.current.textContent = `+${Math.round(counter.n).toLocaleString()}`; };
        if (reducedMotion()) {
          counter.n = points;
          write();
        } else {
          gsap.to(counter, { n: points, duration: 1.1, delay: 0.15, ease: "power2.out", onUpdate: write });
        }
        if (summary.outcome === "finished") triggerConfetti();
      }
      gsap.matchMedia().add(MOTION_OK, () => {
        const has = (sel: string) => !!root.current?.querySelector(sel);
        const tl = gsap.timeline({ defaults: { ease: EASE } });
        tl.from("[data-r='head']", { y: 14, autoAlpha: 0, duration: 0.4, stagger: 0.08 });
        if (has("[data-r='points']"))
          tl.from("[data-r='points']", { scale: 0.6, autoAlpha: 0, transformOrigin: "left bottom", duration: 0.7, ease: "back.out(1.6)" }, "-=0.2");
        if (has("[data-r='row']")) tl.from("[data-r='row']", { y: 8, autoAlpha: 0, stagger: 0.06, duration: 0.3 }, "-=0.35");
      });
    },
    { scope: root, dependencies: [pending], revertOnUpdate: true },
  );

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-h"
      className="night fixed inset-0 z-[60] overflow-y-auto bg-background text-foreground"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col gap-5 px-6 pb-[calc(28px+env(safe-area-inset-bottom))] pt-[calc(40px+env(safe-area-inset-top))]">
        <div data-r="head" className="flex flex-col gap-1.5">
          <p className="break-words text-[15px] text-muted-foreground">{summary.title}</p>
          <h1 id="result-h" className="font-num text-5xl leading-none">{headline}</h1>
        </div>

        {pending && (
          <p role="status" className="text-[15px] text-muted-foreground">The server is checking integrity and working out your points.</p>
        )}

        {ok && (
          <div data-r="points">
            <p ref={pointsEl} className="font-num text-[128px] font-black leading-[0.85] text-accent">+0</p>
            <p className="mt-2 text-[15px] text-secondary-foreground">points added to your weekly score</p>
          </div>
        )}

        {reason && <p data-r="head" className="max-w-[32ch] text-[17px] leading-normal">{reason}</p>}

        {rows.length > 0 && (
          <dl className="flex flex-col rounded-[20px] border border-border bg-card px-4 py-1.5">
            {rows.map((r, i) => (
              <div key={r.k} data-r="row" className={`flex justify-between gap-3 py-3 ${i < rows.length - 1 ? "border-b border-border" : ""}`}>
                <dt className="text-sm text-muted-foreground">{r.k}</dt>
                <dd className="text-sm font-bold tabular-nums">{r.v}</dd>
              </div>
            ))}
          </dl>
        )}

        <button onClick={onClose} className="mt-auto h-[60px] rounded-[18px] bg-[#3D5AFE] text-[17px] font-bold text-white">
          Back to today
        </button>
      </div>
    </div>
  );
}
