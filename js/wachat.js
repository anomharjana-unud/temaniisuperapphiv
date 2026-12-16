// Komponen chat ala WhatsApp, dipakai chat pendamping dan grup komunitas.
// Fitur: tekan lama untuk memilih (balas, bintang, sematkan, salin, teruskan, hapus untuk saya/semua, info, edit, laporkan),
// geser untuk membalas, reaksi, emoji, foto, dokumen PDF, pesan suara, cari di chat, pesan tersemat & berbintang,
// centang terkirim/diterima/dibaca dan "sedang mengetik…". Pesan yang diterima komponen ini SUDAH didekripsi.
import { viewBox } from "./viewport.js";
import { LOC } from "./lang.js";
import { esc, toast, icon, modal, confirmBox } from "./ui.js";
import { MEDIA_MAX, EDIT_WINDOW, DELETE_ALL_WINDOW } from "./chatdata.js";

// ---------- ikon ----------
const sv = (d, w = 22, fill = false) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${d}</svg>`;
const T1 = `<svg viewBox="0 0 16 11" aria-hidden="true"><path d="M1.5 6l3 3L11 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const T2 = `<svg viewBox="0 0 16 11" aria-hidden="true"><path d="M.8 6l3 3L10.3 2M6.3 8.6l.6.4L13.6 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CLOCK = `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.3 1.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
export const LOCK = `<svg class="e2ee-ic" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const I = {
  emoji: sv('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/>', 24),
  kbd: sv('<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" stroke-width="2"/>', 24),
  cam: sv('<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 24),
  clip: sv('<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.4 3.4 0 0 1 4.8 4.8l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/>', 22),
  send: sv('<path d="M3.4 20.4l17.4-7.5a1 1 0 0 0 0-1.8L3.4 3.6a.9.9 0 0 0-1.3 1L4 11l9 1-9 1-1.9 6.4a.9.9 0 0 0 1.3 1z"/>', 22, true),
  mic: sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>', 22),
  check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 24),
  down: sv('<path d="M6 9l6 6 6-6"/>', 22), up: sv('<path d="M6 15l6-6 6 6"/>', 22),
  more: sv('<circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/>', 22, true),
  search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', 22),
  reply: sv('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/>', 22),
  star: sv('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>', 22),
  unstar: sv('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/><path d="M4 4l16 16"/>', 22),
  starS: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>`,
  pin: sv('<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z"/><path d="M12 14v6"/>', 22),
  unpin: sv('<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z"/><path d="M12 14v6M4 4l16 16"/>', 22),
  copy: sv('<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>', 22),
  fwd: sv('<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0-6 6v1"/>', 22),
  fwdS: sv('<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0-6 6v1"/>', 13),
  trash: sv('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/><path d="M10 11v6M14 11v6"/>', 22),
  chev: sv('<path d="M7 10l5 5 5-5"/>', 18),
  img: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8 8.5"/>', 24),
  docI: sv('<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>', 24),
  play: sv('<path d="M8 5.5v13l10.5-6.5z"/>', 22, true), pause: sv('<rect x="7" y="5.5" width="3.6" height="13" rx="1"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1"/>', 22, true),
  open: sv('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', 20), dl: sv('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>', 20)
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

// ---------- bantu ----------
const PALETTE = ["#B23A48", "#C2410C", "#86295F", "#1E7563", "#A15C07", "#45517A", "#9D174D", "#0E7490", "#7C3AED", "#15803D"];
export const colorFor = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
export const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
export const avatar = (name, cls = "") => `<span class="av ${cls}" style="--avc:${colorFor(name)}">${esc(initials(name))}</span>`;
const hhmm = (t) => new Date(t).toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" }).replace(":", ".");
function dayLabel(t) {
  const d = new Date(t), now = new Date(); const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((b - a) / 864e5);
  if (diff === 0) return "Hari ini"; if (diff === 1) return "Kemarin";
  if (diff < 7) return d.toLocaleDateString(LOC, { weekday: "long" });
  return d.toLocaleDateString(LOC, { day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}
export function chatTime(t) { const l = dayLabel(t); return l === "Hari ini" ? hhmm(t) : l === "Kemarin" ? "Kemarin" : new Date(t).toLocaleDateString(LOC, { day: "2-digit", month: "2-digit", year: "2-digit" }); }
const fullTime = (t) => `${dayLabel(t)}, ${hhmm(t)}`;
const dur = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.round((s || 0) % 60)).padStart(2, "0")}`;
const kb = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
const fmt = (t, q) => {
  let s = esc(t).replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?]|$)/g, "$1<b>$2</b>").replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?]|$)/g, "$1<i>$2</i>").replace(/(^|[\s(])~([^~\n]+)~(?=[\s).,!?]|$)/g, "$1<s>$2</s>");
  if (q) { const re = new RegExp(`(${esc(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"); s = s.replace(/(^|>)([^<]+)(?=<|$)/g, (m, a, b) => a + b.replace(re, "<mark>$1</mark>")); }
  return s;
};
export const snippet = (m) => m.type === "deleted" ? "Pesan dihapus" : m.img ? "Foto" + (m.text ? " · " + m.text : "") : m.audio ? `Pesan suara (${dur(m.audio.dur)})` : m.doc ? `Dokumen: ${m.doc.name}` : String(m.text || "").slice(0, 120);
const waveOf = (id) => { let h = 7; const out = []; for (let i = 0; i < 28; i++) { h = (h * 31 + id.charCodeAt(i % id.length) + i) % 97; out.push(20 + (h % 80)); } return out; };

/**
 * Pasang tampilan chat.
 * opt: root, meId, myName, group, canModerate, canPin, allowAudio, allowDoc, head{title,sub,avatarName,back,onHead}, headActions, menu[{label,act,danger}], onMenu(act), notes[],
 *      onSend(msg), onTyping(on), onReact(m,e), onDeleteForAll(msgs, asMod), onDeleteForMe(ids), onEdit(m,text), onForward(msgs), onStar(msgs,on), onPin(m,on),
 *      onReport(m), onInfo(m), onSeen(), loadMedia(m) → url, nameOf(uid)
 */
export function mountChat(opt) {
  const r = opt.root;
  r.querySelector(".wa")?.remove();
  const wa = document.createElement("section"); wa.className = "wa"; wa.setAttribute("aria-label", "Percakapan");
  const menuItems = [...(opt.menu || []), { label: "Cari", act: "_search" }, { label: "Pesan berbintang", act: "_starred" }, { label: "Bersihkan chat", act: "_clear", danger: true }];
  wa.innerHTML = `<header class="wa-h" data-hnorm>${opt.head.back ? `<a class="icon-btn back" href="${opt.head.back}" aria-label="Kembali">${icon.back}</a>` : `<span style="width:6px"></span>`}
      <button class="who" type="button" data-w="head">${avatar(opt.head.avatarName || opt.head.title)}<span style="min-width:0"><b>${esc(opt.head.title)}</b><small data-sub>${opt.head.sub || ""}</small></span></button>
      ${opt.headActions || ""}<button class="icon-btn" type="button" data-w="search" aria-label="Cari">${I.search}</button><button class="icon-btn help-btn" type="button" data-help aria-label="Bantuan">?</button><button class="icon-btn" type="button" data-w="menu" aria-label="Menu">${I.more}</button></header>
    <header class="wa-h sel" data-hsel hidden><button class="icon-btn" type="button" data-w="unsel" aria-label="Batal pilih">${icon.x}</button><b data-cnt style="flex:1;font-size:18px">1</b>
      <button class="icon-btn" type="button" data-s="reply" aria-label="Balas" title="Balas">${I.reply}</button><button class="icon-btn" type="button" data-s="star" aria-label="Bintangi" title="Bintangi">${I.star}</button>
      <button class="icon-btn" type="button" data-s="pin" aria-label="Sematkan" title="Sematkan">${I.pin}</button><button class="icon-btn" type="button" data-s="copy" aria-label="Salin" title="Salin">${I.copy}</button>
      <button class="icon-btn" type="button" data-s="fwd" aria-label="Teruskan" title="Teruskan">${I.fwd}</button><button class="icon-btn" type="button" data-s="del" aria-label="Hapus" title="Hapus">${I.trash}</button>
      <button class="icon-btn" type="button" data-s="more" aria-label="Lainnya">${I.more}</button></header>
    <header class="wa-h srch" data-hsrch hidden><button class="icon-btn" type="button" data-w="endsearch" aria-label="Tutup pencarian">${icon.back}</button>
      <input class="wa-q" type="search" placeholder="Cari di chat…" aria-label="Cari di chat" enterkeyhint="search"><span data-qn class="tiny" style="color:#F3CBD1;min-width:38px;text-align:center"></span>
      <button class="icon-btn" type="button" data-w="qup" aria-label="Sebelumnya">${I.up}</button><button class="icon-btn" type="button" data-w="qdn" aria-label="Berikutnya">${I.down}</button></header>
    <button class="wa-pin" type="button" data-pinbar hidden></button>
    <div class="wa-body" data-body role="log" aria-live="polite"></div>
    <button class="wa-down" type="button" data-w="down" hidden aria-label="Ke pesan terbaru">${I.down}<b hidden></b></button>
    <div class="wa-foot"><div data-reply hidden></div><div data-emoji hidden></div><div data-attach hidden class="wa-attach"></div><div data-blocked hidden class="wa-blocked"></div>
      <div class="wa-rec" data-rec hidden><button class="icon-btn" type="button" data-w="reccancel" aria-label="Batalkan rekaman" style="color:var(--danger)">${I.trash}</button><span class="recdot"></span><b data-rect>0:00</b><span class="small muted flex1">Merekam… maks 2 menit</span><button class="wa-send" type="button" data-w="recsend" aria-label="Kirim pesan suara">${I.send}</button></div>
      <form class="wa-comp" data-comp autocomplete="off"><div class="wa-box"><button class="icon-btn" type="button" data-w="emo" aria-label="Emoji">${I.emoji}</button>
        <label class="sr" for="wa-t">Tulis pesan</label><textarea id="wa-t" rows="1" maxlength="2000" placeholder="Ketik pesan" enterkeyhint="send"></textarea>
        ${opt.allowDoc !== false ? `<button class="icon-btn" type="button" data-w="attach" aria-label="Lampirkan">${I.clip}</button>` : ""}<button class="icon-btn" type="button" data-w="cam" aria-label="Kirim foto">${I.cam}</button></div>
        <button class="wa-send" type="submit" aria-label="Kirim" data-sendbtn>${I.send}</button></form>
      <input type="file" accept="image/*" data-file hidden><input type="file" accept="application/pdf" data-doc hidden></div>`;
  r.appendChild(wa);
  const $w = (s) => wa.querySelector(s);
  const body = $w("[data-body]"), ta = $w("textarea"), sendBtn = $w("[data-sendbtn]");
  const down = $w("[data-w=down]"), downN = down.querySelector("b");
  const state = { msgs: [], byId: new Map(), nodes: new Map(), reply: null, edit: null, firstRender: true, unreadFrom: null, newBelow: 0, blocked: false,
    sel: new Set(), q: "", hits: [], hit: -1, pins: [], pinIdx: 0 };
  const isDesktop = () => matchMedia("(hover:hover) and (pointer:fine)").matches;
  const selected = () => [...state.sel].map((i) => state.byId.get(i)).filter(Boolean);

  // ---------- render ----------
  const tick = (m) => !m.mine || m.type === "deleted" ? "" : m.status === "pending" ? `<span class="tk">${CLOCK}</span>` : m.status === "read" ? `<span class="tk-read">${T2}</span>` : m.status === "delivered" ? T2 : T1;
  function media(m) {
    if (m.img) { const ratio = Math.min(1.6, Math.max(0.6, m.img.h / m.img.w));
      return `<span class="img ${m.blur ? "blur" : ""}" data-img="${esc(m.id)}" style="width:min(280px,62vw);aspect-ratio:${(1 / ratio).toFixed(3)}"><img alt="Foto" src="${m.mediaUrl || m.img.th || ""}">${!m.mediaUrl && !m.blur ? `<span class="spin"><i></i></span>` : ""}${m.blur ? `<span class="reveal">Ketuk untuk melihat foto</span>` : ""}</span>`; }
    if (m.audio) return `<span class="au" data-au="${esc(m.id)}"><button class="aplay" type="button" data-play="${esc(m.id)}" aria-label="Putar pesan suara">${I.play}</button><span class="wave" aria-hidden="true">${waveOf(m.id).map((h) => `<i style="height:${h}%"></i>`).join("")}</span><span class="adur" data-adur>${dur(m.audio.dur)}</span><button class="aspd" type="button" data-spd="${esc(m.id)}">1×</button></span>`;
    if (m.doc) return `<span class="dc" data-docopen="${esc(m.id)}"><span class="dci">PDF</span><span class="dcm"><b>${esc(m.doc.name)}</b><small>${kb(m.doc.size)} · PDF</small></span><span class="dcd">${m.mediaUrl ? I.open : I.dl}</span></span>`;
    return "";
  }
  function bubble(m) {
    const meta = `<span class="mt">${m.starred ? `<span class="st">${I.starS}</span>` : ""}${m.edited && m.type !== "deleted" ? `<span class="ed">diedit</span>` : ""}${hhmm(m.at)}${tick(m)}</span>`;
    if (m.type === "deleted") return `<div class="bub"><span class="del">${m.delBy === "mod" ? "Pesan ini dihapus moderator" : m.mine ? "Kamu menghapus pesan ini" : "Pesan ini telah dihapus"}</span>${meta}</div>`;
    if (m.locked) return `<div class="bub"><span class="del">${LOCK} Pesan terenkripsi tidak bisa dibuka di perangkat ini</span>${meta}</div>`;
    const nm = opt.group && !m.mine && m.first ? `<span class="nm" style="--nc:${colorFor(m.senderName)}">${esc(m.senderName)}${m.staff ? `<span class="tagstaf">Pendamping</span>` : ""}</span>` : "";
    const rMine = m.reply && (m.reply.sid ? m.reply.sid === opt.meId : m.reply.mine);
    const q = m.reply ? `<span class="q" data-q="${esc(m.reply.id)}" style="--qc:${colorFor(m.reply.name)}"><b>${esc(rMine ? "Kamu" : m.reply.name)}</b>${esc(m.reply.text)}</span>` : "";
    const fw = m.fwd ? `<span class="fw">${I.fwdS} Diteruskan</span>` : "";
    const pl = m.priority ? `<span class="pl">Butuh bantuan sekarang</span>` : "";
    return `<div class="bub ${m.priority ? "prio" : ""}">${!isDesktop() ? "" : `<button class="chev" type="button" data-chev="${esc(m.id)}" aria-label="Opsi pesan">${I.chev}</button>`}${nm}${pl}${fw}${q}${media(m)}${m.text ? `<span class="tx">${fmt(m.text, state.q)}</span>` : ""}${meta}</div>`;
  }
  function reax(m) {
    const e = Object.values(m.reactions || {}); if (!e.length || m.type === "deleted") return "";
    return `<button class="reax" type="button" data-rx="${esc(m.id)}">${[...new Set(e)].slice(0, 3).join("")}${e.length > 1 ? `<span>${e.length}</span>` : ""}</button>`;
  }
  const rowHtml = (m) => `${m.day ? `<div class="wa-day">${dayLabel(m.at)}</div>` : ""}${m.unreadMark ? `<div class="wa-unread">${m.unreadMark}</div>` : ""}<div class="wa-row ${m.mine ? "me" : "them"} ${m.first ? "first" : ""} ${state.sel.has(m.id) ? "sel" : ""}" data-id="${esc(m.id)}">${bubble(m)}${reax(m)}</div>`;
  const nearBottom = () => body.scrollHeight - body.scrollTop - body.clientHeight < 120;
  function render(animateNew) {
    const atBottom = nearBottom() || state.firstRender;
    let prev = null, prevDay = "";
    if (!body.querySelector("[data-notes]")) body.insertAdjacentHTML("afterbegin", `<div data-notes style="display:contents">${(opt.notes || []).map((n) => `<div class="wa-note">${n}</div>`).join("")}</div>`);
    for (const m of state.msgs) {
      const d = new Date(m.at).toDateString(); m.day = d !== prevDay; prevDay = d;
      m.first = !prev || prev.senderId !== m.senderId || m.day || m.at - prev.at > 6 * 60e3 || m.priority;
      m.unreadMark = state.unreadFrom && m.id === state.unreadFrom.id ? state.unreadFrom.label : "";
      prev = m;
    }
    const seen = new Set(); let anchor = body.querySelector("[data-notes]");
    for (const m of state.msgs) {
      seen.add(m.id);
      const html = rowHtml(m); let node = state.nodes.get(m.id);
      if (!node || node.__h !== html) {
        const wrap = document.createElement("div"); wrap.style.display = "contents"; wrap.innerHTML = html; wrap.__h = html;
        if (node) node.replaceWith(wrap); else { anchor.after(wrap); if (animateNew && !state.firstRender) wrap.querySelector(".wa-row")?.classList.add("new"); }
        state.nodes.set(m.id, wrap); node = wrap;
      }
      if (anchor.nextSibling !== node && anchor !== node) anchor.after(node);
      anchor = node;
    }
    for (const [id, n] of state.nodes) if (!seen.has(id)) { n.remove(); state.nodes.delete(id); state.sel.delete(id); }
    if (atBottom && !state.q) { body.scrollTop = body.scrollHeight; state.newBelow = 0; } else if (animateNew) state.newBelow++;
    updateDown(); drawPins(); syncAudio();
    state.firstRender = false;
  }
  function updateDown() { const show = !nearBottom(); down.hidden = !show; downN.hidden = !state.newBelow; downN.textContent = state.newBelow; }
  body.addEventListener("scroll", () => { if (nearBottom()) state.newBelow = 0; updateDown(); if (nearBottom()) opt.onSeen?.(); }, { passive: true });
  down.onclick = () => { body.scrollTo({ top: body.scrollHeight, behavior: "smooth" }); state.newBelow = 0; };
  const goTo = (id) => { const n = state.nodes.get(id)?.querySelector(".wa-row"); if (!n) { toast("Pesan tidak ditemukan di riwayat yang dimuat."); return false; } n.scrollIntoView({ block: "center", behavior: "smooth" }); n.classList.add("flash"); setTimeout(() => n.classList.remove("flash"), 1300); return true; };

  // ---------- pesan tersemat ----------
  const pinBar = $w("[data-pinbar]");
  function drawPins() {
    const list = state.pins.map((i) => state.byId.get(i)).filter((m) => m && m.type !== "deleted");
    pinBar.hidden = !list.length; if (!list.length) return;
    const m = list[state.pinIdx % list.length];
    pinBar.innerHTML = `<span class="pi">${I.pin}</span><span class="pt"><b>${list.length > 1 ? `Pesan tersemat ${state.pinIdx % list.length + 1}/${list.length}` : "Pesan tersemat"}</b>${esc(snippet(m))}</span>`;
    pinBar.dataset.id = m.id;
  }
  pinBar.onclick = () => { goTo(pinBar.dataset.id); state.pinIdx++; drawPins(); };

  // ---------- mode pilih (seperti tekan lama di WhatsApp) ----------
  const hNorm = $w("[data-hnorm]"), hSel = $w("[data-hsel]"), hSrch = $w("[data-hsrch]");
  function updateSel() {
    const list = selected(); const n = list.length;
    hSel.hidden = !n; hNorm.hidden = !!n || !hSrch.hidden; if (n) hSrch.hidden = true;
    if (!n) { closeFloat(); render(false); return; }
    $w("[data-cnt]").textContent = n;
    const one = n === 1 ? list[0] : null, live = list.every((m) => m.type !== "deleted" && !m.locked);
    const vis = { reply: !!one && live, star: live, pin: !!one && live && opt.canPin !== false, copy: live && list.some((m) => m.text), fwd: live && !!opt.onForward, del: true };
    for (const [k, v] of Object.entries(vis)) hSel.querySelector(`[data-s="${k}"]`).hidden = !v;
    hSel.querySelector('[data-s="star"]').innerHTML = list.every((m) => m.starred) ? I.unstar : I.star;
    hSel.querySelector('[data-s="pin"]').innerHTML = one && state.pins.includes(one.id) ? I.unpin : I.pin;
    render(false);
    if (one && live && opt.onReact) showReactBar(one); else closeFloat();
  }
  const toggleSel = (id) => { if (state.sel.has(id)) state.sel.delete(id); else state.sel.add(id); navigator.vibrate?.(8); updateSel(); };
  const clearSel = () => { state.sel.clear(); updateSel(); };
  function closeFloat() { document.querySelectorAll(".wa-float,.wa-menu,.wa-scrim").forEach((x) => x.remove()); }
  function showReactBar(m) {
    document.querySelectorAll(".wa-float").forEach((x) => x.remove());
    const row = state.nodes.get(m.id)?.querySelector(".bub"); if (!row) return;
    const b = row.getBoundingClientRect(); const f = document.createElement("div"); f.className = "wa-float";
    f.innerHTML = QUICK_REACT.map((e) => `<button type="button" data-r="${e}" aria-label="Reaksi ${e}" ${m.reactions?.[opt.meId] === e ? 'aria-pressed="true"' : ""}>${e}</button>`).join("");
    document.body.appendChild(f);
    const top = b.top - f.offsetHeight - 8 < 70 ? b.bottom + 8 : b.top - f.offsetHeight - 8;
    f.style.top = Math.min(viewBox().top + viewBox().h - f.offsetHeight - 80, Math.max(66, top)) + "px";
    f.style.left = Math.max(8, Math.min(m.mine ? b.right - f.offsetWidth : b.left, innerWidth - f.offsetWidth - 8)) + "px";
    f.onclick = (e) => { const x = e.target.closest("[data-r]"); if (!x) return; opt.onReact(m, x.dataset.r); clearSel(); };
  }
  hSel.addEventListener("click", async (e) => {
    const k = e.target.closest("[data-s]")?.dataset.s; if (!k) return;
    const list = selected(); const one = list[0];
    if (k === "reply") { setReply(one); clearSel(); }
    else if (k === "star") { const on = !list.every((m) => m.starred); await opt.onStar?.(list, on); toast(on ? "Pesan dibintangi." : "Bintang dihapus."); clearSel(); }
    else if (k === "pin") { const on = !state.pins.includes(one.id); await opt.onPin?.(one, on); toast(on ? "Pesan disematkan." : "Sematan dilepas."); clearSel(); }
    else if (k === "copy") { const t = list.filter((m) => m.text).map((m) => list.length > 1 ? `[${hhmm(m.at)}] ${m.mine ? opt.myName || "Saya" : m.senderName}: ${m.text}` : m.text).join("\n"); navigator.clipboard?.writeText(t).then(() => toast(list.length > 1 ? "Pesan disalin." : "Disalin.")).catch(() => {}); clearSel(); }
    else if (k === "fwd") { const l = list.slice(); clearSel(); opt.onForward?.(l); }
    else if (k === "del") askDelete(list);
    else if (k === "more") moreMenu(list, e.target.closest("[data-s]").getBoundingClientRect());
  });
  function moreMenu(list, b) {
    const one = list.length === 1 ? list[0] : null; const items = [];
    if (one && one.type !== "deleted" && opt.onInfo && (one.mine || !opt.group)) items.push(["info", "Info pesan"]);
    if (one && one.mine && one.type === "text" && !one.locked && !one.legacy && Date.now() - one.at < EDIT_WINDOW && opt.onEdit) items.push(["edit", "Edit"]);
    if (one && !one.mine && opt.onReport && one.type !== "deleted") items.push(["report", "Laporkan", true]);
    items.push(["all", "Pilih semua"]);
    closeFloat(); const sc = document.createElement("div"); sc.className = "wa-scrim"; const mn = document.createElement("div"); mn.className = "wa-menu";
    mn.innerHTML = items.map(([a, l, d]) => `<button class="it ${d ? "danger" : ""}" type="button" data-a="${a}">${l}</button>`).join("");
    document.body.append(sc, mn); mn.style.left = Math.max(8, Math.min(b.right - 220, innerWidth - mn.offsetWidth - 8)) + "px"; mn.style.top = b.bottom + 4 + "px";
    sc.onclick = () => { sc.remove(); mn.remove(); };
    mn.onclick = (e) => { const a = e.target.closest("[data-a]")?.dataset.a; sc.remove(); mn.remove(); if (!a) return;
      if (a === "info") { opt.onInfo(one); clearSel(); } else if (a === "edit") { startEdit(one); clearSel(); } else if (a === "report") { opt.onReport(one); clearSel(); }
      else if (a === "all") { state.msgs.forEach((m) => state.sel.add(m.id)); updateSel(); } };
  }
  async function askDelete(list) {
    const now = Date.now();
    const mineAll = list.every((m) => m.mine && m.type !== "deleted" && now - m.at < DELETE_ALL_WINDOW);
    const modAll = opt.canModerate && list.every((m) => m.type !== "deleted");
    const n = list.length;
    const v = await modal(`<h2>Hapus ${n > 1 ? n + " pesan" : "pesan"}?</h2>
      ${mineAll || modAll ? `<p class="small muted">${mineAll ? "“Hapus untuk semua orang” mengganti isinya dengan keterangan “Pesan ini telah dihapus” bagi semua peserta." : "Sebagai moderator, kamu bisa menghapus pesan ini untuk semua anggota."}</p>` : `<p class="small muted">Pesan hanya hilang dari perangkatmu. ${list.some((m) => m.mine) ? "Hapus untuk semua hanya bisa dalam 48 jam sejak dikirim." : ""}</p>`}
      <div class="stack">${mineAll ? `<button class="btn danger" data-val="all">Hapus untuk semua orang</button>` : modAll ? `<button class="btn danger" data-val="mod">Hapus untuk semua (moderator)</button>` : ""}
      <button class="btn ${mineAll || modAll ? "gray" : "danger"}" data-val="me">Hapus untuk saya</button><button class="btn ghost" data-val="x">Batal</button></div>`);
    if (!v || v === "x") return;
    try {
      if (v === "me") await opt.onDeleteForMe?.(list.map((m) => m.id));
      else await opt.onDeleteForAll?.(list, v === "mod");
      toast(n > 1 ? `${n} pesan dihapus.` : "Pesan dihapus.");
    } catch (e) { console.warn(e); toast("Gagal menghapus. Periksa koneksi lalu coba lagi."); }
    clearSel();
  }

  // ---------- pencarian ----------
  const qIn = $w(".wa-q");
  function runSearch() {
    state.q = qIn.value.trim(); state.hits = state.q ? state.msgs.filter((m) => m.text && m.type !== "deleted" && m.text.toLowerCase().includes(state.q.toLowerCase())).map((m) => m.id) : [];
    state.hit = state.hits.length - 1; render(false); showHit();
  }
  function showHit() { $w("[data-qn]").textContent = state.q ? (state.hits.length ? `${state.hit + 1}/${state.hits.length}` : "0") : ""; if (state.hits.length) goTo(state.hits[state.hit]); }
  qIn.addEventListener("input", () => { clearTimeout(qIn.__t); qIn.__t = setTimeout(runSearch, 180); });
  qIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (state.hits.length) { state.hit = (state.hit - 1 + state.hits.length) % state.hits.length; showHit(); } } if (e.key === "Escape") endSearch(); });
  const startSearch = () => { hNorm.hidden = true; hSrch.hidden = false; qIn.value = ""; setTimeout(() => qIn.focus(), 30); };
  const endSearch = () => { hSrch.hidden = true; hNorm.hidden = false; state.q = ""; state.hits = []; render(false); };

  // ---------- composer ----------
  const hasText = () => !!ta.value.trim();
  const autosize = () => {
    ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 126) + "px";
    const mic = !hasText() && !state.edit && opt.allowAudio !== false && !!window.MediaRecorder;
    sendBtn.innerHTML = mic ? I.mic : state.edit ? I.check : I.send; sendBtn.dataset.mode = mic ? "mic" : "send";
    sendBtn.setAttribute("aria-label", mic ? "Rekam pesan suara" : state.edit ? "Simpan perubahan" : "Kirim");
    sendBtn.disabled = state.blocked || (!mic && !hasText());
  };
  let lastTyping = 0;
  ta.addEventListener("input", () => { autosize(); if (hasText() && Date.now() - lastTyping > 3000) { lastTyping = Date.now(); opt.onTyping?.(true); } });
  ta.addEventListener("blur", () => { if (lastTyping) { lastTyping = 0; opt.onTyping?.(false); } });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && isDesktop()) { e.preventDefault(); $w("[data-comp]").requestSubmit(); } if (e.key === "Escape" && state.edit) setEdit(null); });
  $w("[data-comp]").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sendBtn.dataset.mode === "mic") return startRec();
    const text = ta.value.trim(); if (!text || state.blocked) return;
    if (state.edit) { const m = state.edit; setEdit(null); ta.value = ""; autosize(); try { await opt.onEdit(m, text); } catch (err) { console.warn(err); toast("Gagal mengedit. Batas edit 15 menit."); } return; }
    const reply = state.reply; ta.value = ""; autosize(); setReply(null); lastTyping = 0; opt.onTyping?.(false);
    try { await opt.onSend({ text, reply }); } catch (err) { console.warn(err); ta.value = text; autosize(); toast("Pesan gagal dikirim. Coba lagi."); }
  });

  // emoji
  const emoBox = $w("[data-emoji]"); let emoTab = recent().length ? 0 : 1;
  const drawEmoji = () => { emoBox.className = "wa-emoji"; emoBox.innerHTML = `<div class="tabs" role="tablist">${EMO.map(([ic, l], i) => `<button type="button" role="tab" aria-selected="${i === emoTab}" aria-label="${l}" data-et="${i}">${ic}</button>`).join("")}</div><div class="grid">${emojiList(emoTab).map((x) => `<button type="button" data-e="${x}">${x}</button>`).join("")}</div>`; };
  const toggleEmoji = (show = emoBox.hidden) => { emoBox.hidden = !show; $w("[data-w=emo]").innerHTML = show ? I.kbd : I.emoji; $w("[data-attach]").hidden = true; if (show) { drawEmoji(); if (!isDesktop()) ta.blur(); } else ta.focus(); };
  emoBox.addEventListener("click", (e) => {
    const t = e.target.closest("[data-et]"); if (t) { emoTab = Number(t.dataset.et); drawEmoji(); return; }
    const b = e.target.closest("[data-e]"); if (!b) return;
    const s = ta.selectionStart ?? ta.value.length, en = ta.selectionEnd ?? s;
    ta.value = ta.value.slice(0, s) + b.dataset.e + ta.value.slice(en); const p = s + b.dataset.e.length; ta.setSelectionRange(p, p); pushRecent(b.dataset.e); autosize();
  });
  ta.addEventListener("focus", () => { if (!emoBox.hidden && !isDesktop()) toggleEmoji(false); });

  // balas & edit
  const replyBox = $w("[data-reply]");
  function setReply(m) {
    if (m) state.edit = null;
    state.reply = m ? { id: m.id, sid: m.senderId, name: m.mine ? (opt.myName || "Saya") : m.senderName, text: snippet(m) } : null;
    replyBox.hidden = !m; replyBox.className = m ? "wa-reply" : "";
    replyBox.innerHTML = m ? `<span class="q" style="--qc:${colorFor(m.mine ? opt.myName : m.senderName)}"><b>${esc(m.mine ? "Kamu" : m.senderName)}</b>${esc(snippet(m))}</span><button class="icon-btn plain" type="button" data-w="noreply" aria-label="Batal membalas" style="margin:0">${icon.x}</button>` : "";
    autosize(); if (m) ta.focus();
  }
  function setEdit(m) {
    state.edit = m; state.reply = null;
    replyBox.hidden = !m; replyBox.className = m ? "wa-reply" : "";
    replyBox.innerHTML = m ? `<span class="q" style="--qc:#2E9BDA"><b>Edit pesan</b>${esc(snippet(m))}</span><button class="icon-btn plain" type="button" data-w="noedit" aria-label="Batal edit" style="margin:0">${icon.x}</button>` : "";
    if (!m) ta.value = ""; autosize();
  }
  function startEdit(m) { setEdit(m); ta.value = m.text; autosize(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }

  // lampiran: foto & dokumen
  const file = $w("[data-file]"), docIn = $w("[data-doc]"), attach = $w("[data-attach]");
  attach.innerHTML = `<button type="button" data-w="pick-img"><span class="ai1">${I.img}</span>Foto</button><button type="button" data-w="pick-doc"><span class="ai2">${I.docI}</span>Dokumen PDF</button>`;
  file.onchange = async () => {
    const f = file.files[0]; file.value = ""; if (!f || state.blocked) return;
    if (!/^image\//.test(f.type)) return toast("Hanya foto yang bisa dikirim.");
    let img; try { img = await processImage(f); } catch { return toast("Foto tidak bisa dibaca."); }
    previewSend(`<img src="${img.url}" alt="Pratinjau">`, "Kirim foto", (cap, reply) => opt.onSend({ text: cap, reply, image: img }), () => URL.revokeObjectURL(img.url));
  };
  docIn.onchange = async () => {
    const f = docIn.files[0]; docIn.value = ""; if (!f || state.blocked) return;
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) return toast("Hanya dokumen PDF yang bisa dikirim.");
    if (f.size > MEDIA_MAX) return toast(`Dokumen terlalu besar (${kb(f.size)}). Maksimal ${kb(MEDIA_MAX)}.`);
    const bytes = new Uint8Array(await f.arrayBuffer()); const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const dc = { bytes, name: f.name.slice(0, 120), size: f.size, mime: "application/pdf", url };
    previewSend(`<div class="dc big"><span class="dci">PDF</span><span class="dcm"><b>${esc(dc.name)}</b><small>${kb(dc.size)} · PDF</small></span></div>`, "Kirim dokumen", (cap, reply) => opt.onSend({ text: cap, reply, doc: dc }));
  };
  function previewSend(inner, title, send, cancel) {
    const v = document.createElement("div"); v.className = "wa-viewer wa-preview";
    v.innerHTML = `<header><button class="icon-btn" type="button" data-v="x" aria-label="Batal">${icon.x}</button><b style="flex:1">${title}</b><span class="tiny" style="color:#F3CBD1">${LOCK} terenkripsi</span></header>
      <div class="ph">${inner}</div>${opt.group ? `<p class="tiny" style="color:#F3CBD1;text-align:center;padding:0 16px">Jangan kirim foto wajah, dokumen, atau hal yang bisa mengenali seseorang.</p>` : ""}
      <form><input placeholder="Tambah keterangan…" maxlength="500" aria-label="Keterangan"><button class="wa-send" aria-label="Kirim">${I.send}</button></form>`;
    document.body.appendChild(v);
    v.querySelector("[data-v=x]").onclick = () => { cancel?.(); v.remove(); };
    v.querySelector("form").onsubmit = async (e) => { e.preventDefault(); const cap = v.querySelector("input").value.trim(); const reply = state.reply; v.remove(); setReply(null);
      try { await send(cap, reply); } catch (err) { console.warn(err); toast(err?.message === "too-big" ? "Berkas terlalu besar." : "Gagal mengirim. Coba lagi."); } };
    setTimeout(() => v.querySelector("input").focus(), 50);
  }

  // pesan suara
  const recBar = $w("[data-rec]"), recT = $w("[data-rect]"); let rec = null;
  async function startRec() {
    if (state.blocked || rec) return;
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { return toast("Izinkan mikrofon untuk mengirim pesan suara."); }
    const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((x) => MediaRecorder.isTypeSupported?.(x)) || "";
    const mr = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
    const chunks = []; const t0 = Date.now();
    rec = { mr, stream, chunks, t0, cancel: false, timer: setInterval(() => { const s = (Date.now() - t0) / 1000; recT.textContent = dur(s); if (s >= 120) stopRec(true); }, 250) };
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.start(250); recBar.hidden = false; $w("[data-comp]").hidden = true; recT.textContent = "0:00"; navigator.vibrate?.(15);
  }
  function stopRec(send) {
    if (!rec) return; const R = rec; rec = null; clearInterval(R.timer);
    R.mr.onstop = async () => {
      R.stream.getTracks().forEach((t) => t.stop()); recBar.hidden = true; $w("[data-comp]").hidden = false; autosize();
      if (!send) return; const secs = (Date.now() - R.t0) / 1000; if (secs < 1) return toast("Tahan lebih lama untuk merekam.");
      const blob = new Blob(R.chunks, { type: R.mr.mimeType || "audio/webm" }); const bytes = new Uint8Array(await blob.arrayBuffer());
      if (bytes.length > MEDIA_MAX) return toast("Pesan suara terlalu panjang.");
      const reply = state.reply; setReply(null);
      try { await opt.onSend({ text: "", reply, audio: { bytes, mime: (R.mr.mimeType || "audio/webm").split(";")[0], dur: Math.round(secs), url: URL.createObjectURL(blob) } }); } catch (e) { console.warn(e); toast("Pesan suara gagal dikirim."); }
    };
    R.mr.stop();
  }

  // pemutar suara (satu pemutar untuk semua pesan)
  const player = new Audio(); let playing = null;
  function syncAudio() { body.querySelectorAll(".au").forEach((el) => { const on = playing && el.dataset.au === playing; el.classList.toggle("on", !!on); el.querySelector(".aplay").innerHTML = on && !player.paused ? I.pause : I.play; }); }
  player.ontimeupdate = () => { if (!playing) return; const el = body.querySelector(`.au[data-au="${CSS.escape(playing)}"]`); if (!el) return; const p = player.duration ? player.currentTime / player.duration : 0;
    el.querySelectorAll(".wave i").forEach((b, i, all) => b.classList.toggle("p", i / all.length <= p)); el.querySelector("[data-adur]").textContent = dur(player.currentTime); };
  player.onended = () => { const el = playing && body.querySelector(`.au[data-au="${CSS.escape(playing)}"]`); if (el) { el.querySelectorAll(".wave i").forEach((b) => b.classList.remove("p")); el.querySelector("[data-adur]").textContent = dur(state.byId.get(playing)?.audio?.dur); } playing = null; syncAudio(); };
  async function playAudio(id) {
    const m = state.byId.get(id); if (!m) return;
    if (playing === id) { if (player.paused) player.play(); else player.pause(); syncAudio(); return; }
    const url = m.mediaUrl || await opt.loadMedia?.(m); if (!url) return toast("Pesan suara tidak bisa diputar.");
    playing = id; player.src = url; player.playbackRate = Number(body.querySelector(`[data-spd="${CSS.escape(id)}"]`)?.dataset.r || 1); player.play().catch(() => toast("Tidak bisa memutar audio.")); syncAudio();
  }
  player.onpause = syncAudio; player.onplay = syncAudio;

  // ---------- interaksi pesan ----------
  const msgOf = (el) => state.byId.get(el.closest(".wa-row")?.dataset.id);
  body.addEventListener("contextmenu", (e) => { const m = msgOf(e.target); if (!m) return; e.preventDefault(); if (!state.sel.size) { state.sel.add(m.id); updateSel(); } });
  // tekan lama untuk memilih; geser ke kanan untuk membalas (layar sentuh)
  let lp = null, sx = 0, sy = 0, dx = 0, row = null, swiping = false, longFired = false;
  body.addEventListener("pointerdown", (e) => {
    const m = msgOf(e.target); if (!m || e.pointerType === "mouse") return;
    row = e.target.closest(".wa-row"); sx = e.clientX; sy = e.clientY; dx = 0; swiping = false; longFired = false;
    lp = setTimeout(() => { lp = null; longFired = true; navigator.vibrate?.(15); toggleSel(m.id); }, 430);
  });
  body.addEventListener("pointermove", (e) => {
    if (!row) return; const mx = e.clientX - sx, my = e.clientY - sy;
    if (Math.abs(my) > 10 && !swiping) { clearTimeout(lp); lp = null; row = null; return; }
    if (mx > 10 && Math.abs(mx) > Math.abs(my) && !state.sel.size) { swiping = true; clearTimeout(lp); lp = null; dx = Math.min(80, mx); row.style.transform = `translateX(${dx}px)`; }
  });
  const endSwipe = () => { clearTimeout(lp); lp = null; if (row) { row.style.transition = "transform .2s"; row.style.transform = ""; const r0 = row; setTimeout(() => (r0.style.transition = ""), 220); if (dx > 56) { const m = state.byId.get(r0.dataset.id); if (m && m.type !== "deleted") { setReply(m); navigator.vibrate?.(10); } } } row = null; dx = 0; };
  body.addEventListener("pointerup", endSwipe); body.addEventListener("pointercancel", endSwipe);

  body.addEventListener("click", async (e) => {
    if (longFired) { longFired = false; e.preventDefault(); return; }
    const chev = e.target.closest("[data-chev]"); if (chev) { e.stopPropagation(); state.sel.add(chev.dataset.chev); updateSel(); return; }
    if (state.sel.size) { const m = msgOf(e.target); if (m) toggleSel(m.id); return; }
    const pl = e.target.closest("[data-play]"); if (pl) return playAudio(pl.dataset.play);
    const sp = e.target.closest("[data-spd]"); if (sp) { const n = { 1: 1.5, 1.5: 2, 2: 1 }[sp.dataset.r || 1]; sp.dataset.r = n; sp.textContent = n + "×"; if (playing === sp.dataset.spd) player.playbackRate = n; return; }
    const q = e.target.closest("[data-q]"); if (q) return goTo(q.dataset.q);
    const rx = e.target.closest("[data-rx]"); if (rx) { const m = state.byId.get(rx.dataset.rx); const lines = Object.entries(m.reactions || {}).map(([u, em]) => `${em} ${u === opt.meId ? "Kamu" : esc(opt.nameOf?.(u) || m.senderName || "")}`).join("<br>"); modal(`<h2>Reaksi</h2><div class="stack">${lines}</div><button class="btn gray" data-val="x">Tutup</button>`); return; }
    const dc = e.target.closest("[data-docopen]"); if (dc) { const m = state.byId.get(dc.dataset.docopen); const url = m.mediaUrl || await opt.loadMedia?.(m); if (!url) return toast("Dokumen tidak bisa dibuka."); const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.download = m.doc.name; a.click(); return; }
    const im = e.target.closest("[data-img]"); if (im) {
      const m = state.byId.get(im.dataset.img); if (!m) return;
      if (m.blur) { m.blur = false; render(false); opt.loadMedia?.(m); return; }
      const url = m.mediaUrl || await opt.loadMedia?.(m); if (!url) return;
      const v = document.createElement("div"); v.className = "wa-viewer";
      v.innerHTML = `<header><button class="icon-btn" type="button" aria-label="Tutup">${icon.back}</button><span style="flex:1;min-width:0"><b>${esc(m.mine ? "Kamu" : m.senderName)}</b><br><span class="tiny" style="color:#F3CBD1">${fullTime(m.at)}</span></span></header><div class="ph"><img src="${url}" alt="Foto"></div>${m.text ? `<div class="cap">${esc(m.text)}</div>` : ""}`;
      document.body.appendChild(v); v.querySelector("button").onclick = () => v.remove(); v.onclick = (ev) => { if (ev.target === v || ev.target.classList.contains("ph")) v.remove(); };
    }
  });

  wa.addEventListener("click", (e) => {
    const w = e.target.closest("[data-w]")?.dataset.w; if (!w) return;
    if (w === "emo") toggleEmoji();
    else if (w === "cam" || w === "pick-img") { attach.hidden = true; file.click(); }
    else if (w === "pick-doc") { attach.hidden = true; docIn.click(); }
    else if (w === "attach") { attach.hidden = !attach.hidden; emoBox.hidden = true; }
    else if (w === "noreply") setReply(null);
    else if (w === "noedit") setEdit(null);
    else if (w === "head") opt.head.onHead?.();
    else if (w === "unsel") clearSel();
    else if (w === "search") startSearch();
    else if (w === "endsearch") endSearch();
    else if (w === "qup" || w === "qdn") { if (!state.hits.length) return; state.hit = (state.hit + (w === "qup" ? -1 : 1) + state.hits.length) % state.hits.length; showHit(); }
    else if (w === "reccancel") stopRec(false);
    else if (w === "recsend") stopRec(true);
    else if (w === "menu") { const b = e.target.closest("[data-w]").getBoundingClientRect(); headMenu(b); }
  });
  function headMenu(b) {
    closeFloat(); const sc = document.createElement("div"); sc.className = "wa-scrim"; const mn = document.createElement("div"); mn.className = "wa-menu";
    mn.innerHTML = menuItems.map((it) => `<button class="it ${it.danger ? "danger" : ""}" type="button" data-a="${it.act}">${it.label}</button>`).join("");
    document.body.append(sc, mn); mn.style.left = Math.max(8, Math.min(b.right - 220, innerWidth - mn.offsetWidth - 8)) + "px"; mn.style.top = b.bottom + 4 + "px";
    sc.onclick = closeFloat;
    mn.onclick = async (e) => { const a = e.target.closest("[data-a]")?.dataset.a; closeFloat(); if (!a) return;
      if (a === "_search") startSearch();
      else if (a === "_starred") { const st = state.msgs.filter((m) => m.starred && m.type !== "deleted"); const v = await modal(`<h2>Pesan berbintang</h2><div class="stack">${st.map((m) => `<button class="opt" data-val="${esc(m.id)}" style="text-align:left"><span><b class="small">${esc(m.mine ? "Kamu" : m.senderName)}</b> <span class="tiny muted">${fullTime(m.at)}</span><br>${esc(snippet(m))}</span></button>`).join("") || `<p class="small muted">Belum ada. Tekan lama pesan lalu pilih ★ untuk menandai pesan penting.</p>`}</div>`); if (v && v !== "x") goTo(v); }
      else if (a === "_clear") { const ids = state.msgs.map((m) => m.id); if (!ids.length) return; if (await confirmBox("Bersihkan chat?", "Semua pesan di chat ini hilang dari perangkatmu saja. Orang lain tetap melihatnya.", "Bersihkan")) { await opt.onDeleteForMe?.(ids); toast("Chat dibersihkan."); } }
      else opt.onMenu?.(a); };
  }
  addEventListener("keydown", escKey); function escKey(e) { if (e.key === "Escape" && state.sel.size) clearSel(); }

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
      if (state.sel.size) updateSel();
      if (wasFirst && state.unreadFrom) state.nodes.get(state.unreadFrom.id)?.querySelector(".wa-unread, .wa-row")?.scrollIntoView({ block: "start" });
    },
    refresh() { render(false); },
    setPins(ids) { state.pins = ids || []; drawPins(); },
    setSub(html, typing = false) { const s = $w("[data-sub]"); s.innerHTML = html; s.classList.toggle("typing", typing); },
    setBlocked(html) { state.blocked = !!html; const b = $w("[data-blocked]"); b.hidden = !html; b.innerHTML = html || ""; $w("[data-comp]").hidden = !!html; autosize(); },
    setNotes(list) { opt.notes = list; const n = body.querySelector("[data-notes]"); if (n) n.innerHTML = list.map((x) => `<div class="wa-note">${x}</div>`).join(""); },
    destroy() { closeFloat(); if (rec) stopRec(false); player.pause(); removeEventListener("keydown", escKey); document.body.classList.remove("chat-open"); document.querySelectorAll(".wa-viewer").forEach((v) => v.remove()); }
  };
}
