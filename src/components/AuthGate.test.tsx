import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ownedKey } from "@/lib/storage";
import AuthGate from "./AuthGate";

const listener = vi.hoisted(() => ({ emit: (_user: { uid: string }) => {} }));
vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (_auth: unknown, next: (user: { uid: string }) => void) => {
    listener.emit = next;
    return () => {};
  },
}));
vi.mock("@/lib/firebase", () => ({ auth: {} }));

/** Reads its storage key once on mount, like the pages do. */
function Page() {
  const [key] = useState(() => ownedKey("plan"));
  return <p>{key}</p>;
}

it("reloads the pages under the new account when the signed-in user changes", () => {
  render(<MemoryRouter><AuthGate><Page /></AuthGate></MemoryRouter>);
  act(() => listener.emit({ uid: "a" }));
  expect(screen.getByText("plan:a")).toBeTruthy();
  act(() => listener.emit({ uid: "b" }));
  expect(screen.getByText("plan:b")).toBeTruthy();
});
