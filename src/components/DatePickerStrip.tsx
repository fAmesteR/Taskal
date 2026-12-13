import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DatePickerStripProps {
  selectedDate: string;
  onSelect: (date: string) => void;
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Local YYYY-MM-DD (toISOString would shift the day for anyone east or west of UTC). */
export function localDateStr(d = new Date()) {
  return d.toLocaleDateString("en-CA");
}

function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDateStr(d);
}

export function DatePickerStrip({ selectedDate, onSelect }: DatePickerStripProps) {
  const today = localDateStr();
  const days = [-3, -2, -1, 0, 1, 2, 3].map((i) => shiftDate(selectedDate, i));

  return (
    <div className="flex items-center gap-1" role="group" aria-label="Choose a day">
      <button
        onClick={() => onSelect(shiftDate(selectedDate, -1))}
        aria-label="Previous day"
        className="grid h-11 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </button>
      <div className="grid flex-1 grid-cols-7 gap-1">
        {days.map((ds) => {
          const d = new Date(`${ds}T12:00:00`);
          const on = ds === selectedDate;
          return (
            <button
              key={ds}
              onClick={() => onSelect(ds)}
              aria-pressed={on}
              aria-label={d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              className={cn(
                "flex h-14 flex-col items-center justify-center rounded-xl text-xs transition-colors",
                on ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                ds === today && !on && "ring-[1.5px] ring-inset ring-primary text-foreground",
              )}
            >
              <span className="text-[11px] font-medium">{DAY[d.getDay()]}</span>
              <span className="font-num text-lg leading-none">{d.getDate()}</span>
            </button>
          );
        })}
      </div>
      <button
        onClick={() => onSelect(shiftDate(selectedDate, 1))}
        aria-label="Next day"
        className="grid h-11 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
