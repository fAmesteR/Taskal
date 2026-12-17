import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TaskList } from "@/components/TaskList";
import type { Task } from "@/types/task";
import Login from "./Login";
import Profile from "./Profile";
import License from "./License";

// The launch build has scoring off, so no screen may promise points or leagues.
vi.mock("@/lib/firebase", () => ({
  auth: { currentUser: { uid: "u1", email: "tester@example.test", metadata: {} } },
  db: {},
  functions: {},
}));
vi.mock("firebase/firestore", () => ({
  onSnapshot: vi.fn(() => () => {}),
  doc: vi.fn(), collection: vi.fn(), query: vi.fn(), orderBy: vi.fn(), limit: vi.fn(),
}));

const PROMISES = /league|points|\bpts\b|scor|bronze|diamond|leaderboard/i;
const show = (page: React.ReactNode) => render(<MemoryRouter>{page}</MemoryRouter>);

describe("launch copy", () => {
  it("sign in and create account", () => {
    show(<Login />);
    expect(document.body.textContent).not.toMatch(PROMISES);
    fireEvent.click(screen.getByRole("tab", { name: "Create account" }));
    expect(document.body.textContent).not.toMatch(PROMISES);
    expect(screen.getByRole("link", { name: "Privacy" }).getAttribute("href")).toBe("/privacy");
  });

  it("profile", () => {
    show(<Profile />);
    expect(document.body.textContent).not.toMatch(PROMISES);
    expect(screen.getByText("Best streak")).toBeTruthy();
  });

  it("about", () => {
    show(<License />);
    expect(document.body.textContent).not.toMatch(PROMISES);
  });

  it("a finished run scored under the old league build", () => {
    const old = {
      id: "t1", title: "Revise", date: "2026-11-28", estimatedMinutes: 25, category: "Study",
      status: "done", elapsedSeconds: 1500, points: 0, createdAt: "2026-11-28T10:00:00Z", updatedAt: "",
    } as Task;
    show(<TaskList tasks={[old]} onStart={() => {}} onDelete={() => {}} runningTaskId={null} />);
    expect(screen.getByText("Study, 25 min focused")).toBeTruthy();
    expect(screen.queryByLabelText("Not scored")).toBeNull();
    expect(screen.getByLabelText("Done")).toBeTruthy();
  });
});
