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
import { medState, doseCard, yesterdayPrompt, stockCard, doseHandlers, syncReminders } from "./parts.js";

const tiles = () => { resetTiles(); return `<div class="fgrid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${ftile("premium", "Konsultasi", "#/premium", "tes")}${ftile("ai", "Tanya AI", "#/asisten", "dukung")}${ftile("komunitas", "Komunitas", "#/komunitas", "dukung")}${ftile("edukasi", "Edukasi", "#/edukasi", "lain")}</div>`; };

export async function persona(p) {
  if (p.hivStatus === "baru") return "baru";
  if (p.pregnancy?.active) return "hamil";
  if (p.hivStatus === "positif") return "arv";
  return "cegah";
}

export async function beranda(ctx) {
  const p = ctx.profile, who = await persona(p);
  const [arv, prep, ck, labs, msg] = await Promise.all([
    (who === "arv" || who === "hamil") ? medState("arv") : null,
    who === "cegah" ? medState("prep") : null,
    getCheckin(), listItems("labs"), who === "cegah" ? getMed("preplen").catch(() => null) : null
  ]);
  const len = lenState(msg);
  const hl = await listHighlights().catch(() => []);
  syncReminders();
  const ckDone = [ck.med, ck.mood != null, ck.quiz].filter(Boolean).length;
  const vl = labs.find((l) => l.type === "vl");
  let body = "";

  if (who === "arv" || who === "hamil") {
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
  const nUnread = unread();
  if (p.companionId && nUnread) body += `<a class="card link soft" href="#/chat" style="flex-direction:row;align-items:center"><span class="flex1"><b>${nUnread} pesan baru dari ${esc(p.companionName || "pendamping")}</b><br><span class="small muted">Terenkripsi end-to-end · ketuk untuk membaca</span></span>${icon.next}</a>`;
  body += carousel(hl) + tiles() + (ctx.isStaff ? "" : rateInvite(p));

  return {
    html: page({
      title: `Halo, ${esc(String(p.displayName || "").trim().split(/\s+/)[0] || "")}`, sub: fmtDate(ymd(), true), nav: "beranda",
      actions: `<a class="btn sm ghost" href="#/checkin" style="min-height:44px">Check-in ${ckDone}/3</a><a class="icon-btn" href="#/privasi" aria-label="Privasi dan keamanan">${icon.lock}</a>${quickExitBtn()}`,
      body
    }),
    mount(r) { onAct(r, { ...doseHandlers(() => ctx.go("#/beranda")), ...rateHandlers(ctx) }); mountCarousel(ctx, r); }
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
  const since = (x) => (x ? `${daysBetween(new Date(x.at), new Date())} hari lalu` : "Belum pernah");
  resetTiles();
  const sec = (title, cat, items) => `<section class="fsec ${CAT[cat]}"><h2>${title}</h2><div class="fgrid">${items.map(([k, l, h, sub]) => ftile(k, l, h, cat, { sub })).join("")}</div></section>`;
  return {
    html: page({ title: "Kesehatanku", sub: "Semua catatan dan pemantauan kesehatanmu", nav: "kesehatanku", body: `
      ${attention.length ? `<section class="card warn" style="gap:8px"><b style="font-size:13px;letter-spacing:.02em">PERLU PERHATIAN</b>${attention.map(([h, tx, cta]) => `<a class="list-row" href="${h}"><span class="dot" style="background:var(--amber)"></span><span class="flex1 small">${tx}</span><b class="small" style="color:var(--p)">${cta} ›</b></a>`).join("")}</section>` : ""}
      <a class="ftile wide ${CAT.pantau}" style="--i:0" href="#/riwayat"><span class="fi">${FI.riwayat}</span><span class="txt"><span class="fl">Riwayat & grafik skrining</span><span class="fs">Lihat perkembanganmu dan jadwal skrining berikutnya</span></span></a>
      ${sec("Pengobatan dan pencegahan", "obat", [["obat", "Obat & stok", "#/obat", arv?.stock != null ? `${arv.stock} hari lagi` : ""], ["kepatuhan", "Kepatuhan", "#/kepatuhan"], ["pengingat", "Alarm", "#/pengingat"], ["prep", "PrEP", "#/prep"], ["pep", "PEP darurat", "#/pep"], ["hamil", "Kehamilan", "#/hamil"], ["napza", "Napza lebih aman", "#/napza"]])}
      ${sec("Pemantauan", "pantau", [["lab", "Hasil lab", "#/catatan", vl ? (vl.undetectable ? "VL tak terdeteksi" : "VL " + esc(vl.value)) : ""], ["efek", "Keluhan & efek samping", "#/efek"], ["tb", "Skrining TB", "#/tb", since(tb)], ["ims", "Cek IMS", "#/ims"], ["jiwa", "Kesehatan jiwa", "#/srq", since(srq)], ["kualitas", "Kualitas hidup", "#/kualitas", since(qol)]])}
      ${mine.length ? `<section class="fsec ${CAT.pantau}"><h2>Skrining lainnya</h2><div class="stack">${mine.map((m) => `<a class="ftile wide" href="#/instrumen/${encodeURIComponent(m.x.id)}"><span class="fi">${FI.instrumen}</span><span class="txt"><span class="fl">${esc(m.x.title)}</span><span class="fs">${m.last ? since(m.last) : "Belum pernah"}</span></span></a>`).join("")}</div></section>` : ""}
      ${sec("Perjalanan pengobatan", "tes", [["baru", "Baru tahu status", "#/baru-tahu"], ["kembali", "Kembali berobat", "#/kembali"], ["pindah", "Mudik & pindah", "#/pindah"]])}` })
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
