// Penanda pesan belum dibaca, bunyi, dan notifikasi peramban untuk pesan masuk.
// Berjalan selama aplikasi terbuka (paket Spark tidak punya push dari server).
import { APP } from "./config.js";
import { watchChatMeta, watchMyChats, chatMeta, uid } from "./store.js";
import { setConvDelivered } from "./chatdata.js";
import { setDoc } from "./firebase.js";
import { toast } from "./ui.js";

const KEY_SOUND = "t_msg_sound";
export const soundSetting = {
  get on() { return localStorage.getItem(KEY_SOUND) !== "0"; },
  set on(v) { localStorage.setItem(KEY_SOUND, v ? "1" : "0"); }
};

const state = { mode: null, total: 0, byUid: {}, meta: null, viewing: null, stop: null, listeners: new Set(), first: true };
export const unread = () => state.total;
export const chats = () => state.byUid;
export const myMeta = () => state.meta;
export const onChange = (f) => { state.listeners.add(f); return () => state.listeners.delete(f); };
/** Layar chat yang sedang dibuka (uid dampingan, atau uid sendiri untuk pengguna); pesan di sana tidak dibunyikan. */
export const setViewing = (u) => { state.viewing = u; };

export function beep(force = false) {
  if (!soundSetting.on && !force) return;
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const ac = new A(); const t = ac.currentTime;
    [[660, 0], [880, 0.14]].forEach(([f, d]) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.18, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18);
      o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + 0.2);
    });
    setTimeout(() => ac.close().catch(() => {}), 600);
  } catch { /* peramban tanpa audio */ }
}

async function systemNotify(priority) {
  // Judul dan isi netral: tidak menyebut HIV, pendamping, atau isi pesan.
  if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
  const opts = { body: priority ? "Ada catatan penting baru." : "Ada catatan baru.", icon: "icons/icon-192.png", tag: "catatan-pesan", renotify: true, data: { url: state.mode === "staff" ? "#/staf/pesan" : "#/chat" } };
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) reg.showNotification(APP.disguiseName, opts); else new Notification(APP.disguiseName, opts); } catch { /* abaikan */ }
}

/** Notifikasi netral (tanpa isi sensitif), misalnya pesanan baru untuk mitra. */
export async function notifyNeutral(body, url) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const opts = { body, icon: "icons/icon-192.png", tag: "catatan-umum", renotify: true, data: { url } };
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) reg.showNotification(APP.disguiseName, opts); else new Notification(APP.disguiseName, opts); } catch { /* abaikan */ }
}

function alertIncoming(fromUid, priority) {
  if (state.first) return; // jangan berbunyi untuk pesan lama saat aplikasi baru dibuka
  const onThatChat = state.viewing === fromUid && !document.hidden;
  if (onThatChat) return;
  beep(); systemNotify(priority);
  if (!document.hidden) toast(priority ? (state.mode === "staff" ? "Pesan prioritas dari dampingan." : "Pesan penting baru.") : "Ada pesan baru.");
}

/** Pasang angka belum dibaca pada tautan chat (pengguna) dan menu Hari ini (pendamping). */
export function applyBadges(root = document) {
  const n = state.total;
  const sel = state.mode === "staff" ? 'a[href="#/staf/pesan"], [data-act="drawer"]' : 'a[href="#/chat"], .bnav a[href="#/dukungan"]';
  root.querySelectorAll("[data-unread]").forEach((a) => a.removeAttribute("data-unread"));
  if (!n) return;
  root.querySelectorAll(sel).forEach((a) => a.setAttribute("data-unread", n > 9 ? "9+" : String(n)));
  if (state.mode === "staff") for (const [u, m] of Object.entries(state.byUid))
    if (m.staffUnread > 0) root.querySelectorAll(`a[href="#/staf/pesan/${u}"]:not(.wa-item), a[href="#/dampingan/${u}"]`).forEach((a) => a.setAttribute("data-unread", String(Math.min(m.staffUnread, 9))));
}

function emit() { applyBadges(); state.listeners.forEach((f) => { try { f(state); } catch (e) { console.warn(e); } }); }

export function stopChatWatch() { state.stop?.(); state.stop = null; state.mode = null; state.total = 0; state.byUid = {}; state.meta = null; emit(); }

/** Mulai memantau sesuai peran. Dipanggil setiap kali profil dimuat ulang. */
export function startChatWatch(profile) {
  const isStaff = ["pendamping", "admin"].includes(profile?.role);
  const mode = !profile ? null : isStaff ? "staff" : profile.companionId ? "user" : null;
  const key = mode && `${mode}:${uid()}:${profile.companionId || ""}`;
  if (state.key === key) return;
  stopChatWatch(); state.key = key; if (!mode) return;
  state.mode = mode; state.first = true;
  if (mode === "user") {
    state.stop = watchChatMeta(uid(), (m) => {
      const prev = state.meta?.userUnread || 0; state.meta = m; state.total = m?.userUnread || 0;
      // Selaraskan pendamping bila pengguna sudah berganti pendamping.
      if (m && m.companionId !== profile.companionId) setDoc(chatMeta(uid()), { companionId: profile.companionId }, { merge: true }).catch(() => {});
      if (state.total > prev && m?.lastFrom === "pendamping") alertIncoming(uid(), false);
      if (m?.lastFrom === "pendamping" && (m.userDeliveredAt || 0) < m.lastAt) setConvDelivered(uid(), "user");
      state.first = false; emit();
    });
  } else {
    state.stop = watchMyChats((list) => {
      const old = state.byUid; state.byUid = Object.fromEntries(list.map((c) => [c.id, c]));
      state.total = list.reduce((s, c) => s + (c.staffUnread || 0), 0);
      for (const c of list) {
        if ((c.staffUnread || 0) > (old[c.id]?.staffUnread || 0) && c.lastFrom === "user") alertIncoming(c.id, (c.priorityAt || 0) > (c.staffReadAt || 0));
        if (c.lastFrom === "user" && (c.staffDeliveredAt || 0) < (c.lastAt || 0)) setConvDelivered(c.id, "staff");
      }
      state.first = false; emit();
    });
  }
}
