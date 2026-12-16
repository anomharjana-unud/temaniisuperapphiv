// Riwayat semua skrining & pemantauan: hasil terakhir, tren, jadwal berikutnya, dan motivasi untuk rutin.
import { listItems, listInstruments, forAudience } from "../store.js";
import { page, esc, icon, ico } from "../ui.js";
import { lineChart, mountCharts, STATUS } from "../charts.js";
import { APP } from "../config.js";
import { FI, CAT } from "../features.js";
import { persona } from "./home.js";
import { topicsOf, isHiv } from "../care.js";
import { L, LOC } from "../lang.js";

const DAY = 864e5;
const LVL = { ringan: "Ringan", sedang: "Sedang", berat: "Berat" };
// type → definisi. every = jarak ideal (hari); who = persona yang dianjurkan.
const DEFS = [
  { type: "tb", topic: "tb", name: "Skrining TB", href: "#/tb", fi: "tb", cat: "pantau", every: 30, who: ["arv", "hamil", "baru"],
    res: (x) => (x.positive ? ["warning", "Ada gejala, sudah dirujuk"] : ["good", "Tidak ada gejala"]) },
  { type: "risiko", name: "Cek risiko HIV", href: "#/skrining", fi: "skrining", cat: "tes", every: 90, who: ["cegah"],
    res: (x) => (x.level === "tinggi" ? ["serious", "Risiko tinggi"] : x.level === "sedang" ? ["warning", "Risiko sedang"] : ["good", "Risiko rendah"]) },
  { type: "tes", name: "Tes HIV", href: "#/tes", fi: "tes", cat: "tes", every: APP.clinical.prepRetestDays || 90, who: ["cegah"],
    res: (x) => (x.result === "nonreaktif" ? ["good", "Nonreaktif (negatif)"] : x.result === "reaktif" ? ["info", "Reaktif, lanjut konfirmasi"] : ["info", "Hasil tidak jelas, tes ulang"]) },
  { type: "ims", topic: "ims", name: "Cek IMS", href: "#/ims", fi: "ims", cat: "tes", every: 90, who: ["cegah", "arv", "hamil", "baru", "umum"],
    res: (x) => { const sym = (x.items || []).filter((i) => i !== "risiko").length; return sym ? ["warning", "Ada gejala, perlu periksa"] : (x.items || []).includes("risiko") ? ["info", "Waktunya tes rutin"] : ["good", "Tidak ada gejala"]; } },
  { type: "srq20", name: "Kesehatan jiwa (SRQ-20)", href: "#/srq", fi: "jiwa", cat: "pantau", every: 90, who: ["cegah", "arv", "hamil", "baru", "umum"],
    res: (x) => (x.suicide ? ["critical", `Skor ${x.score} · butuh dukungan segera`] : x.positive ? ["warning", `Skor ${x.score} · perlu dukungan`] : ["good", `Skor ${x.score} · baik`]),
    chart: (xs) => lineChart(xs.map((x) => ({ t: x.at, v: x.score, label: `Skor ${x.score} dari 20` })), { min: 0, max: 20, yTicks: [0, 10, 20], ref: [APP.clinical.srqCutoff, `batas perhatian (${APP.clinical.srqCutoff})`], color: "#86295F" }),
    note: "Skor lebih rendah lebih baik." },
  { type: "qol", name: "Kualitas hidup", href: "#/kualitas", fi: "kualitas", cat: "pantau", every: 180, who: ["cegah", "arv", "hamil", "baru", "umum"],
    score: (x) => { const v = Object.values(x.domains || {}); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0; },
    res(x) { const s = this.score(x); return s >= 60 ? ["good", `Skor ${s}/100 · baik`] : s >= 40 ? ["warning", `Skor ${s}/100 · cukup`] : ["serious", `Skor ${s}/100 · perlu perhatian`]; },
    chart(xs) { return lineChart(xs.map((x) => ({ t: x.at, v: this.score(x), label: `Skor ${this.score(x)} dari 100` })), { min: 0, max: 100, yTicks: [0, 50, 100], band: [60, 100, "baik"], color: "#1E7563" }); },
    note: "Skor lebih tinggi lebih baik." },
  { type: "vl", src: "labs", name: "Viral load", href: "#/catatan", fi: "lab", cat: "pantau", every: 180, who: ["arv", "hamil"],
    res: (x) => (x.undetectable ? ["good", "Tidak terdeteksi"] : ["warning", `${x.value || "?"} kopi/mL`]) },
  { type: "sifilis", topic: "ims", name: L("Tes sifilis", "Syphilis test"), href: "#/sifilis", fi: "tes", cat: "cegah", every: 0, who: [],
    res: (x) => (x.result === "reaktif" ? ["warning", x.titer ? `RPR 1:${x.titer}` : L("Reaktif", "Reactive")] : ["good", L("Nonreaktif", "Non-reactive")]) },
  { type: "hepb", topic: "hepb", name: L("Hepatitis B", "Hepatitis B"), href: "#/hepatitis", fi: "hepb", cat: "cegah", every: 0, who: [],
    res: (x) => ({ infeksi: ["warning", L("Ada infeksi", "Infection found")], kebal: ["good", L("Kebal", "Immune")], sembuh: ["good", L("Sudah kebal", "Immune")], rentan: ["info", L("Perlu vaksin", "Vaccine needed")], core: ["warning", L("Perlu dinilai dokter", "Needs a doctor's review")] }[x.result] || ["info", L("Tercatat", "Recorded")]) },
  { type: "ptm", topic: "jantung", name: L("Cek jantung & gula", "Heart & sugar check"), href: "#/cek-jantung", fi: "jantung", cat: "pantau", every: 365, who: [],
    res: (x) => (x.cvd == null ? ["info", L("Tercatat", "Recorded")] : [x.cvd < .05 ? "good" : x.cvd < .2 ? "warning" : "serious", L(`Risiko jantung ${Math.round(x.cvd * 100)} dari 100`, `Heart risk ${Math.round(x.cvd * 100)} in 100`)]),
    chart: (xs) => { const v = xs.filter((x) => x.cvd != null); return v.length > 1 ? lineChart(v.map((x) => ({ t: x.at, v: Math.round(x.cvd * 1000) / 10, label: L(`${Math.round(x.cvd * 100)} dari 100`, `${Math.round(x.cvd * 100)} in 100`) })), { min: 0, max: Math.max(20, ...v.map((x) => Math.ceil(x.cvd * 100))), yTicks: [0, 10, 20] }) : ""; }, note: L("Makin rendah makin baik.", "Lower is better.") },
  { type: "paru", topic: "paru", name: L("Cek napas & paru", "Breathing & lung check"), href: "#/paru", fi: "paru", cat: "pantau", every: 0, who: [],
    res: (x) => [x.positive ? "warning" : "good", x.sub === "asma" ? L(`Asma: ${x.score} dari 4 tanda`, `Asthma: ${x.score} of 4 signs`) : `PUMA ${x.score}/9`] },
  { type: "kanker", topic: "kanker", name: L("Deteksi dini kanker", "Early cancer detection"), href: "#/kanker", fi: "pita", cat: "pantau", every: 0, who: [],
    res: (x) => (x.positive ? ["warning", L("Perlu pemeriksaan", "Needs a check")] : ["good", L("Tidak ada tanda", "No signs")]) },
  { type: "gejala", src: "symptoms", name: "Keluhan & efek samping", href: "#/efek", fi: "efek", cat: "pantau", every: 0, who: [],
    res: (x) => (x.urgent ? ["critical", "Keluhan berat, sudah dirujuk"] : ["warning", `Keluhan ${LVL[x.level] || ""}`.trim()]) }
];
const fmt = (t) => new Date(t).toLocaleDateString(LOC, { day: "numeric", month: "short", year: "numeric" });
const badge = ([k, l]) => `<span class="stb" style="color:${STATUS[k].c};background:${STATUS[k].bg}"><span class="sti" style="background:${STATUS[k].c}" aria-hidden="true">${STATUS[k].icon}</span>${esc(l)}</span>`;

export async function riwayat(ctx) {
  const who = await persona(ctx.profile);
  const [ins, scr, sym, labs] = await Promise.all([listInstruments(), listItems("screenings", undefined, 500), listItems("symptoms", undefined, 300), listItems("labs", undefined, 300)]);
  const src = { screenings: scr, symptoms: sym, labs: labs.filter((l) => l.type === "vl").map((l) => ({ ...l, at: l.date ? new Date(l.date + "T12:00:00").getTime() : l.at })) };
  const now = Date.now(), T = topicsOf(ctx.profile), hiv = isHiv(ctx.profile);
  // instrumen buatan admin: yang aktif untuk pengguna ini, ditambah yang pernah diisi
  const ids = new Set([...ins.filter((x) => forAudience(x, ctx.profile)).map((x) => x.id), ...scr.filter((x) => x.iid).map((x) => x.iid)]), TN = { good: "good", warning: "warning", serious: "serious", critical: "critical", info: "info" };
  const extra = [...ids].map((id) => { const x = ins.find((i) => i.id === id), h = scr.filter((r) => r.iid === id); return { type: "i:" + id, match: (r) => r.iid === id, name: x?.title || h[0]?.title || "Skrining", href: x ? `#/instrumen/${encodeURIComponent(id)}` : "#/instrumen", fi: "instrumen", cat: "pantau", every: Number(x?.every) || 0, who: x ? [who] : [],
    res: (r) => [TN[r.band?.tone] || "info", [r.band?.label, r.score != null ? "skor " + r.score : ""].filter(Boolean).join(" · ") || "Sudah diisi"],
    ...(h.length >= 2 && h.every((r) => r.score != null) ? { chart: (xs) => { const v = xs.map((r) => r.score), lo = Math.min(0, ...v), hi = Math.max(...v, ...xs.map((r) => r.max || 0), 1); return lineChart(xs.map((r) => ({ t: r.at, v: r.score, label: `Skor ${r.score}` })), { min: lo, max: hi, yTicks: [lo, Math.round((lo + hi) / 2), hi] }); }, note: "" } : {}) }; });
  const cards = [...DEFS, ...extra].map((d0) => {
    const d = d0.type === "tb" && !hiv ? { ...d0, every: 365 } : d0;
    const xs = (d.src ? src[d.src] : scr.filter((x) => (d.match ? d.match(x) : x.type === d.type))).slice().sort((a, b) => a.at - b.at);
    const rec = d.who.includes(who) || !!(d.topic && T.includes(d.topic));
    if (!xs.length && !rec) return null;
    const last = xs[xs.length - 1];
    const due = d.every && rec ? (last ? last.at + d.every * DAY : now) : null;
    const left = due ? Math.ceil((due - now) / DAY) : null;
    const state = !d.every || !rec ? "free" : !last ? "never" : left < 0 ? "late" : left <= 7 ? "soon" : "ok";
    return { d, xs, last, due, left, state, rec };
  }).filter(Boolean);
  const order = { late: 0, never: 1, soon: 2, ok: 3, free: 4 };
  cards.sort((a, b) => order[a.state] - order[b.state]);
  const periodic = cards.filter((c) => c.d.every && c.rec);
  const upToDate = periodic.filter((c) => c.state === "ok" || c.state === "soon").length;
  const yearN = [...scr, ...src.labs].filter((x) => x.at > now - 365 * DAY).length;
  // bulan berturut-turut dengan setidaknya satu skrining
  const months = new Set([...scr, ...src.labs].map((x) => { const d = new Date(x.at); return d.getFullYear() * 12 + d.getMonth(); }));
  let streak = 0; const m0 = new Date().getFullYear() * 12 + new Date().getMonth();
  for (let m = months.has(m0) ? m0 : m0 - 1; months.has(m); m--) streak++;
  const pctOk = periodic.length ? Math.round((upToDate / periodic.length) * 100) : 0;
  const ring = (p) => { const r = 34, c = 2 * Math.PI * r; return `<svg viewBox="0 0 84 84" class="ring" aria-hidden="true"><circle cx="42" cy="42" r="${r}" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="9"/><circle cx="42" cy="42" r="${r}" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 42 42)"/></svg>`; };
  const motiv = !periodic.length ? "Mulai skrining pertamamu untuk melihat perkembangan kesehatanmu."
    : upToDate === periodic.length ? "Semua skrining yang dianjurkan sudah terkini. Kerja bagus!"
    : `${periodic.length - upToDate} skrining menunggu. Selesaikan satu hari ini, cuma beberapa menit.`;

  const card = ({ d, xs, last, left, state, due }) => {
    const when = state === "never" ? `<span class="due late">Belum pernah · dianjurkan tiap ${d.every >= 180 ? d.every / 30 + " bulan" : d.every >= 60 ? d.every / 30 + " bulan" : d.every + " hari"}</span>`
      : state === "late" ? `<span class="due late">Terlambat ${-left} hari</span>`
      : state === "soon" ? `<span class="due soon">${left === 0 ? "Jadwalnya hari ini" : `Jadwal berikutnya ${left} hari lagi`}</span>`
      : state === "ok" ? `<span class="due ok">Berikutnya ${fmt(due)}</span>` : "";
    const dots = xs.slice(-12).map((x) => { const [k, l] = d.res(x); return `<button type="button" class="hd" style="background:${STATUS[k].c}" data-tipcell="${esc(fmt(x.at) + " · " + l)}" aria-label="${esc(fmt(x.at) + ": " + l)}">${STATUS[k].icon}</button>`; }).join("");
    return `<section class="card hc ${CAT[d.cat]}" style="gap:10px">
      <div class="row" style="gap:12px;align-items:center"><span class="fi sm">${FI[d.fi] || ""}</span><div class="flex1" style="min-width:0"><b>${esc(d.name)}</b><br><span class="small muted">${last ? `Terakhir ${fmt(last.at)} · ${xs.length} kali` : "Belum ada catatan"}</span></div></div>
      ${last ? badge(d.res(last)) : ""}${when}
      ${d.chart && xs.length >= 2 ? `<div>${d.chart(xs.slice(-12))}<span class="tiny muted">${d.note}</span></div>`
        : xs.length ? `<div data-tipbox><div class="hds">${dots}</div><span class="tiny muted" data-tipout>${xs.length > 1 ? "Ketuk titik untuk melihat hasil. Kiri = paling lama." : ""}</span></div>` : ""}
      <a class="btn ${state === "late" || state === "never" || state === "soon" ? "" : "ghost"} sm" href="${d.href}">${last ? (d.type === "vl" ? "Tambah hasil lab" : "Isi lagi") : "Mulai sekarang"}</a></section>`;
  };

  return {
    html: page({ title: "Riwayat skrining", sub: "Pantau perkembangan kesehatanmu", back: "#/kesehatanku", body: `
      <section class="card hero hist-hero"><div class="ring-w">${ring(pctOk)}<b>${upToDate}/${periodic.length}</b></div>
        <div class="flex1"><span class="label">SKRINING TERKINI</span><span class="big" style="font-size:19px">${motiv}</span>
        <span class="note">${yearN} skrining & hasil lab dalam 12 bulan${streak >= 2 ? ` · ${ico("flame", 14)} ${streak} bulan berturut-turut` : ""}</span></div></section>
      ${cards.map(card).join("") || `<div class="card soft"><p class="small muted">Belum ada data.</p></div>`}
      <p class="tiny muted" style="text-align:center">Riwayat ini hanya bisa dilihat olehmu, dan oleh pendamping bila kamu mengizinkan di Privasi.</p>` }),
    mount(r) { mountCharts(r); }
  };
}
