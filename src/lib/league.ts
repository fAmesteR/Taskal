import { useEffect, useState } from "react";
import { collection, doc, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { SCORING_ON } from "@/lib/scoring";

export type LeagueTier = "Bronze" | "Silver" | "Gold" | "Platinum" | "Diamond";
export const TIERS: LeagueTier[] = ["Bronze", "Silver", "Gold", "Platinum", "Diamond"];

export interface Entry {
  uid: string;
  username: string;
  avatarUrl: string | null;
  weeklyScore: number;
  weeklyFocusMinutes: number;
  rank: number;
}

/** ISO week id in UTC, e.g. "2026-W48" — matches the backend's weekId. */
export function isoWeekIdUTC(d = new Date()): string {
  const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const weekYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${weekYear}-W${String(weekNo).padStart(2, "0")}`;
}

export function weekNumber(weekId = isoWeekIdUTC()) {
  return Number(weekId.split("-W")[1]);
}

/** "3 days 9 hours" until the Monday 00:00 UTC reset. */
export function timeUntilWeekEnd(now = new Date()): string {
  const day = now.getUTCDay() || 7;
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + (8 - day));
  const ms = Math.max(0, end - now.getTime());
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (d > 0) return `${plural(d, "day")} ${plural(h, "hour")}`;
  if (h > 0) return `${plural(h, "hour")} ${plural(m, "minute")}`;
  return plural(m, "minute");
}

/** Mirrors functions/src/v2/leagues.ts computePromotionDemotion: ceil(20%) each way. */
export function moveCounts(n: number, tier: LeagueTier) {
  return {
    up: tier === "Diamond" ? 0 : Math.ceil(n * 0.2),
    down: tier === "Bronze" ? 0 : Math.ceil(n * 0.2),
  };
}

export function nextTierName(tier: LeagueTier, dir: 1 | -1) {
  return TIERS[Math.min(TIERS.length - 1, Math.max(0, TIERS.indexOf(tier) + dir))];
}

export function ordinal(n: number) {
  const j = n % 10, k = n % 100;
  if (j === 1 && k !== 11) return `${n}st`;
  if (j === 2 && k !== 12) return `${n}nd`;
  if (j === 3 && k !== 13) return `${n}rd`;
  return `${n}th`;
}

export function formatHM(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h > 0 ? `${h} h ${m} m` : `${m} min`;
}

/** Live top-50 standings for one tier this week. */
export function useLiveEntries(tier: LeagueTier | null, weekId = isoWeekIdUTC()) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [isError, setIsError] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!tier) return;
    setEntries(null);
    setIsError(false);
    const q = query(
      collection(db, "weeklyScores", weekId, "leagues", tier, "entries"),
      orderBy("weeklyScore", "desc"),
      limit(50),
    );
    return onSnapshot(
      q,
      (snap) =>
        setEntries(
          snap.docs.map((d, i) => {
            const data = d.data();
            return {
              uid: d.id,
              username: String(data.username ?? "anonymous"),
              avatarUrl: (data.avatarUrl as string | null) ?? null,
              weeklyScore: Number(data.weeklyScore ?? 0),
              weeklyFocusMinutes: Number(data.weeklyFocusMinutes ?? 0),
              rank: i + 1,
            };
          }),
        ),
      () => setIsError(true),
    );
  }, [weekId, tier, nonce]);

  return {
    entries,
    isLoading: !!tier && entries === null && !isError,
    isError,
    retry: () => setNonce((n) => n + 1),
  };
}

/** Where the signed-in user stands in `entries`, and the gap to the promotion zone. */
export function standing(entries: Entry[] | null, tier: LeagueTier, uid = auth.currentUser?.uid) {
  if (!entries || !uid) return null;
  const me = entries.find((e) => e.uid === uid);
  if (!me) return null;
  const { up } = moveCounts(entries.length, tier);
  const inZone = me.rank <= up;
  const cutoff = up > 0 ? entries[up - 1] : null;
  const gap = !inZone && cutoff ? cutoff.weeklyScore - me.weeklyScore + 1 : 0;
  return { me, up, inZone, gap, cutoff };
}

export interface ServerUser {
  username: string;
  leagueTier: LeagueTier;
  streakDays: number;
  weeklyScore: number;
  weeklyFocusMinutes: number;
  /** Minutes already rewarded today (counts toward the 360-minute daily cap). */
  scoredToday: number;
}

function localDate(d = new Date()) {
  return d.toLocaleDateString("en-CA"); // YYYY-MM-DD in local time
}

/** Live view of users/{uid}. Null while loading or when the server is unreachable. */
export function useServerUser(): ServerUser | null {
  const [user, setUser] = useState<ServerUser | null>(null);
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    // Without leagues there is nothing to read, and the database rules refuse it.
    if (!SCORING_ON || !uid) return;
    return onSnapshot(
      doc(db, "users", uid),
      (snap) => {
        const u = snap.data();
        if (!u) return setUser(null);
        const daily = u.dailyRewardedMinutes ?? {};
        const tier = TIERS.includes(u.leagueTier) ? (u.leagueTier as LeagueTier) : "Bronze";
        setUser({
          username: String(u.username ?? ""),
          leagueTier: tier,
          streakDays: Number(u.streakDays ?? 0),
          weeklyScore: Number(u.weeklyScore ?? 0),
          weeklyFocusMinutes: Number(u.weeklyFocusMinutes ?? 0),
          scoredToday: daily.date === localDate() ? Number(daily.minutes ?? 0) : 0,
        });
      },
      () => setUser(null),
    );
  }, []);
  return user;
}
