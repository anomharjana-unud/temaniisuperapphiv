// Layanan kesehatan (fasyankes) di Temanii: akun layanan & petugasnya, kode kunjungan/QR, izin akses data
// pasien (consent), antrean, dan catatan pemeriksaan (rekam medis elektronik ringkas + catatan kesehatan pribadi).
// Prinsip: layanan hanya membaca data pasien yang (1) menyerahkan kode kunjungan/QR ke layanan itu dan
// (2) mengizinkan jenis data tersebut. Izin bisa dicabut pasien kapan saja. Aturan Firestore menegakkannya.
import {
  db, auth, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, query, where, limit, onSnapshot, runTransaction, writeBatch
} from "./firebase.js";
import { code as rnd, ymd, addDays } from "./util.js";
import { notifyPeer } from "./reminders.js";

const uid = () => auth.currentUser?.uid;
const list = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const byAt = (a, b) => (b.at || 0) - (a.at || 0);

// ---------- daftar pilihan ----------
export const FAC_KINDS = [["puskesmas", "Puskesmas"], ["klinik_pratama", "Klinik pratama"], ["klinik_utama", "Klinik utama"], ["rs", "Rumah sakit"], ["lab", "Laboratorium klinik"],
  ["apotek", "Apotek"], ["praktik", "Praktik mandiri dokter/bidan"], ["lsm", "Layanan komunitas / LSM"]];
export const FAC_KIND = Object.fromEntries(FAC_KINDS);
export const ROLES = [["pengelola", "Pengelola layanan"], ["resepsionis", "Petugas pendaftaran"], ["dokter", "Dokter"], ["perawat", "Perawat"], ["bidan", "Bidan"],
  ["apoteker", "Apoteker / farmasi"], ["analis", "Analis laboratorium"], ["konselor", "Konselor"], ["nakes", "Tenaga kesehatan lain"]];
export const ROLE = Object.fromEntries(ROLES);
/** Petugas pendaftaran hanya melihat identitas; peran lain (termasuk pengelola) boleh membaca & mengisi data klinis. */
export const isClinical = (role) => !!role && role !== "resepsionis";
// [kunci, label, keterangan, wajib]
export const SCOPES = [
  ["identitas", "Identitas pendaftaran", "Nama, tanggal lahir, jenis kelamin, kota, nomor ID Temanii, kontak (bila diisi)", true],
  ["obat", "Obat dan jadwal minum", "Selain obat HIV"],
  ["kondisi", "Diagnosis dan rencana pengobatan", "TB, sifilis, hepatitis B, dan lainnya"],
  ["lab", "Hasil lab", "Selain viral load dan CD4"],
  ["ukur", "Tensi, gula darah, dan berat badan", ""],
  ["skrining", "Hasil skrining", "TB, kesehatan jiwa, IMS, dan lainnya"],
  ["keluhan", "Keluhan dan efek samping", ""],
  ["riwayat", "Hasil pemeriksaan dari layanan lain", "Catatan yang ditulis layanan lain di Temanii"],
  ["hiv", "Status HIV, ARV/PrEP/PEP, viral load dan CD4", "Dilindungi khusus. Hanya dibagikan bila kamu nyalakan sendiri."]
];
export const SCOPE = Object.fromEntries(SCOPES.map(([k, l]) => [k, l]));
export const DEFAULT_SCOPES = ["identitas", "obat", "kondisi", "lab", "ukur", "skrining", "keluhan", "riwayat"];
export const BOOK_STATUS = { baru: "Menunggu konfirmasi", dikonfirmasi: "Dikonfirmasi", hadir: "Sudah datang", dilayani: "Sedang dilayani", selesai: "Selesai", tidak_hadir: "Tidak datang", batal: "Dibatalkan" };
const HIV_MEDS = ["arv", "prep", "pep", "preplen"], HIV_LABS = ["vl", "cd4"];

// ---------- kode ----------
/** Kode kunjungan 8 karakter tanpa huruf/angka yang mirip (I, O, 0, 1). */
export const newVisitCode = () => rnd(8);
export const fmtCode = (c) => String(c || "").replace(/^(.{4})(.+)$/, "$1-$2");
export const cleanCode = (c) => String(c || "").toUpperCase().replace(/^TEMANII:/, "").replace(/[^A-Z0-9]/g, "").slice(0, 12);
export const qrText = (c) => "TEMANII:" + c;

// ---------- keanggotaan petugas ----------
export async function myStaff(u = uid()) { if (!u) return null; try { const s = await getDoc(doc(db, "facStaff", u)); return s.exists() ? { id: s.id, ...s.data() } : null; } catch { return null; } }
export async function getFacility(fid) { const s = await getDoc(doc(db, "facilities", fid)); return s.exists() ? { id: s.id, ...s.data() } : null; }
export const watchFacility = (fid, cb) => onSnapshot(doc(db, "facilities", fid), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null));
let facCache = null;
export async function listFacilities(fresh = false) {
  if (facCache && !fresh && Date.now() - facCache.at < 120e3) return facCache.list;
  const l = await list(query(collection(db, "facilities"), where("active", "==", true))).catch(() => []); facCache = { at: Date.now(), list: l }; return l;
}
/** Layanan di direktori (services/servicePacks) yang sudah punya akun Temanii. */
export async function facilityForService(s) { if (!s) return null; if (s.facilityId) return (await listFacilities()).find((f) => f.id === s.facilityId) || null; return (await listFacilities()).find((f) => f.dirId && f.dirId === s.id) || null; }
export const listStaff = (fid) => list(query(collection(db, "facStaff"), where("fid", "==", fid)));
export const updateStaff = (u, patch) => updateDoc(doc(db, "facStaff", u), { ...patch, updAt: Date.now() });
export const removeStaff = (u) => deleteDoc(doc(db, "facStaff", u));
export async function createInvite(fid, role) {
  const c = rnd(8); await setDoc(doc(db, "facInvites", c), { fid, role, by: uid(), at: Date.now(), expires: Date.now() + 7 * 864e5, usedBy: null }); return c;
}
export const listInvites = (fid) => list(query(collection(db, "facInvites"), where("fid", "==", fid))).then((l) => l.sort(byAt));
export const deleteInvite = (c) => deleteDoc(doc(db, "facInvites", c));
/** Petugas bergabung ke layanan dengan kode undangan dari pengelola. */
export async function joinWithInvite(c, name) {
  c = cleanCode(c); const s = await getDoc(doc(db, "facInvites", c));
  if (!s.exists()) throw new Error("Kode undangan tidak ditemukan.");
  const v = s.data(); if (v.usedBy) throw new Error("Kode ini sudah dipakai."); if (v.expires < Date.now()) throw new Error("Kode ini sudah kedaluwarsa. Minta kode baru ke pengelola.");
  const b = writeBatch(db);
  b.set(doc(db, "facStaff", uid()), { fid: v.fid, role: v.role, name: String(name || "Petugas").slice(0, 60), active: true, at: Date.now(), invite: c });
  b.update(doc(db, "facInvites", c), { usedBy: uid(), usedAt: Date.now() });
  await b.commit(); return v;
}

// ---------- identitas & ringkasan kesehatan pasien (disusun di HP pasien sesuai izin) ----------
export function identityOf(p, phone = "") {
  return { name: String(p.displayName || p.alias || "").slice(0, 60), realName: String(p.realName || "").slice(0, 80), birthDate: p.birthDate || "", sex: p.sex || "", gender: p.gender || "",
    city: String(p.city || "").slice(0, 60), phone: String(phone || p.contactPhone || "").slice(0, 24), patientId: p.patientId || "" };
}
/** ID Temanii tetap (seperti nomor rekam medis) untuk menyambungkan riwayat antarkunjungan. */
export async function ensurePatientId(ctx) {
  if (ctx.profile?.patientId) return ctx.profile.patientId;
  const id = "TMN-" + rnd(4) + "-" + rnd(4); await setDoc(doc(db, "users", uid()), { patientId: id }, { merge: true }); ctx.profile.patientId = id; return id;
}
const sub = (name) => collection(db, "users", uid(), name);
const items = async (name, max = 50) => (await list(query(sub(name), limit(max))).catch(() => [])).sort(byAt);
/** Ringkasan untuk layanan. Data HIV hanya ikut bila izin "hiv" menyala. */
export async function buildSummary(scopes, profile = {}) {
  const has = (k) => scopes.includes(k), hiv = has("hiv"), out = { at: Date.now(), scopes: [...scopes] };
  if (has("obat") || hiv) {
    const meds = (await list(sub("meds")).catch(() => [])).filter((m) => m.active !== false && !(m.endDate && m.endDate < ymd()));
    out.meds = meds.filter((m) => (HIV_MEDS.includes(m.id) ? hiv : has("obat"))).map((m) => ({ name: m.name || { arv: "ARV", prep: "PrEP", pep: "PEP", preplen: "PrEP suntik" }[m.id] || m.id, times: m.times || [], days: m.days || [], stock: m.stock ?? null, since: m.startDate || "", note: String(m.note || "").slice(0, 120) })).slice(0, 30);
  }
  if (has("kondisi")) out.conds = (await list(sub("conditions")).catch(() => [])).filter((c) => c.active !== false).map((c) => ({ code: c.id, stage: c.stage || "", start: c.start || "", end: c.end || "" })).slice(0, 20);
  if (has("lab") || hiv) out.labs = (await items("labs", 80)).filter((l) => (HIV_LABS.includes(l.type) ? hiv : has("lab"))).map((l) => ({ type: l.type, date: l.date || "", value: l.value ?? "", undetectable: !!l.undetectable })).slice(0, 25);
  if (has("ukur")) out.measures = (await items("measures", 40)).map(({ id, by, ...m }) => m).slice(0, 15);
  if (has("skrining")) out.screenings = (await items("screenings", 60)).map((s) => ({ type: s.type, title: s.title || "", level: s.level || s.band?.label || "", score: s.score ?? null, positive: !!s.positive, at: s.at })).slice(0, 20);
  if (has("keluhan")) out.symptoms = (await items("symptoms", 30)).map((s) => ({ items: s.items || [], level: s.level || "", at: s.at })).slice(0, 10);
  if (hiv) out.hiv = { status: profile.hivStatus || "", pregnant: !!profile.pregnancy?.active };
  return JSON.parse(JSON.stringify(out));
}

// ---------- kode kunjungan (QR) ----------
/** Buat kode kunjungan. fid = khusus layanan tertentu (janji antrean); null = boleh dipindai layanan mana pun (kartu QR). */
export async function createVisitCode(ctx, { scopes, fid = null, bookingId = null, hours = 24, phone = "" }) {
  const c = newVisitCode(), sc = [...new Set(["identitas", ...scopes])];
  await ensurePatientId(ctx);
  const data = { uid: uid(), fid, bookingId, scopes: sc, profile: identityOf(ctx.profile, phone), at: Date.now(), expires: Date.now() + hours * 3600e3, usedBy: null, usedFid: null, usedAt: 0 };
  await setDoc(doc(db, "visitCodes", c), data);
  if (sc.some((k) => k !== "identitas")) await setDoc(doc(db, "visitCodes", c, "clinical", "summary"), await buildSummary(sc, ctx.profile));
  return c;
}
export const watchVisitCode = (c, cb) => onSnapshot(doc(db, "visitCodes", c), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null));
export const deleteVisitCode = (c) => deleteDoc(doc(db, "visitCodes", c)).catch(() => {});
/** Petugas: baca kode yang ditunjukkan/dipindai pasien. */
export async function lookupVisitCode(raw, fid) {
  const c = cleanCode(raw); if (c.length < 6) throw new Error("Kode terlalu pendek.");
  let s; try { s = await getDoc(doc(db, "visitCodes", c)); } catch (e) { if (/permission/.test(String(e.code || e.message))) throw new Error("Kode tidak ditemukan, sudah kedaluwarsa, atau ditujukan untuk layanan lain."); throw e; }
  if (!s.exists()) throw new Error("Kode tidak ditemukan. Periksa lagi hurufnya.");
  const v = { id: s.id, ...s.data() };
  if (v.expires < Date.now()) throw new Error("Kode sudah kedaluwarsa. Minta pasien membuka ulang Kartu Pasien.");
  if (v.fid && v.fid !== fid) throw new Error("Kode ini untuk janji di layanan lain.");
  return v;
}
/** Petugas: terima pasien. Membuat/memperbarui izin akses (consent), menandai kode terpakai, dan mencatat kunjungan di antrean. */
export async function checkIn(v, fac, staff) {
  const cid = consentId(v.uid, fac.id), now = Date.now(), b = writeBatch(db);
  b.update(doc(db, "visitCodes", v.id), { usedBy: uid(), usedFid: fac.id, usedAt: now });
  b.set(doc(db, "consents", cid), { uid: v.uid, fid: fac.id, facName: fac.name, scopes: v.scopes, profile: v.profile, via: v.id, active: true, until: 0, at: now, by: uid() });
  let bookingId = v.bookingId;
  const q = await nextQueueNo(fac.id, ymd()).catch(() => 0);
  if (bookingId) b.update(doc(db, "bookings", bookingId), { status: "hadir", handledBy: uid(), handledAt: now, arrivedAt: now, ...(q ? { arriveNo: q } : {}) });
  else { const ref = doc(collection(db, "bookings")); bookingId = ref.id;
    b.set(ref, { uid: v.uid, companionId: null, facilityId: fac.id, serviceName: fac.name, serviceId: fac.dirId || "", purpose: "kunjungan", date: ymd(), slotLabel: "Datang langsung", code: v.id, status: "hadir", walkin: true, queueNo: q || 0, arrivedAt: now, at: now, by: uid(), handledBy: uid(), handledAt: now }); }
  await b.commit();
  notifyPeer("booking", bookingId);
  return { uid: v.uid, consentId: cid, bookingId };
}

// ---------- izin akses (consent) ----------
export const consentId = (u, fid) => `${u}_${fid}`;
export const myConsents = () => list(query(collection(db, "consents"), where("uid", "==", uid()))).then((l) => l.sort(byAt));
export const updateConsent = (id, patch) => updateDoc(doc(db, "consents", id), { ...patch, updAt: Date.now() });
export async function revokeConsent(id) { await updateDoc(doc(db, "consents", id), { active: false, scopes: ["identitas"], updAt: Date.now() }); await deleteDoc(doc(db, "consents", id, "clinical", "summary")).catch(() => {}); }
/** Pasien: perbarui ringkasan untuk semua layanan yang diizinkan (paling sering 6 jam sekali, atau dipaksa). */
export async function syncConsentSummaries(profile, force = false) {
  // Paling sering 6 jam sekali, kecuali ada layanan baru (izin yang belum pernah diberi ringkasan).
  const k = "t_cs_sync", seen = new Set(JSON.parse(localStorage.getItem("t_cs_ids") || "[]")), recent = Date.now() - Number(localStorage.getItem(k) || 0) < 6 * 3600e3;
  const cs = (await myConsents().catch(() => [])).filter((c) => c.active !== false && (!c.until || c.until > Date.now()));
  if (!force && recent && cs.every((c) => seen.has(c.id + ":" + (c.updAt || c.at)))) return;
  try { localStorage.setItem("t_cs_ids", JSON.stringify(cs.map((c) => c.id + ":" + (c.updAt || c.at)).slice(0, 50))); } catch {}
  for (const c of cs) {
    const sc = c.scopes || ["identitas"];
    try { if (sc.some((x) => x !== "identitas")) await setDoc(doc(db, "consents", c.id, "clinical", "summary"), await buildSummary(sc, profile)); else await deleteDoc(doc(db, "consents", c.id, "clinical", "summary")).catch(() => {}); } catch (e) { console.warn("ringkasan", e); }
  }
  try { localStorage.setItem(k, String(Date.now())); } catch {}
}
export const facilityPatients = (fid) => list(query(collection(db, "consents"), where("fid", "==", fid), where("active", "==", true))).then((l) => l.sort(byAt));
export async function getConsent(u, fid) { const s = await getDoc(doc(db, "consents", consentId(u, fid))); return s.exists() ? { id: s.id, ...s.data() } : null; }
export async function getSummary(c) {
  const a = await getDoc(doc(db, "consents", c.id, "clinical", "summary")).then((s) => (s.exists() ? s.data() : null)).catch(() => null);
  const b = c.via ? await getDoc(doc(db, "visitCodes", c.via, "clinical", "summary")).then((s) => (s.exists() ? s.data() : null)).catch(() => null) : null;
  return [a, b].filter(Boolean).sort((x, y) => (y.at || 0) - (x.at || 0))[0] || null;
}

// ---------- antrean ----------
/** Nomor antrean harian per layanan (penghitung di facilities/{fid}/days/{tanggal}). */
export async function nextQueueNo(fid, date) {
  const ref = doc(db, "facilities", fid, "days", date);
  return runTransaction(db, async (t) => { const s = await t.get(ref); const n = (s.exists() ? s.data().n || 0 : 0) + 1; t.set(ref, { n }); return n; });
}
/** Pasien: daftar antrean di layanan yang punya akun. Kode kunjungan sekaligus menjadi kode antrean. */
export async function bookFacility(ctx, { fac, service, date, time, purpose, scopes, phone, companionId }) {
  const ref = doc(collection(db, "bookings"));
  const c = await createVisitCode(ctx, { scopes, fid: fac.id, bookingId: ref.id, hours: Math.max(24, (new Date(date + "T23:59:00") - Date.now()) / 3600e3 + 48), phone });
  const q = await nextQueueNo(fac.id, date).catch(() => 0);
  await setDoc(ref, { uid: uid(), companionId: companionId || null, facilityId: fac.id, serviceId: service?.id || fac.dirId || "", serviceName: fac.name, purpose: purpose || "kunjungan", date, slotLabel: time, code: c, queueNo: q, status: "baru", at: Date.now() });
  notifyPeer("booking", ref.id);
  return { id: ref.id, code: c, queueNo: q };
}
export const watchMyBookings = (cb) => onSnapshot(query(collection(db, "bookings"), where("uid", "==", uid())), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byAt)), () => cb([]));
export const cancelMyBooking = (id) => updateDoc(doc(db, "bookings", id), { status: "batal", handledAt: Date.now() });
export const watchFacilityBookings = (fid, date, cb) => onSnapshot(query(collection(db, "bookings"), where("facilityId", "==", fid), where("date", "==", date)), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.queueNo || 999) - (b.queueNo || 999))), () => cb([]));
export const pendingBookings = (fid) => list(query(collection(db, "bookings"), where("facilityId", "==", fid), where("status", "==", "baru"))).then((l) => l.sort((a, b) => (a.date > b.date ? 1 : -1)));
export async function setBookingStatus(id, status, extra = {}) {
  await updateDoc(doc(db, "bookings", id), { status, handledBy: uid(), handledAt: Date.now(), ...extra });
  if (["dikonfirmasi", "dilayani", "selesai", "batal"].includes(status)) notifyPeer("booking", id);
}

// ---------- catatan pemeriksaan (rekam medis ringkas) ----------
export async function addRecord(u, fac, staff, data) {
  const ref = await addDoc(collection(db, "users", u, "records"), { ...data, fid: fac.id, facName: fac.name, by: uid(), byName: staff.name || "", byRole: staff.role || "", at: Date.now(), status: "final", accepted: null });
  notifyPeer("record", `${u}/${ref.id}`); return ref.id;
}
/** Petugas: catatan dari layanan ini (selalu), ditambah dari layanan lain bila pasien mengizinkan "riwayat". */
export async function recordsFor(u, fid, history = false) {
  const own = await list(query(collection(db, "users", u, "records"), where("fid", "==", fid), limit(100))).catch(() => []);
  const all = history ? await list(query(collection(db, "users", u, "records"), limit(150))).catch(() => []) : [];
  const m = new Map([...all, ...own].map((x) => [x.id, x])); return [...m.values()].sort((a, b) => (b.date || "") > (a.date || "") ? 1 : (b.date || "") < (a.date || "") ? -1 : byAt(a, b));
}
export const myRecords = () => list(query(sub("records"), limit(200))).then((l) => l.sort((a, b) => (b.date || "") > (a.date || "") ? 1 : (b.date || "") < (a.date || "") ? -1 : byAt(a, b))).catch(() => []);
export async function getMyRecord(id) { const s = await getDoc(doc(db, "users", uid(), "records", id)); return s.exists() ? { id: s.id, ...s.data() } : null; }
/** Pasien menyetujui catatan: resep menjadi pengingat obat, hasil lab masuk ke Hasil lab, jadwal kontrol menjadi pengingat. */
export async function acceptRecord(r, pick = { meds: true, labs: true, control: true }) {
  const done = { meds: [], labs: 0, control: false };
  if (pick.meds) for (const [i, rx] of (r.rx || []).entries()) {
    if (!rx.name) continue; const id = `m_r${r.id.slice(0, 10)}${i}`.toLowerCase();
    const start = r.date || ymd(), end = rx.days ? ymd(addDays(new Date(start + "T00:00:00"), Number(rx.days) - 1)) : "";
    await setDoc(doc(db, "users", uid(), "meds", id), { name: String(rx.name).slice(0, 60), times: (rx.times || []).filter(Boolean).slice(0, 4), days: [], pillsPerDose: Number(rx.qty) || 1, stock: rx.stock ? Number(rx.stock) : null, startDate: start, endDate: end,
      note: [rx.dose, rx.how, rx.note].filter(Boolean).join(" · ").slice(0, 200), cond: "", active: true, track: ymd(), from: { fid: r.fid, rec: r.id }, updatedAt: Date.now() }, { merge: true });
    done.meds.push(id);
  }
  if (pick.labs) for (const l of r.labs || []) { if (!l.name) continue; await addDoc(sub("labs"), { type: labType(l.name), name: l.name, date: r.date || ymd(), value: String(l.value ?? "").slice(0, 40), unit: l.unit || "", undetectable: /tidak terdeteksi|undetect/i.test(String(l.value)), at: Date.now(), by: uid(), from: { fid: r.fid, rec: r.id } }); done.labs++; }
  if (pick.control && r.control?.date) done.control = true;
  await updateDoc(doc(db, "users", uid(), "records", r.id), { accepted: { at: Date.now(), meds: done.meds, labs: done.labs, control: done.control } });
  return done;
}
const labType = (n) => { const s = String(n).toLowerCase(); return /viral|vl\b|hiv rna/.test(s) ? "vl" : /cd4/.test(s) ? "cd4" : /hbsag/.test(s) ? "hbsag" : /hcv|hepatitis c/.test(s) ? "hcv" : /sifilis|rpr|tpha|vdrl/.test(s) ? "sifilis" : /dahak|tcm|bta|genexpert/.test(s) ? "dahak" : String(n).slice(0, 40); };
/** Tanggal kontrol dari catatan layanan yang sudah disetujui (dipakai pengingat). */
export async function myControlDates() {
  const t = ymd(); return (await myRecords()).filter((r) => r.accepted?.control && r.control?.date >= t).map((r) => r.control.date);
}

// ---------- pendaftaran layanan ----------
export async function getFacilityApp(u = uid()) { try { const s = await getDoc(doc(db, "facilityApps", u)); return s.exists() ? { id: s.id, ...s.data() } : null; } catch { return null; } }
export const saveFacilityApp = (data) => setDoc(doc(db, "facilityApps", uid()), { ...data, updatedAt: Date.now() }, { merge: true });
