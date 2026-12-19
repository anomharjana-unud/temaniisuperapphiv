// Lapisan data Firestore. Struktur koleksi dijelaskan di PANDUAN-SETUP.md (paket server).
import {
  db, auth, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, query, where, limit,
  onSnapshot, increment
} from "./firebase.js";
import { ymd, addDays } from "./util.js";
import { localize } from "./lang.js";
import { DEFAULTS } from "./defaults.js";

export const uid = () => auth.currentUser?.uid;
// Pendamping pengguna saat ini, disalin ke dokumen yang perlu dibaca pendamping (aturan keamanan memeriksanya).
export const CTX = { companionId: null, profile: null };
export const setContext = (p) => { CTX.profile = p; CTX.companionId = p?.companionId || null; };
const cid = () => CTX.companionId || null;
/** Statistik agregat minimal (hanya admin yang bisa membaca) untuk menu Laporan. */
export const stat = (data) => uid() && setDoc(doc(db, "stats", uid()), { ...data, updatedAt: Date.now() }, { merge: true }).catch(() => {});
const U = (u = uid()) => doc(db, "users", u);
const sub = (name, u = uid()) => collection(db, "users", u, name);
const list = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
/** dir = -1: terbaru/terbesar dulu (bawaan); dir = 1: terkecil dulu. */
const sortBy = (arr, k, dir = -1) => arr.sort((a, b) => { const x = a[k] ?? 0, y = b[k] ?? 0; return x > y ? dir : x < y ? -dir : 0; });
export const USER_SUBS = ["doses", "meds", "labs", "visits", "symptoms", "screenings", "checkins", "conditions", "measures", "plans", "records"];

// ---------- profil ----------
export async function getProfile(u = uid()) { const s = await getDoc(U(u)); return s.exists() ? { id: s.id, ...s.data() } : null; }
export const saveProfile = (data, u = uid()) => setDoc(U(u), data, { merge: true });
export const touch = () => { if (!uid()) return; import("./usage.js").then((m) => m.trackActive()).catch(() => {}); updateDoc(U(), { lastSeen: Date.now() }).catch(() => {});
  const p = CTX.profile || {}; if (p.role === "user") stat({ lastSeen: Date.now(), city: p.city || "", hivStatus: p.hivStatus || "", createdAt: p.createdAt || null, keyPop: p.keyPop || [], pregnant: !!p.pregnancy?.active }); };

// ---------- obat & dosis ----------
export async function getMed(kind = "arv", u = uid()) { const s = await getDoc(doc(db, "users", u, "meds", kind)); return s.exists() ? { id: kind, ...s.data() } : null; }
/** Semua obat pengguna, termasuk yang ditambahkan sendiri (id m_*). */
export const listMeds = (u = uid()) => list(sub("meds", u));
export const deleteMed = (kind) => deleteDoc(doc(db, "users", uid(), "meds", kind));
export const saveMed = (kind, data) => setDoc(doc(db, "users", uid(), "meds", kind), { ...data, updatedAt: Date.now() }, { merge: true });
export const changeStock = (kind, delta) => updateDoc(doc(db, "users", uid(), "meds", kind), { stock: increment(delta) }).catch(() => {});
export async function listDoses(sinceDays = 60, u = uid()) {
  const since = ymd(addDays(new Date(), -sinceDays));
  return sortBy(await list(query(sub("doses", u), where("date", ">=", since))), "date", 1);
}
export const doseId = (date, kind, slot) => `${date}_${kind}_${slot}`;
export const setDose = (date, kind, slot, data) => setDoc(doc(db, "users", uid(), "doses", doseId(date, kind, slot)), { date, kind, slot, ...data, at: Date.now() });
export const removeDose = (date, kind, slot) => deleteDoc(doc(db, "users", uid(), "doses", doseId(date, kind, slot)));

// ---------- catatan kesehatan ----------
export const addItem = (col, data, u = uid()) => {
  if (col === "screenings" && u === uid()) countScreening(data);
  return addDoc(sub(col, u), { ...data, at: Date.now(), by: uid() });
};
/** Penghitung skrining bawaan tanpa identitas: hanya "berapa kali diisi" dan "berapa yang perlu tindak lanjut". */
function countScreening(d) {
  const flag = { risiko: d.level === "tinggi", tb: d.positive, srq20: d.positive, ims: (d.items || []).some((x) => x !== "risiko"), tes: d.result === "reaktif", qol: false, sifilis: d.result === "reaktif", hepb: d.positive, ptm: d.positive, paru: d.positive, kanker: d.positive }[d.type]; if (flag === undefined) return;
  setDoc(doc(db, "instrumentStats", "b-" + d.type), { done: increment(1), ...(flag ? { flag: increment(1) } : {}) }, { merge: true }).catch(() => {});
}
export const updateItem = (col, id, data, u = uid()) => updateDoc(doc(db, "users", u, col, id), data);
export const deleteItem = (col, id, u = uid()) => deleteDoc(doc(db, "users", u, col, id));
export async function listItems(col, u = uid(), max = 200) { return sortBy(await list(query(sub(col, u), limit(max))), "at"); }
export async function latestScreening(type, u = uid()) { return sortBy(await list(query(sub("screenings", u), where("type", "==", type))), "at")[0] || null; }
export async function listScreenings(type, u = uid()) { return sortBy(await list(query(sub("screenings", u), where("type", "==", type))), "at"); }

// ---------- rencana pendampingan, hasil ukur, rencana aksi ----------
export const listConditions = (u = uid()) => list(sub("conditions", u));
export async function getCondition(code, u = uid()) { const s = await getDoc(doc(db, "users", u, "conditions", code)); return s.exists() ? { id: code, ...s.data() } : null; }
/** Menimpa seluruh isi (bukan menggabung), agar centang yang dibatalkan benar-benar hilang. */
export const saveCondition = (code, { id, ...data }) => setDoc(doc(db, "users", uid(), "conditions", code), { ...data, updatedAt: Date.now() });
export const deleteCondition = (code) => deleteDoc(doc(db, "users", uid(), "conditions", code));
export async function getPlan(id) { const s = await getDoc(doc(db, "users", uid(), "plans", id)); return s.exists() ? { id, ...s.data() } : null; }
export const savePlan = (id, data) => setDoc(doc(db, "users", uid(), "plans", id), { ...data, updatedAt: Date.now() }, { merge: true });

// ---------- check-in ----------
export const setCheckin = (data, date = ymd()) => setDoc(doc(db, "users", uid(), "checkins", date), { ...data, date, at: Date.now() }, { merge: true });
export async function getCheckin(date = ymd()) { const s = await getDoc(doc(db, "users", uid(), "checkins", date)); return s.exists() ? s.data() : {}; }
/** Check-in harian yang berisi perasaan, dalam rentang `days` hari terakhir. */
export async function listMoodCheckins(days = 400) { return (await list(query(sub("checkins"), where("date", ">=", ymd(addDays(new Date(), -days)))))).filter((x) => x.mood != null && x.mood !== ""); }
export async function listCheckins(u = uid()) { return (await list(query(sub("checkins", u), where("date", ">=", ymd(addDays(new Date(), -400)))))).map((x) => x.date); }

// ---------- chat dengan pendamping ----------
const msgs = (u) => collection(db, "chats", u, "messages");
// Ringkasan percakapan di chats/{uid}: penghitung belum dibaca untuk kedua sisi, waktu pesan terakhir, dan tanda prioritas.
export const chatMeta = (u) => doc(db, "chats", u);
export async function sendMessage(u, text, from, extra = {}) {
  const t = String(text).slice(0, 2000), now = Date.now();
  const ref = await addDoc(msgs(u), { text: t, from, sender: uid(), at: now, ...extra });
  const meta = { companionId: from === "user" ? CTX.companionId : uid(), lastAt: now, lastFrom: from, lastPreview: t.slice(0, 80),
    [from === "user" ? "staffUnread" : "userUnread"]: increment(1), [from === "user" ? "userUnread" : "staffUnread"]: 0,
    [from === "user" ? "userReadAt" : "staffReadAt"]: now };
  if (extra.priority) meta.priorityAt = now;
  await setDoc(chatMeta(u), meta, { merge: true }).catch((e) => console.warn("chat meta", e));
  return ref;
}
/** Tandai percakapan sudah dibaca oleh "user" atau "staff". */
export const markChatRead = (u, who) => setDoc(chatMeta(u), { [who + "Unread"]: 0, [who + "ReadAt"]: Date.now() }, { merge: true }).catch(() => {});
export const watchChatMeta = (u, cb) => onSnapshot(chatMeta(u), (s) => cb(s.exists() ? s.data() : null), () => cb(null));
export const watchMyChats = (cb) => onSnapshot(query(collection(db, "chats"), where("companionId", "==", uid())), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => cb([]));
export const listMyChats = () => list(query(collection(db, "chats"), where("companionId", "==", uid()))).catch(() => []);
export const watchMessages = (u, cb) => onSnapshot(query(msgs(u), limit(300)), (s) => cb(sortBy(s.docs.map((d) => ({ id: d.id, ...d.data() })), "at", 1)));
export async function lastMessage(u) { return sortBy(await list(query(msgs(u), limit(300))), "at")[0] || null; }

// ---------- tanda risiko & permintaan ----------
export const raiseFlag = (type, level, note = "") => addDoc(collection(db, "flags"), { uid: uid(), companionId: cid(), type, level, note, resolved: false, at: Date.now() });
export const request = (type, data) => addDoc(collection(db, "requests"), { uid: uid(), companionId: cid(), type, status: "baru", at: Date.now(), ...data });
export async function myRequests(type) { return sortBy(await list(query(collection(db, "requests"), where("uid", "==", uid()), where("type", "==", type))), "at"); }

// ---------- layanan, konten ----------
async function withDefault(col, key) {
  try { const r = await list(collection(db, col)); return localize(r.length ? r : DEFAULTS[key]); } catch { return localize(DEFAULTS[key]); }
}
/** Direktori dibaca dari paket terbitan (1–3 baca); bila belum diterbitkan, dari koleksi services. */
export async function listServices() {
  try { const p = await list(collection(db, "servicePacks")); if (p.length) return localize(p.flatMap((x) => x.items || [])).filter((s) => s.active !== false); } catch { /* lanjut ke koleksi */ }
  return (await withDefault("services", "services")).filter((s) => s.active !== false);
}
export const listInstruments = async () => sortBy(localize(await list(collection(db, "instruments")).catch(() => [])).filter((x) => x.active), "order", 1);
/** Instrumen aktif yang cocok dengan pengguna ini. */
export const forAudience = (x, p) => !x.audience || x.audience === "semua" || (x.audience === "hiv" ? ["positif", "baru"].includes(p?.hivStatus) : !["positif", "baru"].includes(p?.hivStatus));
export async function getSetting(id) { try { const s = await getDoc(doc(db, "settings", id)); return s.exists() ? s.data() : {}; } catch { return {}; } }
export const listContent = async () => sortBy((await withDefault("content", "content")).filter((c) => c.active !== false), "order", 1);
/** Sorotan beranda yang aktif dan dalam rentang tanggal tayang. */
export async function listHighlights() {
  const today = new Date().toISOString().slice(0, 10);
  return sortBy((await withDefault("highlights", "highlights")).filter((h) => h.active !== false && (!h.start || h.start <= today) && (!h.end || h.end >= today)), "order", 1);
}
export const listQuiz = () => withDefault("quiz", "quiz");
export const listFaq = () => withDefault("faq", "faq");
export const listRooms = async () => sortBy(await withDefault("rooms", "rooms"), "order", 1);
export const listRewards = async () => (await withDefault("rewards", "rewards")).filter((r) => r.active !== false);
export const listQol = async () => sortBy(await withDefault("qol", "qol"), "order", 1);
export const addBooking = (data) => addDoc(collection(db, "bookings"), { uid: uid(), companionId: cid(), status: "baru", at: Date.now(), ...data });
export async function myBookings() { return sortBy(await list(query(collection(db, "bookings"), where("uid", "==", uid()))), "at"); }

// ---------- komunitas ----------
export async function listPosts(roomId) { return sortBy(await list(query(collection(db, "posts"), where("roomId", "==", roomId), where("parentId", "==", ""), where("hidden", "==", false), limit(100))), "at"); }
export async function listReplies(pid) { return sortBy(await list(query(collection(db, "posts"), where("parentId", "==", pid), where("hidden", "==", false), limit(200))), "at", 1); }
export async function getPost(pid) { const s = await getDoc(doc(db, "posts", pid)); return s.exists() ? { id: s.id, ...s.data() } : null; }
export const addPost = (data) => addDoc(collection(db, "posts"), { authorUid: uid(), hidden: false, parentId: "", at: Date.now(), ...data });
export const reportPost = (postId, reason) => addDoc(collection(db, "reports"), { postId, reason, reporter: uid(), status: "baru", at: Date.now() });
export async function supportCount(pid) { return (await getDocs(collection(db, "posts", pid, "supports"))).size; }
export async function toggleSupport(pid) {
  const r = doc(db, "posts", pid, "supports", uid()); const s = await getDoc(r);
  if (s.exists()) { await deleteDoc(r); return false; } await setDoc(r, { at: Date.now() }); return true;
}

// ---------- poin & undangan ----------
export const claimPoints = (action, evidence) => addDoc(collection(db, "claims"), { uid: uid(), companionId: cid(), action, evidence: String(evidence).slice(0, 40), status: "menunggu", points: 0, at: Date.now() });
export async function myClaims(u = uid()) { return sortBy(await list(query(collection(db, "claims"), where("uid", "==", u))), "at"); }
export async function myRedemptions() { return sortBy(await list(query(collection(db, "redemptions"), where("uid", "==", uid()))), "at"); }
export const redeem = (reward) => addDoc(collection(db, "redemptions"), { uid: uid(), companionId: cid(), rewardId: reward.id, name: reward.name, cost: reward.cost, status: "menunggu", at: Date.now() });
export async function balance() {
  const [c, r] = await Promise.all([myClaims(), myRedemptions()]);
  const earned = c.filter((x) => x.status === "disetujui").reduce((s, x) => s + (x.points || 0), 0);
  const spent = r.filter((x) => x.status !== "ditolak").reduce((s, x) => s + (x.cost || 0), 0);
  return { earned, spent, balance: earned - spent, claims: c, redemptions: r };
}
export async function myInvite() {
  const r = await list(query(collection(db, "invites"), where("owner", "==", uid())));
  return r[0] || null;
}
export const createInvite = (codeStr) => setDoc(doc(db, "invites", codeStr), { owner: uid(), at: Date.now(), expires: Date.now() + 30 * 864e5 });
export async function inviteUses(codeStr) { return list(collection(db, "invites", codeStr, "uses")); }
export async function useInvite(codeStr) {
  const s = await getDoc(doc(db, "invites", codeStr)); if (!s.exists()) return false;
  await setDoc(doc(db, "invites", codeStr, "uses", uid()), { at: Date.now(), tested: false }); return true;
}

// ---------- pendamping ----------
export async function companionByCode(c) { const s = await getDoc(doc(db, "companionCodes", String(c).trim())); return s.exists() ? s.data() : null; }
export const logAccess = (subjectUid, what, viewerName = "") => addDoc(collection(db, "accessLogs"), { subjectUid, viewer: uid(), viewerName, what, at: Date.now() });
export async function myAccessLogs() { return sortBy(await list(query(collection(db, "accessLogs"), where("subjectUid", "==", uid()), limit(100))), "at"); }

// ---------- hapus akun ----------
export async function deleteAllMyData() {
  const u = uid();
  for (const c of USER_SUBS) for (const d of (await getDocs(sub(c, u))).docs) await deleteDoc(d.ref);
  for (const d of (await getDocs(msgs(u))).docs) await deleteDoc(d.ref).catch(() => {});
  for (const col of ["claims", "redemptions", "requests", "bookings", "flags"])
    for (const d of (await getDocs(query(collection(db, col), where("uid", "==", u)))).docs) await deleteDoc(d.ref).catch(() => {});
  for (const d of (await getDocs(query(collection(db, "pushSubs"), where("uid", "==", u))).catch(() => ({ docs: [] }))).docs) await deleteDoc(d.ref).catch(() => {});
  // masukan, penilaian, dan jawaban studi ikut ditarik
  await import("./study.js").then(async (m) => m.withdraw(await m.myOwned())).catch(() => {});
  await deleteDoc(doc(db, "appRatings", u)).catch(() => {}); await deleteDoc(doc(db, "users", u, "private", "research")).catch(() => {});
  await deleteDoc(doc(db, "stats", u)).catch(() => {});
  await deleteDoc(chatMeta(u)).catch(() => {});
  // v8: izin akses layanan, kode kunjungan, permintaan pendamping, pendaftaran layanan/pendamping yang belum disetujui
  for (const col of ["consents", "visitCodes"]) for (const d of (await getDocs(query(collection(db, col), where("uid", "==", u))).catch(() => ({ docs: [] }))).docs) { await deleteDoc(doc(db, col, d.id, "clinical", "summary")).catch(() => {}); await deleteDoc(d.ref).catch(() => {}); }
  for (const col of ["companionRequests", "facilityApps", "companionApps"]) await deleteDoc(doc(db, col, u)).catch(() => {});
  // foto terenkripsi milik sendiri, serta keanggotaan & kunci grup komunitas
  for (const d of (await getDocs(query(collection(db, "media"), where("owner", "==", u))).catch(() => ({ docs: [] }))).docs) await deleteDoc(d.ref).catch(() => {});
  for (const r of await listRooms().catch(() => [])) { await deleteDoc(doc(db, "rooms", r.id, "keys", u)).catch(() => {}); await deleteDoc(doc(db, "rooms", r.id, "members", u)).catch(() => {}); }
  await deleteDoc(U(u));
}
export async function exportMyData() {
  const u = uid(), out = { profile: await getProfile(u) };
  for (const c of USER_SUBS) out[c] = await listItems(c, u, 1000);
  const r = await getDoc(doc(db, "appRatings", u)).catch(() => null); if (r?.exists()) out.appRating = r.data();
  out.consents = await list(query(collection(db, "consents"), where("uid", "==", u))).catch(() => []);
  out.bookings = await list(query(collection(db, "bookings"), where("uid", "==", u))).catch(() => []);
  return out;
}

export { db, doc, collection, query, where, getDocs, getDoc, setDoc, updateDoc, deleteDoc, addDoc, list, sortBy, limit, onSnapshot };
