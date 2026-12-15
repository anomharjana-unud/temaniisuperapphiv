// Fungsi bantu: tanggal, perhitungan kepatuhan/stok, penyamaran teks, hash PIN, file kalender.
import { APP } from "./config.js";

export const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const daysBetween = (a, b) => Math.round((parseYmd(ymd(b)) - parseYmd(ymd(a))) / 864e5);
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const HARI3 = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
export const fmtDate = (v, long = false) => {
  if (!v) return "–";
  const d = typeof v === "string" ? parseYmd(v) : new Date(v);
  return long ? `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}` : `${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtShort = (v) => { const d = typeof v === "string" ? parseYmd(v) : new Date(v); return `${d.getDate()} ${BLN[d.getMonth()]}`; };
export const fmtTime = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}.${pad(d.getMinutes())}`; };
export const monthName = (m) => BULAN[m];
export const ago = (ms) => {
  if (!ms) return "belum pernah";
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 60) return `${Math.max(1, m)} menit lalu`;
  const h = Math.round(m / 60); if (h < 24) return `${h} jam lalu`;
  const d = Math.round(h / 24); return d === 1 ? "kemarin" : `${d} hari lalu`;
};
export const age = (birth) => { if (!birth) return null; const b = parseYmd(birth), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a; };

/** Status satu slot dosis relatif terhadap jadwal (HH:MM). */
export function doseStatus(takenAt, date, time) {
  const [h, m] = (time || "08:00").split(":").map(Number);
  const due = parseYmd(date); due.setHours(h, m, 0, 0);
  const diffH = (takenAt - due.getTime()) / 36e5;
  if (Math.abs(diffH) <= APP.clinical.doseWindowHours) return "tepat";
  if (diffH < 0 && ymd(new Date(takenAt)) === date) return "lebih awal";
  if (ymd(new Date(takenAt)) === date) return "terlambat";
  return "susulan";
}

/** Ringkasan kepatuhan dari daftar dosis untuk n hari terakhir (tidak termasuk hari ini jika belum lewat). */
export function adherence(doses, med, days = 30) {
  if (!med) return { pct: null, missed: 0, late: 0, expected: 0, taken: 0, byDate: {} };
  const perDay = (med.times || ["08:00"]).length;
  const start = med.startDate ? parseYmd(med.startDate) : addDays(new Date(), -days);
  const byDate = {};
  for (const d of doses) (byDate[d.date] ||= []).push(d);
  let expected = 0, taken = 0, late = 0, missed = 0;
  for (let i = days; i >= 1; i--) {
    const day = addDays(new Date(), -i);
    if (day < start) continue;
    const list = byDate[ymd(day)] || [];
    expected += perDay;
    const ok = list.filter((x) => x.status !== "terlewat").length;
    taken += Math.min(ok, perDay);
    late += list.filter((x) => x.status === "terlambat" || x.status === "susulan").length;
    missed += Math.max(0, perDay - ok);
  }
  return { pct: expected ? Math.round((taken / expected) * 100) : null, missed, late, expected, taken, byDate };
}

/** Berapa hari terakhir berturut-turut (mundur dari kemarin) dosisnya terlewat. */
export function missedInARow(doses, med) {
  if (!med) return 0;
  const set = new Set(doses.filter((d) => d.status !== "terlewat").map((d) => d.date));
  let n = 0;
  for (let i = 1; i <= 7; i++) {
    const day = addDays(new Date(), -i);
    if (med.startDate && day < parseYmd(med.startDate)) break;
    if (set.has(ymd(day))) break; n++;
  }
  return n;
}

export function stockDays(med) {
  if (!med || med.stock == null) return null;
  const perDay = (med.times || ["08:00"]).length * (med.pillsPerDose || 1);
  return Math.floor(med.stock / perDay);
}

/** Streak check-in dengan 1 "jatah lewat" per minggu. */
export function checkinStreak(dates) {
  const set = new Set(dates);
  let streak = 0, passUsedWeek = null, passes = 0;
  for (let i = set.has(ymd()) ? 0 : 1; i < 400; i++) {
    const d = addDays(new Date(), -i), key = ymd(d);
    const wk = `${d.getFullYear()}-${Math.floor(daysBetween(new Date(d.getFullYear(), 0, 1), d) / 7)}`;
    if (set.has(key)) { streak++; continue; }
    if (passUsedWeek !== wk) { passUsedWeek = wk; passes++; continue; }
    break;
  }
  return { streak, passes };
}

/** Samarkan nomor HP, email, dan tautan sebelum unggahan komunitas disimpan. */
export function maskPersonal(text) {
  return String(text)
    .replace(/(\+?62|0)\s?8[\d\s.-]{7,14}\d/g, "[nomor disamarkan]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email disamarkan]")
    .replace(/https?:\/\/\S+/g, "[tautan disamarkan]")
    .replace(/\b(wa|whatsapp|ig|instagram|tele|telegram|line)\s*[:@]?\s*[\w.]{3,}/gi, "[kontak disamarkan]");
}

const NAMES = ["Bintang", "Langit", "Awan", "Bulan", "Matahari", "Ombak", "Pelangi", "Embun", "Angin", "Gunung", "Danau", "Senja"];
const COLORS = ["Biru", "Hijau", "Jingga", "Ungu", "Perak", "Emas", "Merah", "Teduh"];
export const randomCommunityName = () => `${NAMES[Math.random() * NAMES.length | 0]} ${COLORS[Math.random() * COLORS.length | 0]} #${10 + (Math.random() * 89 | 0)}`;
export const initials = (s) => String(s || "?").split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase();
export const code = (n = 6) => { const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; const a = crypto.getRandomValues(new Uint8Array(n)); for (const x of a) s += c[x % c.length]; return s; };

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function aliasToEmail(alias) {
  const slug = String(alias).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
  return slug.length >= 3 ? `${slug}@${APP.authEmailDomain}` : null;
}

/** File kalender (.ics) berulang harian — pengingat andal tanpa server. Judul netral. */
export function icsDaily(times, title = APP.disguiseName, note = "Catatan harian") {
  const now = new Date(), stamp = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const events = times.map((t, i) => {
    const [h, m] = t.split(":").map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    const local = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(h)}${pad(m)}00`;
    return ["BEGIN:VEVENT", `UID:temanii-${Date.now()}-${i}@local`, `DTSTAMP:${stamp}`, `DTSTART:${local}`, `DURATION:PT5M`, "RRULE:FREQ=DAILY",
      `SUMMARY:${title}`, `DESCRIPTION:${note}`, "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "END:VALARM", "END:VEVENT"].join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Catatan//ID", ...events, "END:VCALENDAR"].join("\r\n");
}

export function download(name, content, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const csv = (rows) => rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
