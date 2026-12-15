// Beranda terpadu (isi menyesuaikan status), Kesehatanku, dan Semua fitur.
import { APP } from "../config.js";
import { getCheckin, listItems, lastMessage, latestScreening, uid } from "../store.js";
import { page, esc, onAct, icon, quickExitBtn } from "../ui.js";
import { fmtDate, fmtShort, daysBetween, addDays, ymd, parseYmd } from "../util.js";
import { medState, doseCard, yesterdayPrompt, stockCard, doseHandlers, syncReminders } from "./parts.js";

const tiles = () => `<div class="grid4">
  <a class="tile" href="#/asisten">${icon.ai}Tanya AI</a><a class="tile" href="#/poin">${icon.coin}Poin</a>
  <a class="tile" href="#/komunitas">${icon.people}Komunitas</a><a class="tile" href="#/edukasi">${icon.book}Edukasi</a></div>`;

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
    getCheckin(), listItems("labs"), p.companionId ? lastMessage(uid()).catch(() => null) : null
  ]);
  syncReminders([arv, prep]);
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
    if (prep?.med) body += doseCard(prep, { hero: false }) + yesterdayPrompt(prep);
    else body += `<a class="card link" href="#/prep" style="flex-direction:row;align-items:center"><span class="flex1"><b>PrEP: obat pencegah HIV</b><br><span class="small muted">Cari tahu apakah cocok untukmu</span></span>${icon.next}</a>`;
    body += `<div class="grid2"><a class="card link" href="#/ims" style="padding:12px;gap:2px"><b>Cek gejala IMS</b><span class="tiny muted">Rahasia, 1 menit</span></a>
      <a class="card danger link" href="#/pep" style="padding:12px;gap:2px"><b>PEP darurat</b><span class="tiny">Terpapar? Maks. 72 jam</span></a></div>`;
  } else {
    body += `<a class="card hero link" href="#/baru-tahu"><span class="label">LANGKAH AWALMU</span><span class="big">Menuju pengobatan, bersama pendamping</span><span class="note">Lihat 4 langkah dan kunjungan pertama</span></a>`;
  }
  if (msg) body += `<a class="card link" href="#/chat" style="flex-direction:row;align-items:center"><span class="flex1"><b>Pesan pendamping</b><br><span class="small muted">${esc(String(msg.text).slice(0, 70))}</span></span>${icon.next}</a>`;
  body += tiles();

  return {
    html: page({
      title: `Halo, ${esc(p.displayName || "")}`, sub: fmtDate(ymd(), true), nav: "beranda",
      actions: `<a class="btn sm ghost" href="#/checkin" style="min-height:44px">Check-in ${ckDone}/3</a><a class="icon-btn" href="#/privasi" aria-label="Privasi dan keamanan">${icon.lock}</a>${quickExitBtn()}`,
      body
    }),
    mount(r) { onAct(r, doseHandlers(() => ctx.go("#/beranda"))); }
  };
}

export async function kesehatanku(ctx) {
  const p = ctx.profile, who = await persona(p);
  const arv = who === "arv" || who === "hamil" ? await medState("arv") : null;
  const attention = [];
  if (arv?.stock != null && arv.stock <= APP.clinical.stockWarnDays) attention.push(["#/obat", `Obat tinggal ${arv.stock} hari`, "Lihat"]);
  const tb = await latestScreening("tb"); if (p.hivStatus === "positif" && (!tb || daysBetween(new Date(tb.at), new Date()) > 30)) attention.push(["#/tb", "Skrining TB bulan ini belum diisi", "Isi"]);
  const srq = await latestScreening("srq20"); if (!srq || daysBetween(new Date(srq.at), new Date()) > 90) attention.push(["#/srq", "Skrining kesehatan jiwa 3 bulanan", "Isi"]);
  const qol = await latestScreening("qol"); if (!qol || daysBetween(new Date(qol.at), new Date()) > 180) attention.push(["#/kualitas", "Kuesioner kualitas hidup 6 bulanan", "Isi"]);
  const t = (n, h, c) => `<a class="tile tall" href="${h}"><span class="dot" style="background:${c}"></span>${n}</a>`;
  const P = "var(--p)", A = "var(--amber)", D = "var(--danger)", B = "#2563EB";
  return {
    html: page({ title: "Kesehatanku", sub: "Semua catatan dan pemantauan kesehatanmu", nav: "kesehatanku", body: `
      ${attention.length ? `<section class="card"><span class="tiny muted" style="font-weight:700;letter-spacing:.03em">PERLU PERHATIAN</span>${attention.map(([h, tx, cta]) => `<a class="list-row" href="${h}"><span class="dot" style="background:var(--amber)"></span><span class="flex1 small">${tx}</span><b class="small" style="color:var(--p)">${cta}</b></a>`).join("")}</section>` : ""}
      <h2>Pengobatan dan pencegahan</h2>
      <div class="grid3">${t("Obat dan stok", "#/obat", P)}${t("Kepatuhan", "#/kepatuhan", P)}${t("PrEP", "#/prep", P)}${t("PEP darurat", "#/pep", D)}${t("Kehamilan", "#/hamil", B)}${t("Napza lebih aman", "#/napza", B)}</div>
      <h2>Pemantauan</h2>
      <div class="grid3">${t("Hasil lab", "#/catatan", P)}${t("Keluhan dan efek samping", "#/efek", A)}${t("Skrining TB", "#/tb", A)}${t("Cek IMS", "#/ims", A)}${t("Kesehatan jiwa", "#/srq", B)}${t("Kualitas hidup", "#/kualitas", B)}</div>
      <h2>Perjalanan pengobatan</h2>
      <div class="grid3">${t("Baru tahu status", "#/baru-tahu", P)}${t("Kembali berobat", "#/kembali", P)}${t("Mudik dan pindah layanan", "#/pindah", P)}</div>` })
  };
}

export function menu(ctx) {
  const G = [
    ["TES DAN SKRINING", [["Skrining risiko", "#/skrining"], ["Tes HIV", "#/tes"], ["Cek IMS", "#/ims"], ["Ajak tes", "#/ajak-tes"]]],
    ["PENCEGAHAN", [["PrEP", "#/prep"], ["PEP darurat", "#/pep"], ["Kondom dan pelicin", "#/layanan/kondom"], ["Napza lebih aman", "#/napza"]]],
    ["PENGOBATAN", [["Baru tahu status", "#/baru-tahu"], ["Mulai ARV", "#/mulai-arv"], ["Obat dan stok", "#/obat"], ["Kepatuhan", "#/kepatuhan"], ["Kembali berobat", "#/kembali"], ["Mudik dan pindah layanan", "#/pindah"], ["Kehamilan", "#/hamil"]]],
    ["PEMANTAUAN", [["Hasil lab", "#/catatan"], ["Keluhan dan efek samping", "#/efek"], ["Skrining TB", "#/tb"], ["Kesehatan jiwa", "#/srq"], ["Kualitas hidup", "#/kualitas"]]],
    ["DUKUNGAN", [["Chat pendamping", "#/chat"], ["Tanya AI", "#/asisten"], ["Komunitas", "#/komunitas"], ["Konselor dan rohani", "#/dukungan"]]],
    ["LAINNYA", [["Edukasi", "#/edukasi"], ["Poin Sehat", "#/poin"], ["Perjalananmu", "#/pencapaian"], ["Check-in harian", "#/checkin"], ["Privasi", "#/privasi"]]]
  ];
  if (ctx.isStaff) G.unshift(["STAF", [["Dasbor pendamping", "#/staf"], ...(ctx.isAdmin ? [["Panel admin", "#/admin"]] : [])]]);
  return {
    html: page({ title: "Semua fitur", nav: "semua", body: `
      <label class="sr" for="cari">Cari fitur</label><input class="in" id="cari" placeholder="Cari fitur, misalnya PEP atau mudik">
      ${G.map(([g, items]) => `<section class="stack" style="gap:6px" data-group><span class="tiny muted" style="font-weight:700;letter-spacing:.03em">${g}</span>
        <div class="grid3">${items.map(([n, h]) => `<a class="tile" style="min-height:40px;justify-content:center" href="${h}" data-name="${n.toLowerCase()}">${n}</a>`).join("")}</div></section>`).join("")}` }),
    mount(r) {
      r.querySelector("#cari").oninput = (e) => {
        const q = e.target.value.toLowerCase();
        r.querySelectorAll("[data-name]").forEach((a) => (a.hidden = q && !a.dataset.name.includes(q)));
        r.querySelectorAll("[data-group]").forEach((g) => (g.hidden = ![...g.querySelectorAll("[data-name]")].some((a) => !a.hidden)));
      };
    }
  };
}
