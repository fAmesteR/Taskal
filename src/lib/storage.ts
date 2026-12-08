// What a person creates in this browser is filed under their account id, so the
// next account to sign in here starts empty. Settings stay per device.

const PERSONAL_KEYS = ["focusplanner_tasks", "focusplanner_stats", "focusplanner_profile", "focusplanner_avatar"];

let owner = "";

export const ownedKey = (key: string) => (owner ? `${key}:${owner}` : key);

/** Call with the signed-in user's id before anything reads personal data. */
export function setOwner(uid: string) {
  owner = uid;
  // Data saved before accounts were separated goes to the first account that signs in.
  for (const key of PERSONAL_KEYS) {
    const old = localStorage.getItem(key);
    if (!owner || old === null || localStorage.getItem(ownedKey(key)) !== null) continue;
    localStorage.setItem(ownedKey(key), old);
    localStorage.removeItem(key);
  }
}

/** Removes the current account's data and leaves other accounts' alone. */
export function clearOwnData() {
  PERSONAL_KEYS.forEach((key) => localStorage.removeItem(ownedKey(key)));
}
