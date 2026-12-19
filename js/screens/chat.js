// Chat ala WhatsApp: pengguna ↔ pendamping, kotak masuk pendamping, dan grup komunitas. Semua isi terenkripsi end-to-end.
import { LOC } from "../lang.js";
import { APP } from "../config.js";
import { auth, EmailAuthProvider, reauthenticateWithCredential, db, doc, onSnapshot } from "../firebase.js";
import { saveProfile, companionByCode, raiseFlag, listRooms, list, query, collection, where, uid, markChatRead } from "../store.js";
import { page, esc, onAct, toast, modal, confirmBox, $, icon, railHtml } from "../ui.js";
import { randomCommunityName } from "../util.js";
import { ensureKeys, peerHasKey, clearPeerCache, joinRoomKey, roomKey, serveRoomRequests, forgetRoomKey } from "../crypto.js";
import { mountChat, avatar, chatTime, LOCK } from "../wachat.js";
import * as CD from "../chatdata.js";
import { setViewing, unread, onChange, myMeta, chats as chatState } from "../chatmeta.js";
import { staffFrame, staffLogout } from "./staff.js";

const verifyPin = (pin) => reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pin));
const keys = (ctx) => ensureKeys(ctx.user.uid, verifyPin);
const NOTE_1 = `${LOCK} Pesan dan foto dienkripsi end-to-end. Tidak ada orang lain, termasuk admin, Google, atau server, yang bisa membacanya.`;
const NOTE_G = `${LOCK} Pesan dan foto di grup ini dienkripsi end-to-end. Hanya anggota dan moderator grup yang bisa membacanya.`;
const TYPING_MS = 6000;
const HELP = [["fisik", "Keluhan fisik berat", "Saya ada keluhan fisik berat."], ["jiwa", "Merasa tidak aman / ingin menyakiti diri", "Saya merasa tidak aman."], ["obat", "Obat habis", "Obat saya habis."], ["kekerasan", "Mengalami kekerasan", "Saya mengalami kekerasan."], ["lain", "Lainnya", "Saya butuh bantuan."]];

// Callback komponen chat diteruskan ke objek pengikat yang baru dibuat setelah kunci siap.
const ACTS = ["onSend", "onTyping", "onReact", "onDeleteForAll", "onDeleteForMe", "onEdit", "onForward", "onStar", "onPin", "onInfo", "onReport", "loadMedia", "onSeen"];
const late = (get) => Object.fromEntries(ACTS.map((k) => [k, (...a) => get()?.[k]?.(...a)]));
// Preferensi pribadi (hapus untuk saya, bintang) yang tersinkron antarperangkat.
function usePrefs(ctx, onUpd) { const P = { hidden: {}, star: {} }; ctx.cleanup.push(CD.watchPrefs((d) => { P.hidden = d.hidden || {}; P.star = d.star || {}; onUpd(); })); return P; }

/** Pilih tujuan untuk meneruskan pesan (maks 5), lalu kirim ulang dengan kunci tujuan. */
async function forwardPicker(ctx, msgs, keyFnOf) {
  const p = ctx.profile; const targets = [];
  if (ctx.isStaff) for (const u of await list(query(collection(db, "users"), where("companionId", "==", uid()))).catch(() => [])) targets.push({ kind: "conv", id: u.id, owner: u.id, peer: u.id, from: "pendamping", name: u.displayName || u.alias || "Dampingan" });
  else if (p.companionId) targets.push({ kind: "conv", id: uid(), owner: uid(), peer: p.companionId, from: "user", name: p.companionName || "Pendamping", companionId: p.companionId });
  for (const r of await listRooms().catch(() => [])) if (await CD.myMembership(r.id)) targets.push({ kind: "room", id: r.id, name: r.name });
  if (!targets.length) return toast("Belum ada chat atau grup tujuan.");
  const v = await modal(`<form class="stack"><h2>Teruskan ke…</h2><span class="small muted">${msgs.length} pesan · pilih hingga 5 tujuan. Tetap terenkripsi end-to-end.</span>
    <div class="stack" style="max-height:50vh;overflow:auto">${targets.map((t, i) => `<label class="ai-opt"><input type="checkbox" name="t${i}" value="1">${avatar(t.name, "sm")}<span><b>${esc(t.name)}</b><br><span class="tiny muted">${t.kind === "room" ? "Grup komunitas" : "Chat pendamping"}</span></span></label>`).join("")}</div>
    <button class="btn" data-val="__form">Teruskan</button></form>`);
  if (!v) return;
  const chosen = targets.filter((t, i) => v["t" + i]).slice(0, 5); if (!chosen.length) return;
  const myName = ctx.isStaff ? (p.displayName || "Pendamping") : (p.communityName || "Anggota");
  let ok = 0;
  for (const m of msgs.slice().sort((a, b) => a.at - b.at)) {
    let payload; try { payload = await CD.forwardable(m, keyFnOf(m)); } catch { continue; }
    for (const t of chosen) {
      try {
        if (t.kind === "conv") await CD.sendConversation(t.owner, t.from, t.peer, payload, { companionId: t.companionId || null });
        else { if (!(await roomKey(t.id).catch(() => null))) continue; await CD.sendRoom(t.id, { ...payload, text: ctx.isStaff ? payload.text : maskText(payload.text) }, { name: myName, staff: ctx.isStaff }); }
        ok++;
      } catch (e) { console.warn("fwd", e); }
    }
  }
  toast(ok ? "Pesan diteruskan." : "Pesan tidak bisa diteruskan.");
}

/** Mengikat percakapan 1:1 ke komponen chat. who = "user" | "staff". */
function bindConversation(ctx, chat, { owner, who, peerUid, peerName, companionId }) {
  const other = who === "user" ? "staff" : "user";
  const metaNow = () => (who === "user" ? myMeta() : chatState()[owner]) || {};
  let dec = [], first = true; const urls = {};
  const redraw = () => chat.setMessages(view());
  const P = usePrefs(ctx, () => dec.length && redraw());
  const view = () => dec.filter((m) => !P.hidden[m.id]).map((m) => {
    const mine = who === "user" ? m.raw.from === "user" : m.raw.from !== "user";
    return { ...m, mine, senderId: m.raw.sender || m.raw.from, senderName: mine ? "Kamu" : peerName, status: mine ? CD.convStatus(m, metaNow(), other) : null, mediaUrl: urls[m.id] || null, starred: !!P.star[m.id] };
  });
  const loadMedia = async (m) => { if (urls[m.id] || !m.raw.media) return urls[m.id]; try { urls[m.id] = await CD.conversationMedia(owner, m); redraw(); return urls[m.id]; } catch { return null; } };
  const read = () => { const n = who === "user" ? unread() : metaNow().staffUnread || 0; const prio = who === "staff" && (metaNow().priorityAt || 0) > (metaNow().staffReadAt || 0); if (!document.hidden && (n > 0 || prio)) markChatRead(owner, who); };
  ctx.cleanup.push(CD.watchConversation(owner, async (d) => {
    dec = await CD.decryptConversation(owner, d);
    chat.setMessages(view(), first ? { unreadAfter: metaNow()[who + "ReadAt"] || 0 } : {}); first = false;
    dec.filter((m) => m.img && !urls[m.id]).forEach(loadMedia); read();
  }));
  const typing = () => { const t = metaNow()[other + "TypingAt"] || 0; const on = Date.now() - t < TYPING_MS; chat.setSub(on ? "sedang mengetik…" : chat.__sub, on); };
  ctx.cleanup.push(onChange(() => { redraw(); typing(); read(); chat.setPins(metaNow().pins || []); }));
  chat.setPins(metaNow().pins || []);
  const iv = setInterval(typing, 1500); ctx.cleanup.push(() => clearInterval(iv));
  const vis = () => read(); document.addEventListener("visibilitychange", vis); ctx.cleanup.push(() => document.removeEventListener("visibilitychange", vis));
  const from = who === "user" ? "user" : "pendamping";
  const fmtT = (t) => new Date(t).toLocaleString(LOC, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return {
    send: (msg, opts = {}) => CD.sendConversation(owner, from, peerUid, msg, { companionId, ...opts }),
    onSend: (msg) => CD.sendConversation(owner, from, peerUid, msg, { companionId }),
    loadMedia, read, onSeen: read,
    onTyping: (on) => CD.setConvTyping(owner, who, on),
    onReact: (m, e) => CD.reactConversation(owner, m, e),
    onDeleteForAll: async (msgs) => { for (const m of msgs) await CD.deleteConversationMsg(owner, m); },
    onDeleteForMe: (ids) => CD.hideForMe(ids),
    onEdit: (m, text) => CD.editConversationMsg(owner, m, text),
    onStar: (msgs, on) => CD.setStar(msgs.map((m) => m.id), on, "c:" + owner),
    onPin: (m, on) => { const cur = (metaNow().pins || []).filter((x) => x !== m.id); return CD.setConvPins(owner, on ? [m.id, ...cur] : cur); },
    onForward: (msgs) => forwardPicker(ctx, msgs, (m) => CD.conversationKeyOf(owner, m)),
    onInfo: (m) => { const meta = metaNow(); const rd = (meta[other + "ReadAt"] || 0) >= m.at, dl = (meta[other + "DeliveredAt"] || 0) >= m.at;
      modal(`<h2>Info pesan</h2><div class="stack small"><div class="between"><span>Terkirim</span><b>${fmtT(m.at)}</b></div>
        <div class="between"><span>✓✓ Diterima</span><b>${dl || rd ? "Sudah" : "Belum"}</b></div><div class="between"><span style="color:#2E9BDA">✓✓ Dibaca</span><b>${rd ? "Sudah" + (meta[other + "ReadAt"] ? ` · ${fmtT(meta[other + "ReadAt"])}` : "") : "Belum"}</b></div>
        ${m.edited ? `<div class="between"><span>Diedit</span><b>${fmtT(m.raw.editedAt)}</b></div>` : ""}</div><button class="btn gray" data-val="x">Tutup</button>`); }
  };
}
/** Tahan pengiriman sampai lawan bicara punya kunci enkripsi. */
async function waitPeerKey(ctx, chat, peerUid, peerName) {
  if (await peerHasKey(peerUid).catch(() => false)) return;
  chat.setBlocked(`${LOCK} Menunggu <b>${esc(peerName)}</b> mengaktifkan enkripsi. Ini terjadi otomatis saat ia membuka aplikasi versi terbaru. Kamu bisa mengirim pesan setelah itu.`);
  ctx.cleanup.push(onSnapshot(doc(db, "keys", peerUid), (s) => { if (s.exists()) { clearPeerCache(peerUid); chat.setBlocked(null); } }, () => {}));
}

// =============== Pengguna ↔ pendamping ===============
export async function userChat(ctx) {
  const p = ctx.profile;
  if (!p.companionId) {
    return { html: page({ title: "Chat pendamping", back: "#/dukungan", nav: "dukungan", body: `
      <section class="card danger"><b>Butuh bantuan sekarang?</b><p class="small">Jika keadaan darurat, telepon ${APP.emergencyNumber}. Untuk dukungan krisis: ${esc(APP.crisisNumber)}.</p><a class="btn danger sm" href="tel:${APP.emergencyNumber}">Telepon ${APP.emergencyNumber}</a></section>
      <section class="card"><b>Hubungkan dengan pendamping</b><p class="small muted">Masukkan kode 6 angka dari pendamping sebaya atau manajer kasus di layananmu.</p>
        <input class="in" id="cc" inputmode="numeric" maxlength="8" placeholder="Kode pendamping" autocomplete="off"><button class="btn" data-act="link">Hubungkan</button>
        <span class="tiny muted">${LOCK} Chat dengan pendamping dienkripsi end-to-end.</span></section>
      <a class="card link" href="#/pilih-pendamping" style="flex-direction:row;align-items:center"><span class="flex1"><b>Belum punya kode? Pilih pendamping dari daftar</b><br><span class="small muted">Pendamping & konselor terverifikasi, lengkap dengan status online dan ulasan</span></span>${icon.next}</a>
      <a class="card link" href="#/asisten" style="flex-direction:row;align-items:center"><span class="flex1"><b>Ngobrol dengan AI dulu</b><br><span class="small muted">Jawaban cepat, tanpa identitas</span></span>${icon.next}</a>` }),
      mount(r) { onAct(r, { link: async () => { const c = $("#cc", r).value.trim(); const cd = await companionByCode(c).catch(() => null); if (!cd) return toast("Kode tidak ditemukan.");
        await saveProfile({ companionId: cd.uid, companionName: cd.name || "Pendamping", companionOrg: cd.org || "", companionHours: cd.hours || "", companionSince: Date.now() }); await ctx.refresh(); toast("Terhubung."); ctx.go("#/chat"); } }); } };
  }
  const name = p.companionName || "Pendamping";
  const sub = `Pendamping${p.companionOrg ? " · " + esc(p.companionOrg) : ""}${p.companionHours ? " · " + esc(p.companionHours) : ""}`;
  return {
    html: `<div class="wa-shell">${railHtml("dukungan")}<div class="wa-holder" style="display:contents"></div></div>`,
    async mount(r) {
      const holder = r.querySelector(".wa-holder");
      let conv;
      const chat = mountChat({
        root: holder, meId: uid(), myName: p.displayName || p.alias || "Saya", head: { title: name, sub, back: "#/dukungan", onHead: info }, notes: [NOTE_1],
        menu: [{ label: "Butuh bantuan sekarang", act: "help", danger: true }, { label: "Info pendamping", act: "info" }, ...("Notification" in window && Notification.permission === "default" ? [{ label: "Beri tahu saya jika ada balasan", act: "notif" }] : [])],
        onMenu: (a) => (a === "help" ? help() : a === "info" ? info() : a === "notif" ? Notification.requestPermission().then((v) => toast(v === "granted" ? "Notifikasi aktif. Isi pesan tidak ditampilkan." : "Notifikasi tidak diizinkan.")) : null),
        ...late(() => conv)
      });
      chat.__sub = sub;
      ctx.cleanup.push(() => chat.destroy());
      setViewing(uid());
      if (!(await keys(ctx))) { chat.setBlocked(`${LOCK} Masukkan PIN untuk membuka chat terenkripsi. <button class="btn sm" data-act="retry" style="margin-top:8px">Buka dengan PIN</button>`); onAct(r, { retry: () => ctx.go("#/chat") }); return; }
      conv = bindConversation(ctx, chat, { owner: uid(), who: "user", peerUid: p.companionId, peerName: name, companionId: p.companionId });
      await waitPeerKey(ctx, chat, p.companionId, name);
      async function help() {
        const v = await modal(`<h2>Apa yang terjadi?</h2><div class="stack">${HELP.map(([v, l]) => `<button class="opt" data-val="${v}">${l}</button>`).join("")}</div><p class="small muted">Darurat? Telepon ${APP.emergencyNumber}. Dukungan krisis: ${esc(APP.crisisNumber)}.</p>`);
        if (!v) return; await raiseFlag("butuh_bantuan", "merah", v);
        try { await conv.send({ text: HELP.find((x) => x[0] === v)[2] }, { priority: true }); toast("Pendamping diberi tanda prioritas."); } catch { toast("Tanda prioritas terkirim ke pendamping. Pesan belum bisa dikirim."); }
      }
      function info() { modal(`<div class="row" style="gap:14px">${avatar(name)}<div><h2 style="margin:0">${esc(name)}</h2><span class="small muted">${sub}</span></div></div><p class="small">${LOCK} Percakapan kalian dienkripsi end-to-end. Pendamping hanya melihat data kesehatan yang kamu izinkan di menu Privasi.</p><a class="btn gray" href="#/privasi" data-val="x">Atur izin data</a>`); }
    }
  };
}

// =============== Kotak masuk pendamping ===============
export async function pesan(ctx, [sel]) {
  const people = await list(query(collection(db, "users"), where("companionId", "==", uid()))).catch(() => []);
  const metas = chatState();
  const items = await Promise.all(people.map(async (u) => { const m = metas[u.id]; return { u, m, pv: m ? await CD.conversationPreview(u.id, m).catch(() => "") : "" }; }));
  items.sort((a, b) => (b.m?.lastAt || 0) - (a.m?.lastAt || 0));
  const cur = items.find((x) => x.u.id === sel);
  const itemHtml = (x) => { const n = x.m?.staffUnread || 0, prio = x.m && (x.m.priorityAt || 0) > (x.m.staffReadAt || 0); const nm = x.u.displayName || x.u.alias || "Dampingan";
    return `<a class="wa-item ${n ? "unread" : ""}" href="#/staf/pesan/${esc(x.u.id)}" ${x.u.id === sel ? 'aria-current="page"' : ""} data-name="${esc(nm.toLowerCase())}">${avatar(nm)}<span class="m"><span class="l1"><b>${esc(nm)}</b><span>${x.m?.lastAt ? chatTime(x.m.lastAt) : ""}</span></span>
      <span class="l2"><span>${x.m?.lastFrom === "pendamping" ? "Kamu: " : ""}${esc(x.pv || (x.m ? "" : "Belum ada pesan"))}</span>${prio ? `<b class="cnt prio">!</b>` : n ? `<b class="cnt">${n}</b>` : ""}</span></span></a>`; };
  return {
    wide: true,
    html: staffFrame(ctx, "pesan", `<div class="wa-shell two ${cur ? "" : "nochat"}" style="flex:1;min-width:0">
      <nav class="wa-list" aria-label="Percakapan"><div style="padding:16px 14px 8px;display:flex;flex-direction:column;gap:10px;position:sticky;top:0;background:#fff;z-index:2"><h1 style="margin:0;font-size:20px">Pesan</h1>
        <input class="in" id="q" type="search" placeholder="Cari dampingan" style="min-height:42px;border-radius:21px" autocomplete="off"></div>
        <div class="wa-items">${items.map(itemHtml).join("") || `<p class="small muted" style="padding:16px">Belum ada dampingan. Bagikan kode pendamping dari menu Kode pendamping.</p>`}</div></nav>
      <div class="wa-holder" style="display:contents"></div>
      <div class="wa-empty"><span style="color:var(--p)">${LOCK}</span><b>Pilih percakapan</b><span class="small">Pesan dengan dampingan dienkripsi end-to-end.</span></div></div>`, cur ? "chatting" : ""),
    async mount(r) {
      onAct(r, staffLogout);
      r.querySelector("#q").oninput = (e) => { const q = e.target.value.toLowerCase(); r.querySelectorAll(".wa-item").forEach((a) => (a.hidden = q && !a.dataset.name.includes(q))); };
      // daftar percakapan diperbarui langsung (pratinjau, waktu, jumlah belum dibaca)
      const sig = () => JSON.stringify(Object.entries(chatState()).map(([k, v]) => [k, v.lastAt, v.staffUnread, v.priorityAt, v.staffReadAt]));
      let last = sig();
      const relist = async () => {
        const metas2 = chatState();
        for (const x of items) { const m = metas2[x.u.id]; if (m && m.lastAt !== x.m?.lastAt) x.pv = await CD.conversationPreview(x.u.id, m).catch(() => x.pv); x.m = m || x.m; }
        items.sort((a, b) => (b.m?.lastAt || 0) - (a.m?.lastAt || 0));
        const box = r.querySelector(".wa-items"); const q = r.querySelector("#q").value.toLowerCase();
        if (box) { box.innerHTML = items.map(itemHtml).join(""); if (q) box.querySelectorAll(".wa-item").forEach((a) => (a.hidden = !a.dataset.name.includes(q))); }
      };
      ctx.cleanup.push(onChange(() => { const now = sig(); if (now !== last) { last = now; relist(); } }));
      relist();
      if (!cur) return;
      const nm = cur.u.displayName || cur.u.alias || "Dampingan";
      const sub = `Dampingan${cur.u.city ? " · " + esc(cur.u.city) : ""}`;
      let conv;
      const chat = mountChat({
        root: r.querySelector(".wa-holder"), meId: uid(), myName: ctx.profile.displayName || "Pendamping", head: { title: nm, sub, back: "#/staf/pesan", onHead: () => ctx.go(`#/dampingan/${cur.u.id}`) }, notes: [NOTE_1],
        menu: [{ label: "Lihat data dampingan", act: "data" }],
        onMenu: (a) => a === "data" && ctx.go(`#/dampingan/${cur.u.id}`),
        ...late(() => conv)
      });
      chat.__sub = sub; ctx.cleanup.push(() => chat.destroy());
      setViewing(cur.u.id);
      if (!(await keys(ctx))) { chat.setBlocked(`${LOCK} Masukkan PIN untuk membuka pesan terenkripsi.`); return; }
      conv = bindConversation(ctx, chat, { owner: cur.u.id, who: "staff", peerUid: cur.u.id, peerName: nm });
      await waitPeerKey(ctx, chat, cur.u.id, nm);
    }
  };
}

// =============== Komunitas: daftar grup + grup ===============
export const komunitas = (ctx) => room(ctx, null);
export const ruang = (ctx, [rid]) => room(ctx, rid);

async function room(ctx, rid) {
  const rooms = await listRooms(); const rm = rid ? rooms.find((x) => x.id === rid) : null;
  if (rid && !rm) { ctx.go("#/komunitas"); return null; }
  const p = ctx.profile; const myName = ctx.isStaff ? (p.displayName || "Pendamping") : (p.communityName || "Anggota");
  const sums = await Promise.all(rooms.map((x) => CD.roomSummary(x.id).catch(() => ({}))));
  const list = rooms.map((x, i) => ({ ...x, s: sums[i] })).sort((a, b) => (b.s.at || 0) - (a.s.at || 0) || (a.order || 0) - (b.order || 0));
  const item = (x) => `<a class="wa-item ${x.s.unread ? "unread" : ""}" href="#/ruang/${esc(x.id)}" ${x.id === rid ? 'aria-current="page"' : ""}>${avatar(x.name)}<span class="m"><span class="l1"><b>${esc(x.name)}</b><span>${x.s.at ? chatTime(x.s.at) : ""}</span></span>
    <span class="l2"><span>${x.s.member ? (x.s.text ? `${esc(x.s.name)}: ${esc(x.s.text)}` : esc(x.desc || "")) : `<em>Gabung</em> · ${esc(x.desc || "")}`}</span>${x.s.unread ? `<b class="cnt">${x.s.unread > 99 ? "99+" : x.s.unread}</b>` : ""}</span></span></a>`;
  const listHtml = `<nav class="wa-list" aria-label="Grup komunitas">
    <div style="display:flex;align-items:center;gap:6px;padding:calc(10px + var(--sat)) 8px 8px;background:#5E1B27;color:#fff;position:sticky;top:0;z-index:2">
      <a class="icon-btn" href="${ctx.isStaff ? "#/staf" : "#/dukungan"}" aria-label="Kembali" style="background:transparent;border:none;color:#fff">${icon.back}</a><b style="flex:1;font-size:18px">Komunitas</b></div>
    <div style="padding:12px 14px;display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--line3)">${avatar(myName, "sm")}<span class="flex1 small"><span class="tiny muted">Kamu tampil sebagai</span><br><b>${esc(myName)}</b></span>${ctx.isStaff ? `<span class="badge">Moderator</span>` : `<button class="btn sm gray" data-act="rand">Ganti nama</button>`}</div>
    <div class="wa-items">${list.map(item).join("")}</div>
    <p class="tiny muted" style="padding:14px;line-height:1.5">${LOCK} Grup dienkripsi end-to-end. Tanpa nama asli, foto wajah, nomor HP, atau lokasi. Dilarang menjual obat. Setiap grup diawasi pendamping.</p></nav>`;
  return {
    html: ctx.isStaff ? staffFrame(ctx, "komunitas", `<div class="wa-shell two ${rm ? "" : "nochat"}" style="flex:1;min-width:0">${listHtml}<div class="wa-holder" style="display:contents"></div><div class="wa-empty"><span style="color:var(--p)">${LOCK}</span><b>Pilih grup</b><span class="small">Sebagai moderator, kamu bisa menghapus pesan yang melanggar aturan.</span></div></div>`, rm ? "chatting" : "")
      : `<div class="wa-shell two ${rm ? "" : "nochat"}">${railHtml("dukungan")}${listHtml}<div class="wa-holder" style="display:contents"></div><div class="wa-empty"><span style="color:var(--p)">${LOCK}</span><b>Pilih grup untuk mulai mengobrol</b><span class="small">Ruang aman, anonim, dan dimoderasi.</span></div></div>`,
    wide: ctx.isStaff,
    async mount(r) {
      onAct(r, { ...staffLogout, rand: async () => { await saveProfile({ communityName: randomCommunityName() }); await ctx.refresh(); toast("Nama samaran diganti."); ctx.go(location.hash); } });
      if (!rm) return;
      await openRoom(ctx, r, rm, myName);
    }
  };
}

async function openRoom(ctx, r, rm, myName) {
  const rid = rm.id; const me = uid();
  let members = [], dec = [], first = true, mem = null; const urls = {};
  const names = () => Object.fromEntries(members.map((m) => [m.id, m.name]));
  const subDefault = () => `${members.length} anggota · ketuk untuk info grup`;
  const P = usePrefs(ctx, () => dec.length && chat.setMessages(view()));
  const view = () => dec.filter((m) => !P.hidden[m.id]).map((m) => {
    const mine = m.raw.sender === me;
    return { ...m, mine, senderId: m.raw.sender, senderName: mine ? "Kamu" : (m.raw.name || "Anggota"), staff: !!m.raw.staff, status: mine ? CD.roomStatus(m, members) : null,
      mediaUrl: urls[m.id] || null, blur: m.img && !mine && !urls[m.id] && !m.__seen, starred: !!P.star[m.id] };
  });
  const loadImg = async (m) => { if (urls[m.id] || !m.raw.media) return urls[m.id]; try { urls[m.id] = await CD.roomMedia(rid, m); const d = dec.find((x) => x.id === m.id); if (d) d.__seen = true; chat.setMessages(view()); return urls[m.id]; } catch { return null; } };
  let pins = [];
  let lastRead = 0; const seen = () => { if (!document.hidden && mem && Date.now() - lastRead > 2000) { lastRead = Date.now(); CD.setRoomRead(rid); } };
  const chat = mountChat({
    root: r.querySelector(".wa-holder"), group: true, canModerate: ctx.isStaff, canPin: ctx.isStaff, meId: me, myName,
    head: { title: rm.name, sub: "memuat…", back: "#/komunitas", onHead: groupInfo }, notes: [NOTE_G],
    menu: [{ label: "Info grup", act: "info" }, { label: "Aturan grup", act: "rules" }, { label: "Keluar dari grup", act: "leave", danger: true }],
    onMenu: (a) => (a === "info" ? groupInfo() : a === "rules" ? rules() : leave()),
    onSend: (msg) => CD.sendRoom(rid, { ...msg, text: ctx.isStaff ? msg.text : maskText(msg.text) }, { name: myName, staff: ctx.isStaff }),
    onTyping: (on) => mem && CD.setRoomTyping(rid, on),
    onReact: (m, e) => CD.reactRoom(rid, m, e),
    onDeleteForAll: async (msgs, asMod) => { for (const m of msgs) await CD.deleteRoomMsg(rid, m, !!asMod && !m.mine); },
    onDeleteForMe: (ids) => CD.hideForMe(ids),
    onEdit: (m, text) => CD.editRoomMsg(rid, m, ctx.isStaff ? text : maskText(text)),
    onStar: (msgs, on) => CD.setStar(msgs.map((m) => m.id), on, "r:" + rid),
    onPin: (m, on) => { const cur = pins.filter((x) => x !== m.id); return CD.setRoomPins(rid, on ? [m.id, ...cur] : cur); },
    onForward: (msgs) => forwardPicker(ctx, msgs, () => CD.roomKeyOf(rid)),
    onReport: async (m) => { const v = await modal(`<h2>Laporkan pesan</h2><p class="small muted">Moderator akan meninjau. Pengirim tidak tahu siapa yang melapor.</p><div class="stack">${[["identitas", "Membuka identitas orang"], ["jualan", "Menjual obat atau iklan"], ["kasar", "Kasar atau menghina"], ["bahaya", "Info kesehatan berbahaya"], ["lain", "Lainnya"]].map(([v, l]) => `<button class="opt" data-val="${v}">${l}</button>`).join("")}</div>`); if (v) { await CD.reportRoomMsg(rid, m, v); toast("Terima kasih. Moderator akan meninjau."); } },
    onInfo: (m) => { const rd = members.filter((x) => x.id !== me && (x.readAt || 0) >= m.at), nr = members.filter((x) => x.id !== me && (x.readAt || 0) < m.at && (x.joinedAt || 0) <= m.at);
      modal(`<h2>Info pesan</h2><b class="small" style="color:#2E9BDA">Dibaca oleh (${rd.length})</b><div class="stack">${rd.map((x) => `<div class="row small">${avatar(x.name, "sm")}${esc(x.name)}</div>`).join("") || `<span class="small muted">Belum ada</span>`}</div><b class="small muted">Belum dibaca (${nr.length})</b><div class="stack">${nr.slice(0, 30).map((x) => `<div class="row small">${avatar(x.name, "sm")}${esc(x.name)}</div>`).join("") || `<span class="small muted">-</span>`}</div>`); },
    loadMedia: loadImg, onSeen: seen, nameOf: (u) => names()[u]
  });
  chat.__sub = "";
  ctx.cleanup.push(() => chat.destroy());

  if (!(await keys(ctx))) { chat.setBlocked(`${LOCK} Masukkan PIN untuk membuka grup terenkripsi.`); return; }
  ctx.cleanup.push(CD.watchMembers(rid, (ms) => { members = ms; chat.setMessages(view()); typing(); }));
  const typing = () => { const t = members.filter((x) => x.id !== me && Date.now() - (x.typingAt || 0) < TYPING_MS); chat.setSub(t.length ? (t.length === 1 ? `${esc(t[0].name)} sedang mengetik…` : `${t.length} orang sedang mengetik…`) : subDefault(), !!t.length); };
  const iv = setInterval(typing, 1500); ctx.cleanup.push(() => clearInterval(iv));

  mem = await CD.myMembership(rid);
  if (!mem) {
    chat.setBlocked(`<b>${esc(rm.name)}</b><br><span class="small">${esc(rm.desc || "")}</span><br><span class="tiny muted">Kamu akan tampil sebagai <b>${esc(myName)}</b>. Patuhi aturan grup: tanpa identitas, saling hormati, dilarang berjualan.</span><br><button class="btn sm" data-act="join" style="margin-top:10px">Gabung grup</button>`);
    onAct(r, { join: async () => { await CD.joinRoom(rid, myName, ctx.isStaff); ctx.go(location.hash); } });
    ctx.cleanup.push(CD.watchRoom(rid, (d) => chat.setMessages(d.map((x) => ({ id: x.id, at: x.data().at, type: "text", locked: true, mine: false, senderId: x.data().sender, senderName: x.data().name, raw: x.data() })))));
    return;
  }
  if (mem.name !== myName) CD.joinRoom(rid, myName, ctx.isStaff).catch(() => {});
  let rk = await roomKey(rid).catch(() => null) || await joinRoomKey(rid).catch(() => null);
  const start = () => {
    ctx.cleanup.push(CD.watchRoomPins(rid, (ids) => { pins = ids; chat.setPins(ids); }));
    ctx.cleanup.push(CD.watchRoom(rid, async (d) => {
      dec = await CD.decryptRoom(rid, d);
      chat.setMessages(view(), first ? { unreadAfter: mem.readAt || 0 } : {}); first = false;
      seen();
    }));
    // anggota yang memegang kunci membagikannya ke anggota baru secara otomatis
    serveRoomRequests(rid).catch(() => {});
    ctx.cleanup.push(CD.watchRoomRequests(rid, (n) => n && serveRoomRequests(rid).catch(() => {})));
  };
  if (rk) start();
  else {
    chat.setBlocked(`Menunggu kunci grup… Kunci dibagikan otomatis oleh anggota atau moderator yang sedang online. Biasanya tidak lama.`);
    const un = CD.watchMyRoomKey(rid, async (has) => { if (!has) return; forgetRoomKey(rid); rk = await roomKey(rid).catch(() => null); if (rk) { un(); chat.setBlocked(null); start(); } });
    ctx.cleanup.push(un);
  }
  const vis = () => seen(); document.addEventListener("visibilitychange", vis); ctx.cleanup.push(() => document.removeEventListener("visibilitychange", vis));

  function groupInfo() {
    const staff = members.filter((x) => x.staff), rest = members.filter((x) => !x.staff);
    modal(`<div class="row" style="gap:14px">${avatar(rm.name)}<div><h2 style="margin:0">${esc(rm.name)}</h2><span class="small muted">Grup · ${members.length} anggota</span></div></div>
      ${rm.desc ? `<p class="small">${esc(rm.desc)}</p>` : ""}<p class="tiny muted">${LOCK} Dienkripsi end-to-end untuk anggota dan moderator.</p>
      <b class="small">Moderator</b><div class="stack">${staff.map((x) => `<div class="row small">${avatar(x.name, "sm")}<span class="flex1">${esc(x.name)}</span><span class="badge">Pendamping</span></div>`).join("") || `<span class="small muted">-</span>`}</div>
      <b class="small">Anggota</b><div class="stack" style="max-height:240px;overflow:auto">${rest.map((x) => `<div class="row small">${avatar(x.name, "sm")}${esc(x.name)}${x.id === me ? " (kamu)" : ""}</div>`).join("")}</div>
      <button class="btn gray" data-val="x">Tutup</button>`);
  }
  function rules() { modal(`<h2>Aturan grup</h2><ul class="small" style="padding-left:18px;line-height:1.7;margin:0"><li>Pakai nama samaran. Jangan bagikan nama asli, foto wajah, nomor HP, alamat, atau lokasi.</li><li>Saling hormati. Tanpa hinaan, ancaman, atau diskriminasi.</li><li>Dilarang menjual atau menukar obat, termasuk ARV.</li><li>Info kesehatan: tanyakan ke pendamping atau tenaga kesehatan sebelum mengubah pengobatan.</li><li>Pesan yang melanggar akan dihapus moderator.</li></ul><button class="btn" data-val="x">Mengerti</button>`); }
  async function leave() { if (!(await confirmBox("Keluar dari grup?", "Kamu bisa bergabung lagi kapan saja.", "Keluar"))) return; await CD.leaveRoom(rid); ctx.go("#/komunitas"); }
}

// Samarkan data pribadi di grup (nomor HP, email, tautan, akun media sosial).
function maskText(t) {
  return String(t || "").replace(/(\+?62|0)8[0-9\s-]{7,13}/g, "[nomor disamarkan]").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email disamarkan]").replace(/https?:\/\/\S+|www\.\S+/gi, "[tautan disamarkan]").replace(/(^|\s)@[\w.]{3,}/g, "$1[akun disamarkan]");
}
