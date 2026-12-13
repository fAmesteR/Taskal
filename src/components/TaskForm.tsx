import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Task, TaskCategory, TaskDifficulty } from "@/types/task";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Switch } from "@/components/ui/switch";
import { CATEGORIES, maxPoints, SCORING_ON } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { localDateStr } from "@/components/DatePickerStrip";

type NewTaskInput = Omit<Task, "id" | "status" | "elapsedSeconds" | "createdAt" | "updatedAt"> & {
  durationMinutes?: number;
  notes?: string;
};

interface TaskFormProps {
  selectedDate: string;
  onAdd: (task: NewTaskInput) => void | Promise<unknown>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  streakDays: number;
}

const MIN = 20; // backend accepts 20–480 minutes
const MAX = 480;
const LENGTHS = [25, 45, 60, 90];

const pad = (n: number) => String(n).padStart(2, "0");

function nextSlot(date: string) {
  const now = new Date();
  const d = new Date(now.getTime() + 5 * 60000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
  // Just before midnight the slot is tomorrow, so a run filed under today stays at 23:55.
  return d.getDate() !== now.getDate() && date === localDateStr(now) ? "23:55" : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function addMinutes(hhmm: string, mins: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (h * 60 + m + mins) % 1440;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

/** Pill styling shared by every choice chip in the app. */
export function pill(on: boolean) {
  return on
    ? "border-foreground bg-foreground text-background"
    : "border-input bg-card text-foreground hover:border-foreground/40";
}

export function TaskForm({ selectedDate, onAdd, open, onOpenChange, streakDays }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TaskCategory>("Study");
  const [length, setLength] = useState(45);
  const [custom, setCustom] = useState(false);
  const [start, setStart] = useState(() => nextSlot(selectedDate));
  const [deep, setDeep] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setCategory("Study");
    setLength(45);
    setCustom(false);
    setStart(nextSlot(selectedDate));
    setDeep(false);
    setNotes("");
  }, [open]);

  const lengthOk = Number.isFinite(length) && length >= MIN && length <= MAX;
  const canSubmit = title.trim().length > 0 && lengthOk && /^\d{2}:\d{2}$/.test(start) && !saving;
  const difficulty: TaskDifficulty = deep ? "DeepFocus" : "Normal";
  const worth = lengthOk ? maxPoints(length, category, difficulty, streakDays) : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    try {
      await onAdd({
        title: title.trim(),
        date: selectedDate,
        startTime: start,
        endTime: addMinutes(start, length),
        estimatedMinutes: length,
        durationMinutes: length,
        category,
        difficulty,
        notes: notes.trim() || undefined,
      });
      onOpenChange(false);
      toast.success("Added to your plan.");
    } catch {
      toast.error("Couldn't save the run", { description: "The server is unreachable. Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange} shouldScaleBackground={false}>
      <DrawerContent className="mx-auto max-h-[92dvh] max-w-xl rounded-t-[28px] border-0 bg-card">
        <form onSubmit={submit} className="flex flex-col gap-[18px] overflow-y-auto px-5 pb-7 pt-3">
          <div className="flex flex-col gap-1">
            <DrawerTitle className="font-num text-[32px] leading-none">Plan a run</DrawerTitle>
            <DrawerDescription className="text-sm text-muted-foreground">
              {SCORING_ON
                ? `Runs between ${MIN} and ${MAX} minutes can earn league points.`
                : `Runs can be ${MIN} to ${MAX} minutes long.`}
            </DrawerDescription>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="run-title" className="text-sm font-semibold">What will you work on?</label>
            <input
              id="run-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Thesis draft, results section"
              autoComplete="off"
              maxLength={120}
              className="h-[52px] rounded-[14px] border-[1.5px] border-input bg-card px-3.5 text-base outline-none placeholder:text-[#7A8197] focus:border-primary"
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">Category</legend>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={category === c.value}
                  onClick={() => setCategory(c.value)}
                  className={cn("h-11 rounded-full border-[1.5px] px-3.5 text-sm font-semibold transition-colors", pill(category === c.value))}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">Length, minutes</legend>
            <div className="grid grid-cols-5 gap-1.5">
              {LENGTHS.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={!custom && length === v}
                  onClick={() => { setCustom(false); setLength(v); }}
                  className={cn("h-11 rounded-xl border-[1.5px] text-sm font-bold tabular-nums transition-colors", pill(!custom && length === v))}
                >
                  {v}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={custom}
                onClick={() => setCustom(true)}
                className={cn("h-11 rounded-xl border-[1.5px] text-sm font-bold transition-colors", pill(custom))}
              >
                Other
              </button>
            </div>
          </fieldset>

          {custom && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="run-len" className="text-sm font-semibold">Custom length</label>
              <input
                id="run-len"
                type="number"
                inputMode="numeric"
                min={MIN}
                max={MAX}
                value={Number.isFinite(length) ? length : ""}
                onChange={(e) => setLength(e.target.value === "" ? NaN : Math.floor(Number(e.target.value)))}
                aria-invalid={!lengthOk}
                aria-describedby="run-len-hint"
                className={cn(
                  "h-[52px] rounded-[14px] border-[1.5px] bg-card px-3.5 text-base outline-none",
                  lengthOk ? "border-input focus:border-primary" : "border-destructive",
                )}
              />
              <span id="run-len-hint" className={cn("text-[13px]", lengthOk ? "text-muted-foreground" : "font-semibold text-destructive")}>
                Between {MIN} and {MAX} minutes.
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-4">
            <label htmlFor="run-time" className="text-sm font-semibold">Starts at</label>
            <input
              id="run-time"
              type="time"
              step={300}
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="h-11 w-[130px] rounded-xl border-[1.5px] border-input bg-card px-2.5 text-[15px] outline-none focus:border-primary"
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-[18px] bg-background px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <label htmlFor="run-deep" className="text-[15px] font-semibold">Deep focus</label>
              {SCORING_ON && <span className="text-[13px] text-muted-foreground">Worth 1.2× the points. Same integrity rules.</span>}
            </div>
            <Switch id="run-deep" checked={deep} onCheckedChange={setDeep} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="run-notes" className="text-sm font-semibold">
              Notes <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id="run-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Sub-goals, resources, reminders"
              className="resize-none rounded-[14px] border-[1.5px] border-input bg-card p-3 text-[15px] outline-none placeholder:text-[#7A8197] focus:border-primary"
            />
          </div>

          {SCORING_ON && (
            <p className="text-sm text-muted-foreground">
              {lengthOk
                ? `Worth up to ${worth.toLocaleString()} points at 100% integrity${streakDays >= 4 ? `, with your ${streakDays}-day streak` : ""}.`
                : "Pick a length to see what this run is worth."}
            </p>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-14 w-[110px] shrink-0 rounded-2xl border border-border bg-card text-base font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary text-base font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-45"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {saving ? "Saving" : "Add to plan"}
            </button>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
