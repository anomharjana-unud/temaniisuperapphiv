// Layanan Premium: katalog & tarif, nakes/mitra, pesanan, pembayaran (lewat Worker + Mayar), ulasan, saldo & penarikan.
import { LOC } from "./lang.js";
import { db, auth, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, query, where, limit, onSnapshot } from "./firebase.js";
import { APP } from "./config.js";
import { wrapKeyFor, unwrapKey, sealBytes, openBytes, keysReady } from "./crypto.js";

const uid = () => auth.currentUser?.uid;
const list = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
export const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString(LOC);

// ---------- jenis mitra ----------
export const PRAKTIK = [["dokter", "Dokter umum"], ["dokter_sp", "Dokter spesialis"], ["dokter_gigi", "Dokter gigi"], ["psikolog", "Psikolog klinis"], ["perawat", "Perawat"],
  ["bidan", "Bidan"], ["apoteker", "Apoteker"], ["gizi", "Ahli gizi / dietisien"], ["fisioterapis", "Fisioterapis"], ["konselor", "Konselor HIV/adiksi bersertifikat"]];
export const INSTITUSI = [["klinik_pratama", "Klinik pratama"], ["klinik_utama", "Klinik utama"], ["rs", "Rumah sakit"], ["puskesmas", "Puskesmas"], ["lab", "Laboratorium klinik"],
  ["apotek", "Apotek"], ["komunitas", "Komunitas / KDS"], ["lsm", "LSM / NGO / Yayasan"]];
export const KIND = Object.fromEntries([...PRAKTIK, ...INSTITUSI]);
const ALL_MED = ["dokter", "dokter_sp", "klinik_pratama", "klinik_utama", "rs", "puskesmas"];

// Contoh katalog bila admin belum mengisi. Tarif hanya contoh; admin menetapkan tarif standar.
export const CATALOG_DEFAULT = [
  { id: "konsul-hiv", order: 1, name: "Konsultasi HIV & ARV", mode: "chat", duration: 30, price: 50000, kinds: ALL_MED, desc: "Tanya jawab seputar HIV, ARV, efek samping, dan hasil lab." },
  { id: "konsul-prep", order: 2, name: "Konsultasi PrEP & PEP", mode: "chat", duration: 20, price: 40000, kinds: ALL_MED, desc: "Apakah PrEP/PEP cocok untukmu dan cara memulainya." },
  { id: "konsul-ims", order: 3, name: "Konsultasi IMS", mode: "chat", duration: 30, price: 50000, kinds: [...ALL_MED, "dokter_sp"], desc: "Keluhan di kelamin, anus, atau mulut; kapan perlu periksa." },
  { id: "konsul-umum", order: 4, name: "Konsultasi dokter umum", mode: "chat", duration: 30, price: 35000, kinds: ALL_MED, desc: "Keluhan kesehatan umum." },
  { id: "psikolog", order: 5, name: "Konseling psikologis", mode: "chat", duration: 45, price: 100000, kinds: ["psikolog"], desc: "Cemas, sedih, stres, stigma, atau masalah hubungan." },
  { id: "konselor", order: 6, name: "Konseling HIV & dukungan sebaya", mode: "chat", duration: 45, price: 25000, kinds: ["konselor", "komunitas", "lsm"], desc: "Didampingi konselor terlatih, tanpa menghakimi." },
  { id: "bidan", order: 7, name: "Konsultasi kehamilan & PPIA", mode: "chat", duration: 30, price: 40000, kinds: ["bidan", "dokter_sp"], desc: "Kehamilan, persalinan, dan mencegah penularan ke bayi." },
  { id: "gizi", order: 8, name: "Konsultasi gizi", mode: "chat", duration: 30, price: 40000, kinds: ["gizi"], desc: "Pola makan sehat selama pengobatan." },
  { id: "gigi", order: 9, name: "Konsultasi gigi & mulut", mode: "chat", duration: 20, price: 35000, kinds: ["dokter_gigi"], desc: "Sariawan, gusi, dan kesehatan mulut." },
  { id: "apoteker", order: 10, name: "Konsultasi obat", mode: "chat", duration: 20, price: 25000, kinds: ["apoteker", "apotek"], desc: "Interaksi obat, cara minum, dan efek samping." },
  { id: "visit-tes", order: 11, name: "Tes HIV & konseling di klinik", mode: "visit", duration: 60, price: 75000, kinds: ["klinik_pratama", "klinik_utama", "rs", "puskesmas", "lab", "lsm"], desc: "Datang ke klinik pada jadwal yang disepakati." },
  { id: "visit-dokter", order: 12, name: "Kunjungan dokter (tatap muka)", mode: "visit", duration: 30, price: 100000, kinds: ALL_MED, desc: "Pemeriksaan langsung di tempat praktik." },
  { id: "homecare", order: 13, name: "Perawatan di rumah", mode: "visit", duration: 60, price: 150000, kinds: ["perawat", "bidan"], desc: "Perawat/bidan datang ke rumah sesuai jadwal." },
  { id: "lab-vl", order: 14, name: "Pemeriksaan laboratorium", mode: "visit", duration: 30, price: 350000, kinds: ["lab", "rs", "klinik_utama"], desc: "Viral load, CD4, atau tes lain sesuai rujukan." }
];
export const MODE = { chat: "Chat", visit: "Tatap muka" };

// ---------- pengaturan ----------
export const PREMIUM_DEFAULT = { feePct: 5, minPayout: 100000, payoutFee: 5000, respondSec: 180, payExpireMin: 60, active: true };
export async function getPremiumSettings() {
  try { const s = await getDoc(doc(db, "settings", "premium")); return { ...PREMIUM_DEFAULT, ...(s.exists() ? s.data() : {}) }; } catch { return { ...PREMIUM_DEFAULT }; }
}
export const savePremiumSettings = (d) => setDoc(doc(db, "settings", "premium"), d, { merge: true });

// ---------- katalog ----------
export async function listCatalog({ all = false } = {}) {
  let c = []; try { c = await list(collection(db, "catalog")); } catch {}
  if (!c.length) c = CATALOG_DEFAULT.map((x) => ({ ...x, sample: true }));
  return c.filter((x) => all || x.active !== false).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

// ---------- nakes ----------
export const isOnline = (p) => !!p?.online && Date.now() - (p.lastSeen || 0) < 180000;
export async function listProviders() {
  const ps = (await list(query(collection(db, "providers"), where("active", "==", true))).catch(() => []));
  await Promise.all(ps.map(async (p) => { p.services = (await listServices(p.id)).filter((s) => s.status === "approved"); }));
  return ps;
}
export async function getProvider(id) { const s = await getDoc(doc(db, "providers", id)); return s.exists() ? { id: s.id, ...s.data() } : null; }
export const watchProvider = (id, cb) => onSnapshot(doc(db, "providers", id), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null));
export const listServices = (pid) => list(collection(db, "providers", pid, "services")).catch(() => []);
export async function reviewsOf(pid) { return (await list(query(collection(db, "reviews"), where("providerId", "==", pid), limit(200))).catch(() => [])).filter((r) => !r.hidden).sort((a, b) => b.at - a.at); }
export const ratingOf = (rv) => (rv.length ? { avg: rv.reduce((a, r) => a + r.stars, 0) / rv.length, n: rv.length } : { avg: 0, n: 0 });

// ---------- pesanan ----------
const ORD = "orders";
export const watchOrder = (id, cb) => onSnapshot(doc(db, ORD, id), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null));
export const watchMyOrders = (cb) => onSnapshot(query(collection(db, ORD), where("userId", "==", uid())), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt)), () => cb([]));
export const watchProviderOrders = (cb, u = uid()) => onSnapshot(query(collection(db, ORD), where("providerId", "==", u)), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt)), () => cb([]));
export const watchIncoming = (cb, u = uid()) => onSnapshot(query(collection(db, ORD), where("providerId", "==", u), where("status", "==", "requested")), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => cb([]));
export const ACTIVE = ["requested", "accepted", "paid"];
export const STATUS_LABEL = { requested: "Menunggu nakes", accepted: "Menunggu pembayaran", paid: "Konsultasi berjalan", completed: "Selesai", declined: "Ditolak nakes",
  expired: "Tidak direspons", no_provider: "Belum ada nakes online", cancelled: "Dibatalkan", refunded: "Dana dikembalikan" };

/** Buat pesanan ke nakes tertentu. */
export async function createOrder({ provider, service, alias, schedule = "", auto = false, respondSec = 180 }) {
  const now = Date.now();
  const ref = await addDoc(collection(db, ORD), {
    userId: uid(), alias: String(alias || "Pasien").slice(0, 40), providerId: provider.id, serviceId: service.id, catalogId: service.catalogId || "",
    svcName: service.name, mode: service.mode, price: service.price, duration: service.duration || 30, status: "requested",
    tried: [provider.id], deadline: now + respondSec * 1000, createdAt: now, schedule: String(schedule || "").slice(0, 120), auto: !!auto
  });
  ping(ref.id);
  return ref.id;
}
/** Cari nakes online lain yang menawarkan layanan katalog yang sama (rating tertinggi dulu). */
export async function findNext(catalogId, exclude = []) {
  const ps = await listProviders();
  const cands = ps.filter((p) => isOnline(p) && !exclude.includes(p.id) && p.id !== uid())
    .map((p) => ({ p, s: p.services.find((s) => s.catalogId === catalogId) })).filter((x) => x.s);
  for (const c of cands) c.r = ratingOf(await reviewsOf(c.p.id)).avg;
  cands.sort((a, b) => b.r - a.r || (b.p.lastSeen || 0) - (a.p.lastSeen || 0));
  return cands[0] || null;
}
/** Pesanan tidak direspons/ditolak: alihkan otomatis ke nakes online lain. */
export async function reassign(o, respondSec = 180) {
  const next = await findNext(o.catalogId, o.tried || []);
  if (!next) { await updateDoc(doc(db, ORD, o.id), { status: "no_provider", endedAt: Date.now() }); return null; }
  await updateDoc(doc(db, ORD, o.id), { status: "requested", providerId: next.p.id, serviceId: next.s.id, price: next.s.price, svcName: next.s.name, duration: next.s.duration || 30,
    tried: [...(o.tried || []), next.p.id].slice(-20), deadline: Date.now() + respondSec * 1000 });
  ping(o.id);
  return next.p;
}
// Notifikasi push netral ke pihak lain dalam pesanan.
const ping = (id) => import("./reminders.js").then((m) => m.notifyPeer("order", id)).catch(() => {});
export const acceptOrder = (id, extra = {}) => updateDoc(doc(db, ORD, id), { status: "accepted", acceptedAt: Date.now(), ...extra }).then(() => ping(id));
export const declineOrder = (id) => updateDoc(doc(db, ORD, id), { status: "declined", declinedAt: Date.now() }).then(() => ping(id));
export const cancelOrder = (id, reason = "") => updateDoc(doc(db, ORD, id), { status: "cancelled", endedAt: Date.now(), reason: String(reason).slice(0, 200) });
export const completeOrder = (id) => updateDoc(doc(db, ORD, id), { status: "completed", completedAt: Date.now(), completedBy: uid() });
export async function rateOrder(o, stars, text, alias, tags = []) {
  await setDoc(doc(db, "reviews", o.id), { providerId: o.providerId, stars: Math.round(stars), text: String(text || "").slice(0, 500), alias: String(alias || "Pasien").slice(0, 40), svcName: o.svcName, tags: tags.slice(0, 8).map((t) => String(t).slice(0, 40)), at: Date.now() });
  await updateDoc(doc(db, ORD, o.id), { rated: true });
}

// ---------- Worker (pembayaran & penarikan) ----------
export const payConfigured = () => !!APP.ai?.endpoint;
async function worker(path, body) {
  if (!payConfigured()) throw Object.assign(new Error("Pembayaran belum dikonfigurasi"), { code: "not_configured" });
  const token = await auth.currentUser?.getIdToken();
  const r = await fetch(APP.ai.endpoint.replace(/\/$/, "") + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.detail || j.error || "Gagal"), { code: j.error || "error" });
  return j;
}
export const payCreate = (orderId) => worker("/pay/create", { orderId });
export const payCheck = (orderId) => worker("/pay/check", { orderId });
export const requestPayout = (amount) => worker("/payout/request", { amount });

// ---------- saldo mitra ----------
export function balanceOf(orders, payouts) {
  const sum = (a, f) => a.reduce((t, x) => t + Number(f(x) || 0), 0);
  const done = orders.filter((o) => o.status === "completed"), running = orders.filter((o) => o.status === "paid");
  const earned = sum(done, (o) => o.net), pending = sum(running, (o) => o.net ?? o.price * 0.95);
  const withdrawn = sum(payouts.filter((p) => p.status !== "rejected"), (p) => p.amount);
  return { earned, pending, withdrawn, available: earned - withdrawn, gross: sum(done, (o) => o.price), fees: sum(done, (o) => o.fee) };
}
export const watchPayouts = (cb, u = uid()) => onSnapshot(query(collection(db, "payouts"), where("providerId", "==", u)), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.requestedAt - a.requestedAt)), () => cb([]));

// ---------- pendaftaran mitra ----------
export async function getPartner(u = uid()) { try { const s = await getDoc(doc(db, "partners", u)); return s.exists() ? { id: s.id, ...s.data() } : null; } catch { return null; } }
export const savePartner = (data, u = uid()) => setDoc(doc(db, "partners", u), { ...data, updatedAt: Date.now() }, { merge: true });
export async function adminUids() { try { const s = await getDoc(doc(db, "settings", "admins")); return s.exists() ? s.data().uids || [] : []; } catch { return []; } }

/** Unggah dokumen verifikasi: dikompres (gambar), dienkripsi AES-GCM, kuncinya dibungkus untuk pemilik & setiap admin. */
export async function uploadPartnerDoc(file, kind) {
  if (!keysReady()) throw new Error("Kunci enkripsi belum siap. Masuk ulang lalu coba lagi.");
  let bytes, mime = file.type || "application/octet-stream";
  if (/^image\//.test(mime)) { const r = await compressDoc(file); bytes = r.bytes; mime = "image/jpeg"; }
  else if (mime === "application/pdf") { if (file.size > 700000) throw new Error("PDF maksimal 700 KB. Foto dokumennya saja agar lebih kecil."); bytes = new Uint8Array(await file.arrayBuffer()); }
  else throw new Error("Unggah foto (JPG/PNG) atau PDF.");
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  const { ct, iv } = await sealBytes(key, bytes);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const label = "pdoc:" + id, wrap = {};
  for (const u of [...new Set([uid(), ...(await adminUids())])]) { try { wrap[u] = await wrapKeyFor(u, label, raw); } catch {} }
  if (Object.keys(wrap).length < 2) throw new Error("Admin belum siap menerima dokumen. Coba lagi nanti atau hubungi admin.");
  await setDoc(doc(db, "partnerDocs", id), { owner: uid(), kind, name: String(file.name || kind).slice(0, 80), mime, size: bytes.length, ct, iv, wrap, at: Date.now() });
  return { id, kind, name: file.name, mime, size: bytes.length, at: Date.now() };
}
async function compressDoc(file) {
  const bmp = await createImageBitmap(file);
  for (const [side, q] of [[1800, 0.82], [1500, 0.78], [1200, 0.72], [1000, 0.66]]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height)); const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q)); if (blob.size <= 680000) return { bytes: new Uint8Array(await blob.arrayBuffer()) };
  }
  throw new Error("Foto terlalu besar.");
}
/** Buka dokumen (pemilik atau admin yang kuncinya dibungkus). Mengembalikan URL blob. */
export async function openPartnerDoc(id) {
  const s = await getDoc(doc(db, "partnerDocs", id)); if (!s.exists()) throw new Error("Dokumen tidak ditemukan");
  const d = s.data(); const w = d.wrap?.[uid()]; if (!w) throw new Error("Dokumen ini tidak dienkripsi untuk akunmu. Minta mitra mengunggah ulang.");
  const raw = await unwrapKey(d.owner, w, "pdoc:" + id);
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  return URL.createObjectURL(new Blob([await openBytes(key, d.ct, d.iv)], { type: d.mime }));
}
export const deletePartnerDoc = (id) => deleteDoc(doc(db, "partnerDocs", id)).catch(() => {});

// ---------- status online mitra (detak tiap 60 detik saat aplikasi terbuka) ----------
let hb = null, hbVis = null;
export async function setOnline(on) {
  stopHeartbeat();
  await updateDoc(doc(db, "providers", uid()), { online: !!on, lastSeen: Date.now() });
  if (on) {
    hbVis = () => { if (!document.hidden) updateDoc(doc(db, "providers", uid()), { lastSeen: Date.now() }).catch(() => {}); };
    hb = setInterval(hbVis, 60000);
    document.addEventListener("visibilitychange", hbVis);
  }
}
export function stopHeartbeat() { if (hb) clearInterval(hb); if (hbVis) document.removeEventListener("visibilitychange", hbVis); hb = null; hbVis = null; }
export const heartbeatOn = () => !!hb;
