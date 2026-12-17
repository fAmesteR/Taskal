import { fireEvent, render, screen } from "@testing-library/react";
import App from "./App";

// The launch build has scoring off, which is the default here too.
const gate = vi.hoisted(() => ({ signedIn: true }));
vi.mock("@/components/AuthGate", () => ({
  default: ({ children }: { children: React.ReactNode }) => (gate.signedIn ? <>{children}</> : <p>sign in first</p>),
}));
vi.mock("./pages/Index", () => ({ default: () => <p>today page</p> }));
vi.mock("./pages/Leaderboard", () => ({ default: () => <p>league page</p> }));
vi.mock("./pages/Profile", () => ({ default: () => <p>profile page</p> }));
vi.mock("./pages/Settings", () => ({ default: () => <p>settings page</p> }));
vi.mock("./pages/Login", () => ({ default: () => <p>login page</p> }));

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

describe("launch routes", () => {
  beforeEach(() => { gate.signedIn = true; });

  it("has no League tab or page", () => {
    open("/leaderboard");
    expect(screen.queryByText("league page")).toBeNull();
    expect(screen.getByText("404")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "League" })).toBeNull();
    expect(screen.getByRole("button", { name: "Today" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Profile" }).getAttribute("aria-current")).toBe("page");
  });

  it("has no analytics page, which only ever showed made-up numbers", () => {
    open("/analytics");
    expect(screen.getByText("404")).toBeTruthy();
  });

  it("opens each page from the top", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    open("/");
    scrollTo.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Profile" }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockRestore();
  });

  it("shows the privacy page without signing in", () => {
    gate.signedIn = false;
    open("/privacy");
    expect(screen.getByRole("heading", { level: 1, name: "Privacy" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Deleting your account" })).toBeTruthy();
  });
});
