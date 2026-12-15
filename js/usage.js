// Statistik pemakaian tanpa identitas: kunjungan, perangkat, akun aktif, dan pemasangan (PWA).
// Yang dikirim hanya "+1" ke penghitung harian/bulanan. Tidak ada IP, ID perangkat, nama, atau halaman yang dibuka.
import { db, doc, setDoc, CTX } from "./store.js";
import { increment } from "./firebase.js";
import { ymd } from "./util.js";
import { isStandalone, platformName } from "./install.js";

const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const add = (id, keys) => keys.length && setDoc(doc(db, "usage", id), Object.fromEntries(keys.map((k) => [k, increment(1)])), { merge: true }).catch(() => {});
const GAP = 30 * 60e3; // kunjungan baru = dibuka lagi setelah 30 menit tidak dipakai

/** Dipanggil saat aplikasi dibuka atau kembali aktif. */
export function trackVisit(loggedIn) {
  if (document.hidden) return; const now = Date.now(), last = Number(ls.get("t_v_at") || 0); ls.set("t_v_at", String(now)); if (now - last < GAP) return;
  const today = ymd(), pwa = isStandalone(), keys = ["visits", pwa ? "v_pwa" : "v_web"]; if (!loggedIn) keys.push("v_guest");
  if (ls.get("t_v_day") !== today) { ls.set("t_v_day", today); keys.push("devices"); }
  if (!ls.get("t_dev")) { ls.set("t_dev", "1"); keys.push("new_dev"); }
  add(today, keys); if (pwa) trackInstall();
}
/** Sekali per perangkat: saat peramban melaporkan pemasangan, atau saat pertama dibuka dari layar utama (iPhone). */
export function trackInstall() { if (ls.get("t_inst")) return; ls.set("t_inst", "1"); add(ymd(), ["installs", "i_" + platformName()]); }
/** Satu kali per akun per hari dan per bulan (memakai lastSeen di server, jadi tidak dobel walau ganti perangkat). */
export function trackActive() {
  const p = CTX.profile; if (!p) return; const k = p.role === "user" ? "active" : "active_staff", d = p.lastSeen ? ymd(new Date(p.lastSeen)) : "", t = ymd();
  if (d !== t) add(t, [k]); if (d.slice(0, 7) !== t.slice(0, 7)) add(t.slice(0, 7), [k]); p.lastSeen = Date.now();
}
