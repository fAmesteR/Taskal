import { Fragment, useEffect, useRef, useState } from "react";
import { auth } from "@/lib/firebase";
import { AvatarBadge } from "@/components/AvatarBadge";
import { loadAvatar } from "@/lib/avatar";
import {
  formatHM, isoWeekIdUTC, moveCounts, nextTierName, ordinal, standing, TIERS, timeUntilWeekEnd,
  useLiveEntries, useServerUser, weekNumber, type Entry, type LeagueTier,
} from "@/lib/league";
import { gsap, useGSAP, EASE, MOTION_OK, useRise } from "@/lib/motion";
import { cn } from "@/lib/utils";

const METAL: Record<LeagueTier, string> = {
  Bronze: "bg-league-Bronze",
  Silver: "bg-league-Silver",
  Gold: "bg-league-Gold",
  Platinum: "bg-league-Platinum",
  Diamond: "bg-league-Diamond",
};

function Zone({ label, tone }: { label: string; tone: "up" | "down" }) {
  return (
    <li aria-hidden className="flex items-center gap-2 py-1">
      <span className={cn("h-0 flex-1 border-t-[1.5px] border-dashed", tone === "up" ? "border-success" : "border-relegate")} />
      <span className={cn("text-xs font-bold", tone === "up" ? "text-success" : "text-relegate")}>{label}</span>
      <span className={cn("h-0 flex-1 border-t-[1.5px] border-dashed", tone === "up" ? "border-success" : "border-relegate")} />
    </li>
  );
}

function Row({ e, mine, zone }: { e: Entry; mine: boolean; zone: "up" | "down" | null }) {
  return (
    <li
      data-row
      aria-current={mine ? "true" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-[18px] border px-3.5 py-3",
        mine ? "border-primary bg-secondary" : "border-border bg-card",
      )}
    >
      <span
        className={cn(
          "w-7 shrink-0 text-center font-num text-xl",
          zone === "up" ? "text-success" : zone === "down" ? "text-relegate" : "text-muted-foreground",
        )}
      >
        {e.rank}
      </span>
      {mine ? (
        <AvatarBadge config={loadAvatar()} className="h-10 w-10 shrink-0" emojiClassName="text-lg" />
      ) : e.avatarUrl ? (
        <img src={e.avatarUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold uppercase text-muted-foreground">
          {e.username.slice(0, 1)}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-semibold">
          {e.username}
          {mine && <span className="font-normal text-muted-foreground"> (you)</span>}
        </span>
        <span className="text-[13px] text-muted-foreground">{formatHM(e.weeklyFocusMinutes)} focused</span>
      </span>
      <span className="font-num text-2xl tabular-nums">{e.weeklyScore.toLocaleString()}</span>
    </li>
  );
}

const Leaderboard = () => {
  const server = useServerUser();
  const [tier, setTier] = useState<LeagueTier | null>(null);
  const weekId = isoWeekIdUTC();
  const { entries, isLoading, isError, retry } = useLiveEntries(tier, weekId);
  const [left, setLeft] = useState(timeUntilWeekEnd);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const myUid = auth.currentUser?.uid ?? null;
  useRise(root);

  // Default to the user's own league once the server tells us which it is.
  useEffect(() => {
    if (server && !tier) setTier(server.leagueTier);
  }, [server, tier]);

  useEffect(() => {
    const t = setInterval(() => setLeft(timeUntilWeekEnd()), 60000);
    return () => clearInterval(t);
  }, []);

  const shown = tier ?? "Bronze";
  const mine = tier !== null && server?.leagueTier === tier;
  const me = mine ? standing(entries, shown) : null;
  const n = entries?.length ?? 0;
  const { up, down } = moveCounts(n, shown);
  const downFrom = Math.max(up, n - down); // promotion wins when the zones overlap

  useGSAP(
    () => {
      if (!entries?.length) return;
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from("[data-row]", { y: 10, autoAlpha: 0, duration: 0.35, ease: EASE, stagger: 0.03, clearProps: "transform,opacity,visibility" });
      });
    },
    { scope: list, dependencies: [tier, entries === null], revertOnUpdate: true },
  );

  let gapNote = "";
  if (me) {
    if (me.up === 0) gapNote = "Top league. Every point defends your spot.";
    else if (me.inZone) gapNote = `In the promotion zone. Hold it to reach ${nextTierName(shown, 1)}.`;
    else gapNote = `${me.gap.toLocaleString()} points to the promotion zone`;
  }

  return (
    <div ref={root} className="min-h-screen pb-28">
      <main className="mx-auto flex max-w-xl flex-col gap-5 px-5 pb-8 pt-6">
        <header data-rise className="flex flex-col gap-0.5">
          <h1 className="font-num text-[44px] leading-none">League</h1>
          <p className="text-sm text-muted-foreground">
            Week {weekNumber(weekId)} ends in {left}
          </p>
        </header>

        <div data-rise role="tablist" aria-label="League tier" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
          {TIERS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={shown === t}
              onClick={() => setTier(t)}
              className={cn(
                "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border-[1.5px] px-4 text-sm font-semibold transition-colors",
                shown === t ? "border-foreground bg-foreground text-background" : "border-input bg-card text-foreground hover:border-foreground/40",
              )}
            >
              <span aria-hidden className={cn("h-3 w-3 rounded-full", METAL[t])} />
              {t}
              {server?.leagueTier === t && <span className="sr-only">(your league)</span>}
            </button>
          ))}
        </div>

        {mine && (
          <section data-rise aria-label="Your standing" className="flex items-center gap-4 rounded-[28px] bg-primary p-5 text-primary-foreground">
            <div className="flex flex-col">
              <span className="text-sm opacity-80">You're</span>
              <span className="font-num text-[64px] leading-[0.9]">{me ? ordinal(me.me.rank) : "–"}</span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-num text-[32px] leading-none">
                {(me?.me.weeklyScore ?? server?.weeklyScore ?? 0).toLocaleString()}
                <span className="text-base font-bold opacity-80"> pts</span>
              </span>
              <span className="text-[13px] opacity-90">{me ? gapNote : "Finish a scored run to get on the board."}</span>
            </div>
          </section>
        )}

        <section aria-label={`${shown} standings`} className="flex flex-col gap-2">
          {isLoading || (!tier && !isError) ? (
            <div role="status" aria-label="Loading standings" className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-[66px] animate-pulse rounded-[18px] bg-muted" />
              ))}
            </div>
          ) : isError ? (
            <div className="flex flex-col items-start gap-3 rounded-[18px] border border-border bg-card p-[18px]">
              <p className="text-sm">We couldn't load the standings. Check your connection.</p>
              <button onClick={retry} className="h-11 rounded-xl bg-secondary px-4 text-sm font-bold text-secondary-foreground">
                Try again
              </button>
            </div>
          ) : n === 0 ? (
            <p className="rounded-[18px] border-[1.5px] border-dashed border-input p-[18px] text-center text-sm text-muted-foreground">
              No one has scored in {shown} this week yet.
            </p>
          ) : (
            <ol ref={list} className="flex flex-col gap-2">
              {entries!.map((e, i) => {
                const zone = i < up ? "up" : i >= downFrom ? "down" : null;
                return (
                  <Fragment key={e.uid}>
                    {i === downFrom && down > 0 && <Zone tone="down" label={`Drops to ${nextTierName(shown, -1)}`} />}
                    <Row e={e} mine={e.uid === myUid} zone={zone} />
                    {i === up - 1 && up < n && <Zone tone="up" label={`Moves up to ${nextTierName(shown, 1)}`} />}
                  </Fragment>
                );
              })}
            </ol>
          )}
          {n > 0 && (
            <p className="px-1 text-[13px] text-muted-foreground">
              {up > 0 && `Top ${up} move up. `}
              {down > 0 && `Bottom ${down} drop down. `}
              Scores reset Monday 00:00 UTC.
            </p>
          )}
        </section>
      </main>
    </div>
  );
};

export default Leaderboard;
