import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { deleteUser, reauthenticateWithCredential, reauthenticateWithPopup } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { toast } from "sonner";
import { auth } from "@/lib/firebase";
import { setOwner } from "@/lib/storage";
import Settings from "./Settings";

const scoring = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/scoring", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/scoring")>()),
  get SCORING_ON() { return scoring.on; },
}));
vi.mock("@/lib/firebase", () => ({
  auth: { currentUser: { uid: "u1", email: "tester@example.test" } },
  db: {},
  functions: {},
}));
vi.mock("firebase/auth", () => ({
  signOut: vi.fn().mockResolvedValue(undefined),
  deleteUser: vi.fn().mockResolvedValue(undefined),
  reauthenticateWithCredential: vi.fn().mockResolvedValue(undefined),
  reauthenticateWithPopup: vi.fn().mockResolvedValue(undefined),
  GoogleAuthProvider: class {},
  EmailAuthProvider: { credential: vi.fn((email: string, password: string) => ({ email, password })) },
}));
vi.mock("firebase/functions", () => ({ httpsCallable: vi.fn(() => vi.fn().mockResolvedValue({ data: { ok: true } })) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const open = () => render(<MemoryRouter><Settings /></MemoryRouter>);
const click = (el: HTMLElement) => act(async () => { fireEvent.click(el); });

async function openDialog(name: string) {
  await click(screen.getByRole("button", { name }));
  return screen.getByRole("alertdialog");
}

async function deleteWith(password: string) {
  const dialog = await openDialog("Delete account");
  fireEvent.change(within(dialog).getByLabelText("Your password"), { target: { value: password } });
  await click(within(dialog).getByRole("button", { name: "Delete account" }));
}

beforeEach(() => {
  scoring.on = false;
  vi.clearAllMocks();
  localStorage.clear();
  setOwner("u1");
  localStorage.setItem("focusplanner_tasks:u1", "[]");
  localStorage.setItem("focusplanner_tasks:someone-else", "[]");
});

describe("Settings", () => {
  it("offers no settings that do nothing", () => {
    open();
    expect(screen.queryByText(/notification|remind/i)).toBeNull();
  });

  it("says nothing about scoring or leagues", async () => {
    localStorage.setItem("focusplanner_settings", JSON.stringify({ pomodoroEnabled: true }));
    open();
    const words = /league|scor|points/i;
    expect(document.body.textContent).not.toMatch(words);
    expect((await openDialog("Reset this device")).textContent).not.toMatch(words);
  });

  it("deletes the sign-in account after checking the password, without any server function", async () => {
    open();
    await deleteWith("test-pass-123");
    expect(reauthenticateWithCredential).toHaveBeenCalledWith(expect.anything(), { email: "tester@example.test", password: "test-pass-123" });
    expect(deleteUser).toHaveBeenCalled();
    expect(httpsCallable).not.toHaveBeenCalled();
    expect(localStorage.getItem("focusplanner_tasks:u1")).toBeNull();
    expect(localStorage.getItem("focusplanner_tasks:someone-else")).toBe("[]");
  });

  it("keeps the account and its data when the password is wrong", async () => {
    vi.mocked(reauthenticateWithCredential).mockRejectedValueOnce({ code: "auth/invalid-credential" });
    open();
    await deleteWith("not-it");
    expect(deleteUser).not.toHaveBeenCalled();
    expect(localStorage.getItem("focusplanner_tasks:u1")).toBe("[]");
    expect(toast.error).toHaveBeenCalledWith("Couldn't delete your account", { description: "That password isn't right." });
  });

  it("says to wait, not to check the connection, after too many attempts", async () => {
    vi.mocked(reauthenticateWithCredential).mockRejectedValueOnce({ code: "auth/too-many-requests" });
    open();
    await deleteWith("not-it");
    expect(toast.error).toHaveBeenCalledWith("Couldn't delete your account", { description: "Too many attempts. Wait a few minutes, then try again." });
  });

  it("confirms a Google account through Google instead of asking for a password", async () => {
    const user = auth.currentUser as unknown as { providerData?: { providerId: string }[] };
    user.providerData = [{ providerId: "google.com" }];
    open();
    const dialog = await openDialog("Delete account");
    expect(within(dialog).queryByLabelText("Your password")).toBeNull();
    await click(within(dialog).getByRole("button", { name: "Delete account" }));
    delete user.providerData;
    expect(reauthenticateWithPopup).toHaveBeenCalled();
    expect(reauthenticateWithCredential).not.toHaveBeenCalled();
    expect(deleteUser).toHaveBeenCalled();
  });

  it("still deletes through the server when scoring is on", async () => {
    scoring.on = true;
    open();
    const dialog = await openDialog("Delete account");
    expect(within(dialog).queryByLabelText("Your password")).toBeNull();
    await click(within(dialog).getByRole("button", { name: "Delete account" }));
    expect(httpsCallable).toHaveBeenCalledWith(expect.anything(), "deleteAccountV2");
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
