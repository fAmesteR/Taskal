import { deleteUser, EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth, functions } from "@/lib/firebase";

/** GDPR erasure: wipes all server-side data + the Firebase Auth account. */
export async function deleteAccountV2(): Promise<{ ok: true }> {
  const fn = httpsCallable(functions, "deleteAccountV2");
  const res = await fn({});
  return res.data as { ok: true };
}

/** True when the account has no password to ask for, only Google. */
export function usesGoogleOnly(): boolean {
  const ids = auth.currentUser?.providerData?.map((p) => p.providerId) ?? [];
  return ids.includes("google.com") && !ids.includes("password");
}

/** With no server functions: confirm it's them, then delete the sign-in account itself. */
export async function deleteSignIn(password: string): Promise<void> {
  const user = auth.currentUser;
  if (!user?.email) throw new Error("not signed in");
  // The Google window must open straight from the click, so nothing is awaited before it.
  if (usesGoogleOnly()) await reauthenticateWithPopup(user, new GoogleAuthProvider());
  else await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
  await deleteUser(user);
}
