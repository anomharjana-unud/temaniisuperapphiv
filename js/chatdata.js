// Data chat terenkripsi: percakapan pendamping (chats/{uid}) dan grup komunitas (rooms/{rid}).
// Server hanya menyimpan sandi (ct/iv) + metadata minimum (pengirim, waktu, jenis).
import { db, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, orderBy, limitToLast, onSnapshot, increment, deleteField, getCountFromServer, where } from "./firebase.js";
import { seal, open, sealBytes, openBytes, chatKeyForSend, chatKeyForMsg, roomKey, myKeyId } from "./crypto.js";

const uidNow = () => (window.__uid || null);
export const setUid = (u) => { window.__uid = u; };
const mediaCol = () => collection(db, "media");
const blobCache = new Map(); // mediaId → objectURL
const plainCache = new Map(); // id|ct → isi terdekripsi

// ---------- bersama ----------
async function decryptDoc(d, keyFn) {
  const m = d.data(); const base = { id: d.id, at: m.at || 0, raw: m, reactions: m.reactions || {}, priority: !!m.priority };
  if (m.type === "deleted") return { ...base, type: "deleted", delBy: m.delBy };
  if (!m.ct) return { ...base, type: "text", text: m.text || "", legacy: true }; // pesan lama sebelum E2EE
  const ck = d.id + "|" + m.ct.slice(0, 24);
  if (plainCache.has(ck)) return { ...base, ...plainCache.get(ck) };
  try {
    const key = await keyFn(m); const p = await open(key, m.ct, m.iv);
    const out = { type: m.type || "text", text: p.t || "", reply: p.r || null, img: p.im ? { ...p.im, mediaId: m.media } : null };
    plainCache.set(ck, out); return { ...base, ...out };
  } catch { return { ...base, type: "text", locked: true }; }
}
async function putMedia(key, image, scope) {
  if (image.bytes.length > 700000) throw new Error("too-big");
  const { ct, iv } = await sealBytes(key, image.bytes);
  const ref = doc(mediaCol());
  await setDoc(ref, { owner: uidNow(), ...scope, ct, iv, size: image.bytes.length, at: Date.now() });
  blobCache.set(ref.id, image.url);
  return ref.id;
}
async function getMedia(key, mediaId) {
  if (blobCache.has(mediaId)) return blobCache.get(mediaId);
  const s = await getDoc(doc(db, "media", mediaId)); if (!s.exists()) return null;
  const d = s.data(); const bytes = await openBytes(key, d.ct, d.iv);
  const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" })); blobCache.set(mediaId, url); return url;
}
const payload = ({ text, reply, image }) => ({ t: text || "", ...(reply ? { r: reply } : {}), ...(image ? { im: { th: image.thumb, w: image.w, h: image.h } } : {}) });
const preview = ({ text, image }) => (image ? "📷 Foto" + (text ? " · " + text : "") : String(text || "")).slice(0, 80);
export const toggleReaction = (ref, m, emoji) => updateDoc(ref, { [`reactions.${uidNow()}`]: m.reactions?.[uidNow()] === emoji ? deleteField() : emoji });

// ---------- percakapan pengguna ↔ pendamping ----------
const convCol = (u) => collection(db, "chats", u, "messages");
const convMeta = (u) => doc(db, "chats", u);
export function watchConversation(u, cb) {
  return onSnapshot(query(convCol(u), orderBy("at"), limitToLast(300)), { includeMetadataChanges: true }, (s) => cb(s.docs), (e) => { console.warn(e); cb([]); });
}
export async function decryptConversation(u, docs) {
  return Promise.all(docs.map(async (d) => ({ ...(await decryptDoc(d, (m) => chatKeyForMsg(u, m))), pending: d.metadata.hasPendingWrites })));
}
/** Kirim pesan. from = "user" | "pendamping"; peerUid = pendamping (bila user) atau user (bila pendamping). */
export async function sendConversation(u, from, peerUid, msg, { priority = false, companionId = null } = {}) {
  const k = await chatKeyForSend(u, peerUid, from === "user");
  const media = msg.image ? await putMedia(k.key, msg.image, { chat: u }) : null;
  const { ct, iv } = await seal(k.key, payload(msg));
  const now = Date.now();
  await addDoc(convCol(u), { from, sender: uidNow(), at: now, ct, iv, ku: k.ku, kc: k.kc, cu: k.cu, type: msg.image ? "img" : "text", ...(media ? { media } : {}), ...(priority ? { priority: true } : {}) });
  const pv = await seal(k.key, { p: preview(msg) });
  const meta = { companionId: from === "user" ? companionId : uidNow(), lastAt: now, lastFrom: from, lastCt: pv.ct, lastIv: pv.iv, lastKu: k.ku, lastKc: k.kc, lastCu: k.cu,
    [from === "user" ? "staffUnread" : "userUnread"]: increment(1), [from === "user" ? "userUnread" : "staffUnread"]: 0,
    [from === "user" ? "userReadAt" : "staffReadAt"]: now, [from === "user" ? "userTypingAt" : "staffTypingAt"]: 0 };
  if (priority) meta.priorityAt = now;
  await setDoc(convMeta(u), meta, { merge: true });
}
export async function conversationPreview(u, meta) {
  if (!meta?.lastCt) return meta?.lastPreview || "";
  try { const key = await chatKeyForMsg(u, { ku: meta.lastKu, kc: meta.lastKc, cu: meta.lastCu }); return (await open(key, meta.lastCt, meta.lastIv)).p; } catch { return "🔒 Pesan terenkripsi"; }
}
export const conversationImage = async (u, m) => getMedia(await chatKeyForMsg(u, m.raw), m.raw.media);
export const deleteConversationMsg = async (u, m) => { await updateDoc(doc(db, "chats", u, "messages", m.id), { type: "deleted", ct: deleteField(), iv: deleteField(), media: deleteField(), reactions: deleteField(), delAt: Date.now() }); if (m.raw.media) await deleteDoc(doc(db, "media", m.raw.media)).catch(() => {}); };
export const reactConversation = (u, m, e) => toggleReaction(doc(db, "chats", u, "messages", m.id), m, e);
export const setConvTyping = (u, who, on) => setDoc(convMeta(u), { [who + "TypingAt"]: on ? Date.now() : 0 }, { merge: true }).catch(() => {});
export const setConvDelivered = (u, who) => setDoc(convMeta(u), { [who + "DeliveredAt"]: Date.now() }, { merge: true }).catch(() => {});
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
export const watchRoom = (rid, cb) => onSnapshot(query(roomMsgs(rid), orderBy("at"), limitToLast(300)), { includeMetadataChanges: true }, (s) => cb(s.docs), (e) => { console.warn(e); cb([]); });
export const watchMembers = (rid, cb) => onSnapshot(collection(db, "rooms", rid, "members"), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => cb([]));
export const watchMyRoomKey = (rid, cb) => onSnapshot(doc(db, "rooms", rid, "keys", uidNow()), (s) => cb(s.exists()), () => cb(false));
export const watchRoomRequests = (rid, cb) => onSnapshot(collection(db, "rooms", rid, "requests"), (s) => cb(s.size), () => {});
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
  const media = msg.image ? await putMedia(rk.key, msg.image, { room: rid }) : null;
  const { ct, iv } = await seal(rk.key, payload(msg));
  await addDoc(roomMsgs(rid), { sender: uidNow(), name: String(name).slice(0, 40), staff: !!staff, at: Date.now(), ct, iv, v: rk.v, type: msg.image ? "img" : "text", ...(media ? { media } : {}) });
  setRoomRead(rid);
}
export const roomImage = async (rid, m) => { const rk = await roomKey(rid); return rk ? getMedia(rk.key, m.raw.media) : null; };
export const deleteRoomMsg = async (rid, m, byMod) => { await updateDoc(doc(db, "rooms", rid, "messages", m.id), { type: "deleted", delBy: byMod ? "mod" : "self", ct: deleteField(), iv: deleteField(), media: deleteField(), reactions: deleteField(), delAt: Date.now(), ...(byMod ? { modBy: uidNow() } : {}) }); if (m.raw.media) await deleteDoc(doc(db, "media", m.raw.media)).catch(() => {}); };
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
  if (last) { const m = (await decryptRoom(rid, [last]).catch(() => [null]))[0]; at = last.data().at; name = last.data().sender === uidNow() ? "Kamu" : last.data().name; text = !m ? "" : m.type === "deleted" ? "🚫 Pesan dihapus" : m.locked ? "🔒 Pesan terenkripsi" : m.img ? "📷 Foto" + (m.text ? " · " + m.text : "") : m.text; }
  let unread = 0;
  if (mem) { try { unread = (await getCountFromServer(query(roomMsgs(rid), where("at", ">", mem.readAt || 0)))).data().count; } catch { unread = 0; } }
  return { member: !!mem, text, at, name, unread };
}
