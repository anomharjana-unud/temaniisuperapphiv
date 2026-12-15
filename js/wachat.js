// Komponen chat ala WhatsApp, dipakai chat pendamping dan grup komunitas.
// Pesan yang diberikan ke komponen ini SUDAH didekripsi; komponen tidak tahu soal kunci.
import { esc, toast, icon } from "./ui.js";

// ---------- ikon ----------
const T1 = `<svg viewBox="0 0 16 11" aria-hidden="true"><path d="M1.5 6l3 3L11 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const T2 = `<svg viewBox="0 0 16 11" aria-hidden="true"><path d="M.8 6l3 3L10.3 2M6.3 8.6l.6.4L13.6 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CLOCK = `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.3 1.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
export const LOCK = `<svg class="e2ee-ic" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const I = {
  emoji: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/></svg>`,
  kbd: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" stroke-width="2"/></svg>`,
  cam: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>`,
  send: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4l17.4-7.5a1 1 0 0 0 0-1.8L3.4 3.6a.9.9 0 0 0-1.3 1L4 11l9 1-9 1-1.9 6.4a.9.9 0 0 0 1.3 1z"/></svg>`,
  down: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>`,
  more: `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>`,
  reply: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/></svg>`
};

// ---------- emoji ----------
const EMO = [
  ["🕘", "Terakhir", []],
  ["😀", "Wajah", "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠"],
  ["👍", "Gestur", "👍 👎 👌 🤌 ✌️ 🤞 🫶 🤟 🤙 👋 🙌 👏 🙏 🤝 💪 ✍️ 👊 ✊ 🤛 🤜 👐 🤲 ☝️ 👆 👇 👈 👉 ✋ 🖐️ 🫡 🫂 💁 🙋 🙆 🙅 🤷 🙇 🧘"],
  ["❤️", "Hati", "❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 💔 ❤️‍🩹 💕 💞 💓 💗 💖 💘 💝 💟 ❣️ ✨ 🌟 ⭐ 💫 🔥 🌈 ☀️ 🌤️ 🌙 🎉 🎊 🎈 🎁 🏆 🥇 🎯"],
  ["💊", "Sehat", "💊 💉 🩺 🩹 🩸 🧪 🧬 🏥 🚑 🌡️ 😷 🧴 🧼 🪥 💧 🥤 🍵 ☕ 🍎 🥦 🥗 🍚 🍲 🥛 🛌 😴 🚶 🏃 🚴 🧘 🏋️ 📅 ⏰ ⏳ 📋 📝 📞 🗓️"],
  ["🌸", "Alam", "🌸 🌺 🌻 🌼 🌷 🌹 🥀 🌱 🌿 🍀 🍃 🌳 🌴 🌵 🌾 🍁 🍂 🌊 ⛰️ 🏝️ 🐱 🐶 🐰 🐻 🐼 🐨 🦊 🐥 🐦 🦋 🐢 🐟 🐬"],
  ["🍜", "Makan", "🍜 🍛 🍚 🍙 🍗 🍖 🥩 🍳 🥚 🍞 🥐 🍔 🍟 🍕 🌭 🥪 🍝 🍤 🍣 🍡 🍢 🍧 🍨 🍰 🎂 🍩 🍪 🍫 🍬 🍭 🍉 🍌 🍊 🍇 🍓 🥭 🍍 🥥 🧃"],
  ["⚽", "Kegiatan", "⚽ 🏀 🏸 🏓 🎮 🎲 🎨 🎵 🎶 🎤 🎧 📚 📖 ✏️ 💼 💻 📱 🏠 🏡 🕌 ⛪ 🛕 🏢 🚌 🚗 🛵 🚲 ✈️ 🚢 🕯️ 💡 🔑 🎒 👕 👗 🧢"],
  ["✅", "Simbol", "✅ ☑️ ✔️ ❌ ❎ ⚠️ ❗ ❓ ‼️ 💯 🔴 🟠 🟡 🟢 🔵 🟣 ⚪ ⚫ 🔺 🔻 ➕ ➖ ➗ ✖️ 🆗 🆕 🆘 🔒 🔓 📍 🔔 🔕 ⏸️ ▶️ ⏹️ 🔁"]
];
const RECENT = "t_emoji_recent";
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT) || "[]"); } catch { return []; } };
const pushRecent = (e) => { const r = [e, ...recent().filter((x) => x !== e)].slice(0, 24); try { localStorage.setItem(RECENT, JSON.stringify(r)); } catch {} };
const emojiList = (i) => i === 0 ? (recent().length ? recent() : ["👍", "❤️", "🙏", "😊", "😂", "😢", "💪", "🙂"]) : EMO[i][2].split(" ").filter(Boolean);
export const QUICK_REACT = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

// ---------- bantu ----------
const PALETTE = ["#B23A48", "#C2410C", "#86295F", "#1E7563", "#A15C07", "#45517A", "#9D174D", "#0E7490", "#7C3AED", "#15803D"];
export const colorFor = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
export const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
export const avatar = (name, cls = "") => `<span class="av ${cls}" style="--avc:${colorFor(name)}">${esc(initials(name))}</span>`;
const hhmm = (t) => new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }).replace(":", ".");
function dayLabel(t) {
  const d = new Date(t), now = new Date(); const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((b - a) / 864e5);
  if (diff === 0) return "Hari ini"; if (diff === 1) return "Kemarin";
  if (diff < 7) return d.toLocaleDateString("id-ID", { weekday: "long" });
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}
export function chatTime(t) {
  const l = dayLabel(t); return l === "Hari ini" ? hhmm(t) : l === "Kemarin" ? "Kemarin" : new Date(t).toLocaleDateString("id-ID", { day: "2-digit", month: "2-digit", year: "2-digit" });
}
// Format sederhana ala WhatsApp: *tebal*, _miring_, ~coret~
const fmt = (t) => esc(t).replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?]|$)/g, "$1<b>$2</b>").replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?]|$)/g, "$1<i>$2</i>").replace(/(^|[\s(])~([^~\n]+)~(?=[\s).,!?]|$)/g, "$1<s>$2</s>");
const snippet = (m) => m.type === "deleted" ? "Pesan dihapus" : m.img ? "📷 Foto" + (m.text ? " · " + m.text : "") : String(m.text || "").slice(0, 120);

/** Kompres foto: maks 1280 px, JPEG, metadata (termasuk lokasi) terbuang karena digambar ulang. */
export async function processImage(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  const src = bmp || await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); });
  const W = src.width, H = src.height;
  const draw = (max, q) => new Promise((res) => {
    const s = Math.min(1, max / Math.max(W, H)); const c = document.createElement("canvas"); c.width = Math.round(W * s); c.height = Math.round(H * s);
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); c.toBlob((b) => res({ b, w: c.width, h: c.height, c }), "image/jpeg", q);
  });
  let r = await draw(1280, 0.72);
  for (const [m, q] of [[1280, 0.6], [1024, 0.6], [900, 0.55], [720, 0.5]]) { if (r.b.size <= 560000) break; r = await draw(m, q); }
  const t = await draw(28, 0.5); const thumb = t.c.toDataURL("image/jpeg", 0.5);
  return { bytes: new Uint8Array(await r.b.arrayBuffer()), w: r.w, h: r.h, thumb, url: URL.createObjectURL(r.b) };
}

/**
 * Pasang tampilan chat.
 * opt: { root, head:{title, sub, avatarName, back, onHead}, menu:[{label, act, danger}], onMenu(act), notes:[html],
 *        group, onSend({text, reply, image}), onTyping(), onReact(m, e), onDelete(m), onReport(m), onInfo(m),
 *        onSeen(), loadImage(m) → url, canModerate, blurOthersImages }
 */
export function mountChat(opt) {
  const r = opt.root;
  r.querySelector(".wa")?.remove();
  const wa = document.createElement("section"); wa.className = "wa"; wa.setAttribute("aria-label", "Percakapan");
  wa.innerHTML = `<header class="wa-h">${opt.head.back ? `<a class="icon-btn back" href="${opt.head.back}" aria-label="Kembali">${icon.back}</a>` : `<span style="width:6px"></span>`}
      <button class="who" type="button" data-w="head">${avatar(opt.head.avatarName || opt.head.title)}<span style="min-width:0"><b>${esc(opt.head.title)}</b><small data-sub>${opt.head.sub || ""}</small></span></button>
      ${(opt.headActions || "")}${opt.menu?.length ? `<button class="icon-btn" type="button" data-w="menu" aria-label="Menu">${I.more}</button>` : ""}</header>
    <div class="wa-body" data-body role="log" aria-live="polite"></div>
    <button class="wa-down" type="button" data-w="down" hidden aria-label="Ke pesan terbaru">${I.down}<b hidden></b></button>
    <div class="wa-foot"><div data-reply hidden></div><div data-emoji hidden></div><div data-blocked hidden class="wa-blocked"></div>
      <form class="wa-comp" data-comp autocomplete="off"><div class="wa-box"><button class="icon-btn" type="button" data-w="emo" aria-label="Emoji">${I.emoji}</button>
        <label class="sr" for="wa-t">Tulis pesan</label><textarea id="wa-t" rows="1" maxlength="2000" placeholder="Ketik pesan" enterkeyhint="send"></textarea>
        <button class="icon-btn" type="button" data-w="cam" aria-label="Kirim foto">${I.cam}</button></div>
        <button class="wa-send" type="submit" aria-label="Kirim" disabled>${I.send}</button></form>
      <input type="file" accept="image/*" data-file hidden></div>`;
  r.appendChild(wa);
  const body = wa.querySelector("[data-body]"), ta = wa.querySelector("textarea"), sendBtn = wa.querySelector(".wa-send");
  const down = wa.querySelector("[data-w=down]"), downN = down.querySelector("b");
  const state = { msgs: [], byId: new Map(), nodes: new Map(), reply: null, firstRender: true, unreadFrom: null, newBelow: 0, blocked: false };
  const isDesktop = () => matchMedia("(hover:hover) and (pointer:fine)").matches;

  // ---------- render ----------
  const tick = (m) => !m.mine || m.type === "deleted" ? "" : m.status === "pending" ? `<span class="tk">${CLOCK}</span>` : m.status === "read" ? `<span class="tk-read">${T2}</span>` : m.status === "delivered" ? T2 : T1;
  function bubble(m) {
    if (m.type === "deleted") return `<div class="bub"><span class="del">🚫 ${m.delBy === "mod" ? "Pesan ini dihapus moderator" : m.mine ? "Kamu menghapus pesan ini" : "Pesan ini telah dihapus"}</span><span class="mt">${hhmm(m.at)}</span></div>`;
    if (m.locked) return `<div class="bub"><span class="del">${LOCK} Pesan terenkripsi tidak bisa dibuka di perangkat ini</span><span class="mt">${hhmm(m.at)}</span></div>`;
    const nm = opt.group && !m.mine && m.first ? `<span class="nm" style="--nc:${colorFor(m.senderName)}">${esc(m.senderName)}${m.staff ? `<span class="tagstaf">Pendamping</span>` : ""}</span>` : "";
    const rMine = m.reply && (m.reply.sid ? m.reply.sid === opt.meId : m.reply.mine);
    const q = m.reply ? `<span class="q" data-q="${esc(m.reply.id)}" style="--qc:${colorFor(m.reply.name)}"><b>${esc(rMine ? "Kamu" : m.reply.name)}</b>${esc(m.reply.text)}</span>` : "";
    const ratio = m.img ? Math.min(1.6, Math.max(0.6, m.img.h / m.img.w)) : 0;
    const img = m.img ? `<span class="img ${m.blur ? "blur" : ""}" data-img="${esc(m.id)}" style="width:min(280px,62vw);aspect-ratio:${(1 / ratio).toFixed(3)}"><img alt="Foto" src="${m.imgUrl || m.img.th || m.img.thumb || ""}">${!m.imgUrl && !m.blur ? `<span class="spin"><i></i></span>` : ""}${m.blur ? `<span class="reveal">Ketuk untuk melihat foto</span>` : ""}</span>` : "";
    const pl = m.priority ? `<span class="pl">⚠ Butuh bantuan sekarang</span>` : "";
    return `<div class="bub ${m.priority ? "prio" : ""}">${nm}${pl}${q}${img}${m.text ? `<span class="tx">${fmt(m.text)}</span>` : ""}<span class="mt">${m.legacy ? "" : ""}${hhmm(m.at)}${tick(m)}</span></div>`;
  }
  function reax(m) {
    const e = Object.values(m.reactions || {}); if (!e.length) return "";
    const uniq = [...new Set(e)].slice(0, 3).join("");
    return `<button class="reax" type="button" data-rx="${esc(m.id)}">${uniq}${e.length > 1 ? `<span>${e.length}</span>` : ""}</button>`;
  }
  const rowHtml = (m) => `${m.day ? `<div class="wa-day">${dayLabel(m.at)}</div>` : ""}${m.unreadMark ? `<div class="wa-unread">${m.unreadMark}</div>` : ""}<div class="wa-row ${m.mine ? "me" : "them"} ${m.first ? "first" : ""}" data-id="${esc(m.id)}">${bubble(m)}${reax(m)}</div>`;

  const nearBottom = () => body.scrollHeight - body.scrollTop - body.clientHeight < 120;
  function render(animateNew) {
    const atBottom = nearBottom() || state.firstRender;
    let prev = null, prevDay = "";
    const notes = (opt.notes || []).map((n) => `<div class="wa-note">${n}</div>`).join("");
    if (!body.querySelector("[data-notes]")) body.insertAdjacentHTML("afterbegin", `<div data-notes style="display:contents">${notes}</div>`);
    const seen = new Set();
    for (const m of state.msgs) {
      const d = new Date(m.at).toDateString(); m.day = d !== prevDay; prevDay = d;
      m.first = !prev || prev.senderId !== m.senderId || m.day || m.at - prev.at > 6 * 60e3 || m.priority;
      m.unreadMark = state.unreadFrom && m.id === state.unreadFrom.id ? state.unreadFrom.label : "";
      prev = m;
    }
    let anchor = body.querySelector("[data-notes]");
    for (const m of state.msgs) {
      seen.add(m.id);
      const html = rowHtml(m); let node = state.nodes.get(m.id);
      if (!node || node.__h !== html) {
        const wrap = document.createElement("div"); wrap.style.display = "contents"; wrap.innerHTML = html; wrap.__h = html; wrap.dataset.k = m.id;
        if (node) node.replaceWith(wrap); else { anchor.after(wrap); if (animateNew && !state.firstRender) wrap.querySelector(".wa-row")?.classList.add("new"); }
        state.nodes.set(m.id, wrap); node = wrap;
      }
      if (anchor.nextSibling !== node && anchor !== node) anchor.after(node);
      anchor = node;
    }
    for (const [id, n] of state.nodes) if (!seen.has(id)) { n.remove(); state.nodes.delete(id); }
    if (atBottom) { body.scrollTop = body.scrollHeight; state.newBelow = 0; }
    else if (animateNew) state.newBelow++;
    updateDown();
    state.firstRender = false;
  }
  function updateDown() { const show = !nearBottom(); down.hidden = !show; downN.hidden = !state.newBelow; downN.textContent = state.newBelow; }
  body.addEventListener("scroll", () => { if (nearBottom()) state.newBelow = 0; updateDown(); if (nearBottom()) opt.onSeen?.(); }, { passive: true });
  down.onclick = () => { body.scrollTo({ top: body.scrollHeight, behavior: "smooth" }); state.newBelow = 0; };

  // ---------- composer ----------
  const autosize = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 126) + "px"; sendBtn.disabled = !ta.value.trim() || state.blocked; };
  let lastTyping = 0;
  ta.addEventListener("input", () => { autosize(); if (ta.value.trim() && Date.now() - lastTyping > 3000) { lastTyping = Date.now(); opt.onTyping?.(true); } });
  ta.addEventListener("blur", () => { if (lastTyping) { lastTyping = 0; opt.onTyping?.(false); } });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && isDesktop()) { e.preventDefault(); wa.querySelector("[data-comp]").requestSubmit(); } });
  wa.querySelector("[data-comp]").addEventListener("submit", async (e) => {
    e.preventDefault(); const text = ta.value.trim(); if (!text || state.blocked) return;
    const reply = state.reply; ta.value = ""; autosize(); setReply(null); lastTyping = 0; opt.onTyping?.(false);
    try { await opt.onSend({ text, reply }); } catch (err) { console.warn(err); ta.value = text; autosize(); toast("Pesan gagal dikirim. Coba lagi."); }
  });

  // emoji
  const emoBox = wa.querySelector("[data-emoji]"); let emoTab = recent().length ? 0 : 1;
  const drawEmoji = () => { emoBox.className = "wa-emoji"; emoBox.innerHTML = `<div class="tabs" role="tablist">${EMO.map(([ic, l], i) => `<button type="button" role="tab" aria-selected="${i === emoTab}" aria-label="${l}" data-et="${i}">${ic}</button>`).join("")}</div><div class="grid">${emojiList(emoTab).map((x) => `<button type="button" data-e="${x}">${x}</button>`).join("")}</div>`; };
  const toggleEmoji = (show = emoBox.hidden) => { emoBox.hidden = !show; wa.querySelector("[data-w=emo]").innerHTML = show ? I.kbd : I.emoji; if (show) { drawEmoji(); if (!isDesktop()) ta.blur(); } else ta.focus(); };
  emoBox.addEventListener("click", (e) => {
    const t = e.target.closest("[data-et]"); if (t) { emoTab = Number(t.dataset.et); drawEmoji(); return; }
    const b = e.target.closest("[data-e]"); if (!b) return;
    const s = ta.selectionStart ?? ta.value.length, en = ta.selectionEnd ?? s;
    ta.value = ta.value.slice(0, s) + b.dataset.e + ta.value.slice(en); const p = s + b.dataset.e.length; ta.setSelectionRange(p, p); pushRecent(b.dataset.e); autosize();
  });
  ta.addEventListener("focus", () => { if (!emoBox.hidden && !isDesktop()) toggleEmoji(false); });

  // reply
  const replyBox = wa.querySelector("[data-reply]");
  function setReply(m) {
    state.reply = m ? { id: m.id, sid: m.senderId, name: m.mine ? (opt.myName || "Saya") : m.senderName, text: snippet(m) } : null;
    replyBox.hidden = !m; replyBox.className = m ? "wa-reply" : "";
    replyBox.innerHTML = m ? `<span class="q" style="--qc:${colorFor(m.senderName)}"><b>${esc(m.mine ? "Kamu" : m.senderName)}</b>${esc(snippet(m))}</span><button class="icon-btn plain" type="button" data-w="noreply" aria-label="Batal membalas" style="margin:0">${icon.x}</button>` : "";
    if (m) ta.focus();
  }

  // photo
  const file = wa.querySelector("[data-file]");
  file.onchange = async () => {
    const f = file.files[0]; file.value = ""; if (!f || state.blocked) return;
    if (!/^image\//.test(f.type)) return toast("Hanya foto yang bisa dikirim.");
    let img; try { img = await processImage(f); } catch { return toast("Foto tidak bisa dibaca."); }
    const v = document.createElement("div"); v.className = "wa-viewer wa-preview";
    v.innerHTML = `<header><button class="icon-btn" type="button" data-v="x" aria-label="Batal">${icon.x}</button><b style="flex:1">Kirim foto</b><span class="tiny" style="color:#F3CBD1">${LOCK} terenkripsi</span></header>
      <div class="ph"><img src="${img.url}" alt="Pratinjau"></div>
      ${opt.group ? `<p class="tiny" style="color:#F3CBD1;text-align:center;padding:0 16px">Jangan kirim foto wajah, dokumen, atau hal yang bisa mengenali seseorang.</p>` : ""}
      <form><input placeholder="Tambah keterangan…" maxlength="500" aria-label="Keterangan"><button class="wa-send" aria-label="Kirim foto">${I.send}</button></form>`;
    document.body.appendChild(v);
    const close = () => { v.remove(); };
    v.querySelector("[data-v=x]").onclick = () => { URL.revokeObjectURL(img.url); close(); };
    v.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); const cap = v.querySelector("input").value.trim(); const reply = state.reply; close(); setReply(null);
      try { await opt.onSend({ text: cap, reply, image: img }); } catch (err) { console.warn(err); toast(err?.message === "too-big" ? "Foto terlalu besar." : "Foto gagal dikirim."); }
    };
    setTimeout(() => v.querySelector("input").focus(), 50);
  };

  // ---------- interaksi pesan ----------
  function openMenu(m, x, y) {
    closeMenu();
    const items = [];
    if (m.type !== "deleted" && !m.locked) items.push(["reply", "Balas"]);
    if (m.text) items.push(["copy", "Salin"]);
    if (opt.group && m.mine && opt.onInfo) items.push(["info", "Info pesan"]);
    if (!m.mine && opt.onReport && m.type !== "deleted") items.push(["report", "Laporkan", true]);
    if (m.type !== "deleted" && (m.mine || opt.canModerate)) items.push(["delete", m.mine ? "Hapus untuk semua" : "Hapus (moderator)", true]);
    const sc = document.createElement("div"); sc.className = "wa-scrim";
    const mn = document.createElement("div"); mn.className = "wa-menu"; mn.setAttribute("role", "menu");
    mn.innerHTML = `${m.type !== "deleted" && !m.locked && opt.onReact ? `<div class="rx">${QUICK_REACT.map((e) => `<button type="button" data-r="${e}" aria-label="Reaksi ${e}">${e}</button>`).join("")}</div>` : ""}${items.map(([a, l, d]) => `<button class="it ${d ? "danger" : ""}" type="button" role="menuitem" data-a="${a}">${l}</button>`).join("")}`;
    document.body.append(sc, mn);
    const W = mn.offsetWidth, H = mn.offsetHeight;
    mn.style.left = Math.max(8, Math.min(x, innerWidth - W - 8)) + "px"; mn.style.top = Math.max(8, Math.min(y, innerHeight - H - 8)) + "px";
    sc.onclick = closeMenu;
    mn.onclick = async (e) => {
      const rb = e.target.closest("[data-r]"); const ab = e.target.closest("[data-a]"); closeMenu();
      if (rb) return opt.onReact?.(m, rb.dataset.r);
      if (!ab) return;
      const a = ab.dataset.a;
      if (a === "reply") setReply(m);
      else if (a === "copy") { navigator.clipboard?.writeText(m.text).then(() => toast("Disalin.")).catch(() => {}); }
      else if (a === "delete") opt.onDelete?.(m);
      else if (a === "report") opt.onReport?.(m);
      else if (a === "info") opt.onInfo?.(m);
    };
    navigator.vibrate?.(12);
  }
  function closeMenu() { document.querySelectorAll(".wa-menu,.wa-scrim").forEach((x) => x.remove()); }
  const msgOf = (el) => state.byId.get(el.closest(".wa-row")?.dataset.id);

  body.addEventListener("contextmenu", (e) => { const m = msgOf(e.target); if (!m) return; e.preventDefault(); openMenu(m, e.clientX, e.clientY); });
  // tekan lama & geser untuk membalas (layar sentuh)
  let lp = null, sx = 0, sy = 0, dx = 0, row = null, swiping = false;
  body.addEventListener("pointerdown", (e) => {
    const m = msgOf(e.target); if (!m || e.pointerType === "mouse") return;
    row = e.target.closest(".wa-row"); sx = e.clientX; sy = e.clientY; dx = 0; swiping = false;
    lp = setTimeout(() => { lp = null; openMenu(m, e.clientX - 100, e.clientY - 60); }, 480);
  });
  body.addEventListener("pointermove", (e) => {
    if (!row) return; const mx = e.clientX - sx, my = e.clientY - sy;
    if (Math.abs(my) > 12 && !swiping) { clearTimeout(lp); lp = null; row = null; return; }
    if (mx > 10 && Math.abs(mx) > Math.abs(my)) { swiping = true; clearTimeout(lp); lp = null; dx = Math.min(80, mx); row.style.transform = `translateX(${dx}px)`; }
  });
  const endSwipe = () => { clearTimeout(lp); lp = null; if (row) { row.style.transition = "transform .2s"; row.style.transform = ""; const r0 = row; setTimeout(() => (r0.style.transition = ""), 220); if (dx > 56) { const m = state.byId.get(r0.dataset.id); if (m && m.type !== "deleted") { setReply(m); navigator.vibrate?.(10); } } } row = null; dx = 0; };
  body.addEventListener("pointerup", endSwipe); body.addEventListener("pointercancel", endSwipe);

  body.addEventListener("click", async (e) => {
    const q = e.target.closest("[data-q]"); if (q) { const n = state.nodes.get(q.dataset.q)?.querySelector(".wa-row"); if (n) { n.scrollIntoView({ block: "center", behavior: "smooth" }); n.classList.add("flash"); setTimeout(() => n.classList.remove("flash"), 1300); } else toast("Pesan asli tidak dimuat."); return; }
    const rx = e.target.closest("[data-rx]"); if (rx) { const m = state.byId.get(rx.dataset.rx); const lines = Object.entries(m.reactions || {}).map(([u, em]) => `${em} ${esc(opt.nameOf?.(u) || "")}`).join("<br>"); toast("Reaksi: " + lines.replace(/<br>/g, ", ")); return; }
    const im = e.target.closest("[data-img]"); if (im) {
      const m = state.byId.get(im.dataset.img); if (!m) return;
      if (m.blur) { m.blur = false; render(false); opt.loadImage?.(m); return; }
      const url = m.imgUrl || await opt.loadImage?.(m); if (!url) return;
      const v = document.createElement("div"); v.className = "wa-viewer";
      v.innerHTML = `<header><button class="icon-btn" type="button" aria-label="Tutup">${icon.back}</button><span style="flex:1;min-width:0"><b>${esc(m.mine ? "Kamu" : m.senderName)}</b><br><span class="tiny" style="color:#F3CBD1">${dayLabel(m.at)} ${hhmm(m.at)}</span></span></header><div class="ph"><img src="${url}" alt="Foto"></div>${m.text ? `<div class="cap">${esc(m.text)}</div>` : ""}`;
      document.body.appendChild(v); v.querySelector("button").onclick = () => v.remove(); v.onclick = (ev) => { if (ev.target === v || ev.target.classList.contains("ph")) v.remove(); };
      return;
    }
    // desktop: klik ganda untuk menu
  });
  body.addEventListener("dblclick", (e) => { const m = msgOf(e.target); if (m && isDesktop()) openMenu(m, e.clientX, e.clientY); });

  wa.addEventListener("click", (e) => {
    const w = e.target.closest("[data-w]")?.dataset.w; if (!w) return;
    if (w === "emo") toggleEmoji();
    else if (w === "cam") file.click();
    else if (w === "noreply") setReply(null);
    else if (w === "head") opt.head.onHead?.();
    else if (w === "menu") { const b = e.target.closest("[data-w]").getBoundingClientRect(); openHeadMenu(b.right - 220, b.bottom + 4); }
  });
  function openHeadMenu(x, y) {
    closeMenu(); const sc = document.createElement("div"); sc.className = "wa-scrim"; const mn = document.createElement("div"); mn.className = "wa-menu";
    mn.innerHTML = opt.menu.map((it) => `<button class="it ${it.danger ? "danger" : ""}" type="button" data-a="${it.act}">${it.label}</button>`).join("");
    document.body.append(sc, mn); mn.style.left = Math.max(8, Math.min(x, innerWidth - mn.offsetWidth - 8)) + "px"; mn.style.top = y + "px";
    sc.onclick = closeMenu; mn.onclick = (e) => { const a = e.target.closest("[data-a]")?.dataset.a; closeMenu(); if (a) opt.onMenu?.(a); };
  }

  document.body.classList.add("chat-open");
  autosize();
  if (isDesktop()) setTimeout(() => ta.focus(), 60);

  return {
    el: wa,
    setMessages(list, { unreadAfter } = {}) {
      if (state.firstRender && unreadAfter != null) {
        const firstUnread = list.find((m) => !m.mine && m.at > unreadAfter);
        if (firstUnread) { const n = list.filter((m) => !m.mine && m.at > unreadAfter).length; state.unreadFrom = { id: firstUnread.id, label: `${n} pesan belum dibaca` }; }
      }
      const hadNew = list.length > state.msgs.length;
      state.msgs = list; state.byId = new Map(list.map((m) => [m.id, m]));
      const wasFirst = state.firstRender;
      render(hadNew);
      if (wasFirst && state.unreadFrom) { const n = state.nodes.get(state.unreadFrom.id); n?.querySelector(".wa-unread, .wa-row")?.scrollIntoView({ block: "start" }); }
    },
    refresh() { render(false); },
    setSub(html, typing = false) { const s = wa.querySelector("[data-sub]"); s.innerHTML = html; s.classList.toggle("typing", typing); },
    setBlocked(html) { state.blocked = !!html; const b = wa.querySelector("[data-blocked]"); b.hidden = !html; b.innerHTML = html || ""; wa.querySelector("[data-comp]").hidden = !!html; autosize(); },
    setNotes(list) { opt.notes = list; const n = body.querySelector("[data-notes]"); if (n) n.innerHTML = list.map((x) => `<div class="wa-note">${x}</div>`).join(""); },
    destroy() { closeMenu(); document.body.classList.remove("chat-open"); document.querySelectorAll(".wa-viewer").forEach((v) => v.remove()); }
  };
}
