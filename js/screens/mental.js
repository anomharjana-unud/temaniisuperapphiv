// Kesehatan jiwa (SRQ-20) dan kualitas hidup.
import { APP } from "../config.js";
import { addItem, latestScreening, listScreenings, raiseFlag, listQol } from "../store.js";
import { page, esc, onAct, toast, icon, bar } from "../ui.js";
import { SRQ20, SRQ_SUICIDE_INDEX } from "../defaults.js";
import { fmtDate, ymd, addDays } from "../util.js";

const crisisCard = () => `<section class="card danger" role="alert"><b>Terima kasih sudah jujur. Kamu tidak sendiri.</b>
  <p class="small">Mau bicara dengan konselor sekarang? Jika merasa tidak aman, hubungi ${esc(APP.crisisNumber)} atau ${APP.emergencyNumber}.</p>
  <a class="btn danger" href="#/chat">Bicara dengan pendamping sekarang</a><a class="btn ghost" href="tel:${APP.emergencyNumber}">Telepon ${APP.emergencyNumber}</a></section>`;

export function srq(ctx) {
  const ans = {}; let i = 0, crisisShown = false;
  const render = () => page({ title: null, body: `
    <div class="row" style="padding-top:16px"><a class="icon-btn plain" href="#/kesehatanku" aria-label="Kembali">${icon.back}</a>
      <div class="flex1 stack" style="gap:6px"><span class="small muted" style="font-weight:600">Kesehatan jiwa · pertanyaan ${i + 1} dari 20</span>${bar(((i + 1) / 20) * 100)}</div></div>
    <span class="small muted">Dalam 30 hari terakhir…</span>
    <h1 style="margin:0;font-size:24px;line-height:1.35;min-height:96px">${SRQ20[i]}</h1>
    <div class="grid2"><button class="btn big ${ans[i] === true ? "" : "gray"}" data-act="a" data-v="1">Ya</button><button class="btn big ${ans[i] === false ? "" : "gray"}" data-act="a" data-v="0">Tidak</button></div>
    ${crisisShown ? crisisCard() + `<button class="btn gray" data-act="cont">Lanjutkan pertanyaan</button>` : ""}
    <div class="between mt-auto"><button class="btn sm gray" data-act="prev" ${i === 0 ? "disabled" : ""}>Sebelumnya</button>${Object.keys(ans).length === 20 ? `<button class="btn sm" data-act="finish">Lihat hasil</button>` : ""}</div>
    <span class="tiny muted" style="text-align:center">SRQ-20. Ini bukan diagnosis.</span>` });
  return { html: render(), mount(r) { onAct(r, {
    a: async (el) => { ans[i] = el.dataset.v === "1";
      if (i === SRQ_SUICIDE_INDEX && ans[i]) { crisisShown = true; await raiseFlag("krisis", "merah", "SRQ-20 butir pikiran mengakhiri hidup"); r.innerHTML = render(); return; }
      if (i < 19) i++; r.innerHTML = render(); },
    cont: () => { crisisShown = false; if (i < 19) i++; r.innerHTML = render(); },
    prev: () => { if (i > 0) i--; crisisShown = false; r.innerHTML = render(); },
    finish: async () => { const score = Object.values(ans).filter(Boolean).length; const flag = score >= APP.clinical.srqCutoff;
      await addItem("screenings", { type: "srq20", answers: ans, score, positive: flag, suicide: !!ans[SRQ_SUICIDE_INDEX] });
      if (flag) await raiseFlag("srq20", "kuning", `Skor ${score}`); ctx.go("#/srq-hasil"); }
  }); } };
}

export async function srqHasil(ctx) {
  const s = await latestScreening("srq20"); if (!s) { ctx.go("#/srq"); return null; }
  const pos = s.score >= APP.clinical.srqCutoff;
  return { html: page({ title: "Hasil skrining kesehatan jiwa", back: "#/kesehatanku", body: `
    ${s.suicide ? crisisCard() : ""}
    <section class="card" style="flex-direction:row;align-items:center;gap:16px"><div style="width:84px;height:84px;border-radius:42px;border:8px solid ${pos ? "#F8DFB5" : "var(--p-tint2)"};display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none"><b style="font-size:24px">${s.score}</b><span class="tiny">dari 20</span></div>
      <div class="stack" style="gap:4px"><span class="badge ${pos ? "warn" : "good"}" style="align-self:flex-start">${pos ? "Perlu perhatian" : "Dalam batas wajar"}</span><span class="small">${pos ? "Jawabanmu menunjukkan kamu mungkin sedang memikul beban emosional yang berat." : "Tetap jaga dirimu. Kamu bisa bicara dengan konselor kapan saja."}</span></div></section>
    <p class="small muted">Ini bukan diagnosis. Skor ${APP.clinical.srqCutoff} atau lebih berarti sebaiknya bicara dengan tenaga kesehatan jiwa.</p>
    <h2>Pilih yang paling nyaman untukmu</h2>
    <a class="card link sel" href="#/layanan/psikolog"><b>Jadwalkan sesi dengan psikolog</b><span class="small muted">Cari layanan psikolog terdekat</span></a>
    <a class="card link" href="#/chat"><b>Cerita ke pendamping dulu</b><span class="small muted">Pendamping melihat hasil ini hanya jika kamu izinkan di menu Privasi</span></a>
    <a class="card link" href="#/komunitas"><b>Gabung komunitas dukungan</b><span class="small muted">Bertemu orang dengan pengalaman serupa</span></a>
    <section class="card soft"><div class="between small"><span>Skrining berikutnya</span><b>${fmtDate(ymd(addDays(new Date(s.at), 90)))}</b></div></section>` }) };
}

export async function kualitas(ctx) {
  const [items, hist] = await Promise.all([listQol(), listScreenings("qol")]);
  const last = hist[0]; const ans = {}; let i = 0, run = false;
  const SCALE = ["Sangat buruk", "Buruk", "Biasa saja", "Baik", "Sangat baik"];
  const render = () => page({ title: "Kualitas hidupku", back: "#/kesehatanku", body: run ? `
    <section class="card sel"><div class="between"><span class="tiny" style="font-weight:700;color:var(--p)">PERTANYAAN ${i + 1} DARI ${items.length} · ${esc(items[i].domain).toUpperCase()}</span></div>
      <span style="font-size:18px;font-weight:700;line-height:1.4">${esc(items[i].text)}</span>
      <div class="stack">${SCALE.map((l, v) => `<button class="opt" data-act="a" data-v="${v}" aria-pressed="${ans[items[i].id] === v}">${l}</button>`).join("")}</div></section>
    <button class="btn sm gray" data-act="prev" ${i === 0 ? "disabled" : ""}>Sebelumnya</button>` : `
    ${last ? `<section class="card"><div class="between"><b>Hasil ${fmtDate(ymd(new Date(last.at)))}</b><span class="tiny muted">0–100, makin tinggi makin baik</span></div>
      ${Object.entries(last.domains || {}).map(([d, v]) => `<div class="row"><span class="small" style="width:120px;flex:none">${esc(d)}</span><div class="flex1">${bar(v)}</div><b class="small" style="width:28px;text-align:right">${v}</b></div>`).join("")}</section>` : ""}
    <section class="card sel"><b>${last ? "Isi kuesioner terbaru" : "Kenali kualitas hidupmu"}</b><p class="small muted">${items.length} pertanyaan, sekitar 2 menit. Diisi setiap 6 bulan.</p><button class="btn" data-act="go">Mulai</button></section>
    <p class="tiny muted" style="text-align:center">Hasilnya membantu pendamping dan, tanpa identitasmu, menjadi bukti dampak program. Versi sementara; akan diganti instrumen WHOQOL-HIV BREF setelah izin.</p>` });
  return { html: render(), mount(r) { onAct(r, {
    go: () => { run = true; i = 0; r.innerHTML = render(); },
    prev: () => { if (i > 0) i--; r.innerHTML = render(); },
    a: async (el) => { ans[items[i].id] = Number(el.dataset.v);
      if (i < items.length - 1) { i++; r.innerHTML = render(); return; }
      const domains = {}; for (const it of items) domains[it.domain] = Math.round((ans[it.id] / 4) * 100);
      await addItem("screenings", { type: "qol", answers: ans, domains }); toast("Terima kasih. Hasil tersimpan."); ctx.go("#/kualitas"); }
  }); } };
}
