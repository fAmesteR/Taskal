import { act, renderHook } from "@testing-library/react";
import { setOwner } from "@/lib/storage";
import { useTaskStore } from "./useTaskStore";

vi.mock("@/api/v2", () => ({ createTaskV2: vi.fn() }));

const store = () => renderHook(() => useTaskStore());

beforeEach(() => {
  localStorage.clear();
  setOwner("");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 28, 12));
});
afterEach(() => vi.useRealTimers());

describe("streak", () => {
  const seed = (lastActiveDate: string) =>
    localStorage.setItem("focusplanner_stats", JSON.stringify({ currentStreak: 5, longestStreak: 5, lastActiveDate }));

  it.each([
    ["today", "2026-11-28", 5],
    ["yesterday", "2026-11-27", 5],
    ["two days ago", "2026-11-26", 0],
  ])("last run %s", (_label, last, streak) => {
    seed(last);
    const { result } = store();
    expect(result.current.stats.currentStreak).toBe(streak);
    expect(result.current.stats.longestStreak).toBe(5);
  });

  it("starts again at 1 after a missed day", () => {
    seed("2026-11-25");
    const { result } = store();
    let id = "";
    act(() => { id = result.current.startQuickFocus("Study").id; });
    act(() => result.current.completeTask(id, 25 * 60));
    expect(result.current.stats.currentStreak).toBe(1);
  });
});

describe("accounts sharing one browser", () => {
  it("gives each account its own plan", () => {
    setOwner("a");
    const first = store();
    act(() => { first.result.current.startQuickFocus("Study"); });
    first.unmount();

    setOwner("b");
    expect(store().result.current.tasks).toEqual([]);
    setOwner("a");
    expect(store().result.current.tasks).toHaveLength(1);
  });

  it("hands data saved before the split to the first account only", () => {
    localStorage.setItem("focusplanner_tasks", JSON.stringify([{ id: "old" }]));
    setOwner("a");
    expect(store().result.current.tasks).toHaveLength(1);
    setOwner("b");
    expect(store().result.current.tasks).toEqual([]);
  });

  it("keeps writing to its own account if another signs in while it is still open", () => {
    setOwner("a");
    const { result } = store();
    setOwner("b");
    act(() => { result.current.startQuickFocus("Study"); });
    expect(localStorage.getItem("focusplanner_tasks:b")).toBeNull();
    expect(JSON.parse(localStorage.getItem("focusplanner_tasks:a")!)).toHaveLength(1);
  });
});

describe("two tabs", () => {
  it("picks up the other tab's runs instead of overwriting them", () => {
    const { result } = store();
    act(() => {
      localStorage.setItem("focusplanner_tasks", JSON.stringify([{ id: "from-the-other-tab" }]));
      window.dispatchEvent(new StorageEvent("storage", { key: "focusplanner_tasks" }));
    });
    act(() => { result.current.startQuickFocus("Study"); });
    expect(JSON.parse(localStorage.getItem("focusplanner_tasks")!)).toHaveLength(2);
  });
});
