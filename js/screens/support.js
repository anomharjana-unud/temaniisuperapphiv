// Dukungan: chat pendamping, asisten "Teman", menu dukungan (psikososial & rohani), dan edukasi.
import { APP } from "../config.js";
import { setViewing, unread, onChange, myMeta } from "../chatmeta.js";
import { markChatRead, sendMessage, watchMessages, raiseFlag, saveProfile, companionByCode, listFaq, listContent, listQuiz, setCheckin, getCheckin, request, uid } from "../store.js";
import { page, esc, nl2br, onAct, toast, icon, modal, $ } from "../ui.js";
import { fmtTime, fmtShort, ymd } from "../util.js";

export async function chat(ctx) {
  const p = ctx.profile;
  if (!p.companionId) {
    return { html: page({ title: "Chat pendamping", nav: "dukungan", body: `
      <section class="card danger"><b>Butuh bantuan sekarang?</b><p class="small">Jika keadaan darurat, telepon ${APP.emergencyNumber}. Untuk dukungan krisis: ${esc(APP.crisisNumber)}.</p><a class="btn danger sm" href="tel:${APP.emergencyNumber}">Telepon ${APP.emergencyNumber}</a></section>
      <section class="card"><b>Hubungkan dengan pendamping</b><p class="small muted">Masukkan kode dari pendamping sebaya atau manajer kasus di layananmu.</p>
        <input class="in" id="cc" inputmode="numeric" maxlength="8" placeholder="Kode pendamping"><button class="btn" data-act="link">Hubungkan</button></section>
      <a class="card link" href="#/asisten" style="flex-direction:row;align-items:center"><span class="flex1"><b>Tanya asisten Teman dulu</b><br><span class="small muted">Siaga 24 jam untuk pertanyaan umum</span></span>${icon.next}</a>` }),
      mount(r) { onAct(r, { link: async () => { const c = $("#cc", r).value.trim(); const cd = await companionByCode(c).catch(() => null); if (!cd) return toast("Kode tidak ditemukan.");
        await saveProfile({ companionId: cd.uid, companionName: cd.name || "Pendamping", companionOrg: cd.org || "", companionHours: cd.hours || "" }); await ctx.refresh(); toast("Terhubung."); ctx.go("#/chat"); } }); } };
  }
  const render = (msgs) => msgs.map((m) => `<div class="msg ${m.from === "user" ? "me" : "them"} ${m.priority ? "warn" : ""}">${m.priority ? "<b>Butuh bantuan sekarang</b>\n" : ""}${esc(m.text)}<span class="meta">${fmtShort(ymd(new Date(m.at)))} ${fmtTime(m.at)}</span></div>`).join("") || `<p class="small muted" style="text-align:center">Belum ada pesan. Sapa pendampingmu.</p>`;
  return {
    html: page({ title: esc(p.companionName || "Pendamping"), sub: `Pendamping${p.companionOrg ? " · " + esc(p.companionOrg) : ""}${p.companionHours ? " · " + esc(p.companionHours) : ""}`, nav: "dukungan", body: `
      <button class="btn danger" data-act="help">${icon.alert} Butuh bantuan sekarang</button>
      ${"Notification" in window && Notification.permission === "default" ? `<button class="btn sm ghost" data-act="notif">Beri tahu saya jika ada balasan</button>` : ""}
      <div class="msgs" id="msgs"><p class="small muted">Memuat…</p></div>
      <div class="chips">${["Oke kak", "Terima kasih", "Boleh telepon?"].map((q) => `<button class="chip" data-act="quick" data-t="${q}">${q}</button>`).join("")}</div>` }) +
      `<form class="composer" id="cf"><label class="sr" for="m">Tulis pesan</label><input id="m" maxlength="2000" placeholder="Tulis pesan…" autocomplete="off"><button class="icon-btn" style="background:var(--p);color:#fff;border:none" aria-label="Kirim">${icon.send}</button></form>`,
    mount(r) {
      const box = $("#msgs", r); let last = [];
      setViewing(uid());
      const seen = () => { const meta = myMeta(), mine = [...last].reverse().find((x) => x.from === "user");
        return mine && meta?.staffReadAt >= mine.at && last[last.length - 1] === mine ? `<span class="tiny muted" style="align-self:flex-end">Dibaca pendamping</span>` : ""; };
      const draw = () => { box.innerHTML = render(last) + seen(); };
      const read = () => { if (!document.hidden && unread() > 0) markChatRead(uid(), "user"); };
      ctx.cleanup.push(watchMessages(uid(), (m) => { last = m; draw(); window.scrollTo(0, document.body.scrollHeight); read(); }));
      ctx.cleanup.push(onChange(() => { draw(); read(); }));
      const vis = () => read(); document.addEventListener("visibilitychange", vis); ctx.cleanup.push(() => document.removeEventListener("visibilitychange", vis));
      const send = async (t, extra) => { if (!t.trim()) return; await sendMessage(uid(), t, "user", extra); };
      $("#cf", r).onsubmit = async (e) => { e.preventDefault(); const i = $("#m", r); const t = i.value; i.value = ""; await send(t); };
      onAct(r, {
        quick: (el) => send(el.dataset.t),
        notif: async (el) => { const v = await Notification.requestPermission(); el.remove(); toast(v === "granted" ? "Notifikasi aktif. Isi pesan tidak ditampilkan." : "Notifikasi tidak diizinkan."); },
        help: async () => { const v = await modal(`<h2>Apa yang terjadi?</h2><div class="stack">${[["fisik", "Keluhan fisik berat"], ["jiwa", "Merasa tidak aman / ingin menyakiti diri"], ["obat", "Obat habis"], ["kekerasan", "Mengalami kekerasan"], ["lain", "Lainnya"]].map(([v, l]) => `<button class="opt" data-val="${v}">${l}</button>`).join("")}</div>
          <p class="small muted">Darurat? Telepon ${APP.emergencyNumber}. Dukungan krisis: ${esc(APP.crisisNumber)}.</p>`);
          if (!v) return; await raiseFlag("butuh_bantuan", "merah", v); await send({ fisik: "Saya ada keluhan fisik berat.", jiwa: "Saya merasa tidak aman.", obat: "Obat saya habis.", kekerasan: "Saya mengalami kekerasan.", lain: "Saya butuh bantuan." }[v], { priority: true });
          toast("Pendamping diberi tanda prioritas."); }
      });
    }
  };
}

const CRISIS = /(bunuh diri|mengakhiri hidup|ingin mati|mau mati|menyakiti diri|self ?harm|sayat)/i;
const SYMPTOM = /(pusing|sesak|demam|ruam|kuning|nyeri|muntah|diare|pingsan|berdarah|bengkak|sakit)/i;
const DOSE = /(dosis|berapa (butir|tablet|mg)|takaran|dobel|dua kali lipat)/i;

export async function asisten(ctx) {
  const faq = await listFaq(); const log = [];
  const answer = (q) => {
    if (CRISIS.test(q)) return { warn: true, text: `Terima kasih sudah cerita. Kamu tidak sendiri. Jika kamu merasa tidak aman, hubungi ${APP.crisisNumber} atau ${APP.emergencyNumber} sekarang, atau bicara dengan pendampingmu.`, links: [["#/chat", "Bicara dengan pendamping"]] };
    if (SYMPTOM.test(q)) return { warn: true, text: "Keluhan seperti ini perlu dinilai tenaga kesehatan, jadi aku tidak akan menebak penyebabnya. Jangan berhenti minum obat sebelum bicara dengan mereka. Kamu juga bisa mencatat keluhanmu.", links: [["#/chat", "Sambungkan ke pendamping"], ["#/efek", "Catat keluhan"], ["#/layanan", "Cari layanan"]] };
    if (DOSE.test(q)) return { warn: true, text: "Aku tidak memberi aturan dosis obat. Untuk itu, tanyakan langsung ke dokter atau petugas farmasi karena berbeda untuk tiap obat.", links: [["#/chat", "Tanya pendamping"]] };
    const words = q.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
    const best = faq.map((f) => ({ f, s: (f.keywords || []).filter((k) => words.some((w) => w.includes(k) || k.includes(w))).length })).sort((a, b) => b.s - a.s)[0];
    if (best && best.s > 0) return { text: best.f.a, source: best.f.source, links: best.f.link ? [[best.f.link, "Baca selengkapnya"]] : [] };
    return { text: "Maaf, aku belum punya jawaban untuk itu. Pertanyaanmu bisa diteruskan ke pendamping.", links: [["#/chat", "Tanya pendamping"]] };
  };
  const draw = () => log.map((m) => m.me ? `<div class="msg me">${esc(m.text)}</div>` : `<div class="msg them ${m.warn ? "warn" : ""}">${esc(m.text)}${m.source ? `<span class="meta">Sumber: ${esc(m.source)}</span>` : ""}${(m.links || []).map(([h, l]) => `<br><a href="${h}" style="font-weight:700">${l} ›</a>`).join("")}</div>`).join("")
    || `<div class="msg them">Hai, aku Teman. Tanyakan apa saja tentang HIV, IMS, PrEP, pengobatan, atau hakmu. Percakapan ini tidak disimpan.</div>`;
  return {
    html: page({ title: "Teman", sub: "Asisten · jawaban dari materi yang diverifikasi", back: "#/beranda", body: `
      <div class="msgs" id="msgs">${draw()}</div>
      <div class="chips">${faq.slice(0, 4).map((f) => `<button class="chip" data-act="ask" data-q="${esc(f.q)}">${esc(f.q)}</button>`).join("")}</div>
      <p class="tiny muted" style="text-align:center">Teman bukan dokter: tidak memberi diagnosis atau dosis obat. Versi ini mencari jawaban dari materi terverifikasi; bisa dihubungkan ke model AI nanti.</p>` }) +
      `<form class="composer" id="af"><label class="sr" for="q">Tulis pertanyaan</label><input id="q" maxlength="300" placeholder="Tanya apa saja, rahasia…" autocomplete="off"><button class="icon-btn" style="background:var(--p);color:#fff;border:none" aria-label="Kirim">${icon.send}</button></form>`,
    mount(r) {
      const ask = (q) => { log.push({ me: true, text: q }, answer(q)); $("#msgs", r).innerHTML = draw(); window.scrollTo(0, document.body.scrollHeight); };
      $("#af", r).onsubmit = (e) => { e.preventDefault(); const i = $("#q", r); if (i.value.trim()) ask(i.value.trim()); i.value = ""; };
      onAct(r, { ask: (el) => ask(el.dataset.q) });
    }
  };
}

export async function dukungan(ctx) {
  const ck = await getCheckin(); let mood = ck.mood ?? null;
  const replies = ["Terima kasih sudah jujur. Mau bicara dengan konselor sekarang? Kamu tidak harus menanggungnya sendiri.", "Hari yang kurang enak ya. Coba tarik napas pelan 1 menit, atau cerita ke pendampingmu.", "Hari yang biasa juga tidak apa-apa. Jangan lupa istirahat cukup.", "Senang mendengarnya. Pertahankan, ya.", "Hebat! Bagikan semangatmu di komunitas."];
  const colors = ["#4A3C3E", "#A8999A", "#E3D7D6", "#E8A9B3", "#B23A48"];
  const render = () => page({ title: "Dukungan", nav: "dukungan", body: `
    <section class="card"><b>Bagaimana perasaanmu hari ini?</b>
      <div class="grid5" role="radiogroup">${["Berat", "Kurang", "Biasa", "Baik", "Senang"].map((l, i) => `<button class="opt" role="radio" aria-checked="${mood === i}" style="flex-direction:column;gap:5px;padding:8px 2px;font-size:11.5px;justify-content:center" data-act="mood" data-i="${i}"><span class="dot" style="width:16px;height:16px;border-radius:8px;background:${colors[i]}"></span>${l}</button>`).join("")}</div>
      ${mood != null ? `<p class="small" style="background:var(--p-tint);border-radius:12px;padding:10px 12px;color:var(--p-ink)">${replies[mood]}</p>` : ""}</section>
    ${[["#/chat", icon.chat, "Pendamping dan konselor", "Chat atau jadwalkan sesi, rahasia"], ["#/komunitas", icon.people, "Komunitas anonim", "Ruang berbagi yang dimoderasi pendamping"], ["#/edukasi/kat/Rohani", icon.heart, "Ruang rohani", "Renungan sesuai keyakinanmu, opsional"], ["#/edukasi/kat/Produktif", icon.book, "Tetap produktif", "Kerja, keterampilan, dan hakmu"], ["#/layanan/psikolog", icon.pin, "Psikolog terdekat", "Cari layanan kesehatan jiwa"], ["#/srq", icon.check, "Cek kesehatan jiwa", "SRQ-20, 3 menit"]].map(([h, ic, t, s]) => `<a class="card link" href="${h}" style="flex-direction:row;align-items:center;padding:12px 14px"><span style="width:40px;height:40px;border-radius:12px;background:var(--p-tint);display:flex;align-items:center;justify-content:center;color:var(--p);flex:none">${ic}</span><span class="flex1"><b>${t}</b><br><span class="small muted">${s}</span></span></a>`).join("")}
    <a class="card danger link" href="tel:${APP.emergencyNumber}"><b>Sedang sangat berat?</b><span class="small">Bicara dengan pendamping, hubungi ${esc(APP.crisisNumber)}, atau telepon ${APP.emergencyNumber}.</span></a>` });
  return { html: render(), mount(r) { onAct(r, { mood: async (el) => { mood = Number(el.dataset.i); await setCheckin({ mood }); if (mood === 0) await raiseFlag("suasana_hati", "kuning", "Memilih 'Berat'"); r.innerHTML = render(); } }); } };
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
