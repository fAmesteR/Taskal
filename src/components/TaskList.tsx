import { useRef } from "react";
import { Check, X } from "lucide-react";
import { runMinutes, Task } from "@/types/task";
import { categoryLabel, SCORING_ON } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { gsap, useGSAP, EASE, MOTION_OK } from "@/lib/motion";

interface TaskListProps {
  tasks: Task[];
  onStart: (id: string) => void;
  onDelete: (id: string) => void;
  runningTaskId: string | null;
}

const START_GRACE_MINUTES = 5;

function startAt(task: Task) {
  if (!task.startTime || !task.date) return null;
  const [h, m] = task.startTime.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const d = new Date(`${task.date}T00:00:00`);
  d.setHours(h, m, 0, 0);
  return d;
}

/** Planned runs open up to 5 minutes before their start time. */
function startGate(task: Task) {
  const start = startAt(task);
  if (!start) return { ok: true, reason: "" };
  const from = new Date(start.getTime() - START_GRACE_MINUTES * 60000);
  if (Date.now() >= from.getTime()) return { ok: true, reason: "" };
  const hhmm = `${String(from.getHours()).padStart(2, "0")}:${String(from.getMinutes()).padStart(2, "0")}`;
  return { ok: false, reason: `Opens at ${hhmm}` };
}

function startsIn(task: Task) {
  const start = startAt(task);
  if (task.status !== "planned" || !start) return null;
  const mins = Math.round((start.getTime() - Date.now()) / 60000);
  if (mins > 0 && mins <= 120) return `starts in ${mins} min`;
  if (mins <= 0 && mins >= -30) return "starting now";
  return null;
}

/** Planned start, or the local time an open run was started. */
function clock(task: Task) {
  return task.startTime ?? new Date(task.createdAt).toTimeString().slice(0, 5);
}

function meta(task: Task) {
  const cat = categoryLabel(task.category);
  const focused = Math.max(1, runMinutes(task.elapsedSeconds));
  if (task.status === "done") {
    // Points from an earlier league build stay hidden while scoring is off.
    if (!SCORING_ON || task.points === undefined) return `${cat}, ${focused} min focused`;
    return task.points > 0 ? `${cat}, ${focused} min, +${task.points.toLocaleString()} pts` : `${cat}, ${focused} min, not scored`;
  }
  if (task.status === "failed") return `${cat}, ended early`;
  const deep = task.difficulty === "DeepFocus" ? ", deep focus" : "";
  return `${cat}, ${task.estimatedMinutes} min${deep}`;
}

export function TaskList({ tasks, onStart, onDelete, runningTaskId }: TaskListProps) {
  const list = useRef<HTMLOListElement>(null);
  const ids = tasks.map((t) => t.id).join(",");

  // New rows slide in; existing rows stay put.
  useGSAP(
    () => {
      if (!list.current) return;
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from("li:not([data-seen])", {
          y: 10,
          autoAlpha: 0,
          duration: 0.35,
          ease: EASE,
          stagger: 0.04,
          clearProps: "transform,opacity,visibility",
        });
      });
      list.current?.querySelectorAll("li").forEach((li) => li.setAttribute("data-seen", ""));
    },
    { scope: list, dependencies: [ids] },
  );

  if (tasks.length === 0) {
    return (
      <p className="rounded-[18px] border-[1.5px] border-dashed border-input p-[18px] text-center text-sm text-muted-foreground">
        Nothing planned yet. Plan a run, or start an open one above.
      </p>
    );
  }

  const sorted = [...tasks].sort((a, b) => clock(a).localeCompare(clock(b)));

  return (
    <ol ref={list} className="flex flex-col gap-2.5">
      {sorted.map((task) => {
        const planned = task.status === "planned";
        const gate = startGate(task);
        const canStart = planned && !runningTaskId && gate.ok;
        const soon = startsIn(task);
        const time = clock(task);
        const failed = task.status === "failed" || (SCORING_ON && task.status === "done" && task.points === 0);
        return (
          <li key={task.id} className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-2.5">
            <span className={cn("pt-4 text-[13px] font-semibold tabular-nums", planned ? "text-foreground" : "text-muted-foreground")}>
              {time}
            </span>
            <div className="flex min-h-[68px] items-center gap-2 rounded-[18px] border border-border bg-card py-3 pl-4 pr-3">
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <p className={cn("break-words text-[15px] font-semibold", planned ? "text-foreground" : "text-foreground/80")}>{task.title}</p>
                <p className={cn("text-[13px]", failed ? "text-streak-ink" : "text-muted-foreground")}>
                  {meta(task)}
                  {soon && <span className="font-semibold text-secondary-foreground">, {soon}</span>}
                  {planned && !gate.ok && !soon && <span>, {gate.reason.toLowerCase()}</span>}
                </p>
                {task.notes && <p className="truncate text-[13px] italic text-muted-foreground">{task.notes}</p>}
                {task.sessionNote && <p className="whitespace-pre-wrap break-words text-[13px] text-foreground/80">{task.sessionNote}</p>}
              </div>

              {planned && (
                <>
                  <button
                    onClick={() => onDelete(task.id)}
                    aria-label={`Remove ${task.title}`}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-[18px] w-[18px]" aria-hidden />
                  </button>
                  <button
                    onClick={() => onStart(task.id)}
                    disabled={!canStart}
                    title={!gate.ok ? gate.reason : undefined}
                    aria-label={`Start ${task.title}`}
                    className="h-11 shrink-0 rounded-xl border-[1.5px] border-primary bg-card px-3.5 text-sm font-bold text-secondary-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Start
                  </button>
                </>
              )}
              {task.status === "done" && !failed && (
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                  <Check className="h-[18px] w-[18px]" strokeWidth={2.4} aria-label="Done" />
                </span>
              )}
              {failed && (
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-streak-soft text-streak-ink">
                  <X className="h-4 w-4" strokeWidth={2.4} aria-label={SCORING_ON ? "Not scored" : "Ended early"} />
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
