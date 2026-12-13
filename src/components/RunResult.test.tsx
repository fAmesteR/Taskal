import { act, render, screen } from "@testing-library/react";
import { triggerConfetti } from "@/lib/effects";
import { RunResult } from "./RunResult";
import type { RunSummary } from "./FocusTimer";

const scoring = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/scoring", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/scoring")>()),
  get SCORING_ON() { return scoring.on; },
}));
vi.mock("@/lib/effects", () => ({ triggerConfetti: vi.fn() }));
vi.mock("@/api/v2sessions", () => ({ heartbeatV2: vi.fn() }));

const summary = (): RunSummary => ({
  taskId: "t1",
  title: "Revise",
  category: "Study",
  difficulty: "Normal",
  openEnded: true,
  plannedMinutes: 0,
  elapsedSeconds: 45 * 60,
  outcome: "finished",
  localIntegrity: 1,
  switches: 0,
  awaySeconds: 0,
  results: Promise.resolve([]),
});

describe("RunResult", () => {
  it("says the run is not verified when scoring is on and the server gave nothing", async () => {
    scoring.on = true;
    render(<RunResult summary={summary()} onClose={() => {}} />);
    expect(await screen.findByRole("heading", { name: "Not verified" })).toBeTruthy();
  });

  it("says Run done with focused time, and nothing about scoring, when scoring is off", async () => {
    scoring.on = false;
    render(<RunResult summary={summary()} onClose={() => {}} />);
    // No await: there is no server to wait for, so no "Checking your run" flash.
    expect(screen.getByRole("heading", { name: "Run done" })).toBeTruthy();
    expect(screen.getByText("45 min focused")).toBeTruthy();
    expect(screen.queryByText(/server|points|integrity/i)).toBeNull();
    await act(async () => {});
  });

  it("celebrates a finished run, but not one that was ended early, when scoring is off", async () => {
    scoring.on = false;
    vi.mocked(triggerConfetti).mockClear();
    const ended = render(<RunResult summary={{ ...summary(), outcome: "gaveUp" }} onClose={() => {}} />);
    expect(screen.getByRole("heading", { name: "Run ended" })).toBeTruthy();
    expect(triggerConfetti).not.toHaveBeenCalled();
    ended.unmount();

    render(<RunResult summary={summary()} onClose={() => {}} />);
    expect(triggerConfetti).toHaveBeenCalled();
    await act(async () => {});
  });
});
