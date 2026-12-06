import * as admin from "firebase-admin";

// Must run before the V2 modules load: they call admin.firestore() at import time.
admin.initializeApp();

export {
  onUserCreateV2,
  createTaskV2,
  startSessionV2,
  heartbeatV2,
  endSessionV2,
  deleteAccountV2,
} from "./v2/functions";
export { weeklyLeagueResetJobV2 } from "./v2/weeklyReset";
export { migrateUsersV2 } from "./v2/migrate";
