// Beranda terpadu (isi menyesuaikan status), Kesehatanku, dan Semua fitur.
import { APP } from "../config.js";
import { getCheckin, listItems, latestScreening, listHighlights, listInstruments, forAudience, getMed } from "../store.js";
import { rateInvite, rateHandlers } from "./feedback.js";
import { lenState } from "./prevention.js";
import { dueOf } from "./instrument.js";
import { imgTag, hydrateImages } from "../media.js";
import { toneOf } from "./read.js";
import { unread } from "../chatmeta.js";
import { page, esc, onAct, icon, ico, quickExitBtn } from "../ui.js";
import { fmtDate, fmtShort, daysBetween, addDays, ymd, parseYmd } from "../util.js";
import { ftile, resetTiles, GROUPS, CAT, FI } from "../features.js";
import { isStandalone, showInstallChoice } from "../install.js";
import { L } from "../lang.js";
import { topicsOf, isHiv, agenda } from "../care.js";
import { condCard } from "./care.js";
import { listConditions, getPlan } from "../store.js";
import { allMeds, medState, doseCard, yesterdayPrompt, stockCard, doseHandlers, syncReminders } from "./parts.js";

const tiles = () => { resetTiles(); return `<div class="fgrid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${ftile("premium", "Konsultasi", "#/premium", "tes")}${ftile("ai", "Tanya AI", "#/asisten", "dukung")}${ftile("komunitas", "Komunitas", "#/komunitas", "dukung")}${ftile("edukasi", "Edukasi", "#/edukasi", "lain")}</div>`; };

/** Kartu untuk topik di luar HIV: rencana pengobatan, dosis, dan langkah berikutnya. */
async function careHome(p, who) {
  const T = topicsOf(p).filter((t) => t !== "hiv"), [conds, meds, ptm, aksi, scr] = await Promise.all([listConditions().catch(() => []), allMeds().catch(() => []), getPlan("ptm").catch(() => null), getPlan("aksi").catch(() => null), listItems("screenings", undefined, 300)]);
  const ag = agenda(conds), on = conds.filter((c) => c.active !== false), own = meds.filter((s) => !["arv", "prep", "pep"].includes(s.kind) || (who === "umum")), has = (codes) => on.some((c) => codes.includes(c.id)), last = (t, d) => scr.some((s) => s.type === t && Date.now() - s.at < d * 864e5);
  const link = (h, t, s, fi, cls = "") => `<a class="card link ${cls}" href="${h}" style="flex-direction:row;align-items:center;gap:12px"><span class="fi sm ${CAT.pantau}">${FI[fi]}</span><span class="flex1"><b>${t}</b><br><span class="small muted">${s}</span></span>${icon.next}</a>`;
  const hero = (h, lab, t, s) => `<a class="card hero link" href="${h}"><span class="label">${lab}</span><span class="big">${t}</span><span class="note">${s}</span></a>`;
  const open = own.filter((s) => s.slots.some((x) => !x.dose)), doses = own.filter((s) => s.slots.length).sort((a, b) => open.includes(b) - open.includes(a)), out = [...doses.slice(0, 3).map((s, i) => doseCard(s, { hero: who === "umum" && i === 0 && open.includes(s) }) + yesterdayPrompt(s))];
  if (doses.length > 3) out.push(link("#/obatku", L(`${doses.length - 3} obat lain hari ini`, `${doses.length - 3} more medicines today`), L("Lihat semua", "See all"), "obat"));
  own.filter((s) => s.stock != null && s.stock <= APP.clinical.stockWarnDays).slice(0, 2).forEach((s) => out.push(link("#/obatku/" + s.kind, L(`${esc(s.name)} tinggal ${s.stock} hari`, `${esc(s.name)}: ${s.stock} days left`), L("Jadwalkan ambil obat", "Plan a refill"), "obat", "warn")));
  on.sort((a, b) => ((ag.find((e) => e.code === a.id)?.date || "9") < (ag.find((e) => e.code === b.id)?.date || "9") ? -1 : 1)).slice(0, 3).forEach((c) => out.push(condCard(c, ag)));
  if (aksi?.habits?.length) out.push(link("#/rencana", L("Rencana aksi hari ini", "Today's action plan"), L(`${aksi.habits.length} kebiasaan`, `${aksi.habits.length} habits`), "rencana"));
  if (T.includes("jantung") && ptm?.b && ptm.sim && !ptm.b.cvd) { const [{ toBase }, R] = await Promise.all([import("./ptm.js"), import("../risk.js")]), o = R.project(toBase(ptm.b, p), ptm.sim), a = R.heartAge(o.now, p.sex, o.model), b = R.heartAge(o.plan, p.sex, o.model);
    out.push(`<a class="card link mini" href="#/masa-depan"><span class="flex1"><b>${L("Umur jantungmu", "Your heart age")}</b><br><span class="small muted">${L("Sekarang, dan bila rencanamu jalan", "Now, and if your plan works")}</span></span><b class="mh a">${a}</b>${icon.next}<b class="mh b">${b}</b></a>`); }
  const todo = [];
  if (T.includes("jantung")) { if (!ptm?.b) todo.push(["#/cek-jantung", L("Cek jantung & gula", "Heart & sugar check"), L("3 menit. Lihat umur jantung dan dua masa depanmu", "3 minutes. See your heart age and two futures"), "jantung"]); else if (!aksi?.habits?.length) todo.push([ptm.b.cvd ? "#/rencana" : "#/masa-depan", ptm.b.cvd ? L("Susun rencana aksi", "Make an action plan") : L("Lihat dua masa depanmu", "See your two futures"), L("Geser kebiasaanmu dan lihat perubahannya", "Slide your habits and watch what changes"), "masadepan"]); }
  if (T.includes("tb") && !has(["tb"]) && !last("tb", 180)) todo.push(["#/tb", L("Skrining TB", "TB screening"), L("7 pertanyaan singkat", "7 short questions"), "tb"]);
  if (T.includes("ims") && !has(["ims", "sifilis"]) && !last("ims", 90)) todo.push(["#/ims", L("Cek gejala IMS", "Check for STI symptoms"), L("Rahasia, 1 menit", "Private, 1 minute"), "ims"]);
  if (T.includes("hepb") && !has(["hepb", "vaksinhb"]) && !last("hepb", 3650)) todo.push(["#/hepatitis", L("Hepatitis B", "Hepatitis B"), L("Cek risiko atau baca hasil tesmu", "Check your risk or read your result"), "hepb"]);
  if (T.includes("paru") && !last("paru", has(["asma"]) ? 30 : 365)) todo.push(["#/paru", L("Cek napas & paru", "Breathing & lung check"), L("4 pertanyaan", "4 questions"), "paru"]);
  if (T.includes("kanker") && !last("kanker", 180)) todo.push(["#/kanker", L("Deteksi dini kanker", "Early cancer detection"), L("Jadwal tes dan SADARI", "Test schedule and self-check"), "pita"]);
  const solo = who === "umum" && !open.length; todo.forEach(([h, t, s, fi], i) => out.push(solo && i === 0 ? hero(h, L("LANGKAH BERIKUTNYA", "NEXT STEP"), t, s) : link(h, t, s, fi)));
  if (who === "umum" && !out.length) out.push(hero("#/ukur", L("SEMUA TERKINI", "ALL UP TO DATE"), L("Skriningmu sudah lengkap", "Your screenings are complete"), L("Catat hasil ukur atau lihat riwayatmu", "Log a measurement or see your history")));
  return out.join("");
}
export async function persona(p) {
  if (p.topics?.length && !p.topics.includes("hiv") && !isHiv(p)) return p.pregnancy?.active ? "hamil" : "umum";
  if (p.hivStatus === "baru") return "baru";
  if (p.pregnancy?.active) return "hamil";
  if (p.hivStatus === "positif") return "arv";
  return "cegah";
}

export async function beranda(ctx) {
  const p = ctx.profile, who = await persona(p);
  const [arv, prep, ck, labs, msg] = await Promise.all([
    (who === "arv" || (who === "hamil" && isHiv(p))) ? medState("arv") : null,
    who === "cegah" ? medState("prep") : null,
    getCheckin(), listItems("labs"), who === "cegah" ? getMed("preplen").catch(() => null) : null
  ]);
  const len = lenState(msg);
  const hl = await listHighlights().catch(() => []);
  syncReminders();
  const ckDone = [ck.med, ck.mood != null, ck.quiz].filter(Boolean).length;
  const vl = labs.find((l) => l.type === "vl");
  let body = "";

  if (who === "umum" || (who === "hamil" && !isHiv(p))) {
    if (who === "hamil") body += `<a class="card hero link" href="#/hamil"><span class="label">KEHAMILAN · MINGGU KE-${esc(p.pregnancy.weeks || "?")}</span><span class="big">Lindungi dirimu dan si kecil</span><span class="note">Lihat daftar pemeriksaan kehamilan</span></a>`;
  } else if (who === "arv" || who === "hamil") {
    if (who === "hamil") body += `<a class="card hero link" href="#/hamil"><span class="label">KEHAMILAN · MINGGU KE-${esc(p.pregnancy.weeks || "?")}</span><span class="big">Lindungi dirimu dan si kecil</span><span class="note">Lihat daftar pemeriksaan kehamilan</span></a>`;
    body += arv.med ? doseCard(arv, { hero: who !== "hamil" }) + yesterdayPrompt(arv)
      : `<a class="card hero link" href="#/obat"><span class="label">MULAI</span><span class="big">Atur jadwal minum ARV</span><span class="note">Pengingat, stok obat, dan kalender kepatuhan</span></a>`;
    body += `<div class="grid2">${arv.med ? stockCard(arv).replace('class="card link"', 'class="card link" style="padding:12px"') : ""}
      <a class="card link" href="#/catatan" style="padding:12px;gap:2px"><span class="small muted">Viral load</span><b style="font-size:17px;color:${vl?.undetectable ? "var(--good-ink)" : "var(--ink)"}">${vl ? (vl.undetectable ? "Tidak terdeteksi" : esc(vl.value) + " kopi/mL") : "Belum ada"}</b><span class="tiny muted">${vl ? fmtDate(vl.date) : "Tambahkan hasil lab"}</span></a></div>`;
    const tb = await latestScreening("tb");
    if (!tb || daysBetween(new Date(tb.at), new Date()) > 30) body += `<a class="card warn link" href="#/tb" style="flex-direction:row;align-items:center"><span class="flex1"><b>Skrining TB bulan ini</b><br><span class="small">4 pertanyaan, 30 detik</span></span><b>Mulai ›</b></a>`;
  } else if (who === "cegah") {
    const last = p.lastTestDate, next = last ? addDays(parseYmd(last), APP.clinical.prepRetestDays) : null;
    const left = next ? daysBetween(new Date(), next) : null;
    body += last
      ? `<a class="card hero link" href="#/tes"><span class="label">TETAP NEGATIF</span><span class="big">${left > 0 ? `Tes ulang dalam ${left} hari` : "Waktunya tes ulang"}</span><span class="note">${fmtDate(ymd(next), true)} · HIV dan IMS · tes terakhir ${fmtShort(last)}</span></a>`
      : `<a class="card hero link" href="#/skrining"><span class="label">LANGKAH PERTAMA</span><span class="big">Cek risikomu, lalu tes HIV</span><span class="note">Skrining singkat, rahasia</span></a>`;
    if (len) body += `<a class="card link ${len.phase === "lewat" ? "danger" : len.phase === "jadwal" ? "warn" : ""}" href="#/prep/len" style="flex-direction:row;align-items:center"><span class="fi-s">${ico("calendar", 22)}</span><span class="flex1"><b>${len.phase === "aman" ? `Suntikan PrEP ${len.left} hari lagi` : len.phase === "jadwal" ? "Waktunya suntik PrEP" : "Jadwal suntik PrEP terlewat"}</b><br><span class="small">${len.phase === "lewat" ? "Hubungi layanan secepatnya dan pakai kondom" : `Jadwal ${fmtDate(ymd(len.due))}`}</span></span>${icon.next}</a>`;
    if (prep?.med && (prep.med.active !== false || !len)) body += doseCard(prep, { hero: false }) + yesterdayPrompt(prep);
    else if (!len) body += `<a class="card link" href="#/prep" style="flex-direction:row;align-items:center"><span class="flex1"><b>PrEP: obat pencegah HIV</b><br><span class="small muted">Pil harian, pil 2-1-1, atau suntik 6 bulanan</span></span>${icon.next}</a>`;
    body += `<div class="grid2"><a class="card link" href="#/ims" style="padding:12px;gap:2px"><b>Cek gejala IMS</b><span class="tiny muted">Rahasia, 1 menit</span></a>
      <a class="card danger link" href="#/pep" style="padding:12px;gap:2px"><b>PEP darurat</b><span class="tiny">Terpapar? Maks. 72 jam</span></a></div>`;
  } else {
    body += `<a class="card hero link" href="#/baru-tahu"><span class="label">LANGKAH AWALMU</span><span class="big">Menuju pengobatan, bersama pendamping</span><span class="note">Lihat 4 langkah dan kunjungan pertama</span></a>`;
  }
  body += await careHome(p, who === "hamil" && !isHiv(p) ? "umum" : who);
  if (!p.topics?.length) body += `<a class="card link soft" href="#/topik" style="flex-direction:row;align-items:center"><span class="flex1"><b>${L("Baru: jaga kesehatan lainnya juga", "New: look after more of your health")}</b><br><span class="small muted">${L("TB, sifilis, hepatitis B, jantung, gula, paru, dan kanker", "TB, syphilis, hepatitis B, heart, sugar, lungs, and cancer")}</span></span>${icon.next}</a>`;
  const nUnread = unread();
  if (p.companionId && nUnread) body += `<a class="card link soft" href="#/chat" style="flex-direction:row;align-items:center"><span class="flex1"><b>${nUnread} pesan baru dari ${esc(p.companionName || "pendamping")}</b><br><span class="small muted">Terenkripsi end-to-end · ketuk untuk membaca</span></span>${icon.next}</a>`;
  // v8: catatan pemeriksaan baru dari layanan, kartu pasien, pengumuman
  try { const { myRecords } = await import("../facility.js"); const fresh = (await myRecords()).filter((x) => !x.accepted && !x.hidden);
    if (fresh.length) body += `<a class="card link" href="#/rekam/${esc(fresh[0].id)}" style="flex-direction:row;align-items:center;border-color:var(--p)"><span class="fi sm ${CAT.pantau}">${FI.rekam}</span><span class="flex1"><b>${fresh.length} catatan pemeriksaan baru</b><br><span class="small muted">Dari ${esc(fresh[0].facName || "layanan")} · setujui agar resep jadi pengingat</span></span>${icon.next}</a>`; } catch {}
  body += `<div class="grid2"><a class="card link" href="#/kartu" style="padding:12px;gap:2px"><b>Kartu Pasien</b><span class="tiny muted">QR untuk daftar di layanan</span></a><a class="card link" href="#/pengumuman" style="padding:12px;gap:2px"><b>Pengumuman</b><span class="tiny muted">Info terbaru dari Temanii</span></a></div>`;
  if (!ctx.isStaff) body += (await import("../pushui.js")).pushCard("Aktifkan notifikasi agar pengingat obat, pesan pendamping, dan antrean tetap masuk saat aplikasi tertutup. Isinya netral.");
  body += carousel(hl) + tiles() + (ctx.isStaff ? "" : rateInvite(p));

  return {
    html: page({
      title: `Halo, ${esc(String(p.displayName || "").trim().split(/\s+/)[0] || "")}`, sub: fmtDate(ymd(), true), nav: "beranda",
      actions: `<a class="btn sm ghost" href="#/checkin" style="min-height:44px">Check-in ${ckDone}/3</a><a class="icon-btn" href="#/privasi" aria-label="Privasi dan keamanan">${icon.lock}</a>${quickExitBtn()}`,
      body
    }),
    async mount(r) { const ph = (await import("../pushui.js")).pushHandlers(); onAct(r, { ...doseHandlers(() => ctx.go("#/beranda")), ...rateHandlers(ctx), ...ph }); mountCarousel(ctx, r);
      // Penilaian setelah kunjungan/pendampingan (sekali, bisa dilewati).
      setTimeout(() => { if (r.isConnected && !document.querySelector(".modal-bg,.tour,.install-sheet")) import("../rating.js").then((m) => m.maybeAskRating(ctx)).catch(() => {}); }, 1800); }
  };
}

// ---------- carousel info & tips (dikelola admin) ----------
function carousel(list) {
  if (!list.length) return "";
  return `<section class="hl" aria-roledescription="carousel" aria-label="Info kesehatan dan tips terbaru">
    <div class="between"><h2 style="margin:0">Info & tips terbaru</h2><a class="small" href="#/edukasi" style="font-weight:600">Semua materi ›</a></div>
    <div class="hl-track" tabindex="0">${list.map((x, i) => `<a class="hl-s ${toneOf(x)} ${x.image ? "has-img" : ""}" href="#/info/${esc(x.id)}" aria-roledescription="slide" aria-label="${i + 1} dari ${list.length}: ${esc(x.title)}">
      ${x.image ? `<span class="hl-img">${imgTag(x.image, "")}</span>` : `<span class="hl-art" aria-hidden="true"></span>`}
      <span class="hl-tx"><span class="hl-cat">${esc(x.cat || "Info")}${x.video && !/video/i.test(x.cat || "") ? ` · <span>${ico("play", 12)} Video</span>` : ""}</span><b>${esc(x.title)}</b>${x.summary ? `<span class="hl-sum">${esc(x.summary)}</span>` : ""}</span></a>`).join("")}</div>
    ${list.length > 1 ? `<div class="hl-dots" role="tablist">${list.map((x, i) => `<button type="button" role="tab" aria-label="Slide ${i + 1}" aria-selected="${i === 0}" data-dot="${i}"></button>`).join("")}</div>` : ""}</section>`;
}
function mountCarousel(ctx, r) {
  const tr = r.querySelector(".hl-track"); if (!tr) return;
  hydrateImages(tr);
  const slides = [...tr.children], dots = [...r.querySelectorAll("[data-dot]")];
  let i = 0, paused = false;
  const go = (n) => { i = (n + slides.length) % slides.length; tr.scrollTo({ left: slides[i].offsetLeft - tr.offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  const sync = () => { const w = slides[0].offsetWidth || 1; i = Math.round(tr.scrollLeft / (w + 12)); dots.forEach((d, k) => d.setAttribute("aria-selected", String(k === i))); };
  tr.addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
  dots.forEach((d) => d.addEventListener("click", () => { go(+d.dataset.dot); paused = true; }));
  ["pointerdown", "focusin", "mouseenter"].forEach((e) => tr.addEventListener(e, () => (paused = true)));
  tr.addEventListener("mouseleave", () => (paused = false));
  if (slides.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const t = setInterval(() => { if (!paused && !document.hidden && tr.isConnected) go(i + 1); }, 6000);
    ctx.cleanup.push(() => clearInterval(t));
  }
}

export async function kesehatanku(ctx) {
  const p = ctx.profile, who = await persona(p);
  const [ins, scr, arv, tb, srq, qol, labs] = await Promise.all([listInstruments(), listItems("screenings", undefined, 500), who === "arv" || who === "hamil" ? medState("arv") : null, latestScreening("tb"), latestScreening("srq20"), latestScreening("qol"), listItems("labs")]);
  const attention = [];
  if (arv?.stock != null && arv.stock <= APP.clinical.stockWarnDays) attention.push(["#/obat", `Obat tinggal ${arv.stock} hari`, "Lihat"]);
  if (p.hivStatus === "positif" && (!tb || daysBetween(new Date(tb.at), new Date()) > 30)) attention.push(["#/tb", "Skrining TB bulan ini belum diisi", "Isi"]);
  if (!srq || daysBetween(new Date(srq.at), new Date()) > 90) attention.push(["#/srq", "Skrining kesehatan jiwa 3 bulanan", "Isi"]);
  if (!qol || daysBetween(new Date(qol.at), new Date()) > 180) attention.push(["#/kualitas", "Kuesioner kualitas hidup 6 bulanan", "Isi"]);
  const mine = ins.filter((x) => forAudience(x, p)).map((x) => { const last = scr.find((s) => s.iid === x.id), due = dueOf(x, last); return { x, last, late: !last || (due && due < new Date()) }; });
  mine.filter((m) => m.last && m.late).slice(0, 3).forEach((m) => attention.push([`#/instrumen/${encodeURIComponent(m.x.id)}`, `Waktunya isi lagi: ${esc(m.x.title)}`, "Isi"]));
  const vl = labs.find((l) => l.type === "vl");
  const since = (x) => { if (!x) return "Belum pernah"; const n = daysBetween(new Date(x.at), new Date()); return n ? `${n} hari lalu` : "Hari ini"; };
  const [conds, T] = [await listConditions().catch(() => []), topicsOf(p)], late = agenda(conds).filter((e) => e.late); late.slice(0, 3).forEach((e) => attention.push(["#/rawat/" + e.code, e.t, L("Lihat", "View")]));
  resetTiles();
  const sec = (title, cat, items) => `<section class="fsec ${CAT[cat]}"><h2>${title}</h2><div class="fgrid">${items.map(([k, l, h, sub]) => ftile(k, l, h, cat, { sub })).join("")}</div></section>`;
  return {
    html: page({ title: "Kesehatanku", sub: "Semua catatan dan pemantauan kesehatanmu", nav: "kesehatanku", body: `
      ${attention.length ? `<section class="card warn" style="gap:8px"><b style="font-size:13px;letter-spacing:.02em">PERLU PERHATIAN</b>${attention.map(([h, tx, cta]) => `<a class="list-row" href="${h}"><span class="dot" style="background:var(--amber)"></span><span class="flex1 small">${tx}</span><b class="small" style="color:var(--p)">${cta} ›</b></a>`).join("")}</section>` : ""}
      <a class="ftile wide ${CAT.pantau}" style="--i:0" href="#/rekam"><span class="fi">${FI.rekam}</span><span class="txt"><span class="fl">Catatan pemeriksaan dari layanan</span><span class="fs">Hasil periksa, resep, dan jadwal kontrol. Tunjukkan <b>Kartu Pasien</b> di loket.</span></span></a>
      <a class="ftile wide ${CAT.pantau}" style="--i:0" href="#/riwayat"><span class="fi">${FI.riwayat}</span><span class="txt"><span class="fl">Riwayat & grafik skrining</span><span class="fs">Lihat perkembanganmu dan jadwal skrining berikutnya</span></span></a>
      ${[["jantung", sec("Jantung, gula, paru & kanker", "pantau", [["jantung", "Cek jantung & gula", "#/cek-jantung"], ["masadepan", "Dua masa depan", "#/masa-depan"], ["rencana", "Rencana aksi", "#/rencana"], ["ukur", "Tensi, gula & berat", "#/ukur"], ["paru", "Asma & PPOK", "#/paru"], ["pita", "Deteksi dini kanker", "#/kanker"]])],
        ["tb", sec("TB, sifilis, hepatitis B & IMS", "cegah", [["tb", "Skrining TB", "#/tb", since(tb)], ["ims", "Cek IMS", "#/ims"], ["tes", "Hasil tes sifilis", "#/sifilis"], ["hepb", "Hepatitis B", "#/hepatitis"]])],
        ["", sec("Pengobatan", "obat", [["rawat", "Rencana pengobatan", "#/rawat", conds.filter((c) => c.active !== false).length || ""], ["obat", "Obat & stok", "#/obatku", arv?.stock != null ? `${arv.stock} hari lagi` : ""], ["kepatuhan", "Kepatuhan", "#/kepatuhan"], ["pengingat", "Alarm", "#/pengingat"], ["lab", "Hasil lab", "#/catatan", vl ? (vl.undetectable ? "VL tak terdeteksi" : "VL " + esc(vl.value)) : ""], ["efek", "Keluhan & efek samping", "#/efek"]])],
        ["hiv", sec("HIV & pencegahan", "tes", [["prep", "PrEP", "#/prep"], ["pep", "PEP darurat", "#/pep"], ["tes", "Tes HIV", "#/tes"], ["hamil", "Kehamilan", "#/hamil"], ["napza", "Napza lebih aman", "#/napza"]])],
        ["", sec("Kesejahteraan", "dukung", [["jiwa", "Kesehatan jiwa", "#/srq", since(srq)], ["kualitas", "Kualitas hidup", "#/kualitas", since(qol)]])]]
        .map(([k, h], i) => [k === "" ? 5 : (k === "tb" ? ["tb", "ims", "hepb"] : k === "jantung" ? ["jantung", "paru", "kanker"] : [k]).some((x) => T.includes(x)) ? 0 : 9, i, h]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]).join("")}
      ${mine.length ? `<section class="fsec ${CAT.pantau}"><h2>Skrining lainnya</h2><div class="stack">${mine.map((m) => `<a class="ftile wide" href="#/instrumen/${encodeURIComponent(m.x.id)}"><span class="fi">${FI.instrumen}</span><span class="txt"><span class="fl">${esc(m.x.title)}</span><span class="fs">${m.last ? since(m.last) : "Belum pernah"}</span></span></a>`).join("")}</div></section>` : ""}
      ${!T.includes("hiv") && !isHiv(p) ? "" : sec("Perjalanan pengobatan HIV", "tes", [["baru", "Baru tahu status", "#/baru-tahu"], ["kembali", "Kembali berobat", "#/kembali"], ["pindah", "Mudik & pindah", "#/pindah"]])}` })
  };
}

export function menu(ctx) {
  resetTiles();
  const groups = GROUPS.map(([t, cat, items]) => [t, cat, items]);
  if (ctx.isStaff) groups.unshift(["Staf", "staf", [["dasbor", "Dasbor pendamping", "#/staf"], ...(ctx.isAdmin ? [["admin", "Panel admin", "#/admin"]] : [])]]);
  const showInstall = !isStandalone();
  return {
    html: page({ title: "Semua fitur", nav: "semua", body: `
      <div class="searchbox">${icon.search}<label class="sr" for="cari">Cari fitur</label><input class="in" id="cari" type="search" placeholder="Cari fitur, misalnya PEP atau mudik" autocomplete="off"></div>
      ${groups.map(([t, cat, items]) => `<section class="fsec ${CAT[cat]}" data-group><h2>${t}</h2><div class="fgrid">${items.map(([k, l, h]) => ftile(k, l, h, cat)).join("")}</div></section>`).join("")}
      ${showInstall ? `<section class="fsec ${CAT.lain}" data-group><h2>Aplikasi</h2><div class="fgrid">${ftile("pasang", "Pasang aplikasi", "", "lain", { act: "install" })}</div></section>` : ""}
      <p class="small muted" id="none" hidden style="text-align:center">Fitur tidak ditemukan. Coba kata lain.</p>` }),
    mount(r) {
      r.querySelector("#cari").oninput = (e) => {
        const q = e.target.value.toLowerCase().trim();
        r.querySelectorAll(".ftile").forEach((a) => (a.hidden = q && !a.dataset.name.includes(q)));
        r.querySelectorAll("[data-group]").forEach((g) => (g.hidden = ![...g.querySelectorAll(".ftile")].some((a) => !a.hidden)));
        r.querySelector("#none").hidden = !!r.querySelector(".ftile:not([hidden])");
      };
      onAct(r, { install: () => showInstallChoice(true) });
    }
  };
}
