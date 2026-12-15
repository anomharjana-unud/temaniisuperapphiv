// Keluar dengan bersih: hapus kunci PIN lokal dan kunci enkripsi di perangkat ini (cadangan tetap di server).
import { auth, signOut } from "./firebase.js";
import { forgetPin } from "./lock.js";
import { forgetLocalKeys } from "./crypto.js";
export async function endSession() {
  const uid = auth.currentUser?.uid;
  forgetPin();
  if (uid) await forgetLocalKeys(uid).catch(() => {});
  await signOut(auth);
}
