// Keluar dengan bersih: hapus kunci PIN lokal dan kunci enkripsi di perangkat ini (cadangan tetap di server).
import { auth, signOut } from "./firebase.js";
import { forgetPin } from "./lock.js";
import { disablePush, stopReminders } from "./reminders.js";
import { forgetLocalKeys } from "./crypto.js";
export async function endSession() {
  const uid = auth.currentUser?.uid;
  forgetPin(); stopReminders();
  await Promise.race([disablePush().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]); // pengingat berhenti di HP ini
  if (uid) await forgetLocalKeys(uid).catch(() => {});
  await signOut(auth);
}
