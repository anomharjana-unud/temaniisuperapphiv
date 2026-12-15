// Service worker: cache kerangka aplikasi agar bisa dibuka saat offline, dan menangani klik notifikasi.
const CACHE = "temanii-v2";
const SHELL = ["./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "js/app.js", "js/config.js", "js/firebase.js", "js/ui.js", "js/util.js", "js/store.js", "js/defaults.js", "js/lock.js", "js/reminders.js"];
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
