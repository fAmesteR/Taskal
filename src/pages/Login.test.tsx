import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithPopup } from "firebase/auth";
import Login from "./Login";

vi.mock("@/lib/firebase", () => ({ auth: {} }));
vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithPopup: vi.fn(),
  GoogleAuthProvider: class {},
}));

const open = () => render(<MemoryRouter><Login /></MemoryRouter>);
const click = (el: HTMLElement) => act(async () => { fireEvent.click(el); });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { value } });

async function resetNotice() {
  const view = open();
  type("Email", "tester@example.test");
  await click(screen.getByRole("button", { name: "Forgot password?" }));
  const text = screen.getByRole("status").textContent;
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  view.unmount();
  return text;
}

describe("sign-in page", () => {
  it("answers a password reset the same way whether or not the account exists", async () => {
    vi.mocked(sendPasswordResetEmail).mockResolvedValueOnce(undefined);
    const known = await resetNotice();
    vi.mocked(sendPasswordResetEmail).mockRejectedValueOnce({ code: "auth/user-not-found" });
    expect(await resetNotice()).toBe(known);
  });

  it("signs in with Google, and stays quiet when the person closes the Google window", async () => {
    open();
    vi.mocked(signInWithPopup).mockRejectedValueOnce({ code: "auth/popup-closed-by-user" });
    await click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    vi.mocked(signInWithPopup).mockRejectedValueOnce({ code: "auth/popup-blocked" });
    await click(screen.getByRole("button", { name: "Continue with Google" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/pop-ups/i);
    expect(signInWithPopup).toHaveBeenCalledTimes(2);
  });

  it("explains a password the project's policy refuses", async () => {
    vi.mocked(createUserWithEmailAndPassword).mockRejectedValueOnce({ code: "auth/password-does-not-meet-requirements" });
    open();
    await click(screen.getByRole("tab", { name: "Create account" }));
    type("Email", "tester@example.test");
    type("Password", "x".repeat(6));
    await click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/password/i);
  });
});
