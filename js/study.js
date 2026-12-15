// Data studi tanpa identitas: penilaian aplikasi, jawaban instrumen, dan masukan publik.
// Dokumen data TIDAK memuat uid. Pemiliknya dicatat terpisah di owners/{id}, yang hanya bisa dibaca pemilik itu sendiri,
// supaya ia bisa menarik datanya kapan saja. rid = kode acak penghubung antarisian orang yang sama, disimpan privat.
import { db, doc, collection, query, where, getDoc, setDoc, deleteDoc, uid, list, CTX } from "./store.js";
import { writeBatch, increment } from "./firebase.js";
import { age } from "./util.js";

const rnd = (n = 10) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
/** ID yang terurut dari yang terbaru (kueri tanpa indeks tambahan). */
export const newestId = () => (9e14 - Math.floor(Date.now() / 1000)).toString(36) + rnd(8);
export async function researchId() {
  const r = doc(db, "users", uid(), "private", "research"), s = await getDoc(r); if (s.exists() && s.data().rid) return s.data().rid;
  const rid = rnd(12); await setDoc(r, { rid, at: Date.now() }); return rid;
}
const ageGroup = (b) => { const a = age(b); return a == null ? "" : a < 20 ? "18-19" : a < 25 ? "20-24" : a < 35 ? "25-34" : a < 50 ? "35-49" : "50+"; };
/** Hanya tiga keterangan umum yang ikut: kelompok umur, gender, dan lama memakai aplikasi. */
export function demo() {
  const p = CTX.profile || {}, d = p.createdAt ? (Date.now() - p.createdAt) / 864e5 : null;
  return { umur: ageGroup(p.birthDate), gender: p.gender || p.sex || "", lama: d == null ? "" : d < 30 ? "<1 bulan" : d < 90 ? "1-3 bulan" : d < 365 ? "3-12 bulan" : ">1 tahun" };
}
/** Tanggal dibulatkan ke hari agar waktu persis tidak bisa dicocokkan dengan catatan lain. */
export const dayStamp = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.getTime(); };
export async function submitOwned(col, data, id = newestId()) {
  const b = writeBatch(db); b.set(doc(db, "owners", id), { uid: uid(), col, at: Date.now() }); b.set(doc(db, col, id), data); await b.commit(); return id;
}
export const myOwned = (col) => list(query(collection(db, "owners"), where("uid", "==", uid()))).then((r) => r.filter((x) => !col || x.col === col));
export async function withdraw(ids) { for (const o of ids) { const b = writeBatch(db); b.delete(doc(db, o.col, o.id)); b.delete(doc(db, "owners", o.id)); await b.commit().catch(() => deleteDoc(doc(db, "owners", o.id)).catch(() => {})); } }
export const bump = (path, keys) => setDoc(doc(db, ...path), Object.fromEntries(keys.map((k) => [k, increment(1)])), { merge: true }).catch(() => {});
