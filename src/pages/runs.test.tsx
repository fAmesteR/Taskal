import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Task } from "@/types/task";
import Index from "./Index";
import Profile from "./Profile";

// Whole runs on the launch build (scoring off): real Today page, real store, fake clock.
vi.mock("@/lib/firebase", () => ({
  auth: { currentUser: { uid: "u1", email: "tester@example.test", metadata: {} } },
  db: {},
  functions: {},
}));
vi.mock("firebase/firestore", () => ({
  onSnapshot: vi.fn(() => () => {}),
  doc: vi.fn(), collection: vi.fn(), query: vi.fn(), orderBy: vi.fn(), limit: vi.fn(),
}));
vi.mock("@/api/v2", () => ({ createTaskV2: vi.fn() }));
vi.mock("@/api/v2sessions", () => ({
  heartbeatV2: vi.fn(), startSessionV2: vi.fn(), startQuickSessionV2: vi.fn(), endAndReadSessionV2: vi.fn(),
}));
vi.mock("@/lib/effects", () => ({ playCompletionSound: vi.fn(), playStartSound: vi.fn(), triggerConfetti: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

const planned = (over: Partial<Task> = {}): Task => ({
  id: "p1",
  title: "Revise",
  date: "2026-11-28",
  startTime: "10:00",
  estimatedMinutes: 25,
  category: "Study",
  difficulty: "Normal",
  status: "planned",
  elapsedSeconds: 0,
  createdAt: "2026-11-28T09:00:00",
  updatedAt: "2026-11-28T09:00:00",
  ...over,
});
const done = (id: string, seconds: number) => planned({ id, title: id, status: "done", elapsedSeconds: seconds });

const seed = (...tasks: Task[]) => localStorage.setItem("focusplanner_tasks", JSON.stringify(tasks));
const savedTasks = (): Task[] => JSON.parse(localStorage.getItem("focusplanner_tasks")!);
const savedStats = () => JSON.parse(localStorage.getItem("focusplanner_stats")!);

const show = (page = <Index />) => render(<MemoryRouter>{page}</MemoryRouter>);
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const click = (name: string) => act(async () => { fireEvent.click(button(name)); });
const advance = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
/** The clock moves on without timers firing: a sleeping laptop or a throttled tab. */
async function sleep(seconds: number) {
  vi.setSystemTime(Date.now() + seconds * 1000);
  await advance(1);
}
const focusedToday = () => screen.getByText("Focused today").nextElementSibling!.textContent;
const heading = (name: string) => screen.queryByRole("heading", { name });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 28, 10, 0, 0));
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("finishing a run", () => {
  it("adds the minutes of a planned run that finishes by itself", async () => {
    seed(planned());
    show();
    await click("Start Revise");
    await sleep(25 * 60);
    expect(heading("Run done")).not.toBeNull();
    expect(savedStats().totalFocusMinutes).toBe(25);
  });

  it("counts a run planned for an earlier day on the day it was done", async () => {
    seed(planned({ date: "2026-11-27", startTime: "09:00" }));
    show();
    await click("Friday, November 27");
    await click("Start Revise");
    await sleep(25 * 60);
    await click("Back to today");
    expect(focusedToday()).toMatch(/^25\b/);
    expect(savedTasks()[0].date).toBe("2026-11-28");
  });

  it("forgets an open run finished within a minute", async () => {
    show();
    await click("Start focusing");
    await advance(5);
    await click("Finish run");
    expect(heading("Too short to count")).not.toBeNull();
    expect(savedTasks()).toEqual([]);
    expect(savedStats()).toMatchObject({ totalTasksCompleted: 0, currentStreak: 0, points: 0 });
  });

  it("puts a planned run ended within a minute back on the plan", async () => {
    seed(planned());
    show();
    await click("Start Revise");
    await advance(5);
    await click("End run");
    await click("Tap again to end");
    await click("Back to today");
    expect(button("Start Revise").disabled).toBe(false);
    expect(savedStats()).toMatchObject({ totalTasksCompleted: 0, points: 0 });
  });

  it("keeps the session notes with the run", async () => {
    show();
    await click("Start focusing");
    await advance(90);
    await click("Session notes");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "email the supervisor" } });
    await click("Back to the run");
    await click("Finish run");
    await click("Back to today");
    expect(screen.queryByText("email the supervisor")).not.toBeNull();
  });
});

describe("coming back to a run", () => {
  it("waits paused for a tap when this page did not start it", async () => {
    seed(planned({ status: "running", elapsedSeconds: 300 }));
    show();
    await advance(60);
    expect(button("Resume run")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toBe("20:00");
    expect(savedTasks()[0].elapsedSeconds).toBe(300);
  });
});

describe("as time passes", () => {
  it("opens a planned run's Start button without a reload", async () => {
    seed(planned({ startTime: "10:10" }));
    show();
    expect(button("Start Revise").disabled).toBe(true);
    await advance(6 * 60);
    expect(button("Start Revise").disabled).toBe(false);
  });

  it("moves Today on at midnight", async () => {
    vi.setSystemTime(new Date(2026, 10, 28, 23, 59, 50));
    show();
    await advance(30);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sunday");
    expect(button("Sunday, November 29").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("totals", () => {
  it("counts whole minutes per run, so the screens agree", () => {
    seed(done("a", 90), done("b", 90));
    show();
    expect(focusedToday()).toMatch(/^2\b/);
  });

  const firstLap = () => screen.getByText("First lap").closest("li")!.textContent;

  it("unlocks First lap for one 20-minute run, not 20 minutes in total", () => {
    seed(done("a", 600), done("b", 600));
    localStorage.setItem("focusplanner_stats", JSON.stringify({ totalFocusMinutes: 20 }));
    const view = show(<Profile />);
    expect(firstLap()).toMatch(/Locked/);
    view.unmount();

    seed(done("c", 1200));
    show(<Profile />);
    expect(firstLap()).toMatch(/Unlocked/);
  });
});
