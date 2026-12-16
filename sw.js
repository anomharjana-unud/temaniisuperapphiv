// Service worker: cache kerangka aplikasi agar bisa dibuka saat offline, dan menangani klik notifikasi.
const CACHE = "temanii-v7.1"; // NAIKKAN setiap rilis agar aplikasi terpasang ikut diperbarui
const PREFS = "temanii-prefs"; // pengaturan pengingat yang disalin aplikasi (js/reminders.js)
const SHELL = ["./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "icons/apple-touch-icon.png", "icons/badge-96.png", "js/app.js", "js/config.js", "js/firebase.js", "js/ui.js", "js/util.js", "js/viewport.js", "js/store.js", "js/defaults.js", "js/lock.js", "js/reminders.js",
  "js/features.js", "js/install.js", "js/crypto.js", "js/chatdata.js", "js/chatmeta.js", "js/wachat.js", "js/session.js", "js/bg.js", "js/ai.js", "js/md.js", "js/media.js", "js/charts.js", "js/a11y.js", "js/help.js", "js/premium.js",
  "js/xlsx.js", "js/expr.js", "js/form.js", "js/evalspec.js", "js/study.js", "js/usage.js", "js/directory.js", "js/alarm.js", "js/xlsform.js", "js/lang.js", "js/translate.js", "js/en.js", "js/care.js", "js/risk.js", "js/screens/onboarding.js", "js/screens/care.js", "js/screens/meds.js", "js/screens/ptm.js", "js/screens/future.js", "js/screens/clinical.js", "js/screens/screening.js", "js/screens/engage.js",
  "js/screens/home.js", "js/screens/chat.js", "js/screens/support.js", "js/screens/assistant.js", "js/screens/read.js", "js/screens/history.js", "js/screens/premium.js", "js/screens/partner.js", "js/screens/adminpremium.js",
  "js/screens/parts.js", "js/screens/services.js", "js/screens/prevention.js", "js/screens/treatment.js", "js/screens/settings.js", "js/screens/feedback.js", "js/screens/instrument.js", "js/screens/alarm.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PREFS).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // Firebase & font tidak di-cache di sini
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
// Pengingat saat aplikasi tertutup. Push datang tanpa isi; teks netralnya ditulis di sini sesuai pilihan bunyi/getar pengguna.
self.addEventListener("push", (e) => e.waitUntil((async () => {
  const p = await caches.open(PREFS).then((c) => c.match("./prefs.json")).then((r) => (r ? r.json() : {})).catch(() => ({}));
  const alarm = p.mode !== "notif", quiet = alarm && p.sound === false && p.vibrate === false;
  const o = { body: p.body || "Waktunya catatan harian", icon: "icons/icon-192.png", badge: "icons/badge-96.png", tag: "catatan-" + Math.floor((Date.now() + 30e3) / 6e5), renotify: true, requireInteraction: alarm, silent: quiet, data: { url: "#/beranda" } };
  if (!quiet && p.vibrate !== false) o.vibrate = alarm ? [500, 250, 500, 250, 900, 600, 500, 250, 500, 250, 900] : [200, 100, 200];
  for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "push-alarm" });
  await self.registration.showNotification(p.title || "Catatan Harian", o);
})()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => { const url = e.notification.data?.url || ""; for (const c of cs) { if ("focus" in c) { if (url && "navigate" in c) c.navigate("./" + url).catch(() => {}); return c.focus(); } } return self.clients.openWindow("./" + url); }));
});
