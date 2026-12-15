// Service worker: cache kerangka aplikasi agar bisa dibuka saat offline, dan menangani klik notifikasi.
const CACHE = "temanii-v5.0"; // NAIKKAN setiap rilis agar aplikasi terpasang ikut diperbarui
const SHELL = ["./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "icons/apple-touch-icon.png", "js/app.js", "js/config.js", "js/firebase.js", "js/ui.js", "js/util.js", "js/store.js", "js/defaults.js", "js/lock.js", "js/reminders.js",
  "js/features.js", "js/install.js", "js/crypto.js", "js/chatdata.js", "js/chatmeta.js", "js/wachat.js", "js/session.js", "js/bg.js", "js/ai.js", "js/md.js", "js/media.js", "js/charts.js", "js/a11y.js", "js/help.js", "js/premium.js",
  "js/screens/home.js", "js/screens/chat.js", "js/screens/support.js", "js/screens/assistant.js", "js/screens/read.js", "js/screens/history.js", "js/screens/premium.js", "js/screens/partner.js", "js/screens/adminpremium.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // Firebase & font tidak di-cache di sini
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html"))));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => { const url = e.notification.data?.url || ""; for (const c of cs) { if ("focus" in c) { if (url && "navigate" in c) c.navigate("./" + url).catch(() => {}); return c.focus(); } } return self.clients.openWindow("./" + url); }));
});
