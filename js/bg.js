// Tugas latar untuk pendamping/admin: pastikan kunci enkripsi siap dan bagikan kunci grup ke anggota baru.
import { auth, EmailAuthProvider, reauthenticateWithCredential } from "./firebase.js";
import { listRooms } from "./store.js";
import { ensureKeys, serveRoomRequests, roomKey, joinRoomKey } from "./crypto.js";
import { myMembership, joinRoom } from "./chatdata.js";
let last = 0;
export async function staffBackground(ctx) {
  if (Date.now() - last < 60000) return; last = Date.now();
  setTimeout(() => startKeyService(ctx).catch(() => {}), 0);
  const ok = await ensureKeys(ctx.user.uid, (pin) => reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pin))).catch(() => false);
  if (!ok) return;
  const rooms = await listRooms().catch(() => []);
  for (const r of rooms) {
    try {
      // moderator otomatis menjadi anggota setiap grup agar bisa membaca dan membagikan kunci
      if (!(await myMembership(r.id))) await joinRoom(r.id, ctx.profile.displayName || "Pendamping", true);
      if (!(await roomKey(r.id))) await joinRoomKey(r.id);
      await serveRoomRequests(r.id);
    } catch (e) { console.warn("bg room", r.id, e); }
  }
}

// Layanan kunci grup: selama aplikasi terbuka, anggota yang memegang kunci langsung
// membagikannya ke anggota baru yang meminta (tanpa server; semua dibungkus E2EE).
import { watchRoomRequests } from "./chatdata.js";
import { keysReady } from "./crypto.js";
let svc = { uid: null, stops: [], watched: new Set() };
export function stopKeyService() { svc.stops.forEach((f) => { try { f(); } catch {} }); svc = { uid: null, stops: [], watched: new Set() }; }
/** Pantau permintaan kunci di ruang yang kuncinya saya pegang. Aman dipanggil berulang. */
export async function startKeyService(ctx) {
  const u = ctx.user?.uid; if (!u || !ctx.profile || !keysReady()) return;
  if (svc.uid !== u) { stopKeyService(); svc.uid = u; }
  if (ctx.isStaff) await staffBackground(ctx).catch(() => {});
  const rooms = await listRooms().catch(() => []);
  for (const r of rooms) {
    if (svc.watched.has(r.id)) continue;
    try {
      if (!(await myMembership(r.id)) || !(await roomKey(r.id))) continue;
      svc.watched.add(r.id);
      svc.stops.push(watchRoomRequests(r.id, (n) => n && serveRoomRequests(r.id).catch(() => {})));
    } catch { /* abaikan ruang ini */ }
  }
}
