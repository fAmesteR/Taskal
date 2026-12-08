import { httpsCallable } from "firebase/functions";
import { doc, getDoc } from "firebase/firestore";
import { db, functions } from "@/lib/firebase";

export interface SessionResult {
  /** "ended" = scored, "failed" = below a threshold, "invalid" = flagged */
  status: string;
  integrity: number;
  actualMinutes: number;
  plannedMinutes: number;
  score: {
    basePoints: number;
    finalScore: number;
    categoryMultiplier: number;
    difficultyMultiplier: number;
    streakMultiplier: number;
  } | null;
}

/** Ends the session, then reads the server's verdict (sessions are readable by their owner). */
export async function endAndReadSessionV2(sessionId: string): Promise<SessionResult> {
  await endSessionV2(sessionId);
  const snap = await getDoc(doc(db, "sessions", sessionId));
  const s = snap.data() ?? {};
  const started = s.startedAt?.toMillis?.() ?? 0;
  const ended = s.endedAt?.toMillis?.() ?? started;
  return {
    status: String(s.status ?? "unknown"),
    integrity: Number(s.integrity?.integrityScore ?? 0),
    actualMinutes: Math.max(0, Math.floor((ended - started) / 60000)),
    plannedMinutes: Number(s.plannedMinutes ?? 0),
    score: s.score ?? null,
  };
}

export async function startSessionV2(
  taskId: string,
): Promise<{ sessionId: string }> {
  const fn = httpsCallable(functions, "startSessionV2");
  const res = await fn({ taskId, clientMeta: { platform: "web" } });
  return res.data as { sessionId: string };
}

// Open-ended "quick focus" session — no task; the backend requires a
// plannedMinutes value, and 20 is its minimum, so the session earns points
// once at least 20 real minutes are focused (completion ratio ≥ 0.9).
export async function startQuickSessionV2(
  category: string,
  difficulty: string,
  plannedMinutes = 20, // pomodoro blocks pass their block length (server min 20)
): Promise<{ sessionId: string }> {
  const fn = httpsCallable(functions, "startSessionV2");
  const res = await fn({
    category,
    difficulty,
    plannedMinutes,
    clientMeta: { platform: "web" },
  });
  return res.data as { sessionId: string };
}

export async function endSessionV2(sessionId: string): Promise<{ ok: true }> {
  const fn = httpsCallable(functions, "endSessionV2");
  const res = await fn({ sessionId });
  return res.data as { ok: true };
}

export type HeartbeatV2Input = {
  sessionId: string;
  blockedAppSecondsDelta?: number;
  pauseSecondsDelta?: number;
  switchCountDelta?: number;
  appKilled?: boolean;
};

export async function heartbeatV2(
  input: HeartbeatV2Input,
): Promise<{ ok: true }> {
  const fn = httpsCallable(functions, "heartbeatV2");
  const res = await fn(input);
  return res.data as { ok: true };
}
