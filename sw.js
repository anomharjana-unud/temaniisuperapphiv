// Service worker: cache kerangka aplikasi agar bisa dibuka saat offline, dan menangani klik notifikasi.
const CACHE = "temanii-v8.0"; // NAIKKAN setiap rilis agar aplikasi terpasang ikut diperbarui
const PREFS = "temanii-prefs"; // pengaturan pengingat yang disalin aplikasi (js/reminders.js)
const SHELL = ["./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "icons/apple-touch-icon.png", "icons/badge-96.png", "js/app.js", "js/config.js", "js/firebase.js", "js/ui.js", "js/util.js", "js/viewport.js", "js/store.js", "js/defaults.js", "js/lock.js", "js/reminders.js",
  "js/features.js", "js/install.js", "js/crypto.js", "js/chatdata.js", "js/chatmeta.js", "js/wachat.js", "js/session.js", "js/bg.js", "js/ai.js", "js/md.js", "js/media.js", "js/charts.js", "js/a11y.js", "js/help.js", "js/premium.js",
  "js/xlsx.js", "js/expr.js", "js/form.js", "js/evalspec.js", "js/study.js", "js/usage.js", "js/directory.js", "js/alarm.js", "js/xlsform.js", "js/lang.js", "js/translate.js", "js/en.js", "js/care.js", "js/risk.js", "js/screens/onboarding.js", "js/screens/care.js", "js/screens/meds.js", "js/screens/ptm.js", "js/screens/future.js", "js/screens/clinical.js", "js/screens/screening.js", "js/screens/engage.js",
  "js/screens/home.js", "js/screens/chat.js", "js/screens/support.js", "js/screens/assistant.js", "js/screens/read.js", "js/screens/history.js", "js/screens/premium.js", "js/screens/partner.js", "js/screens/adminpremium.js",
  "js/screens/parts.js", "js/screens/services.js", "js/screens/prevention.js", "js/screens/treatment.js", "js/screens/settings.js", "js/screens/feedback.js", "js/screens/instrument.js", "js/screens/alarm.js",
  "js/facility.js", "js/rating.js", "js/pushui.js", "js/vendor/qrcode.min.js", "js/screens/patient.js", "js/screens/facility.js", "js/screens/companions.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PREFS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // Firebase & font tidak di-cache di sini
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
// Push datang tanpa isi. Service worker lalu mengambil teks netralnya dari kotak masuk di Worker Temanii
// (pengingat, pesan baru, pesanan, antrean, catatan layanan, pengumuman). Bila server tidak terjangkau,
// yang tampil adalah pengingat biasa sesuai pilihan bunyi/getar pengguna.
const hex = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function inbox(api) {
  const s = await self.registration.pushManager.getSubscription(); if (!s || !api) return null;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 7000);
  try { const r = await fetch(api + "/push/inbox", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sub: (await hex(s.endpoint)).slice(0, 40) }), signal: ctl.signal }); return r.ok ? await r.json() : null; }
  catch { return null; } finally { clearTimeout(t); }
}
self.addEventListener("push", (e) => e.waitUntil((async () => {
  const p = await caches.open(PREFS).then((c) => c.match("./prefs.json")).then((r) => (r ? r.json() : {})).catch(() => ({}));
  const title = p.title || "Catatan Harian", base = { icon: "icons/icon-192.png", badge: "icons/badge-96.png" };
  const box = await inbox(p.api);
  const jobs = [];
  for (const it of (box?.items || []).slice(-3)) jobs.push(self.registration.showNotification(it.title || title, { ...base, body: it.text, tag: it.tag || "catatan-info", renotify: true, vibrate: [200, 100, 200], data: { url: it.url || "#/beranda" } }));
  if (!box || box.reminder) { // pengingat obat/kontrol
    const alarm = p.mode !== "notif", quiet = alarm && p.sound === false && p.vibrate === false;
    const o = { ...base, body: p.body || "Waktunya catatan harian", tag: "catatan-" + Math.floor((Date.now() + 30e3) / 6e5), renotify: true, requireInteraction: alarm, silent: quiet, data: { url: "#/beranda" } };
    if (!quiet && p.vibrate !== false) o.vibrate = alarm ? [500, 250, 500, 250, 900, 600, 500, 250, 500, 250, 900] : [200, 100, 200];
    for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "push-alarm" });
    jobs.push(self.registration.showNotification(title, o));
  }
  if (!jobs.length) jobs.push(self.registration.showNotification(title, { ...base, body: box?.lang === "en" ? "Your notes were updated." : "Catatanmu diperbarui.", tag: "catatan-sync", silent: true, data: { url: "#/beranda" } }));
  for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "push-inbox" });
  await Promise.all(jobs);
})()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => { const url = e.notification.data?.url || ""; for (const c of cs) { if ("focus" in c) { if (url && "navigate" in c) c.navigate("./" + url).catch(() => {}); return c.focus(); } } return self.clients.openWindow("./" + url); }));
});
