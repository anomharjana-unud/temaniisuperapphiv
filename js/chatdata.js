// Data chat terenkripsi: percakapan pendamping (chats/{uid}) dan grup komunitas (rooms/{rid}).
// Server hanya menyimpan sandi (ct/iv) + metadata minimum (pengirim, waktu, jenis).
// Jenis pesan: text | img | audio | doc. Isi (teks, kutipan balasan, keterangan, nama berkas) selalu terenkripsi.
import { db, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, orderBy, limitToLast, onSnapshot, increment, deleteField, getCountFromServer, where } from "./firebase.js";
import { seal, open, sealBytes, openBytes, chatKeyForSend, chatKeyForMsg, roomKey, myKeyId } from "./crypto.js";

const uidNow = () => (window.__uid || null);
export const setUid = (u) => { window.__uid = u; };
const mediaCol = () => collection(db, "media");
const blobCache = new Map(); // mediaId → objectURL
const plainCache = new Map(); // id|ct → isi terdekripsi
export const MEDIA_MAX = 700000; // byte sebelum dienkripsi (dokumen Firestore maks 1 MiB)
export const EDIT_WINDOW = 15 * 60e3;
export const DELETE_ALL_WINDOW = 48 * 3600e3;

// ---------- bersama ----------
async function decryptDoc(d, keyFn) {
  const m = d.data(); const base = { id: d.id, at: m.at || 0, raw: m, reactions: m.reactions || {}, priority: !!m.priority, edited: !!m.editedAt };
  if (m.type === "deleted") return { ...base, type: "deleted", delBy: m.delBy };
  if (!m.ct) return { ...base, type: "text", text: m.text || "", legacy: true }; // pesan lama sebelum E2EE
  const ck = d.id + "|" + m.ct.slice(0, 32) + "|" + (m.editedAt || 0);
  if (plainCache.has(ck)) return { ...base, ...plainCache.get(ck) };
  try {
    const key = await keyFn(m); const p = await open(key, m.ct, m.iv);
    const out = { type: m.type || "text", text: p.t || "", reply: p.r || null, fwd: !!p.fw,
      img: p.im ? { ...p.im, mediaId: m.media } : null, audio: p.au ? { ...p.au, mediaId: m.media } : null, doc: p.dc ? { ...p.dc, mediaId: m.media } : null };
    plainCache.set(ck, out); return { ...base, ...out };
  } catch { return { ...base, type: "text", locked: true }; }
}
async function putMedia(key, bytes, scope, mime, localUrl) {
  if (bytes.length > MEDIA_MAX) throw new Error("too-big");
  const { ct, iv } = await sealBytes(key, bytes);
  const ref = doc(mediaCol());
  await setDoc(ref, { owner: uidNow(), ...scope, ct, iv, size: bytes.length, at: Date.now() });
  blobCache.set(ref.id, localUrl || URL.createObjectURL(new Blob([bytes], { type: mime })));
  return ref.id;
}
async function mediaBytes(key, mediaId) {
  const s = await getDoc(doc(db, "media", mediaId)); if (!s.exists()) return null;
  const d = s.data(); return openBytes(key, d.ct, d.iv);
}
async function mediaUrl(key, mediaId, mime) {
  if (blobCache.has(mediaId)) return blobCache.get(mediaId);
  const bytes = await mediaBytes(key, mediaId); if (!bytes) return null;
  const url = URL.createObjectURL(new Blob([bytes], { type: mime || "application/octet-stream" })); blobCache.set(mediaId, url); return url;
}
const mimeOf = (m) => m.img ? "image/jpeg" : m.audio ? (m.audio.mime || "audio/webm") : m.doc ? (m.doc.mime || "application/pdf") : "application/octet-stream";
const typeOf = (msg) => (msg.image ? "img" : msg.audio ? "audio" : msg.doc ? "doc" : "text");
const payload = ({ text, reply, image, audio, doc: dc, fwd }) => ({ t: text || "", ...(reply ? { r: reply } : {}), ...(fwd ? { fw: 1 } : {}),
  ...(image ? { im: { th: image.thumb, w: image.w, h: image.h } } : {}), ...(audio ? { au: { dur: audio.dur, mime: audio.mime } } : {}), ...(dc ? { dc: { name: dc.name, size: dc.size, mime: dc.mime } } : {}) });
const dur = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
export const previewOf = (msg) => (msg.image || msg.img ? "Foto" + (msg.text ? " · " + msg.text : "") : msg.audio ? `Pesan suara (${dur(msg.audio.dur || 0)})` : msg.doc ? `Dokumen: ${msg.doc.name}` : String(msg.text || "")).slice(0, 80);
async function uploadFor(key, msg, scope) {
  const b = msg.image?.bytes || msg.audio?.bytes || msg.doc?.bytes; if (!b) return null;
  return putMedia(key, b, scope, msg.image ? "image/jpeg" : msg.audio ? msg.audio.mime : msg.doc.mime, msg.image?.url || msg.audio?.url || msg.doc?.url);
}
export const toggleReaction = (ref, m, emoji) => updateDoc(ref, { [`reactions.${uidNow()}`]: m.reactions?.[uidNow()] === emoji ? deleteField() : emoji });
const delFields = () => ({ type: "deleted", ct: deleteField(), iv: deleteField(), media: deleteField(), reactions: deleteField(), delAt: Date.now() });
/** Siapkan pesan untuk diteruskan: isi + berkas didekripsi lalu dikirim ulang dengan kunci tujuan. */
export async function forwardable(m, keyFn) {
  const out = { text: m.text || "", fwd: true };
  if (m.raw.media && (m.img || m.audio || m.doc)) {
    const bytes = await mediaBytes(await keyFn(), m.raw.media); if (!bytes) throw new Error("media-missing");
    if (m.img) out.image = { bytes, thumb: m.img.th, w: m.img.w, h: m.img.h };
    if (m.audio) out.audio = { bytes, mime: m.audio.mime, dur: m.audio.dur };
    if (m.doc) out.doc = { bytes, name: m.doc.name, size: m.doc.size, mime: m.doc.mime };
  }
  return out;
}

// ---------- preferensi pribadi: "hapus untuk saya" & bintang (hanya pemilik yang bisa membaca) ----------
const prefsRef = () => doc(db, "users", uidNow(), "prefs", "chat");
export const watchPrefs = (cb) => onSnapshot(prefsRef(), (s) => cb(s.exists() ? s.data() : {}), () => cb({}));
export const hideForMe = (ids) => setDoc(prefsRef(), { hidden: Object.fromEntries(ids.map((i) => [i, 1])) }, { merge: true });
export const setStar = (ids, on, conv) => setDoc(prefsRef(), { star: Object.fromEntries(ids.map((i) => [i, on ? conv : deleteField()])) }, { merge: true });

// ---------- percakapan pengguna ↔ pendamping, dan konsultasi berbayar ----------
// u = uid pengguna (chat pendamping) atau "o:<orderId>:<uidPasien>" (chat konsultasi per pesanan).
const H = (u) => { const m = /^o:([^:]+):(.+)$/.exec(u); return m ? { base: ["orders", m[1]], meta: ["orders", m[1], "chat", "meta"], owner: m[2], label: "consult:" + m[1], scope: { order: m[1] } } : { base: ["chats", u], meta: ["chats", u], owner: u, label: undefined, scope: { chat: u } }; };
export const consultHandle = (orderId, patientUid) => `o:${orderId}:${patientUid}`;
const convCol = (u) => collection(db, ...H(u).base, "messages");
const convMeta = (u) => doc(db, ...H(u).meta);
const msgRef = (u, id) => doc(db, ...H(u).base, "messages", id);
const keyForMsg = (u, m) => chatKeyForMsg(H(u).owner, m, H(u).label);
export function watchConversation(u, cb) {
  return onSnapshot(query(convCol(u), orderBy("at"), limitToLast(400)), { includeMetadataChanges: true }, (s) => cb(s.docs), (e) => { console.warn(e); cb([]); });
}
export async function decryptConversation(u, docs) {
  return Promise.all(docs.map(async (d) => ({ ...(await decryptDoc(d, (m) => keyForMsg(u, m))), pending: d.metadata.hasPendingWrites })));
}
/** Kirim pesan. from = "user" | "pendamping"; peerUid = pendamping (bila user) atau user (bila pendamping). */
export async function sendConversation(u, from, peerUid, msg, { priority = false, companionId = null } = {}) {
  const h = H(u); const k = await chatKeyForSend(h.owner, peerUid, from === "user", h.label);
  const media = await uploadFor(k.key, msg, h.scope);
  const { ct, iv } = await seal(k.key, payload(msg));
  const now = Date.now();
  await addDoc(convCol(u), { from, sender: uidNow(), at: now, ct, iv, ku: k.ku, kc: k.kc, cu: k.cu, type: typeOf(msg), ...(media ? { media } : {}), ...(priority ? { priority: true } : {}) });
  const pv = await seal(k.key, { p: previewOf(msg) });
  const meta = { ...(h.scope.chat ? { companionId: from === "user" ? companionId : uidNow() } : {}), lastAt: now, lastFrom: from, lastCt: pv.ct, lastIv: pv.iv, lastKu: k.ku, lastKc: k.kc, lastCu: k.cu,
    [from === "user" ? "staffUnread" : "userUnread"]: increment(1), [from === "user" ? "userUnread" : "staffUnread"]: 0,
    [from === "user" ? "userReadAt" : "staffReadAt"]: now, [from === "user" ? "userTypingAt" : "staffTypingAt"]: 0 };
  if (priority) meta.priorityAt = now;
  await setDoc(convMeta(u), meta, { merge: true });
  // Notifikasi push ke lawan bicara (isi tetap netral; server menentukan penerimanya sendiri).
  import("./reminders.js").then((m) => m.notifyPeer("chat", u)).catch(() => {});
}
export async function conversationPreview(u, meta) {
  if (!meta?.lastCt) return meta?.lastPreview || "";
  try { const key = await keyForMsg(u, { ku: meta.lastKu, kc: meta.lastKc, cu: meta.lastCu }); return (await open(key, meta.lastCt, meta.lastIv)).p; } catch { return "Pesan terenkripsi"; }
}
export const conversationMedia = async (u, m) => mediaUrl(await keyForMsg(u, m.raw), m.raw.media, mimeOf(m));
export const conversationKeyOf = (u, m) => () => keyForMsg(u, m.raw);
export const deleteConversationMsg = async (u, m) => { await updateDoc(msgRef(u, m.id), delFields()); if (m.raw.media) await deleteDoc(doc(db, "media", m.raw.media)).catch(() => {}); };
export async function editConversationMsg(u, m, text) {
  const key = await keyForMsg(u, m.raw); const { ct, iv } = await seal(key, payload({ text, reply: m.reply, fwd: m.fwd }));
  await updateDoc(msgRef(u, m.id), { ct, iv, editedAt: Date.now() });
}
export const reactConversation = (u, m, e) => toggleReaction(msgRef(u, m.id), m, e);
export const setConvTyping = (u, who, on) => setDoc(convMeta(u), { [who + "TypingAt"]: on ? Date.now() : 0 }, { merge: true }).catch(() => {});
export const setConvDelivered = (u, who) => setDoc(convMeta(u), { [who + "DeliveredAt"]: Date.now() }, { merge: true }).catch(() => {});
export const setConvPins = (u, ids) => setDoc(convMeta(u), { pins: ids.slice(0, 3) }, { merge: true });
/** Status centang untuk pesan saya berdasarkan ringkasan percakapan. */
export function convStatus(m, meta, otherWho) {
  if (m.pending) return "pending";
  if ((meta?.[otherWho + "ReadAt"] || 0) >= m.at) return "read";
  if ((meta?.[otherWho + "DeliveredAt"] || 0) >= m.at) return "delivered";
  return "sent";
}

// ---------- grup komunitas ----------
const roomMsgs = (rid) => collection(db, "rooms", rid, "messages");
const memberRef = (rid, u = uidNow()) => doc(db, "rooms", rid, "members", u);
const pinsRef = (rid) => doc(db, "rooms", rid, "state", "pins");
export const watchRoom = (rid, cb) => onSnapshot(query(roomMsgs(rid), orderBy("at"), limitToLast(400)), { includeMetadataChanges: true }, (s) => cb(s.docs), (e) => { console.warn(e); cb([]); });
export const watchMembers = (rid, cb) => onSnapshot(collection(db, "rooms", rid, "members"), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => cb([]));
export const watchMyRoomKey = (rid, cb) => onSnapshot(doc(db, "rooms", rid, "keys", uidNow()), (s) => cb(s.exists()), () => cb(false));
export const watchRoomRequests = (rid, cb) => onSnapshot(collection(db, "rooms", rid, "requests"), (s) => cb(s.size), () => {});
export const watchRoomPins = (rid, cb) => onSnapshot(pinsRef(rid), (s) => cb(s.exists() ? s.data().ids || [] : []), () => cb([]));
export const setRoomPins = (rid, ids) => setDoc(pinsRef(rid), { ids: ids.slice(0, 3), by: uidNow(), at: Date.now() });
export async function myMembership(rid) { const s = await getDoc(memberRef(rid)).catch(() => null); return s?.exists() ? s.data() : null; }
export async function joinRoom(rid, name, staff) {
  await setDoc(memberRef(rid), { name: String(name || "Anggota").slice(0, 40), staff: !!staff, joinedAt: Date.now(), readAt: Date.now(), kid: myKeyId() }, { merge: true });
}
export const leaveRoom = (rid) => deleteDoc(memberRef(rid));
export const setRoomRead = (rid) => updateDoc(memberRef(rid), { readAt: Date.now() }).catch(() => {});
export const setRoomTyping = (rid, on) => updateDoc(memberRef(rid), { typingAt: on ? Date.now() : 0 }).catch(() => {});
export async function decryptRoom(rid, docs) {
  const rk = await roomKey(rid);
  return Promise.all(docs.map(async (d) => ({ ...(await decryptDoc(d, async () => { if (!rk) throw new Error("no-key"); return rk.key; })), pending: d.metadata.hasPendingWrites })));
}
export async function sendRoom(rid, msg, { name, staff }) {
  const rk = await roomKey(rid); if (!rk) throw new Error("no-room-key");
  const media = await uploadFor(rk.key, msg, { room: rid });
  const { ct, iv } = await seal(rk.key, payload(msg));
  await addDoc(roomMsgs(rid), { sender: uidNow(), name: String(name).slice(0, 40), staff: !!staff, at: Date.now(), ct, iv, v: rk.v, type: typeOf(msg), ...(media ? { media } : {}) });
  setRoomRead(rid);
}
const roomKeyFn = (rid) => async () => { const rk = await roomKey(rid); if (!rk) throw new Error("no-key"); return rk.key; };
export const roomMedia = async (rid, m) => mediaUrl(await roomKeyFn(rid)(), m.raw.media, mimeOf(m));
export const roomKeyOf = (rid) => roomKeyFn(rid);
export const deleteRoomMsg = async (rid, m, byMod) => { await updateDoc(doc(db, "rooms", rid, "messages", m.id), { ...delFields(), delBy: byMod ? "mod" : "self", ...(byMod ? { modBy: uidNow() } : {}) }); if (m.raw.media) await deleteDoc(doc(db, "media", m.raw.media)).catch(() => {}); };
export async function editRoomMsg(rid, m, text) {
  const key = await roomKeyFn(rid)(); const { ct, iv } = await seal(key, payload({ text, reply: m.reply, fwd: m.fwd }));
  await updateDoc(doc(db, "rooms", rid, "messages", m.id), { ct, iv, editedAt: Date.now() });
}
export const reactRoom = (rid, m, e) => toggleReaction(doc(db, "rooms", rid, "messages", m.id), m, e);
export const reportRoomMsg = (rid, m, reason) => addDoc(collection(db, "reports"), { roomId: rid, msgId: m.id, sender: m.raw.sender, senderName: m.raw.name || "", reason, reporter: uidNow(), status: "baru", at: Date.now() });
/** Status centang grup: dibaca semua anggota lain = biru; dibaca sebagian = dua abu; terkirim = satu. */
export function roomStatus(m, members) {
  if (m.pending) return "pending";
  const others = members.filter((x) => x.id !== uidNow() && (x.joinedAt || 0) <= m.at);
  if (!others.length) return "sent";
  const readers = others.filter((x) => (x.readAt || 0) >= m.at).length;
  return readers === others.length ? "read" : readers > 0 ? "delivered" : "sent";
}
/** Ringkasan satu ruang untuk daftar: pesan terakhir (terdekripsi) dan jumlah belum dibaca. */
export async function roomSummary(rid) {
  const mem = await myMembership(rid);
  const last = await new Promise((res) => { const un = onSnapshot(query(roomMsgs(rid), orderBy("at"), limitToLast(1)), (s) => { un(); res(s.docs[0] || null); }, () => res(null)); });
  let text = "", at = 0, name = "";
  if (last) { const m = (await decryptRoom(rid, [last]).catch(() => [null]))[0]; at = last.data().at; name = last.data().sender === uidNow() ? "Kamu" : last.data().name; text = !m ? "" : m.type === "deleted" ? "Pesan dihapus" : m.locked ? "Pesan terenkripsi" : previewOf(m); }
  let unread = 0;
  if (mem) { try { unread = (await getCountFromServer(query(roomMsgs(rid), where("at", ">", mem.readAt || 0)))).data().count; } catch { unread = 0; } }
  return { member: !!mem, text, at, name, unread };
}
