import { act, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useTaskStore } from "@/hooks/useTaskStore";
import { loadSettings } from "@/lib/settings";
import { setOwner } from "@/lib/storage";
import { applyTheme } from "@/lib/theme";
import Profile from "@/pages/Profile";

vi.mock("@/lib/firebase", () => ({ auth: { currentUser: null }, db: {}, functions: {} }));
vi.mock("@/api/v2", () => ({ createTaskV2: vi.fn() }));

beforeEach(() => {
  localStorage.clear();
  setOwner("");
});

describe("unusable saved data", () => {
  it.each(["{}", "null", "5", '"text"', "not json", "[null]"])("tasks stored as %s read as an empty plan and stay stored", (raw) => {
    localStorage.setItem("focusplanner_tasks", raw);
    const { result } = renderHook(() => useTaskStore());
    expect(result.current.tasks).toEqual([]);
    expect(result.current.getTodayTasks()).toEqual([]);
    expect(localStorage.getItem("focusplanner_tasks")).toBe(raw);
  });

  it("saves again once the person adds something", () => {
    localStorage.setItem("focusplanner_tasks", "{}");
    const { result } = renderHook(() => useTaskStore());
    act(() => { result.current.startQuickFocus("Study"); });
    expect(JSON.parse(localStorage.getItem("focusplanner_tasks")!)).toHaveLength(1);
  });

  it.each(["null", "[1]", '"text"', "not json", '{"points":{},"currentStreak":"9","lastActiveDate":7}'])("stats stored as %s read as zero and stay stored", (raw) => {
    localStorage.setItem("focusplanner_stats", raw);
    const { result } = renderHook(() => useTaskStore());
    expect(result.current.stats).toEqual({
      points: 0, currentStreak: 0, longestStreak: 0, totalFocusMinutes: 0, totalTasksCompleted: 0, lastActiveDate: null,
    });
    expect(localStorage.getItem("focusplanner_stats")).toBe(raw);
  });

  it.each(["null", "[]", "5", "{}", '{"displayName":{"a":1}}', "not json"])("profile stored as %s shows the default name", (raw) => {
    localStorage.setItem("focusplanner_profile", raw);
    render(<MemoryRouter><Profile /></MemoryRouter>);
    expect(screen.getByText("FocusUser")).toBeInTheDocument();
    expect(localStorage.getItem("focusplanner_profile")).toBe(raw);
  });

  it.each(['"a b"', '"neon"', "7", "null"])("a theme stored as %s falls back to the default", (theme) => {
    const raw = `{"theme":${theme}}`;
    localStorage.setItem("focusplanner_settings", raw);
    expect(() => applyTheme()).not.toThrow();
    expect(loadSettings().theme).toBe("light");
    expect(document.documentElement.className).toBe("light");
    expect(localStorage.getItem("focusplanner_settings")).toBe(raw);
  });

  it.each(["dark", "system"])("keeps a saved %s theme", (theme) => {
    localStorage.setItem("focusplanner_settings", JSON.stringify({ theme }));
    expect(loadSettings().theme).toBe(theme);
  });
});
