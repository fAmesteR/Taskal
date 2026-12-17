import { renderHook } from "@testing-library/react";
import { onSnapshot } from "firebase/firestore";
import { useServerUser } from "@/lib/league";
import rules from "../../firestore.rules?raw";
import html from "../../index.html?raw";

vi.mock("@/lib/firebase", () => ({ auth: { currentUser: { uid: "u1" } }, db: {} }));
vi.mock("firebase/firestore", () => ({
  onSnapshot: vi.fn(() => () => {}),
  doc: vi.fn(), collection: vi.fn(), query: vi.fn(), orderBy: vi.fn(), limit: vi.fn(),
}));

describe("launch build", () => {
  it("reads nothing from the database while scoring is off", () => {
    renderHook(() => useServerUser());
    expect(onSnapshot).not.toHaveBeenCalled();
  });

  // Text check only. Running the rules needs the Firestore emulator.
  it("ships database rules that refuse every request", () => {
    expect(rules).toContain("match /{document=**}");
    expect(rules.match(/allow[^;]*;/g)).toEqual(["allow read, write: if false;"]);
  });

  it("does not promise leagues in the page title or description", () => {
    expect(html).not.toMatch(/compet|leaderboard|league|integrity/i);
  });
});
