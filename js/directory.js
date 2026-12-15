// Direktori layanan: daftar kategori, templat & impor Excel, paket data hemat kuota, dan perhitungan jarak.
import { writeXlsx, readSheets, toObjects } from "./xlsx.js";
/** [kunci, label] — satu-satunya daftar kategori layanan; dipakai di filter, formulir admin, dan Excel. */
export const TAGS = [["tes", "Tes HIV"], ["prep", "PrEP"], ["len", "PrEP suntik (LEN)"], ["pep", "PEP"], ["arv", "ARV"], ["ims", "IMS"], ["tb", "TB"], ["kia", "Kehamilan"], ["psikolog", "Psikolog"], ["hukum", "Bantuan hukum"], ["lass", "Alat suntik steril"], ["ptrm", "Metadon"], ["kondom", "Kondom"], ["hivst", "Tes mandiri"], ["igd", "IGD 24 jam"]];
export const KINDS = ["Puskesmas", "Rumah sakit", "Klinik", "Laboratorium", "Apotek", "LSM", "Komunitas", "Bantuan hukum", "Psikolog", "Lainnya"];
const BASE = [["id", "ID (jangan diubah; kosongkan untuk layanan baru)", 16], ["name", "Nama layanan *", 32], ["type", "Jenis *", 16], ["province", "Provinsi", 18], ["city", "Kota/Kabupaten *", 20], ["address", "Alamat *", 40], ["hours", "Jam buka", 26], ["phone", "Telepon", 18], ["lat", "Lintang (latitude)", 14], ["lng", "Bujur (longitude)", 14], ["maps", "Tautan Google Maps (opsional)", 34], ["friendly", "Ramah populasi kunci", 12], ["active", "Tampilkan", 11]];
const TAGCOL = (l) => "Layanan: " + l;
const HEAD = [...BASE.map((b) => b[1]), ...TAGS.map(([, l]) => TAGCOL(l))];
const YES = /^(ya|y|yes|1|true|v|x|✓|ada)$/i, NO = /^(tidak|t|no|n|0|false|-|tdk)$/i;
const txt = (v) => String(v ?? "").trim();

export function servicesToXlsx(services = []) {
  const row = (s) => [...BASE.map(([k]) => (k === "friendly" ? (s.friendly ? "Ya" : "Tidak") : k === "active" ? (s.active === false ? "Tidak" : "Ya") : k === "maps" ? "" : s[k] ?? "")), ...TAGS.map(([t]) => ((s.tags || []).includes(t) ? "Ya" : ""))];
  const ix = (k) => BASE.findIndex((b) => b[0] === k), yn = [ix("friendly"), ix("active"), ...TAGS.map((_, i) => BASE.length + i)];
  const guide = [[{ v: "Cara mengisi templat direktori layanan Temanii", s: 5 }], [""], ["1. Isi lembar \"Layanan\", satu baris untuk satu layanan. Jangan mengubah baris judul."], ["2. Kolom merah bertanda * wajib diisi: nama, jenis, kota, dan alamat."],
    ["3. Koordinat dipakai untuk menampilkan layanan terdekat. Di Google Maps, klik kanan titik lokasi lalu klik angka koordinatnya untuk menyalin: angka pertama lintang, angka kedua bujur. Contoh: -8.6705, 115.2126."], ["    Atau tempel tautan panjang Google Maps (yang memuat @lintang,bujur) di kolom tautan. Tautan pendek maps.app.goo.gl tidak bisa dibaca."],
    ["4. Pada kolom \"Layanan: …\", pilih Ya bila layanan itu tersedia. Biarkan kosong bila tidak ada."], ["5. Untuk memperbarui data yang sudah ada, unduh direktori dari panel admin, ubah isinya, lalu unggah lagi. Jangan mengubah kolom ID."], ["6. Untuk menyembunyikan layanan, isi kolom Tampilkan dengan Tidak. Baris yang dihapus dari Excel tidak menghapus data di aplikasi."], [""], ["Contoh baris (jangan ikut diunggah, lembar ini diabaikan):"], HEAD,
    ["", "Puskesmas Contoh Sehat", "Puskesmas", "Bali", "Denpasar", "Jl. Contoh No. 1", "Senin–Sabtu 08.00–14.00", "0361123456", -8.6705, 115.2126, "", "Ya", "Ya", "Ya", "Ya", "", "", "Ya", "Ya", "Ya"]].map((r) => r);
  return writeXlsx([{ name: "Layanan", rows: [HEAD, ...services.map(row)], widths: [...BASE.map((b) => b[2]), ...TAGS.map(() => 12)], required: ["name", "type", "city", "address"].map(ix), text: [ix("id"), ix("phone"), ix("hours")], lists: [{ col: ix("type"), values: KINDS }, ...yn.map((col) => ({ col, values: ["Ya", "Tidak"] }))] }, { name: "Petunjuk", rows: guide, header: 0, widths: [60, 26, 16, 14, 16, 26, 24, 14] }]);
}
/** Koordinat dari tautan Google Maps bila ada. */
export function coordsFromLink(u) { const s = String(u || ""); for (const re of [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/]) { const m = s.match(re); if (m) return [Number(m[1]), Number(m[2])]; } return null; }
const coord = (v) => { const s = txt(v); if (!s) return null; const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const key = (s) => `${s.name}|${s.city}`.toLowerCase().replace(/[^a-z0-9|]/g, "");
/** Baca berkas isian admin → {rows: [{n, status, data, id, errors, warns}], missing}. existing dipakai untuk mencocokkan data lama. */
export async function parseServices(file, existing = []) {
  const sheets = await readSheets(file), sh = sheets.find((s) => /layanan/i.test(s.name)) || sheets[0]; if (!sh) throw new Error("Lembar \"Layanan\" tidak ditemukan.");
  const hr = Math.max(0, sh.rows.findIndex((r) => r.some((c) => /^nama layanan/i.test(txt(c))))), norm = (h) => txt(h).toLowerCase().replace(/\*|\(.*?\)/g, "").trim();
  const heads = (sh.rows[hr] || []).map(norm), find = (label) => heads.indexOf(norm(label)), col = Object.fromEntries(BASE.map(([k, l]) => [k, find(l)]));
  const missing = ["name", "type", "city", "address"].filter((k) => col[k] < 0).map((k) => BASE.find((b) => b[0] === k)[1].replace(" *", "")); if (missing.length) throw new Error(`Kolom tidak ditemukan: ${missing.join(", ")}. Pakai templat dari aplikasi.`);
  const byId = new Map(existing.map((s) => [s.id, s])), byKey = new Map(existing.map((s) => [key(s), s])), seen = new Map(), out = [];
  for (const o of toObjects(sh.rows.slice(hr).map((r) => Array.from({ length: heads.length }, (_, i) => r[i] ?? "")).map((r, i) => (i ? r : heads.map((_, j) => "c" + j))))) {
    const g = (k) => (col[k] < 0 ? "" : txt(o["c" + col[k]])), errors = [], warns = [], d = { name: g("name"), type: g("type"), province: g("province"), city: g("city"), address: g("address"), hours: g("hours"), phone: g("phone").replace(/[^\d+()\s-]/g, "") };
    for (const [k, l] of [["name", "nama"], ["type", "jenis"], ["city", "kota"], ["address", "alamat"]]) if (!d[k]) errors.push(`${l} kosong`);
    for (const k of Object.keys(d)) if (d[k].length > 300) errors.push(`${k} terlalu panjang`);
    let lat = coord(g("lat")), lng = coord(g("lng")); if (lat == null || lng == null) { const c = coordsFromLink(g("maps")); if (c) [lat, lng] = c; else if (g("maps")) warns.push("koordinat tidak terbaca dari tautan"); }
    if (Number.isNaN(lat) || Number.isNaN(lng)) errors.push("koordinat bukan angka"); else if (lat != null && lng != null) { if (Math.abs(lat) > 90 || Math.abs(lng) > 180) errors.push("koordinat di luar rentang"); else { if (lat < -11.5 || lat > 6.5 || lng < 94.5 || lng > 141.5) warns.push("koordinat di luar Indonesia, mungkin tertukar"); d.lat = lat; d.lng = lng; } } else warns.push("tanpa koordinat, tidak ikut urutan terdekat");
    const yn = (v, l, def) => { if (!v) return def; if (YES.test(v)) return true; if (NO.test(v)) return false; errors.push(`${l} harus Ya atau Tidak`); return def; };
    d.friendly = yn(g("friendly"), "ramah populasi kunci", false); d.active = yn(g("active"), "tampilkan", true); d.tags = TAGS.filter(([, l]) => { const i = find(TAGCOL(l)); return i >= 0 && yn(txt(o["c" + i]), l, false); }).map(([t]) => t); if (!d.tags.length) warns.push("belum ada jenis layanan yang dipilih");
    const id = g("id"), old = (id && byId.get(id)) || byKey.get(key(d)); if (id && !byId.has(id)) warns.push("ID tidak dikenal, dianggap layanan baru"); const k = old?.id || key(d); if (d.name && seen.has(k)) errors.push(`sama dengan baris ${seen.get(k)}`); else seen.set(k, o.__row + hr);
    out.push({ n: o.__row + hr, id: old?.id || null, data: d, errors, warns, status: errors.length ? "galat" : old ? "ubah" : "baru" });
  }
  return out;
}

// ---------- jarak ----------
export function distanceKm(a, b) { const R = 6371, r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
export const fmtKm = (k) => (k < 1 ? `${Math.max(50, Math.round((k * 1000) / 50) * 50)} m` : k < 10 ? `${k.toFixed(1).replace(".", ",")} km` : `${Math.round(k)} km`);
export const hasCoord = (s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && !(s.lat === 0 && s.lng === 0);

// ---------- paket data ----------
// Membaca ratusan dokumen layanan setiap kali menu dibuka akan menghabiskan kuota gratis (50.000 baca/hari).
// Karena itu direktori diterbitkan sebagai beberapa dokumen besar (servicePacks), cukup 1–3 baca per pembukaan.
export const PACK = 300;
export const packSig = (list) => { let h = 5381; const s = JSON.stringify(list.slice().sort((a, b) => (a.id < b.id ? -1 : 1)).map((x) => Object.keys(x).sort().map((k) => [k, x[k]]))); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + "-" + list.length; };
