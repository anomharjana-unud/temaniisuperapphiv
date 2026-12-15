// Dukungan: menu dukungan (perasaan, psikososial & rohani) dan edukasi. Chat ada di chat.js, AI di assistant.js.
import { APP } from "../config.js";
import { raiseFlag, listContent, listQuiz, setCheckin, getCheckin, request } from "../store.js";
import { page, esc, nl2br, onAct, toast, icon, modal, $ } from "../ui.js";
import { fmtTime, fmtShort, ymd } from "../util.js";
import { FI, CAT, resetTiles } from "../features.js";

const MOODS = [["😢", "Berat"], ["😟", "Kurang"], ["😐", "Biasa"], ["🙂", "Baik"], ["😄", "Senang"]];
const MOOD_REPLY = ["Terima kasih sudah jujur. Mau bicara dengan konselor sekarang? Kamu tidak harus menanggungnya sendiri.", "Hari yang kurang enak ya. Coba tarik napas pelan 1 menit, atau cerita ke pendampingmu.", "Hari yang biasa juga tidak apa-apa. Jangan lupa istirahat cukup.", "Senang mendengarnya. Pertahankan, ya.", "Hebat! Bagikan semangatmu di komunitas."];

export async function dukungan(ctx) {
  const ck = await getCheckin(); let mood = ck.mood ?? null;
  resetTiles();
  const opts = [["chat", "Pendamping dan konselor", "#/chat", "Chat atau jadwalkan sesi, rahasia", "dukung"], ["komunitas", "Komunitas anonim", "#/komunitas", "Grup obrolan yang dimoderasi pendamping", "dukung"], ["ai", "Tanya AI", "#/asisten", "Teman ngobrol 24 jam, berjalan di perangkatmu", "dukung"],
    ["rohani", "Ruang rohani", "#/edukasi/kat/Rohani", "Renungan sesuai keyakinanmu, opsional", "obat"], ["produktif", "Tetap produktif", "#/edukasi/kat/Produktif", "Kerja, keterampilan, dan hakmu", "lain"], ["psikolog", "Psikolog terdekat", "#/layanan/psikolog", "Cari layanan kesehatan jiwa", "pantau"], ["jiwa", "Cek kesehatan jiwa", "#/srq", "SRQ-20, 3 menit", "pantau"]];
  const moodRow = () => `<div class="moods ${mood != null ? "chosen" : ""}" role="radiogroup" aria-label="Perasaan hari ini">${MOODS.map(([e, l], i) => `<button class="mood" role="radio" aria-checked="${mood === i}" data-act="mood" data-i="${i}"><span class="em" aria-hidden="true">${e}</span>${l}</button>`).join("")}</div>`;
  return {
    html: page({ title: "Dukungan", nav: "dukungan", body: `
      <section class="card"><b>Bagaimana perasaanmu hari ini?</b><div id="mw">${moodRow()}</div>
        <div id="mr">${mood != null ? `<p class="mood-reply">${MOOD_REPLY[mood]}</p>` : ""}</div></section>
      <div class="stack" style="gap:8px">${opts.map(([k, t, h, sub, cat]) => `<a class="ftile wide ${CAT[cat]}" style="--i:${0}" href="${h}"><span class="fi">${FI[k]}</span><span class="txt"><span class="fl">${t}</span><span class="fs">${sub}</span></span></a>`).join("")}</div>
      <a class="card danger link" href="tel:${APP.emergencyNumber}"><b>Sedang sangat berat?</b><span class="small">Bicara dengan pendamping, hubungi ${esc(APP.crisisNumber)}, atau telepon ${APP.emergencyNumber}.</span></a>` }),
    mount(r) {
      r.querySelectorAll(".ftile.wide").forEach((el, i) => el.style.setProperty("--i", i + 2));
      onAct(r, { mood: async (el) => {
        mood = Number(el.dataset.i);
        $("#mw", r).innerHTML = moodRow();
        $("#mr", r).innerHTML = `<p class="mood-reply">${MOOD_REPLY[mood]}</p>`;
        await setCheckin({ mood });
        if (mood === 0) await raiseFlag("suasana_hati", "kuning", "Memilih 'Berat'");
      } });
    }
  };
}

export async function edukasi(ctx, [id, val]) {
  const content = await listContent();
  if (id && id !== "kat") {
    const c = content.find((x) => x.id === id); if (!c) { ctx.go("#/edukasi"); return null; }
    return { html: page({ title: esc(c.title), sub: esc(c.meta || ""), back: "#/edukasi", body: `<section class="card"><p>${nl2br(c.body)}</p></section>
      <button class="btn ghost" data-act="share">Bagikan materi ini</button>` }),
      mount(r) { onAct(r, { share: () => { const t = `${c.title}\n\n${c.body}`; if (navigator.share) navigator.share({ text: t }).catch(() => {}); else { navigator.clipboard?.writeText(t); toast("Disalin."); } } }); } };
  }
  const quiz = await listQuiz(); const q = quiz[(new Date().getDate()) % quiz.length]; let answered = null;
  const list = id === "kat" ? content.filter((c) => c.cat === val) : content;
  const render = () => page({ title: id === "kat" ? esc(val) : "Edukasi", back: id === "kat" ? "#/dukungan" : "", nav: id === "kat" ? "" : "semua", body: `
    ${q && id !== "kat" ? `<section class="card hero"><span class="label">MITOS ATAU FAKTA?</span><span style="font-size:18px;font-weight:700;line-height:1.4">“${esc(q.statement)}”</span>
      ${answered ? `<p style="background:rgba(255,255,255,.12);border-radius:12px;padding:10px 12px"><b>${q.answer === "mitos" ? "Mitos." : "Fakta."}</b> ${esc(q.explain)}</p>` : `<div class="grid2"><button class="btn light" data-act="q" data-v="mitos">Mitos</button><button class="btn outline-light" data-act="q" data-v="fakta">Fakta</button></div>`}</section>` : ""}
    <h2>${id === "kat" ? "Materi" : "Topik untukmu"}</h2>
    ${list.map((c) => `<a class="card link" href="#/edukasi/${esc(c.id)}" style="flex-direction:row;align-items:center;padding:12px 14px"><span class="flex1"><b>${esc(c.title)}</b><br><span class="small muted">${esc(c.cat || "")} · ${esc(c.meta || "")}</span></span>${icon.next}</a>`).join("") || `<p class="small muted">Belum ada materi di kategori ini. Admin dapat menambahkannya.</p>`}
    ${id !== "kat" ? `<button class="card warn link" data-act="report" style="text-align:left"><b>Mengalami diskriminasi?</b><span class="small">Laporkan dengan aman ke pendamping dan layanan bantuan hukum.</span></button>` : ""}` });
  return { html: render(), mount(r) { onAct(r, {
    q: async () => { answered = true; r.innerHTML = render(); await setCheckin({ quiz: true }).catch(() => {}); },
    report: async () => { const v = await modal(`<form class="stack"><h2>Laporkan diskriminasi</h2><p class="small muted">Laporanmu dibaca pendamping dan dirahasiakan.</p><div class="field"><label class="lbl">Di mana terjadi?</label><select class="in" name="where"><option>Layanan kesehatan</option><option>Tempat kerja</option><option>Keluarga atau lingkungan</option><option>Lainnya</option></select></div><div class="field"><label class="lbl">Ceritakan singkat</label><textarea class="in" name="text" maxlength="1000"></textarea></div><button class="btn" data-val="__form">Kirim</button></form>`);
      if (v) { await request("diskriminasi", v); toast("Laporan terkirim. Pendamping akan menghubungimu."); } }
  }); } };
}
