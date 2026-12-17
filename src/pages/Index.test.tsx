import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createTaskV2 } from "@/api/v2";
import Index from "./Index";

const scoring = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/scoring", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/scoring")>()),
  get SCORING_ON() { return scoring.on; },
}));
vi.mock("@/api/v2", () => ({ createTaskV2: vi.fn() }));
vi.mock("@/api/v2sessions", () => ({}));
vi.mock("@/lib/league", () => ({
  useServerUser: () => ({ username: "a", leagueTier: "Gold", streakDays: 0, weeklyScore: 0, weeklyFocusMinutes: 0, scoredToday: 0 }),
  useLiveEntries: () => ({ entries: [] }),
  standing: () => null,
  ordinal: (n: number) => String(n),
  weekNumber: () => 48,
}));

// jsdom lacks ResizeObserver, which the plan drawer's Switch uses.
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const today = () => render(<MemoryRouter><Index /></MemoryRouter>);

async function planRun(title: string) {
  fireEvent.click(screen.getByRole("button", { name: "Plan a run" }));
  const drawer = await screen.findByRole("dialog");
  const copy = drawer.textContent;
  fireEvent.change(screen.getByLabelText("What will you work on?"), { target: { value: title } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Add to plan" })); });
  return copy;
}

describe("Today", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("shows the league teaser and points note when scoring is on", () => {
    scoring.on = true;
    today();
    expect(screen.getByText("Gold league, week 48")).toBeTruthy();
    expect(screen.getByText("Scored today")).toBeTruthy();
    expect(screen.getByText(/starts earning points/)).toBeTruthy();
  });

  it("drops league and points copy, and ignores server scores, when scoring is off", () => {
    scoring.on = false;
    today();
    expect(screen.getByText("An open run. Finish when you're done.")).toBeTruthy();
    expect(screen.getByText("Focused today")).toBeTruthy();
    expect(screen.queryByText(/league|points|scor/i)).toBeNull();
    // No leftovers of the scoring cap or the league week either.
    expect(document.body.textContent).not.toMatch(/360|week \d/i);
  });

  it("does not default a run planned just before midnight to the small hours of today", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 28, 23, 56));
    scoring.on = false;
    today();
    fireEvent.click(screen.getByRole("button", { name: "Plan a run" }));
    await screen.findByRole("dialog");
    expect((screen.getByLabelText("Starts at") as HTMLInputElement).value).toBe("23:55");
    vi.useRealTimers();
  });

  it("keeps the real next slot for a run planned for tomorrow just before midnight", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 28, 23, 56));
    scoring.on = false;
    today();
    fireEvent.click(screen.getByRole("button", { name: "Sunday, November 29" }));
    fireEvent.click(screen.getByRole("button", { name: "Plan a run" }));
    await screen.findByRole("dialog");
    expect((screen.getByLabelText("Starts at") as HTMLInputElement).value).toBe("00:05");
    vi.useRealTimers();
  });

  it("lets the custom length be cleared and typed again", async () => {
    scoring.on = false;
    today();
    fireEvent.click(screen.getByRole("button", { name: "Plan a run" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Other" }));
    const field = screen.getByLabelText("Custom length") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "" } });
    expect(field.value).toBe("");
    fireEvent.change(field, { target: { value: "90" } });
    expect(field.value).toBe("90");
  });

  it("plans a run through the server when scoring is on", async () => {
    scoring.on = true;
    vi.mocked(createTaskV2).mockResolvedValue({ taskId: "server-1" });
    today();
    expect(await planRun("Thesis draft")).toMatch(/points/);
    expect(await screen.findByText("Thesis draft")).toBeTruthy();
    expect(createTaskV2).toHaveBeenCalledWith(expect.objectContaining({ title: "Thesis draft", durationMinutes: 45 }));
  });

  it("plans a run on this device, with no server or points copy, when scoring is off", async () => {
    scoring.on = false;
    today();
    expect(await planRun("Thesis draft")).not.toMatch(/points|league|integrity/i);
    expect(await screen.findByText("Thesis draft")).toBeTruthy();
    expect(createTaskV2).not.toHaveBeenCalled();
  });
});
