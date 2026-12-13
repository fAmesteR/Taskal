import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { FocusTimer } from "./FocusTimer";
import { SHORT_BREAK_SECONDS } from "@/hooks/usePomodoro";
import { playStartSound } from "@/lib/effects";
import { SETTINGS_KEY } from "@/lib/settings";
import type { Task } from "@/types/task";

const scoring = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/scoring", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/scoring")>()),
  get SCORING_ON() { return scoring.on; },
}));
vi.mock("@/api/v2sessions", () => ({ heartbeatV2: vi.fn() }));
vi.mock("@/lib/effects", () => ({ playCompletionSound: vi.fn(), playStartSound: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));

const task = (over: Partial<Task> = {}): Task => ({
  id: "t1",
  title: "Revise",
  date: "2026-11-28",
  estimatedMinutes: 0,
  openEnded: true,
  category: "Study",
  difficulty: "Normal",
  status: "running",
  elapsedSeconds: 0,
  createdAt: "",
  updatedAt: "",
  ...over,
});

function setup(over: Partial<Task> = {}, extra: { startPaused?: boolean } = {}) {
  const props = {
    task: task(over),
    onComplete: vi.fn(),
    onFail: vi.fn(),
    onTick: vi.fn(),
    onSessionStart: vi.fn().mockResolvedValue({ sessionId: "s1" }),
    onSessionEnd: vi.fn().mockResolvedValue(undefined),
    onFinish: vi.fn(),
  };
  const view = render(<FocusTimer {...props} {...extra} />);
  return { ...props, view };
}

const advance = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const click = (name: string) => act(async () => { fireEvent.click(screen.getByRole("button", { name })); });
const clock = () => screen.getByRole("timer").textContent;
const integrityCard = () => screen.queryByRole("region", { name: "Integrity" });
async function leaveAndReturn() {
  await act(async () => { fireEvent.blur(window); });
  await advance(5);
  await act(async () => { fireEvent.focus(window); });
}

beforeEach(() => {
  scoring.on = true;
  vi.useFakeTimers();
  vi.clearAllMocks();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("FocusTimer clock", () => {
  it("ticks once a second and reports each new second", async () => {
    const p = setup();
    await advance(3);
    expect(clock()).toBe("00:03");
    expect(p.onTick.mock.calls).toEqual([["t1", 1], ["t1", 2], ["t1", 3]]);
  });

  it("stops while paused and carries on after resume", async () => {
    const p = setup();
    await advance(3);
    await click("Pause run");
    await advance(10);
    expect(clock()).toBe("00:03");
    expect(p.onTick).toHaveBeenCalledTimes(3);
    await click("Resume run");
    await advance(2);
    expect(clock()).toBe("00:05");
  });

  it("finishes a planned run at its length", async () => {
    const p = setup({ openEnded: false, estimatedMinutes: 1 });
    await advance(59);
    expect(p.onFinish).not.toHaveBeenCalled();
    await advance(1);
    expect(p.onFinish).toHaveBeenCalledWith(expect.objectContaining({ outcome: "finished", elapsedSeconds: 60 }));
    expect(p.onComplete).toHaveBeenCalledWith("t1", 60);
  });

  // A sleeping laptop or a throttled tab: the clock jumps, then one tick lands.
  const sleep = async (seconds: number) => {
    vi.setSystemTime(Date.now() + seconds * 1000);
    await advance(1);
  };

  it("counts no further than the planned length after a sleep", async () => {
    const p = setup({ openEnded: false, estimatedMinutes: 1 });
    await sleep(3600);
    expect(p.onTick).toHaveBeenLastCalledWith("t1", 60);
    expect(p.onFinish).toHaveBeenCalledWith(expect.objectContaining({ elapsedSeconds: 60 }));
  });

  it("counts no further than the pomodoro block after a sleep", async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pomodoroEnabled: true, defaultDuration: 1 }));
    const p = setup({ openEnded: false, estimatedMinutes: 5 });
    await sleep(3600);
    expect(p.onTick).toHaveBeenLastCalledWith("t1", 60);
    expect(screen.queryByText("Short break")).not.toBeNull();
  });

  it("chimes when a break ends", async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pomodoroEnabled: true, defaultDuration: 1 }));
    setup({ openEnded: false, estimatedMinutes: 5 });
    await advance(60);
    expect(playStartSound).not.toHaveBeenCalled();
    await advance(SHORT_BREAK_SECONDS + 1);
    expect(playStartSound).toHaveBeenCalledTimes(1);
  });

  it("follows the saved clock while paused, as when another tab is running it", async () => {
    const p = setup({}, { startPaused: true });
    p.view.rerender(<FocusTimer {...p} task={task({ elapsedSeconds: 90 })} startPaused />);
    expect(clock()).toBe("01:30");
    await click("Resume run");
    await advance(2);
    expect(clock()).toBe("01:32");
  });

  it("never rewinds a followed clock to an old pomodoro block's end", async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pomodoroEnabled: true, defaultDuration: 1 }));
    const p = setup({}, { startPaused: true });
    p.view.rerender(<FocusTimer {...p} task={task({ elapsedSeconds: 90 })} startPaused />);
    await click("Resume run");
    await advance(2);
    expect(p.onTick).toHaveBeenLastCalledWith("t1", 92);
  });

  it("ends a pomodoro block at its boundary and starts a break", async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ pomodoroEnabled: true, defaultDuration: 1 }));
    const p = setup({ openEnded: false, estimatedMinutes: 5 });
    await advance(60);
    expect(screen.queryByText("Short break")).not.toBeNull();
    expect(toast.success).toHaveBeenCalledWith("Focus block complete", expect.anything());
    await advance(10);
    expect(p.onTick).toHaveBeenLastCalledWith("t1", 60);
    expect(p.onFinish).not.toHaveBeenCalled();
  });
});

describe("FocusTimer with scoring on", () => {
  it("starts a server session and ends it on finish", async () => {
    const p = setup();
    await advance(1);
    expect(p.onSessionStart).toHaveBeenCalledWith("t1", undefined);
    await click("Finish run");
    expect(p.onSessionEnd).toHaveBeenCalledWith("s1");
  });

  it("shows the integrity card, the points lap toast and the away warning", async () => {
    setup({ elapsedSeconds: 1199 });
    expect(integrityCard()).not.toBeNull();
    expect(screen.queryByText("Points unlock at 20:00")).not.toBeNull();
    await advance(1);
    expect(toast.success).toHaveBeenCalledWith("Lap 1 done. This run now earns points.");
    await leaveAndReturn();
    expect(toast.warning).toHaveBeenCalledWith("You left the run", expect.anything());
  });
});

describe("FocusTimer with scoring off", () => {
  beforeEach(() => { scoring.on = false; });

  it("never calls the server and reports no results", async () => {
    const p = setup();
    await advance(1);
    await click("Finish run");
    expect(p.onSessionStart).not.toHaveBeenCalled();
    expect(p.onSessionEnd).not.toHaveBeenCalled();
    await expect(p.onFinish.mock.calls[0][0].results).resolves.toEqual([]);
  });

  it("hides scoring UI and stays quiet about points", async () => {
    setup({ elapsedSeconds: 1199 });
    expect(integrityCard()).toBeNull();
    expect(screen.queryByText(/points|integrity/i)).toBeNull();
    await advance(1);
    expect(toast.success).toHaveBeenCalledWith("Lap 1 done. Keep going.");
    await leaveAndReturn();
    expect(toast.warning).not.toHaveBeenCalled();
    expect(screen.queryByText(/points|integrity/i)).toBeNull();
  });

  it.todo("reports onPresence on pause and break (added with T4)");
});
