// Dukungan: menu dukungan (perasaan, psikososial & rohani) dan edukasi. Chat ada di chat.js, AI di assistant.js.
import { LOC, L } from "../lang.js";
import { APP } from "../config.js";
import { raiseFlag, listContent, listQuiz, setCheckin, getCheckin, request, listMoodCheckins, list as listDocs, collection, db } from "../store.js";
import { imgTag, hydrateImages, fmtCount } from "../media.js";
import { toneOf } from "./read.js";
import { page, esc, nl2br, onAct, toast, icon, ico, face, modal, $ } from "../ui.js";
import { fmtTime, fmtShort, ymd } from "../util.js";
import { FI, CAT, resetTiles } from "../features.js";
import { MOOD_COLORS, segBar, lineChart, mountCharts } from "../charts.js";

const MOODS = L(["Berat", "Kurang", "Biasa", "Baik", "Senang"], ["Very low", "Low", "OK", "Good", "Happy"]).map((l, i) => [face(i), l]);
const MOOD_REPLY = ["Terima kasih sudah jujur. Mau bicara dengan konselor sekarang? Kamu tidak harus menanggungnya sendiri.", "Hari yang kurang enak ya. Coba tarik napas pelan 1 menit, atau cerita ke pendampingmu.", "Hari yang biasa juga tidak apa-apa. Jangan lupa istirahat cukup.", "Senang mendengarnya. Pertahankan, ya.", "Hebat! Bagikan semangatmu di komunitas."];

// ---------- riwayat perasaan ----------
const PERIODS = [[7, "7 hari"], [30, "30 hari"], [90, "3 bulan"], [365, "1 tahun"]];
const dayKey = (d) => ymd(d);
function moodHistory(all, days) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const from = ymd(new Date(today.getTime() - (days - 1) * 864e5)), prevFrom = ymd(new Date(today.getTime() - (2 * days - 1) * 864e5));
  const cur = all.filter((x) => x.date >= from), prev = all.filter((x) => x.date >= prevFrom && x.date < from);
  if (!cur.length) return `<p class="small muted" style="margin:0">Belum ada catatan perasaan dalam ${PERIODS.find((p) => p[0] === days)[1].replace("1 tahun", "setahun")} terakhir. Pilih emoji di atas setiap hari, lalu polanya akan terlihat di sini.</p>`;
  const cnt = [0, 0, 0, 0, 0]; cur.forEach((x) => cnt[x.mood]++);
  const pct = (n, t = cur.length) => Math.round((n / t) * 100);
  const hard = pct(cnt[0] + cnt[1]), good = pct(cnt[3] + cnt[4]);
  const top = cnt.indexOf(Math.max(...cnt));
  let cmp = "";
  if (prev.length >= 3) {
    const ph = pct(prev.filter((x) => x.mood <= 1).length, prev.length), diff = hard - ph;
    cmp = diff === 0 ? `sama seperti periode sebelumnya` : diff < 0 ? `<b style="color:#0A8A1F">↓ ${-diff} poin</b> dari periode sebelumnya (${ph}%)` : `<b style="color:#B42318">↑ ${diff} poin</b> dari periode sebelumnya (${ph}%)`;
  }
  let viz = "";
  if (days <= 30) {
    const by = Object.fromEntries(cur.map((x) => [x.date, x.mood]));
    const cells = Array.from({ length: days }, (_, i) => { const d = new Date(today.getTime() - (days - 1 - i) * 864e5); const k = dayKey(d), m = by[k];
      const lbl = `${d.toLocaleDateString(LOC, { weekday: "short", day: "numeric", month: "short" })}: ${m == null ? "tidak dicatat" : MOODS[m][1]}`;
      return `<button type="button" class="ms-c ${m == null ? "none" : ""}" style="${m == null ? "" : `background:${MOOD_COLORS[m]}`}" data-tipcell="${esc(lbl)}" aria-label="${esc(lbl)}">${days <= 7 && m != null ? face(m, 20) : ""}</button>`; }).join("");
    viz = `<div data-tipbox><div class="ms ${days <= 7 ? "wk" : ""}">${cells}</div><span class="tiny muted" data-tipout>Ketuk kotak untuk melihat tanggalnya. Kotak bergaris = tidak dicatat.</span></div>`;
  } else {
    const weeks = {}; cur.forEach((x) => { const d = new Date(x.date + "T00:00:00"); const w = Math.floor((today - d) / (7 * 864e5)); (weeks[w] = weeks[w] || []).push(x.mood); });
    const pts = Object.entries(weeks).map(([w, arr]) => { const avg = arr.reduce((a, b) => a + b, 0) / arr.length + 1; return { t: today.getTime() - w * 7 * 864e5, v: +avg.toFixed(1), label: `Rata-rata ${avg.toFixed(1)} · ${MOODS[Math.round(avg) - 1][1]} (${arr.length} hari)` }; }).sort((a, b) => a.t - b.t);
    viz = `<span class="tiny muted">Rata-rata mingguan (1 = Berat, 5 = Senang)</span>${lineChart(pts, { min: 1, max: 5, yTicks: [1, 3, 5], height: 140, color: "#1F5FA8" })}`;
  }
  const msg = hard >= 50 ? `Separuh hari atau lebih terasa berat. Itu tanda untuk tidak menanggungnya sendirian: <a href="#/chat">cerita ke pendamping</a> atau <a href="#/srq">cek kesehatan jiwa</a>.`
    : good >= 60 ? "Sebagian besar harimu baik. Pertahankan kebiasaan yang membuatmu merasa begini." : "Naik turun itu wajar. Terus catat agar kamu dan pendampingmu bisa melihat polanya.";
  return `<div class="mh-head"><div><span class="mh-big">${face(top, 26)} ${pct(cnt[top])}%</span><span class="small muted">paling sering: <b>${MOODS[top][1]}</b> · ${cur.length} dari ${days} hari tercatat</span></div></div>
    ${segBar(cnt.map((n, i) => ({ label: MOODS[i][1], n, color: MOOD_COLORS[i] })))}
    <div class="mh-rows">${[4, 3, 2, 1, 0].map((i) => `<div class="mh-r"><span class="mh-e" aria-hidden="true">${face(i, 18)}</span><span class="mh-l">${MOODS[i][1]}</span><span class="mh-b"><i style="width:${pct(cnt[i])}%;background:${MOOD_COLORS[i]}"></i></span><b class="mh-p">${pct(cnt[i])}%</b><span class="tiny muted mh-n">${cnt[i]} hr</span></div>`).join("")}</div>
    <p class="small" style="margin:0">Hari berat & kurang: <b>${hard}%</b>${cmp ? ` · ${cmp}` : ""}</p>
    ${viz}<p class="small mood-tip">${msg}</p>`;
}

export async function dukungan(ctx) {
  const ck = await getCheckin(); let mood = ck.mood ?? null;
  let all = await listMoodCheckins(730).catch(() => []), period = Number(localStorage.getItem("t_mood_p")) || 30;
  const histHtml = () => `<div class="chips" role="tablist" aria-label="Periode">${PERIODS.map(([d, l]) => `<button class="chip ${d === period ? "on" : ""}" role="tab" aria-selected="${d === period}" data-act="mp" data-d="${d}">${l}</button>`).join("")}</div><div class="stack" style="gap:12px">${moodHistory(all, period)}</div>`;
  resetTiles();
  const opts = [["chat", "Pendamping dan konselor", "#/chat", "Chat atau jadwalkan sesi, rahasia", "dukung"], ["komunitas", "Komunitas anonim", "#/komunitas", "Grup obrolan yang dimoderasi pendamping", "dukung"], ["ai", "Tanya AI", "#/asisten", "Jawaban cepat 24 jam, tanpa identitasmu", "dukung"],
    ["rohani", "Ruang rohani", "#/edukasi/kat/Rohani", "Renungan sesuai keyakinanmu, opsional", "obat"], ["produktif", "Tetap produktif", "#/edukasi/kat/Produktif", "Kerja, keterampilan, dan hakmu", "lain"], ["psikolog", "Psikolog terdekat", "#/layanan/psikolog", "Cari layanan kesehatan jiwa", "pantau"], ["jiwa", "Cek kesehatan jiwa", "#/srq", "SRQ-20, 3 menit", "pantau"]];
  const moodRow = () => `<div class="moods ${mood != null ? "chosen" : ""}" role="radiogroup" aria-label="Perasaan hari ini">${MOODS.map(([e, l], i) => `<button class="mood" role="radio" aria-checked="${mood === i}" data-act="mood" data-i="${i}"><span class="em" aria-hidden="true">${e}</span>${l}</button>`).join("")}</div>`;
  return {
    html: page({ title: "Dukungan", nav: "dukungan", body: `
      <section class="card"><b>Bagaimana perasaanmu hari ini?</b><div id="mw">${moodRow()}</div>
        <div id="mr">${mood != null ? `<p class="mood-reply">${MOOD_REPLY[mood]}</p>` : ""}</div></section>
      <section class="card" style="gap:12px"><div class="between"><b>Riwayat perasaanmu</b><a class="small" href="#/riwayat" style="font-weight:600">Riwayat skrining ›</a></div><div id="mh" class="stack" style="gap:12px">${histHtml()}</div></section>
      <div class="stack" style="gap:8px">${opts.map(([k, t, h, sub, cat]) => `<a class="ftile wide ${CAT[cat]}" style="--i:${0}" href="${h}"><span class="fi">${FI[k]}</span><span class="txt"><span class="fl">${t}</span><span class="fs">${sub}</span></span></a>`).join("")}</div>
      <a class="card danger link" href="tel:${APP.emergencyNumber}"><b>Sedang sangat berat?</b><span class="small">Bicara dengan pendamping, hubungi ${esc(APP.crisisNumber)}, atau telepon ${APP.emergencyNumber}.</span></a>` }),
    mount(r) {
      r.querySelectorAll(".ftile.wide").forEach((el, i) => el.style.setProperty("--i", i + 2));
      mountCharts(r);
      onAct(r, { mp: (el) => { period = Number(el.dataset.d); try { localStorage.setItem("t_mood_p", period); } catch {} $("#mh", r).innerHTML = histHtml(); mountCharts($("#mh", r)); },
        mood: async (el) => {
        mood = Number(el.dataset.i);
        $("#mw", r).innerHTML = moodRow();
        $("#mr", r).innerHTML = `<p class="mood-reply">${MOOD_REPLY[mood]}</p>`;
        await setCheckin({ mood });
        const today = ymd(); all = [...all.filter((x) => x.date !== today), { date: today, mood }]; $("#mh", r).innerHTML = histHtml(); mountCharts($("#mh", r));
        if (mood === 0) await raiseFlag("suasana_hati", "kuning", "Memilih 'Berat'");
      } });
    }
  };
}

export async function edukasi(ctx, [id, val]) {
  if (id && id !== "kat") { ctx.go("#/baca/" + encodeURIComponent(id)); return null; } // tautan lama
  const [content, stats] = await Promise.all([listContent(), listDocs(collection(db, "contentStats")).catch(() => [])]);
  const st = Object.fromEntries(stats.map((x) => [x.id, x]));
  const quiz = await listQuiz(); const q = quiz[(new Date().getDate()) % quiz.length]; let answered = null;
  const list = id === "kat" ? content.filter((c) => c.cat === val) : content;
  const render = () => page({ title: id === "kat" ? esc(val) : "Edukasi", back: id === "kat" ? "#/dukungan" : "", nav: id === "kat" ? "" : "semua", body: `
    ${q && id !== "kat" ? `<section class="card hero"><span class="label">MITOS ATAU FAKTA?</span><span style="font-size:18px;font-weight:700;line-height:1.4">“${esc(q.statement)}”</span>
      ${answered ? `<p style="background:rgba(255,255,255,.12);border-radius:12px;padding:10px 12px"><b>${q.answer === "mitos" ? "Mitos." : "Fakta."}</b> ${esc(q.explain)}</p>` : `<div class="grid2"><button class="btn light" data-act="q" data-v="mitos">Mitos</button><button class="btn outline-light" data-act="q" data-v="fakta">Fakta</button></div>`}</section>` : ""}
    <h2>${id === "kat" ? "Materi" : "Topik untukmu"}</h2>
    <div class="stack" style="gap:10px">${list.map((c) => { const s = st[c.id] || {}; return `<a class="card link ed-item ${toneOf(c)}" href="#/baca/${esc(c.id)}">
      <span class="ed-th">${c.cover ? imgTag(c.cover, "") : `<span class="ed-ph">${esc((c.cat || "?").slice(0, 1))}</span>`}${c.video ? `<span class="ed-vid" aria-label="Ada video">${ico("play", 14)}</span>` : ""}</span>
      <span class="flex1" style="min-width:0"><b>${esc(c.title)}</b><span class="small muted ed-sum">${esc(c.summary || c.meta || "")}</span>
      <span class="tiny muted ed-st">${esc(c.cat || "")}${c.meta ? " · " + esc(c.meta) : ""} · ${fmtCount(s.reads || 0)} dibaca · ${fmtCount(s.shares || 0)} dibagikan</span></span></a>`; }).join("") || `<p class="small muted">Belum ada materi di kategori ini. Admin dapat menambahkannya.</p>`}</div>
    ${id !== "kat" ? `<button class="card warn link" data-act="report" style="text-align:left"><b>Mengalami diskriminasi?</b><span class="small">Laporkan dengan aman ke pendamping dan layanan bantuan hukum.</span></button>` : ""}` });
  return { html: render(), mount(r) { hydrateImages(r); onAct(r, {
    q: async () => { answered = true; r.innerHTML = render(); hydrateImages(r); await setCheckin({ quiz: true }).catch(() => {}); },
    report: async () => { const v = await modal(`<form class="stack"><h2>Laporkan diskriminasi</h2><p class="small muted">Laporanmu dibaca pendamping dan dirahasiakan.</p><div class="field"><label class="lbl">Di mana terjadi?</label><select class="in" name="where"><option>Layanan kesehatan</option><option>Tempat kerja</option><option>Keluarga atau lingkungan</option><option>Lainnya</option></select></div><div class="field"><label class="lbl">Ceritakan singkat</label><textarea class="in" name="text" maxlength="1000"></textarea></div><button class="btn" data-val="__form">Kirim</button></form>`);
      if (v) { await request("diskriminasi", v); toast("Laporan terkirim. Pendamping akan menghubungimu."); } }
  }); } };
}
