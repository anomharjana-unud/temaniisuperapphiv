// Pengingat. Versi gratis tanpa server punya dua lapis:
// 1) Notifikasi saat aplikasi terbuka/di latar belakang (Notification API + service worker).
// 2) File kalender harian (.ics) — paling andal, berbunyi walau aplikasi ditutup. Judul netral.
import { APP } from "./config.js";
import { ymd } from "./util.js";

let timers = [];
export const canNotify = () => "Notification" in window;
export async function askPermission() { if (!canNotify()) return "unsupported"; return Notification.requestPermission(); }

async function notify(body) {
  if (!canNotify() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker?.getRegistration();
  const opts = { body, icon: "icons/icon-192.png", tag: "catatan-" + ymd(), data: { url: "#/beranda" } };
  if (reg) reg.showNotification(APP.disguiseName, opts); else new Notification(APP.disguiseName, opts);
}

/** schedule: [{time:"08:00", text:"Waktunya catatan harian", done:bool}] untuk hari ini. */
export function scheduleToday(schedule) {
  timers.forEach(clearTimeout); timers = [];
  const now = Date.now();
  for (const s of schedule) {
    if (s.done) continue;
    const [h, m] = s.time.split(":").map(Number);
    const at = new Date(); at.setHours(h, m, 0, 0);
    for (const offsetMin of [0, 30, 120]) {
      const t = at.getTime() + offsetMin * 60000 - now;
      if (t > 0 && t < 864e5) timers.push(setTimeout(() => notify(s.text || "Waktunya catatan harian"), t));
    }
  }
}
