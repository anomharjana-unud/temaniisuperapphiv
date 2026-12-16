// Mesin formulir: dipakai instrumen skrining buatan admin dan kuesioner penilaian aplikasi.
// Satu spesifikasi (daftar pertanyaan) dipakai untuk menampilkan, memvalidasi, menghitung skor, dan membuat laporan.
import { toTop } from "./viewport.js";
import { esc, nl2br, icon, ico, bar, toast } from "./ui.js";
import { evalExpr, truthy } from "./expr.js";

/** Jenis pertanyaan: [kunci, nama, kelompok, punya pilihan, keterangan] */
export const TYPES = [
  ["single", "Pilihan tunggal", "Pilihan", 1, "Satu jawaban dari beberapa pilihan"], ["multi", "Pilihan ganda", "Pilihan", 1, "Boleh lebih dari satu jawaban"], ["yn", "Ya / Tidak", "Pilihan", 1, "Jawaban cepat"], ["dropdown", "Daftar turun", "Pilihan", 1, "Untuk pilihan yang banyak"], ["rank", "Peringkat", "Pilihan", 1, "Urutkan dari yang terpenting"],
  ["likert", "Skala Likert", "Skala", 1, "Contoh: sangat tidak setuju – sangat setuju"], ["matrix", "Matriks", "Skala", 1, "Beberapa pernyataan dengan skala yang sama"], ["rating", "Bintang", "Skala", 0, "Nilai 1–5 bintang"], ["slider", "Geser (slider)", "Skala", 0, "Angka pada rentang tertentu"], ["nps", "Skala 0–10 (NPS)", "Skala", 0, "Seberapa besar kemungkinan merekomendasikan"],
  ["text", "Teks singkat", "Isian", 0, "Satu baris"], ["long", "Teks panjang", "Isian", 0, "Cerita atau penjelasan"], ["integer", "Angka bulat", "Isian", 0, "Contoh: umur"], ["decimal", "Angka desimal", "Isian", 0, "Contoh: berat badan"],
  ["date", "Tanggal", "Waktu & lokasi", 0, ""], ["time", "Jam", "Waktu & lokasi", 0, ""], ["datetime", "Tanggal dan jam", "Waktu & lokasi", 0, ""], ["gps", "Titik lokasi (GPS)", "Waktu & lokasi", 0, "Dibulatkan ke area ±1 km"],
  ["calc", "Perhitungan otomatis", "Lainnya", 0, "Contoh: IMT dari berat dan tinggi"], ["note", "Catatan / informasi", "Lainnya", 0, "Teks tanpa jawaban"], ["ack", "Persetujuan (centang)", "Lainnya", 0, "Responden harus mencentang"], ["section", "Bagian baru", "Lainnya", 0, "Memulai halaman baru"]
];
export const typeName = (t) => TYPES.find((x) => x[0] === t)?.[1] || t;
export const hasOptions = (t) => !!TYPES.find((x) => x[0] === t)?.[3];
export const isAnswer = (t) => !["note", "section"].includes(t);
const CHOICE = ["single", "dropdown", "yn", "likert"];
export const TONES = { good: "Baik / rendah", warning: "Perlu perhatian", serious: "Tinggi", critical: "Segera", info: "Netral" };
const empty = (v) => v == null || v === "" || v === false || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && !Object.values(v).some((x) => x !== "" && x != null));

// ---------- hitung: pertanyaan yang tampil, perhitungan, skor ----------
/** Jawaban efektif: pertanyaan tersembunyi dianggap kosong, perhitungan diisi otomatis. */
export function compute(spec, ans) {
  let vis = new Set(spec.items.map((i) => i.name)), vals = {};
  for (let pass = 0; pass < 4; pass++) {
    const next = new Set(), v = {}; let secOk = true;
    const get = (n) => (vis.has(n) ? (n in v ? v[n] : vals[n] ?? ans[n]) : "");
    for (const it of spec.items) {
      const ok = truthy(it.relevant, get, "");
      if (it.type === "section") { secOk = ok; if (ok) next.add(it.name); continue; }
      if (!ok || !secOk) continue; next.add(it.name);
      if (it.type === "calc") { try { const r = evalExpr(it.calculation || "''", get, ""); v[it.name] = typeof r === "number" ? (Number.isFinite(r) ? Math.round(r * 1e4) / 1e4 : "") : typeof r === "boolean" ? (r ? 1 : 0) : r; } catch { v[it.name] = ""; } }
      else if (!empty(ans[it.name])) v[it.name] = ans[it.name];
    }
    const same = next.size === vis.size && [...next].every((x) => vis.has(x)) && JSON.stringify(v) === JSON.stringify(vals);
    vis = next; vals = v; if (same) break;
  }
  return { vis, vals };
}
const optScore = (it, v) => { const o = (it.options || []).find((x) => x.v === v); return o && o.s !== "" && o.s != null && !Number.isNaN(Number(o.s)) ? Number(o.s) : null; };
/** Skor satu pertanyaan: [nilai, minimum, maksimum] atau null bila tidak dinilai/kosong. */
export function itemScore(it, v) {
  if (it.noScore) return null;
  const S = (it.options || []).map((o) => (o.s === "" || o.s == null ? NaN : Number(o.s))).filter((x) => !Number.isNaN(x));
  if (CHOICE.includes(it.type)) { if (!S.length || empty(v)) return null; const s = optScore(it, v); return s == null ? null : [s, Math.min(...S), Math.max(...S)]; }
  if (it.type === "multi") { if (!S.length || empty(v)) return null; return [v.reduce((a, x) => a + (optScore(it, x) ?? 0), 0), Math.min(0, S.filter((x) => x < 0).reduce((a, b) => a + b, 0)), S.filter((x) => x > 0).reduce((a, b) => a + b, 0)]; }
  if (it.type === "matrix") { if (!S.length || empty(v)) return null; let a = 0, n = 0; for (const r of it.rows || []) { const s = optScore(it, v[r.v]); if (s != null) { a += s; n++; } } return n ? [a, n * Math.min(...S), n * Math.max(...S), n] : null; }
  if (["rating", "slider", "nps", "integer", "decimal"].includes(it.type) && it.scored) { if (empty(v) && v !== 0) return null; const lo = it.type === "rating" ? 1 : Number(it.min ?? 0), hi = it.type === "rating" ? Number(it.max || 5) : it.type === "nps" ? 10 : Number(it.max ?? 100); return [Number(v), lo, hi]; }
  return null;
}
/** Skor keseluruhan, kategori hasil, dan rata-rata per subskala. */
export function scoreOf(spec, ans) {
  const { vis, vals } = compute(spec, ans), sc = spec.scoring || {}; let sum = 0, lo = 0, hi = 0, n = 0; const subs = {};
  for (const it of spec.items) { if (!vis.has(it.name)) continue; const r = itemScore(it, vals[it.name]); if (!r) continue; sum += r[0]; lo += r[1]; hi += r[2]; const k = r[3] || 1; n += k;
    if (it.sub) { const b = (subs[it.sub] ||= { sum: 0, n: 0 }); b.sum += r[0]; b.n += k; } }
  const mode = sc.mode || "none"; let score = null;
  if (mode === "calc") { const v = vals[sc.calc]; score = v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v); }
  else if (mode !== "none" && n) score = mode === "mean" ? sum / n : mode === "percent" ? (hi > lo ? ((sum - lo) / (hi - lo)) * 100 : 0) : sum;
  if (score != null) score = Math.round(score * 100) / 100;
  const band = score == null ? null : (sc.bands || []).find((b) => score >= Number(b.min === "" || b.min == null ? -Infinity : b.min) && score <= Number(b.max === "" || b.max == null ? Infinity : b.max)) || null;
  return { score, max: mode === "percent" ? 100 : mode === "sum" ? hi : null, band, subs: Object.fromEntries(Object.entries(subs).map(([k, v]) => [k, Math.round((v.sum / v.n) * 100) / 100])), vals, vis,
    alerts: spec.items.filter((it) => vis.has(it.name) && (it.options || []).some((o) => o.alert && (Array.isArray(vals[it.name]) ? vals[it.name].includes(o.v) : it.type === "matrix" ? Object.values(vals[it.name] || {}).includes(o.v) : vals[it.name] === o.v))).map((it) => it.name) };
}
export function validate(it, v, get) {
  const e = empty(v) && v !== 0;
  if (it.required && (e || (it.type === "matrix" && (it.rows || []).some((r) => !v?.[r.v])) || (it.type === "rank" && v.length < (it.options || []).length))) return it.type === "matrix" ? "Isi semua baris." : it.type === "rank" ? "Urutkan semua pilihan." : it.type === "ack" ? "Centang untuk melanjutkan." : "Pertanyaan ini perlu dijawab.";
  if (e) return "";
  if (["integer", "decimal"].includes(it.type)) { const n = Number(v); if (Number.isNaN(n)) return "Isi dengan angka."; if (it.type === "integer" && !Number.isInteger(n)) return "Isi dengan angka bulat."; if (it.min != null && it.min !== "" && n < Number(it.min)) return `Minimal ${it.min}.`; if (it.max != null && it.max !== "" && n > Number(it.max)) return `Maksimal ${it.max}.`; }
  if (it.type === "multi" && it.max && v.length > Number(it.max)) return `Pilih paling banyak ${it.max}.`;
  if (it.constraint && !truthy(it.constraint, get, v)) return it.constraintMsg || "Jawaban belum sesuai.";
  return "";
}
/** Jawaban dalam teks biasa untuk ringkasan dan laporan. */
export function answerText(it, v) {
  const L = (x) => (it.options || []).find((o) => o.v === x)?.l ?? x;
  if (empty(v) && v !== 0) return ""; if (CHOICE.includes(it.type)) return String(L(v)); if (it.type === "multi") return v.map(L).join("; "); if (it.type === "rank") return v.map((x, i) => `${i + 1}. ${L(x)}`).join("; ");
  if (it.type === "matrix") return (it.rows || []).map((r) => `${r.l}: ${v[r.v] ? L(v[r.v]) : "-"}`).join("; "); if (it.type === "gps") return `${v.lat}, ${v.lng}`; if (it.type === "ack") return "Ya"; return String(v);
}

// ---------- tampilan ----------
const pagesOf = (spec) => { const out = []; let cur = null; for (const it of spec.items) { if (it.type === "section") { cur = { sec: it, items: [] }; out.push(cur); } else { if (!cur) { cur = { sec: null, items: [] }; out.push(cur); } if (spec.layout === "one" && cur.items.some((x) => isAnswer(x.type) && x.type !== "calc")) { cur = { sec: cur.sec, items: [] }; out.push(cur); } cur.items.push(it); } } return out.filter((p) => p.items.length || p.sec?.label); };
const req = (it) => (it.required ? ` <span class="rq" aria-label="wajib">*</span>` : "");
function field(it, v, err, vals) {
  const id = "q-" + it.name, A = `data-q="${esc(it.name)}"`, lab = `<span class="qf-l" id="${id}-l">${nl2br(it.label || "")}${req(it)}</span>${it.hint ? `<span class="small muted">${nl2br(it.hint)}</span>` : ""}`;
  if (it.type === "note") return `<div class="card soft qf"><span style="font-size:14px;line-height:1.55">${nl2br(it.label || "")}</span>${it.hint ? `<span class="small muted">${nl2br(it.hint)}</span>` : ""}</div>`;
  if (it.type === "calc") return it.show ? `<div class="card soft qf"><div class="between"><span class="small">${esc(it.label || it.name)}</span><b data-calc="${esc(it.name)}">${esc(vals[it.name] ?? "–") || "–"}</b></div></div>` : "";
  const opts = it.options || [], multi = it.type === "multi"; let c = "";
  const btn = (o, on, extra = "") => `<button type="button" class="opt" role="${multi ? "checkbox" : "radio"}" aria-checked="${on}" data-v="${esc(o.v)}" ${A} ${extra}><span class="mk ${multi ? "sq" : ""}">${on ? (multi ? ico("check", 14) : "<i></i>") : ""}</span><span>${esc(o.l)}</span></button>`;
  if (it.type === "yn") c = `<div class="grid2">${opts.map((o) => `<button type="button" class="opt ctr" role="radio" aria-checked="${v === o.v}" data-v="${esc(o.v)}" ${A}>${esc(o.l)}</button>`).join("")}</div>`;
  else if (it.type === "likert" && opts.length >= 5) { const nums = opts.filter((o) => !o.na), na = opts.find((o) => o.na);
    c = `<div class="lk"><div class="lk-r" style="--n:${nums.length}">${nums.map((o, i) => `<button type="button" role="radio" aria-checked="${v === o.v}" aria-label="${i + 1} dari ${nums.length}: ${esc(o.l)}" data-v="${esc(o.v)}" ${A}>${i + 1}</button>`).join("")}</div><div class="lk-e"><span>${esc(nums[0]?.l)}</span><span>${esc(nums[nums.length - 1]?.l)}</span></div><span class="lk-s" aria-live="polite">${esc(opts.find((o) => o.v === v)?.l || "")}</span>${na ? `<button type="button" class="chip" role="radio" aria-checked="${v === na.v}" aria-pressed="${v === na.v}" data-v="${esc(na.v)}" ${A}>${esc(na.l)}</button>` : ""}</div>`; }
  else if (["single", "likert", "multi"].includes(it.type)) c = opts.map((o) => btn(o, multi ? (v || []).includes(o.v) : v === o.v)).join("");
  else if (it.type === "dropdown") c = `<select class="in" id="${id}" ${A} aria-labelledby="${id}-l"><option value="">Pilih…</option>${opts.map((o) => `<option value="${esc(o.v)}" ${v === o.v ? "selected" : ""}>${esc(o.l)}</option>`).join("")}</select>`;
  else if (it.type === "rank") { const r = v || []; c = `<span class="tiny muted">Ketuk berurutan, mulai dari yang terpenting. Ketuk lagi untuk membatalkan.</span>${opts.map((o) => { const k = r.indexOf(o.v); return `<button type="button" class="opt" aria-pressed="${k >= 0}" data-v="${esc(o.v)}" ${A}><span class="mk num">${k >= 0 ? k + 1 : ""}</span><span>${esc(o.l)}</span></button>`; }).join("")}`; }
  else if (it.type === "matrix") c = (it.rows || []).map((r, ri) => `<div class="mx" role="radiogroup" aria-label="${esc(r.l)}"><span class="small" style="font-weight:600">${ri + 1}. ${esc(r.l)}</span><div class="chips">${opts.map((o) => `<button type="button" class="chip" role="radio" aria-checked="${v?.[r.v] === o.v}" aria-pressed="${v?.[r.v] === o.v}" data-row="${esc(r.v)}" data-v="${esc(o.v)}" ${A}>${esc(o.l)}</button>`).join("")}</div></div>`).join("");
  else if (it.type === "rating") { const m = Number(it.max || 5); c = `<div class="stars-in" role="radiogroup" aria-labelledby="${id}-l">${Array.from({ length: m }, (_, i) => `<button type="button" role="radio" aria-checked="${v === i + 1}" aria-label="${i + 1} dari ${m} bintang" class="${(v || 0) > i ? "on" : ""}" data-v="${i + 1}" data-num="1" ${A}>${(v || 0) > i ? icon.starFull : icon.star}</button>`).join("")}</div>`; }
  else if (it.type === "nps") c = `<div class="lk"><div class="lk-r nps" style="--n:11">${Array.from({ length: 11 }, (_, i) => `<button type="button" role="radio" aria-checked="${v === i}" aria-label="${i} dari 10" data-v="${i}" data-num="1" ${A}>${i}</button>`).join("")}</div><div class="lk-e"><span>${esc(it.minLabel || "Tidak mungkin")}</span><span>${esc(it.maxLabel || "Sangat mungkin")}</span></div></div>`;
  else if (it.type === "slider") { const lo = Number(it.min ?? 0), hi = Number(it.max ?? 10); c = `<div class="between"><span class="small muted">${esc(it.minLabel || lo)}</span><output class="sl-o" data-out="${esc(it.name)}">${v ?? "Geser"}</output><span class="small muted">${esc(it.maxLabel || hi)}</span></div><input type="range" class="${v == null ? "un" : ""}" id="${id}" min="${lo}" max="${hi}" step="${Number(it.step) || 1}" value="${v ?? (lo + hi) / 2}" ${A} aria-labelledby="${id}-l" style="width:100%">`; }
  else if (it.type === "long") c = `<textarea class="in" id="${id}" rows="4" maxlength="2000" ${A} aria-labelledby="${id}-l">${esc(v ?? "")}</textarea>`;
  else if (it.type === "gps") c = `<span class="small muted">Hanya dipakai untuk pertanyaan ini dan dibulatkan ke area sekitar 1 km, bukan alamat persismu.</span>${v ? `<div class="between"><span class="badge good">${ico("pin", 15)}&nbsp;Lokasi tercatat</span><button type="button" class="btn sm gray" data-gpsx="${esc(it.name)}">Hapus</button></div>` : `<button type="button" class="btn sm ghost" data-gps="${esc(it.name)}">${ico("target")} Ambil lokasi saya</button>`}`;
  else if (it.type === "ack") c = `<button type="button" class="check" role="checkbox" aria-checked="${!!v}" data-v="1" ${A}><span class="box">${v ? ico("check", 16) : ""}</span><span style="font-size:14px;font-weight:600">${esc(it.ackLabel || "Saya mengerti dan setuju")}</span></button>`;
  else { const t = { text: "text", integer: "number", decimal: "number", date: "date", time: "time", datetime: "datetime-local" }[it.type] || "text"; c = `<div class="row"><input class="in" id="${id}" type="${t}" ${it.type === "integer" ? 'inputmode="numeric" step="1"' : it.type === "decimal" ? 'inputmode="decimal" step="any"' : t === "text" ? 'maxlength="300"' : ""} ${it.min != null && it.min !== "" && t === "number" ? `min="${esc(it.min)}"` : ""} value="${esc(v ?? "")}" ${A} aria-labelledby="${id}-l">${it.unit ? `<span class="small muted" style="flex:none">${esc(it.unit)}</span>` : ""}</div>`; }
  const group = ["single", "likert", "yn"].includes(it.type) ? `role="radiogroup" aria-labelledby="${id}-l"` : "";
  return `<section class="card qf ${err ? "bad" : ""}" data-card="${esc(it.name)}">${lab}<div class="stack" ${group}>${c}</div>${err ? `<span class="err" role="alert">${esc(err)}</span>` : ""}</section>`;
}

/** Formulir interaktif. onDone(hasil) dipanggil setelah halaman terakhir lolos pemeriksaan. crisis: HTML bantuan bila jawaban ditandai perlu tindak lanjut. */
export function formView(spec, { done = "Kirim", onDone, crisis = "", start = {} } = {}) {
  const ans = { ...start }, pages = pagesOf(spec); let pi = 0, errs = {}, root = null, sig = "", busy = false;
  const shown = (p, vis) => (!p.sec || vis.has(p.sec.name)) && (p.items.some((i) => vis.has(i.name) && (i.type !== "calc" || i.show)) || (p.sec?.label && !p.items.length));
  const next = (d, vis) => { for (let i = pi + d; i >= 0 && i < pages.length; i += d) if (shown(pages[i], vis)) return i; return -1; };
  const draw = () => {
    const { vis, vals } = compute(spec, ans); if (!pages[pi] || !shown(pages[pi], vis)) { const n = next(1, vis); pi = n >= 0 ? n : Math.max(0, next(-1, vis)); }
    const p = pages[pi] || { items: [] }, live = pages.filter((x) => shown(x, vis)), k = live.indexOf(p), sc = scoreOf(spec, ans), list = p.items.filter((i) => vis.has(i.name)); sig = [...vis].join() + sc.alerts.join();
    return `${live.length > 1 ? `<div class="stack" style="gap:6px"><span class="small muted" style="font-weight:600">Bagian ${k + 1} dari ${live.length}</span>${bar(((k + 1) / live.length) * 100)}</div>` : ""}
      ${p.sec?.label ? `<h2 style="font-size:18px">${esc(p.sec.label)}</h2>${p.sec.hint ? `<p class="small muted">${nl2br(p.sec.hint)}</p>` : ""}` : ""}
      ${list.map((i) => field(i, ans[i.name], errs[i.name], vals) + (crisis && sc.alerts.includes(i.name) ? crisis : "")).join("")}
      <div class="${next(-1, vis) >= 0 ? "grid2" : "stack"}">${next(-1, vis) >= 0 ? `<button type="button" class="btn gray" data-fm="prev">Sebelumnya</button>` : ""}<button type="button" class="btn" data-fm="next" ${busy ? "disabled" : ""}>${next(1, vis) >= 0 ? "Lanjut" : done}</button></div>`;
  };
  const paint = () => { const a = document.activeElement, id = root.contains(a) ? a.id : "", q = root.contains(a) ? a.dataset?.q : "", v = a?.dataset?.v, row = a?.dataset?.row; root.innerHTML = draw();
    const f = id ? root.querySelector("#" + CSS.escape(id)) : q ? [...root.querySelectorAll("[data-q]")].find((x) => x.dataset.q === q && x.dataset.v === v && x.dataset.row === row) : null; f?.focus({ preventScroll: true }); };
  const items = Object.fromEntries(spec.items.map((i) => [i.name, i]));
  const soft = () => { const { vis, vals } = compute(spec, ans), s = [...vis].join() + scoreOf(spec, ans).alerts.join(); if (s !== sig) return paint(); root.querySelectorAll("[data-calc]").forEach((e) => { const v = vals[e.dataset.calc]; e.textContent = v === "" || v == null ? "–" : v; }); };
  return { html: `<div class="fm stack" style="gap:12px">${draw()}</div>`, answers: ans, mount(r) {
    root = r.querySelector(".fm");
    root.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return; const it = items[b.dataset.q];
      if (it && b.dataset.v != null) { const v = b.dataset.num ? Number(b.dataset.v) : b.dataset.v, o = ans[it.name]; delete errs[it.name];
        if (it.type === "multi" || it.type === "rank") { let a = [...(o || [])]; if (a.includes(v)) a = a.filter((x) => x !== v); else { const ex = (it.options || []).filter((x) => x.excl).map((x) => x.v); a = ex.includes(v) ? [v] : [...a.filter((x) => !ex.includes(x)), v]; } ans[it.name] = a; }
        else if (it.type === "matrix") ans[it.name] = { ...(o || {}), [b.dataset.row]: v }; else if (it.type === "ack") ans[it.name] = !o;
        else if (o === v && !it.required) delete ans[it.name]; else ans[it.name] = v; return paint(); }
      if (b.dataset.gpsx) { delete ans[b.dataset.gpsx]; return paint(); }
      if (b.dataset.gps) { if (!navigator.geolocation) return toast("Perangkat ini tidak mendukung lokasi."); b.disabled = true; b.textContent = "Mencari lokasi…"; const n = b.dataset.gps;
        navigator.geolocation.getCurrentPosition((g) => { ans[n] = { lat: Math.round(g.coords.latitude * 100) / 100, lng: Math.round(g.coords.longitude * 100) / 100 }; delete errs[n]; paint(); }, () => { toast("Lokasi tidak diizinkan atau tidak ditemukan. Pertanyaan ini bisa dilewati bila tidak wajib.", 4500); paint(); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }); return; }
      if (b.dataset.fm === "prev") { const { vis } = compute(spec, ans); pi = next(-1, vis); errs = {}; paint(); toTop(); }
      if (b.dataset.fm === "next") { const { vis, vals } = compute(spec, ans); errs = {}; for (const i of pages[pi].items) if (vis.has(i.name) && isAnswer(i.type) && i.type !== "calc") { const m = validate(i, ans[i.name], (n) => (vis.has(n) ? vals[n] : "")); if (m) errs[i.name] = m; }
        const bad = Object.keys(errs)[0]; if (bad) { paint(); root.querySelector(`[data-card="${CSS.escape(bad)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }); return toast("Periksa jawaban yang ditandai."); }
        const n = next(1, vis); if (n >= 0) { pi = n; paint(); toTop(); return; }
        if (busy) return; busy = true; paint(); try { await onDone(scoreOf(spec, ans)); } catch (x) { console.error(x); toast("Belum terkirim. Periksa koneksi, lalu coba lagi.", 4000); } busy = false; if (root.isConnected) paint(); }
    });
    const onIn = (e) => { const t = e.target, it = items[t.dataset?.q]; if (!it || t.tagName === "BUTTON") return; const v = t.value;
      ans[it.name] = v === "" ? undefined : it.type === "slider" ? Number(v) : ["integer", "decimal"].includes(it.type) ? Number(v) : v; delete errs[it.name];
      if (it.type === "slider") { t.classList.remove("un"); root.querySelector(`[data-out="${CSS.escape(it.name)}"]`).textContent = v; } if (e.type === "change" || it.type !== "slider") soft(); };
    root.addEventListener("input", onIn); root.addEventListener("change", onIn);
  } };
}
/** Buang nilai kosong agar bisa disimpan ke Firestore. */
export const cleanAnswers = (vals) => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(vals).filter(([, v]) => !empty(v) || v === 0))));
