// Pencegahan: PrEP, PEP, cek IMS, ajak tes (notifikasi pasangan & kode undangan jejaring), tautan undangan.
import { APP } from "../config.js";
import { stat, saveMed, getMed, addItem, raiseFlag, request, myInvite, createInvite, inviteUses, useInvite, myRequests } from "../store.js";
import { page, esc, onAct, chips, toast, icon, bar } from "../ui.js";
import { ymd, addDays, parseYmd, daysBetween, fmtDate, fmtShort, icsDaily, download, code, pad } from "../util.js";
import { medState, doseCard, doseHandlers, yesterdayPrompt } from "./parts.js";

export function berandaCegah(ctx) { ctx.go("#/beranda"); return null; }

function icsOnce(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const f = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Catatan//ID", ...events.map((e, i) => ["BEGIN:VEVENT", `UID:c-${Date.now()}-${i}@local`, `DTSTAMP:${stamp}`, `DTSTART:${f(e.at)}`, "DURATION:PT5M", `SUMMARY:${APP.disguiseName}`, `DESCRIPTION:${e.note}`, "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", `DESCRIPTION:${APP.disguiseName}`, "END:VALARM", "END:VEVENT"].join("\r\n")), "END:VCALENDAR"].join("\r\n");
}

export async function prep(ctx) {
  const s = await medState("prep"); const st = { tab: s.med?.regimen === "211" ? 1 : 0 };
  const visits = () => { if (!s.med?.startDate) return ""; const st0 = parseYmd(s.med.startDate); const pts = [["Bulan ke-1 · kontrol dan ambil obat", addDays(st0, 30)], ["Bulan ke-3 · tes HIV dan IMS", addDays(st0, 90)]];
    for (let k = 2; k < 8; k++) pts.push([`Kontrol rutin · tes HIV dan IMS`, addDays(st0, 90 * k)]);
    const next = pts.filter(([, d]) => d >= new Date()).slice(0, 3);
    return `<section class="card"><b>Jadwal kunjungan PrEP</b>${next.map(([l, d], i) => `<div class="row"><span class="dot" style="background:${i ? "var(--line2)" : "var(--p)"}"></span><span class="flex1 small">${l}</span><span class="small" style="color:var(--p);font-weight:600">${fmtShort(ymd(d))}</span></div>`).join("")}</section>`; };
  const render = () => page({ title: "PrEP, obat pencegah HIV", back: "#/beranda", body: `
    <div class="seg" role="tablist"><button role="tab" data-act="tab" data-i="0" aria-selected="${st.tab === 0}">Harian</button><button role="tab" data-act="tab" data-i="1" aria-selected="${st.tab === 1}">Sesuai kebutuhan</button></div>
    ${st.tab === 0 ? `<section class="card"><span style="font-size:24px;font-weight:700;color:var(--p-dark)">1 butir setiap hari</span>
        <p class="small muted">Untuk semua orang, termasuk perempuan, transpuan yang memakai hormon, dan pengguna napza suntik. Mulai paling lambat 7 hari sebelum berisiko.</p></section>
        ${s.med?.regimen === "harian" && s.med.active !== false ? doseCard(s, { hero: false }) + yesterdayPrompt(s) + `<button class="btn gray" data-act="ics">Tambahkan pengingat ke kalender ponsel</button>` : `
        <section class="card"><b>Sudah menerima PrEP dari layanan?</b>
          <div class="grid2"><div class="field"><label class="lbl" for="tm">Jam minum</label><input class="in" id="tm" type="time" value="21:00"></div>
          <div class="field"><label class="lbl" for="stk">Jumlah butir diterima</label><input class="in" id="stk" type="number" min="0" value="30"></div></div>
          <button class="btn" data-act="start-daily">Mulai catat PrEP harian</button></section>`}`
      : `<section class="card"><div class="grid3" style="text-align:center">${[["2", "2–24 jam sebelum seks"], ["1", "24 jam setelah dosis awal"], ["1", "48 jam setelah dosis awal"]].map(([n, l]) => `<div style="background:var(--p-tint);border-radius:12px;padding:10px 4px"><b style="font-size:22px;color:var(--p-dark)">${n}</b><br><span class="tiny">${l}</span></div>`).join("")}</div>
        <p class="small muted">Hanya untuk laki-laki yang tidak memakai terapi hormon estradiol. Jika seks berlanjut, teruskan 1 butir sehari sampai 2 hari setelah seks terakhir.</p>
        <div class="field"><label class="lbl" for="first">Kapan dosis awal (2 butir) diminum?</label><input class="in" id="first" type="datetime-local"></div>
        <button class="btn" data-act="ics211">Unduh pengingat 2-1-1 ke kalender</button></section>`}
    ${visits()}
    <section class="card soft"><p class="small" style="color:var(--p-ink)">PrEP tidak mencegah IMS lain. Tetap pakai kondom dan pelicin agar perlindunganmu lengkap.</p></section>
    <a class="btn ghost" href="#/layanan/prep">Cari layanan PrEP terdekat</a>
    ${s.med && s.med.active !== false ? `<button class="btn gray" data-act="stop">Saya berhenti PrEP</button>` : ""}` });
  return {
    html: render(),
    mount(r) {
      onAct(r, {
        ...doseHandlers(() => ctx.go("#/prep")),
        tab: (el) => { st.tab = Number(el.dataset.i); r.innerHTML = render(); },
        "start-daily": async () => { stat({ prepActive: true, prepStart: ymd() }); await saveMed("prep", { regimen: "harian", times: [r.querySelector("#tm").value || "21:00"], pillsPerDose: 1, stock: Number(r.querySelector("#stk").value || 0), startDate: ymd(), active: true }); toast("PrEP harian mulai dicatat."); ctx.go("#/prep"); },
        ics: () => download("catatan.ics", icsDaily(s.med.times), "text/calendar"),
        ics211: () => { const v = r.querySelector("#first").value; if (!v) return toast("Isi waktu dosis awal dulu."); const t0 = new Date(v);
          download("catatan.ics", icsOnce([{ at: t0, note: "2 butir" }, { at: new Date(t0.getTime() + 864e5), note: "1 butir" }, { at: new Date(t0.getTime() + 2 * 864e5), note: "1 butir" }]), "text/calendar");
          saveMed("prep", { regimen: "211", lastPlan: v, active: true, startDate: s.med?.startDate || ymd() }); },
        stop: async () => { stat({ prepActive: false }); await saveMed("prep", { active: false, stoppedAt: Date.now() }); toast("Dicatat. Bicarakan dengan petugas sebelum berhenti, ya."); ctx.go("#/prep"); }
      });
    }
  };
}

export async function pep(ctx) {
  const s = await medState("pep");
  const course = s.med && s.med.active !== false;
  const st = { tab: course ? 1 : 0, exposure: localStorage.getItem("t_exposure") || "" };
  const left = () => { if (!st.exposure) return null; return Math.max(0, Math.round(APP.clinical.pepWindowHours - (Date.now() - new Date(st.exposure)) / 36e5)); };
  const day = course ? daysBetween(parseYmd(s.med.startDate), new Date()) + 1 : 0;
  const taken = new Set(s.doses.map((d) => d.date));
  const render = () => page({ title: "PEP darurat", back: "#/beranda", body: `
    <div class="seg" role="tablist"><button role="tab" data-act="tab" data-i="0" aria-selected="${st.tab === 0}">Baru terpapar</button><button role="tab" data-act="tab" data-i="1" aria-selected="${st.tab === 1}">Sedang minum PEP</button></div>
    ${st.tab === 0 ? `<section class="card hero" style="background:var(--danger)"><span class="label" style="color:#FCDCCB">WAKTU UNTUK MULAI PEP</span>
        <span style="font-size:30px;font-weight:700">${left() == null ? "Maks. 72 jam" : left() > 0 ? `Sisa ${left()} jam` : "Lewat 72 jam"}</span>
        <p style="color:#FEEADF">${left() === 0 ? "PEP mungkin sudah tidak efektif, tapi tetap datang ke layanan untuk tes dan saran." : "PEP harus dimulai dalam 72 jam setelah paparan. Makin cepat, makin baik."}</p></section>
      <section class="card"><label class="lbl" for="exp">Kapan paparan terjadi?</label><input class="in" id="exp" type="datetime-local" value="${esc(st.exposure)}"><span class="tiny muted">Hanya disimpan di ponselmu untuk menghitung sisa waktu.</span></section>
      <a class="btn big" href="#/layanan/pep">Cari layanan PEP</a>
      <button class="btn ghost" data-act="help">Minta pendamping menemani</button>
      <p class="small muted" style="text-align:center">Di luar jam layanan, datang ke IGD rumah sakit dan sebutkan “PEP”.</p>`
    : course ? `<section class="card hero"><div class="between"><span class="big">Hari ${Math.min(day, APP.clinical.pepDays)} dari ${APP.clinical.pepDays}</span><span class="note">${Math.max(0, APP.clinical.pepDays - day)} hari lagi</span></div>
        <div style="display:grid;grid-template-columns:repeat(14,1fr);gap:3px" role="img" aria-label="${taken.size} dosis tercatat">${Array.from({ length: APP.clinical.pepDays }, (_, i) => { const d = ymd(addDays(parseYmd(s.med.startDate), i)); return `<span style="height:14px;border-radius:4px;background:${taken.has(d) ? "var(--accent-dark)" : d === ymd() ? "#fff" : "rgba(255,255,255,.2)"}"></span>`; }).join("")}</div></section>
      ${day <= APP.clinical.pepDays ? doseCard(s, { hero: false }) : `<section class="card good"><b>PEP selesai.</b><span class="small">Lakukan tes HIV lanjutan sesuai jadwal dari petugas. Jika risiko berlanjut, tanyakan soal PrEP.</span><a class="btn sm" href="#/prep">Pelajari PrEP</a><button class="btn sm gray" data-act="end">Tutup catatan PEP</button></section>`}
      <a class="card link" href="#/efek" style="flex-direction:row;align-items:center"><span class="flex1"><b>Ada keluhan?</b><br><span class="small muted">Catat, jangan berhenti sendiri</span></span>${icon.next}</a>`
    : `<section class="card"><b>Sudah mendapat PEP dari layanan?</b><div class="field"><label class="lbl" for="tm">Jam minum</label><input class="in" id="tm" type="time" value="08:00"></div><button class="btn" data-act="start">Mulai catat PEP 28 hari</button></section>`}` });
  return {
    html: render(),
    mount(r) {
      r.addEventListener("change", (e) => { if (e.target.id === "exp") { st.exposure = e.target.value; localStorage.setItem("t_exposure", st.exposure); r.innerHTML = render(); } });
      onAct(r, {
        ...doseHandlers(() => ctx.go("#/pep")),
        tab: (el) => { st.tab = Number(el.dataset.i); r.innerHTML = render(); },
        help: async () => { await raiseFlag("pep_72jam", "merah", "Minta ditemani ke layanan PEP"); toast("Pendamping diberi tanda prioritas."); ctx.go("#/chat"); },
        start: async () => { await saveMed("pep", { regimen: "pep", times: [r.querySelector("#tm").value || "08:00"], pillsPerDose: 1, startDate: ymd(), active: true }); localStorage.removeItem("t_exposure"); ctx.go("#/pep"); },
        end: async () => { await saveMed("pep", { active: false, endedAt: Date.now() }); ctx.go("#/beranda"); }
      });
    }
  };
}

const IMS_ITEMS = [["luka", "Luka atau lecet di kelamin, anus, atau mulut"], ["cairan", "Keluar cairan atau nanah dari kelamin atau anus"], ["nyeri", "Nyeri atau panas saat buang air kecil"], ["benjol", "Gatal, benjolan, atau kutil di kelamin"], ["ruam", "Ruam di badan, telapak tangan, atau kaki"], ["risiko", "Tidak ada gejala, tapi berhubungan seks tanpa kondom"]];
export function ims(ctx) {
  const sel = new Set();
  let saved = false;
  const result = () => { const sym = [...sel].filter((x) => x !== "risiko").length;
    if (sym) return ["warn", "Sebaiknya periksa minggu ini", "Gejala ini bisa tanda IMS. Kebanyakan IMS bisa diobati sampai tuntas oleh petugas. Hindari seks tanpa kondom sampai diperiksa."];
    if (sel.has("risiko")) return ["soft", "Waktunya tes IMS rutin", "Tanpa gejala pun, IMS bisa ada. Tes bersama tes HIV di layanan terdekat."];
    return ["", "Tidak ada gejala yang dipilih", "Tetap pakai kondom dan pelicin, dan tes rutin jika berisiko."]; };
  const render = () => { const [c, t, b] = result(); return page({ title: "Cek infeksi menular seksual", back: "#/kesehatanku", body: `
    <p class="small muted">Pilih yang kamu alami dalam 2 minggu terakhir. Jawaban rahasia.</p>
    <section class="card">${IMS_ITEMS.map(([k, l]) => `<button class="check" role="checkbox" data-act="t" data-k="${k}" aria-checked="${sel.has(k)}"><span class="box">${sel.has(k) ? "✓" : ""}</span><span style="font-size:14px">${l}</span></button>`).join("")}</section>
    <section class="card ${c}"><b>${t}</b><p class="small">${b}</p></section>
    <button class="btn ghost" data-act="record">Simpan ke riwayat skrining</button>
    <div class="grid2"><a class="btn" href="#/layanan/ims" data-act="save">Cari layanan IMS</a><a class="btn ghost" href="#/ajak-tes">Beri tahu pasangan</a></div>
    <p class="tiny muted" style="text-align:center">Banyak IMS tidak bergejala. Jika berisiko, periksa rutin tiap 3 bulan bersama tes HIV.</p>` }); };
  return {
    html: render(),
    mount(r) { onAct(r, {
      t: (el) => { const k = el.dataset.k; sel.has(k) ? sel.delete(k) : sel.add(k); saved = false; r.innerHTML = render(); },
      save: async () => { if (!saved) await addItem("screenings", { type: "ims", items: [...sel], result: result()[1] }); ctx.go("#/layanan/ims"); },
      record: async () => { if (saved) return toast("Sudah tersimpan."); saved = true; await addItem("screenings", { type: "ims", items: [...sel], result: result()[1] }); toast("Tersimpan. Lihat di Riwayat skrining."); }
    }); }
  };
}

export async function ajakTes(ctx) {
  const [inv, reqs] = await Promise.all([myInvite(), myRequests("notif_pasangan")]);
  const uses = inv ? await inviteUses(inv.id).catch(() => []) : [];
  const st = { mode: 1 };
  const link = inv ? `${location.origin}${location.pathname}#/undangan/${inv.id}` : "";
  const msg = "Halo. Seseorang yang peduli padamu menyarankan kamu tes HIV. Tesnya rahasia, mudah, dan tersedia di dekatmu.";
  const render = () => page({ title: "Ajak pasangan dan teman tes", back: "#/beranda", body: `
    <p class="small muted">Pilih cara yang paling nyaman. Identitasmu tidak akan dibuka tanpa izinmu.</p>
    ${[["Pesan tanpa nama", "Dikirim petugas, tanpa namamu"], ["Kode undangan", "Bagikan ke teman dan jejaringmu"], ["Dibantu petugas", "Konselor atau pendamping yang menghubungi"]].map(([t, s], i) => `<button class="opt" data-act="mode" data-i="${i}" aria-pressed="${st.mode === i}"><span class="stack" style="gap:2px"><b>${t}</b><span class="small muted" style="font-weight:400">${s}</span></span></button>`).join("")}
    ${st.mode === 1 ? `<section class="card"><span class="lbl">Kode undanganmu</span>
        ${inv ? `<div class="between" style="border:2px dashed var(--p);border-radius:14px;padding:14px"><b style="font-size:24px;letter-spacing:.08em;color:var(--p-dark)">${esc(inv.id)}</b><span class="tiny muted">Berlaku sampai ${fmtShort(ymd(new Date(inv.expires)))}</span></div>
        <p class="small muted">Teman yang membuka tautan atau memakai kode ini diarahkan ke skrining dan tes. Kamu hanya melihat jumlahnya, bukan siapa orangnya.</p>
        <div class="grid2"><div class="card soft" style="padding:10px;gap:0"><b style="font-size:20px">${uses.length}</b><span class="tiny">memakai kodemu</span></div><div class="card soft" style="padding:10px;gap:0"><b style="font-size:20px">${uses.filter((u) => u.tested).length}</b><span class="tiny">sudah tes</span></div></div>
        <button class="btn" data-act="share">Bagikan tautan</button>` : `<button class="btn" data-act="make">Buat kode undangan</button>`}</section>`
    : `<section class="card"><p class="small muted">${st.mode === 0 ? "Petugas mengirim pesan berikut dari nomor layanan, tanpa menyebut namamu:" : "Konselor atau pendamping menghubungi pasanganmu secara rahasia."}</p>
        ${st.mode === 0 ? `<div style="background:var(--chip);border-radius:14px;padding:12px" class="small">${msg}</div>` : ""}
        <div class="field"><label class="lbl" for="kontak">Kontak pasangan</label><input class="in" id="kontak" placeholder="Nomor HP atau nama akun" maxlength="60"></div>
        <button class="btn" data-act="send">${st.mode === 0 ? "Minta petugas mengirim" : "Minta bantuan pendamping"}</button>
        ${reqs.length ? `<span class="tiny muted">${reqs.length} permintaan terkirim · terakhir ${fmtShort(ymd(new Date(reqs[0].at)))} (${esc(reqs[0].status)})</span>` : ""}</section>`}` });
  return {
    html: render(),
    mount(r) { onAct(r, {
      mode: (el) => { st.mode = Number(el.dataset.i); r.innerHTML = render(); },
      make: async () => { await createInvite(code(6)); ctx.go("#/ajak-tes"); },
      share: async () => { const text = `${msg} ${link}`; if (navigator.share) navigator.share({ text }).catch(() => {}); else { await navigator.clipboard?.writeText(text); toast("Tautan disalin."); } },
      send: async () => { const c = r.querySelector("#kontak").value.trim(); if (!c) return toast("Isi kontak pasangan."); await request("notif_pasangan", { contact: c, mode: st.mode === 0 ? "anonim" : "petugas", hideName: true }); toast("Terkirim ke pendamping."); ctx.go("#/ajak-tes"); }
    }); }
  };
}

export async function undangan(ctx, [c]) {
  if (!c) { ctx.go("#/beranda"); return null; }
  if (!ctx.user) { localStorage.setItem("t_invite", c); ctx.go("#/sambutan"); return null; }
  await useInvite(c).catch(() => {}); toast("Terima kasih sudah mau cek kesehatan."); ctx.go("#/skrining"); return null;
}
