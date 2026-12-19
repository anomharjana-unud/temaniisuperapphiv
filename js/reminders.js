// Pengingat: tiga lapis.
// 1) Aplikasi terbuka: layar alarm dengan musik dan getaran, atau notifikasi biasa (pilihan pengguna).
// 2) Aplikasi tertutup: push dari Worker Temanii (opsional). Server hanya menyimpan jam, tanpa nama obat atau kondisi kesehatan.
// 3) Berkas kalender (.ics) sebagai cadangan. Semua judul netral.
import { APP } from "./config.js";
import { ymd, addDays, parseYmd, sha256, dueOn } from "./util.js";
import { db, doc, setDoc, deleteDoc, uid, listMeds, listConditions, listDoses } from "./store.js";
import { auth } from "./firebase.js";
import { agenda } from "./care.js";
import { showAlarm, VIB } from "./alarm.js";
import { toast } from "./ui.js";
import { L, LANG } from "./lang.js";

const KEY = "t_rem", DAY = 864e5, FOLLOW = [0, 30, 120];
const DEF = { mode: "alarm", sound: true, tune: "embun", vol: .7, vibrate: true, secs: 60, follow: true };
export const prefs = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEF }; } };
export function setPrefs(p) { const v = { ...prefs(), ...p }; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} shareWithSW(v); return v; }
/** Service worker tidak bisa membaca localStorage, jadi pengaturan disalin ke Cache. */
export async function shareWithSW(v = prefs()) { try { const c = await caches.open("temanii-prefs"); await c.put("./prefs.json", new Response(JSON.stringify({ title: APP.disguiseName, body: L("Waktunya catatan harian", "Time for your daily notes"), mode: v.mode, sound: v.sound, vibrate: v.vibrate, api: (APP.ai?.endpoint || "").replace(/\/$/, "") }), { headers: { "Content-Type": "application/json" } })); } catch {} }

export const canNotify = () => "Notification" in window;
export async function askPermission() { if (!canNotify()) return "unsupported"; return Notification.requestPermission(); }
const bucket = (t = Date.now()) => "catatan-" + Math.floor((t + 30e3) / 6e5); // push dan pengingat lokal pada menit yang sama tidak dobel
export function notifyOptions(v, body) { const quiet = v.mode === "notif" ? false : !v.sound && !v.vibrate; return { body, icon: "icons/icon-192.png", badge: "icons/badge-96.png", tag: bucket(), renotify: true, requireInteraction: v.mode === "alarm", silent: quiet, ...(v.vibrate && !quiet ? { vibrate: VIB } : {}), data: { url: "#/beranda" } }; }
async function notify(body) {
  if (!canNotify() || Notification.permission !== "granted") return; const reg = await navigator.serviceWorker?.getRegistration(), o = notifyOptions(prefs(), body);
  try { if (reg) await reg.showNotification(APP.disguiseName, o); else { delete o.vibrate; delete o.renotify; new Notification(APP.disguiseName, o); } } catch { /* abaikan */ }
}

// ---------- jadwal ----------
export const LEN_WEEKS = 26, LEN_WINDOW = 14; // suntikan lanjutan tiap 26 minggu, ± 2 minggu
export const lenNext = (last) => addDays(parseYmd(last), LEN_WEEKS * 7);
const at9 = (d) => { const x = new Date(d); x.setHours(9, 0, 0, 0); return x.getTime(); };
/** Susun pengingat dari jadwal obat. meds: {arv, prep, pep}, doses: dosis hari ini, extra: {len, pickup}. */
export function buildSchedule({ meds, doses, len, pickup, dates = [], follow = true, now = Date.now() }) {
  const ev = [], soon = [], mins = new Set(), off = follow ? FOLLOW : [0];
  for (const [kind, m] of Object.entries(meds)) {
    if (!m || m.active === false || m.regimen === "211" || !m.times?.length) continue;
    const end = kind === "pep" && m.startDate ? parseYmd(m.startDate).getTime() + APP.clinical.pepDays * DAY : Infinity; if (now > end) continue;
    // Obat mingguan atau yang segera selesai: dikirim ke server sebagai tanggal tertentu, bukan setiap hari.
    const daily = !m.days?.length && !(m.endDate && parseYmd(m.endDate).getTime() - now < 14 * DAY); if (m.endDate && ymd(new Date(now)) > m.endDate) continue;
    m.times.forEach((t, slot) => { const [h, mi] = t.split(":").map(Number); if (daily) off.forEach((o) => mins.add((h * 60 + mi + o) % 1440)); else for (let i = 0; i < 29; i++) { const d = addDays(new Date(now), i); if (!dueOn(m, ymd(d))) continue; d.setHours(h, mi, 0, 0); soon.push(d.getTime()); }
      for (const k of [-1, 0, 1]) { const d = addDays(new Date(now), k), key = ymd(d); if (!dueOn(m, key) || doses.some((x) => x.kind === kind && x.date === key && x.slot === slot) || (m.startDate && key < m.startDate)) continue;
        const b = new Date(d); b.setHours(h, mi, 0, 0); for (const o of off) { const at = b.getTime() + o * 6e4; if (at < end) ev.push({ at, key: `${kind}-${slot}-${key}-${o}` }); } } });
  }
  const once = []; if (len?.lastInjection && len.active !== false) { const n = lenNext(len.lastInjection); for (const k of [-14, -7, 0, 7]) once.push(at9(addDays(n, k))); if (len.startDate && !len.day2) once.push(at9(addDays(parseYmd(len.startDate), 1))); }
  if (pickup) { once.push(at9(addDays(parseYmd(pickup), -1)), at9(parseYmd(pickup))); }
  for (const d of dates) once.push(at9(addDays(parseYmd(d), -1)), at9(parseYmd(d)));
  for (const at of once) ev.push({ at, key: "once-" + at });
  ev.sort((a, b) => a.at - b.at); return { ev, mins: [...mins].sort((a, b) => a - b).slice(0, 24), once: [...new Set([...once, ...soon])].filter((t) => t > now).sort((a, b) => a - b).slice(0, 40), next: ev.find((e) => e.at > now)?.at || 0 };
}
let timers = [], sched = [], t0 = 0;
const firedKey = "t_rem_fired"; const fired = () => { try { return JSON.parse(localStorage.getItem(firedKey) || "{}"); } catch { return {}; } };
const mark = (k) => { const f = fired(), n = Date.now(); for (const x of Object.keys(f)) if (n - f[x] > 3 * DAY) delete f[x]; f[k] = n; try { localStorage.setItem(firedKey, JSON.stringify(f)); } catch {} };
export function fire(test = false) {
  const p = prefs(); if (p.mode === "alarm") { showAlarm({ prefs: p, onOpen: () => { location.hash = test ? "#/pengingat" : "#/beranda"; }, onSnooze: () => { timers.push(setTimeout(() => fire(test), 10 * 6e4)); toast("Diingatkan lagi 10 menit kemudian, selama aplikasi terbuka."); } }); if (document.hidden) notify(L("Waktunya catatan harian", "Time for your daily notes")); }
  else { notify(L("Waktunya catatan harian", "Time for your daily notes")); if (!document.hidden) toast("Waktunya catatan harian.", 6000); }
}
function ring(e) { if (fired()[e.key] || !uid()) return; mark(e.key); fire(); }
/** Saat aplikasi kembali aktif: bunyikan pengingat yang lewat ≤ 15 menit (timer bisa tertunda di latar belakang). */
export function catchUp() { const n = Date.now(), m = sched.filter((e) => e.at <= n && n - e.at < 15 * 6e4 && !fired()[e.key]); if (m.length) { m.slice(0, -1).forEach((e) => mark(e.key)); ring(m[m.length - 1]); } if (t0 && ymd(new Date(t0)) !== ymd()) syncReminders(); }
let syncT = 0;
/** Muat ulang jadwal obat lalu pasang pengingat. Aman dipanggil berkali-kali. */
export function syncReminders() { clearTimeout(syncT); syncT = setTimeout(() => doSync().catch((e) => console.warn("pengingat", e)), 250); }
async function doSync() {
  if (!uid()) return;
  // Pendamping, mitra, dan petugas layanan tanpa jadwal obat: perangkat tetap terdaftar untuk notifikasi.
  if (INFO.noMeds) { stopReminders(); return updatePush(EMPTY); }
  const [all, conds, doses, ctl] = await Promise.all([listMeds(), listConditions().catch(() => []), listDoses(2), import("./facility.js").then((m) => m.myControlDates()).catch(() => [])]);
  const meds = Object.fromEntries(all.map((m) => [m.id, m])), { preplen: len, arv } = meds; delete meds.preplen;
  // Jadwal kontrol dari catatan layanan yang sudah disetujui ikut diingatkan.
  const dates = [...new Set([...agenda(conds).filter((e) => !e.late).slice(0, 8).map((e) => e.date), ...ctl.slice(0, 8)])];
  const s = buildSchedule({ meds, doses, len, dates, pickup: arv?.active !== false && arv?.nextPickupDate ? arv.nextPickupDate : "", follow: prefs().follow });
  timers.forEach(clearTimeout); timers = []; sched = s.ev; t0 = Date.now();
  for (const e of s.ev) { const d = e.at - Date.now(); if (d > 0 && d < DAY) timers.push(setTimeout(() => ring(e), d)); }
  await updatePush(s);
}
export function stopReminders() { timers.forEach(clearTimeout); timers = []; sched = []; t0 = 0; }

// ---------- push (aplikasi tertutup) ----------
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && canNotify();
const base = () => (APP.ai?.endpoint || "").replace(/\/$/, "");
export const pushOn = () => localStorage.getItem("t_push") === "1";
/** Data sasaran pengumuman untuk perangkat ini (diatur app.js setelah masuk). noMeds = akun tanpa jadwal obat. */
const INFO = { role: "user", roles: [], city: "", topics: [], noMeds: false };
const EMPTY = { mins: [], once: [], next: 0 };
export function setDeviceInfo(v) { Object.assign(INFO, v || {}); }
const subId = async (ep) => (await sha256(ep)).slice(0, 40);
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
export async function enablePush() {
  if (!pushSupported()) throw new Error("Perangkat atau peramban ini belum mendukung pengingat saat aplikasi tertutup. Di iPhone, pasang dulu aplikasinya ke layar utama.");
  if (!base()) throw new Error("Server pengingat belum diatur oleh admin.");
  const r = await fetch(base() + "/push/key").then((x) => x.json()).catch(() => ({})); if (!r.key) throw new Error("Server pengingat belum aktif. Hubungi admin.");
  if ((await askPermission()) !== "granted") throw new Error("Izin notifikasi ditolak. Aktifkan lewat pengaturan peramban atau HP.");
  const reg = await navigator.serviceWorker.ready; const old = await reg.pushManager.getSubscription(); if (old) await old.unsubscribe().catch(() => {});
  await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(r.key) });
  localStorage.setItem("t_push", "1"); localStorage.setItem("t_push_new", "1"); localStorage.removeItem("t_push_sig"); await shareWithSW(); await doSync();
}
export async function disablePush() {
  const was = pushOn(); localStorage.removeItem("t_push"); localStorage.removeItem("t_push_sig"); if (!was || !pushSupported()) return;
  try { const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s) { await deleteDoc(doc(db, "pushSubs", await subId(s.endpoint))).catch(() => {}); await s.unsubscribe(); } } catch { /* abaikan */ }
}
async function updatePush(s) {
  if (!pushOn() || !pushSupported()) return; const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (!sub) { localStorage.removeItem("t_push"); return; }
  const d = { uid: uid(), endpoint: sub.endpoint, mins: s.mins, off: -new Date().getTimezoneOffset(), next: s.next, once: s.once, role: INFO.role, roles: INFO.roles.slice(0, 6), city: String(INFO.city || "").slice(0, 60), topics: (INFO.topics || []).slice(0, 12), lang: LANG, mute: (() => { try { return JSON.parse(localStorage.getItem("t_mute") || "[]").slice(0, 12); } catch { return []; } })() }, sig = await sha256(JSON.stringify(d)); if (localStorage.getItem("t_push_sig") === sig) return;
  const fresh = localStorage.getItem("t_push_new") === "1", now = Date.now();
  // "at" hanya ditulis sekali (saat perangkat didaftarkan): pengumuman yang terbit sebelumnya tidak dikirim ulang.
  await setDoc(doc(db, "pushSubs", await subId(sub.endpoint)), { ...d, upd: now, ...(fresh ? { at: now, annSeen: now, inbox: [] } : {}) }, { merge: true });
  localStorage.setItem("t_push_sig", sig); localStorage.removeItem("t_push_new");
}
/** Kirim ulang info perangkat (mis. setelah mengubah jenis notifikasi yang dibisukan). */
export async function refreshPush() { localStorage.removeItem("t_push_sig"); await doSync(); }
/** Minta Worker memberi tahu pihak lain (pesan, pesanan, antrean, catatan layanan). Penerima ditentukan server. Tidak pernah melempar galat. */
export async function notifyPeer(kind, ref) {
  try { if (!base() || !auth.currentUser) return; const token = await auth.currentUser.getIdToken();
    await fetch(base() + "/notify", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ kind, ref }) }); } catch { /* notifikasi hanya pelengkap */ }
}
/** Minta Worker mengirim satu push percobaan ke perangkat akun ini. */
export async function testPush(token) { const r = await fetch(base() + "/push/test", { method: "POST", headers: { Authorization: "Bearer " + token } }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.detail || "Push percobaan gagal."); return j; }
