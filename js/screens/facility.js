// Dasbor Layanan Kesehatan (Puskesmas, klinik, RS, lab, apotek, layanan komunitas).
// Antrean & janji, terima pasien lewat kode/QR, data pasien sesuai izin, catatan pemeriksaan, ulasan, petugas, profil layanan.
// Pendaftaran layanan baru (disetujui admin) dan bergabung sebagai petugas dengan kode undangan.
import { APP } from "../config.js";
import { esc, onAct, toast, modal, confirmBox, page, $, logoSvg, chips } from "../ui.js";
import { ymd, fmtDate, fmtShort, ago, age, addDays } from "../util.js";
import { endSession } from "../session.js";
import * as F from "../facility.js";
import { ratingsForTarget, notesForTarget, summarize, stars, reviewList } from "../rating.js";
import { pushCard, pushHandlers } from "../pushui.js";
import { db, doc, getDoc, updateDoc } from "../firebase.js";
import { COND } from "../care.js";

const LAB_NAME = { vl: "Viral load HIV", cd4: "CD4", hbsag: "HBsAg", hcv: "Anti-HCV", sifilis: "Sifilis", dahak: "Tes dahak TB" };
const SEX = { L: "Laki-laki", P: "Perempuan", l: "Laki-laki", p: "Perempuan", laki: "Laki-laki", perempuan: "Perempuan" };
const FREQ = [["1", "1x sehari", ["07:00"]], ["2", "2x sehari", ["07:00", "19:00"]], ["3", "3x sehari", ["07:00", "13:00", "19:00"]], ["4", "4x sehari", ["06:00", "12:00", "18:00", "22:00"]], ["prn", "Bila perlu", []], ["once", "Sekali minum", []]];
const goLogout = { logout: async () => { await endSession(); } };

// ---------- bingkai dasbor ----------
function frame(ctx, fac, active, title, body, sub = "") {
  document.body.classList.remove("has-nav");
  const st = ctx.fac, mgr = st.role === "pengelola";
  const L = [["#/fasyankes", "Ringkasan", "ringkasan"], ["#/fasyankes/antrean", "Antrean & janji", "antrean"], ["#/fasyankes/cekin", "Terima pasien (kode/QR)", "cekin"], ["#/fasyankes/pasien", "Pasien", "pasien"],
    ["#/fasyankes/ulasan", "Ulasan & saran", "ulasan"], ...(mgr ? [["#/fasyankes/staf", "Petugas", "staf"], ["#/fasyankes/profil", "Profil layanan", "profil"]] : []), ["#/pengumuman", "Pengumuman", "pengumuman"]];
  const cur = L.find(([, , k]) => k === active);
  return `<div class="staff"><div class="sbar"><button class="icon-btn" data-act="drawer" aria-label="Buka menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><b>${cur ? cur[1] : APP.name}</b><button type="button" class="icon-btn help-btn" data-help aria-label="Bantuan">?</button></div><div class="scrim"></div>
    <aside><div class="row" style="padding:0 6px 16px">${logoSvg(34)}<span><b>${esc(fac?.name || APP.name)}</b><br><span class="tiny" style="color:var(--accent-dark)">${esc(F.FAC_KIND[fac?.kind] || "Layanan kesehatan")}</span></span></div>
    ${L.map(([h, l, k]) => `<a href="${h}" ${k === active ? 'aria-current="page"' : ""}>${l}</a>`).join("")}
    ${ctx.profile?.birthDate ? `<a href="#/beranda">Beranda pribadi saya</a>` : ""}${ctx.isAdmin ? `<a href="#/admin">Panel admin</a>` : ""}
    <a href="#/privasi">Akun dan PIN</a><a href="#" data-act="logout">Keluar</a>
    <span class="tiny" style="margin-top:auto;padding-top:24px;color:var(--accent-dark)">${esc(st.name || "")} · ${esc(F.ROLE[st.role] || st.role)}</span></aside>
    <div class="content"><div class="between" style="flex-wrap:wrap;align-items:flex-start"><div style="min-width:0"><span class="small muted">${fmtDate(ymd(), true)}</span><h1 style="margin:0;font-size:24px">${title}</h1>${sub ? `<span class="small muted">${sub}</span>` : ""}</div>
    <span class="small muted" style="background:#fff;border:1px solid var(--line);padding:8px 12px;border-radius:10px">${F.isClinical(st.role) ? "Hanya data yang diizinkan pasien yang tampil" : "Petugas pendaftaran hanya melihat identitas"}</span></div>${body}</div></div>`;
}
const profileLine = (p = {}) => [p.birthDate ? `${age(p.birthDate)} th` : "", SEX[p.sex] || p.sex || "", p.city].filter(Boolean).join(" · ");
const scopeBadges = (sc = []) => sc.map((k) => `<span class="badge ${k === "hiv" ? "warn" : ""}" style="margin:2px">${esc(F.SCOPE[k] || k)}</span>`).join("");
const statusBadge = (s) => `<span class="badge ${{ selesai: "good", batal: "gray", tidak_hadir: "gray", baru: "warn", dilayani: "" }[s] ?? ""}">${esc(F.BOOK_STATUS[s] || s)}</span>`;

export async function fasyankes(ctx, [tab = "ringkasan", a, b]) {
  const st = ctx.fac; const fac = await F.getFacility(st.fid);
  if (!fac) return { html: page({ title: "Layanan belum aktif", body: `<div class="card warn"><p>Akun petugas ini terhubung ke layanan yang belum aktif atau sudah dihapus. Hubungi pengelola atau admin Temanii.</p></div><button class="btn gray" data-act="logout">Keluar</button>` }), mount(r) { onAct(r, goLogout); } };
  const clin = F.isClinical(st.role), mgr = st.role === "pengelola";
  const T = { ringkasan, antrean, cekin, pasien, rekam, ulasan, staf, profil }[tab] || ringkasan;
  if ((tab === "staf" || tab === "profil") && !mgr) return ringkasan(ctx, fac);
  if (tab === "rekam" && !clin) { toast("Hanya tenaga kesehatan yang bisa mengisi catatan pemeriksaan."); return pasien(ctx, fac, [a]); }
  return T(ctx, fac, [a, b]);
}

// ---------- ringkasan ----------
async function ringkasan(ctx, fac) {
  const [today, pend, pats, rts] = await Promise.all([new Promise((res) => { const un = F.watchFacilityBookings(fac.id, ymd(), (l) => { un(); res(l); }); }), F.pendingBookings(fac.id).catch(() => []), F.facilityPatients(fac.id).catch(() => []), ratingsForTarget(fac.id)]);
  const sum = summarize(rts.filter((r) => !r.hidden)), waiting = today.filter((x) => ["dikonfirmasi", "hadir"].includes(x.status)).length;
  return { wide: true, html: frame(ctx, fac, "ringkasan", `Selamat bertugas, ${esc(ctx.fac.name || "")}`, `
    ${pushCard("Aktifkan notifikasi agar janji baru dan antrean masuk walau aplikasi tertutup. Isinya netral, tanpa nama pasien.")}
    <div class="kpis"><a class="kpi" href="#/fasyankes/antrean"><span class="small muted">Antrean hari ini</span><b>${today.filter((x) => x.status !== "batal").length}</b><span class="tiny muted">${waiting} menunggu dilayani</span></a>
      <a class="kpi" href="#/fasyankes/antrean"${pend.length ? ' style="border-color:var(--p);background:var(--p-tint)"' : ""}><span class="small muted">Janji perlu konfirmasi</span><b>${pend.length}</b><span class="tiny muted">dari pasien Temanii</span></a>
      <a class="kpi" href="#/fasyankes/pasien"><span class="small muted">Pasien dengan izin aktif</span><b>${pats.length}</b><span class="tiny muted">izin bisa dicabut pasien</span></a>
      <a class="kpi" href="#/fasyankes/ulasan"><span class="small muted">Penilaian</span><b>${sum.n ? sum.avg.toFixed(1) : "–"}</b><span class="tiny muted">${sum.n ? stars(sum.avg, 12) + " " + sum.n + " ulasan" : "belum ada ulasan"}</span></a></div>
    <div class="row" style="flex-wrap:wrap;gap:10px"><a class="btn" href="#/fasyankes/cekin">Terima pasien (kode/QR)</a><a class="btn gray" href="#/fasyankes/antrean">Buka antrean</a></div>
    <section class="card soft small" style="gap:6px"><b>Cara kerja singkat</b><ol style="margin:0;padding-left:20px;line-height:1.7">
      <li>Pasien membuat janji di aplikasi, atau datang langsung dan membuka <b>Kartu Pasien</b> (QR) di HP-nya.</li>
      <li>Petugas pendaftaran memasukkan kode / memindai QR. Identitas pendaftaran pasien tampil.</li>
      <li>Tenaga kesehatan membuka ringkasan kesehatan sesuai izin pasien, lalu mengisi catatan pemeriksaan, resep, dan jadwal kontrol.</li>
      <li>Catatan masuk ke akun pasien. Resep dan jadwal kontrol menjadi pengingat setelah pasien menyetujuinya.</li></ol>
      <span class="tiny muted">Catatan di Temanii adalah catatan kesehatan pribadi pasien (PHR), bukan pengganti rekam medis resmi layanan.</span></section>`),
    mount(r) { onAct(r, { ...goLogout, ...pushHandlers() }); } };
}

// ---------- antrean ----------
async function antrean(ctx, fac, [date = ymd()]) {
  const pend = (await F.pendingBookings(fac.id).catch(() => [])).filter((x) => x.date !== date);
  const names = {};
  const row = (x) => {
    const acts = { baru: [["dikonfirmasi", "Konfirmasi"], ["batal", "Tolak"]], dikonfirmasi: [["terima", "Pasien datang"], ["tidak_hadir", "Tidak datang"]], hadir: [["dilayani", "Mulai layani"]], dilayani: [["rekam", "Isi pemeriksaan"], ["selesai", "Selesai"]] }[x.status] || [];
    return `<tr><th scope="row" style="font-size:20px">${x.queueNo || "–"}</th><td><b data-name="${esc(x.code || "")}">${esc(names[x.code] || (x.walkin ? "Datang langsung" : "Pasien Temanii"))}</b><br><span class="tiny muted">Kode ${esc(F.fmtCode(x.code || ""))}</span></td>
      <td class="small">${esc(x.slotLabel || "")}<br>${esc(x.purpose || "")}</td><td>${statusBadge(x.status)}${x.staffName ? `<br><span class="tiny muted">${esc(x.staffName)}</span>` : ""}</td>
      <td><div class="row" style="gap:6px;flex-wrap:wrap">${acts.map(([s, l]) => `<button class="btn sm ${["batal", "tidak_hadir"].includes(s) ? "gray" : ""}" data-act="st" data-id="${esc(x.id)}" data-s="${s}" data-uid="${esc(x.uid)}" data-code="${esc(x.code || "")}">${l}</button>`).join("")}</div></td></tr>`;
  };
  const table = (l) => `<div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:8%">No.</th><th scope="col" style="width:28%">Pasien</th><th scope="col" style="width:20%">Jam & tujuan</th><th scope="col" style="width:16%">Status</th><th scope="col" style="width:28%">Aksi</th></tr></thead><tbody>${l.map(row).join("") || `<tr><td colspan="5">Belum ada antrean.</td></tr>`}</tbody></table></div>`;
  return { wide: true, html: frame(ctx, fac, "antrean", "Antrean & janji", `
    <div class="row" style="flex-wrap:wrap;gap:8px;align-items:center"><label class="small" for="qd"><b>Tanggal</b></label><input class="in" type="date" id="qd" value="${esc(date)}" style="max-width:190px">
      <button class="btn sm gray" data-act="day" data-d="${ymd()}">Hari ini</button><button class="btn sm gray" data-act="day" data-d="${ymd(addDays(new Date(), 1))}">Besok</button><a class="btn sm" href="#/fasyankes/cekin">Terima pasien</a></div>
    <div id="qtab">${table([])}</div>
    ${pend.length ? `<h2>Janji tanggal lain yang perlu konfirmasi</h2>${table(pend)}` : ""}
    <p class="tiny muted">Nama pasien tampil sesuai yang diisi pasien di kode janjinya. Pasien menerima notifikasi netral setiap status berubah.</p>`, fac.name),
    mount(r) {
      const tab = $("#qtab", r); let rows = [];
      const fillNames = async () => { for (const x of [...rows, ...pend]) if (x.code && !names[x.code]) { try { const s = await getDoc(doc(db, "visitCodes", x.code)); if (s.exists()) names[x.code] = s.data().profile?.name || ""; } catch {} r.querySelectorAll(`[data-name="${x.code}"]`).forEach((el) => { if (names[x.code]) el.textContent = names[x.code]; }); } };
      const un = F.watchFacilityBookings(fac.id, date, (l) => { rows = l; tab.innerHTML = table(l); fillNames(); }); ctx.cleanup.push(un);
      $("#qd", r).onchange = (e) => ctx.go("#/fasyankes/antrean/" + e.target.value);
      onAct(r, { ...goLogout, day: (el) => ctx.go("#/fasyankes/antrean/" + el.dataset.d),
        st: async (el) => {
          const s = el.dataset.s;
          if (s === "terima") return ctx.go("#/fasyankes/cekin/" + el.dataset.code);
          if (s === "rekam") return ctx.go(`#/fasyankes/rekam/${el.dataset.uid}`);
          if (s === "batal" && !(await confirmBox("Tolak janji ini?", "Pasien akan diberi tahu bahwa janjinya tidak bisa dilayani.", "Tolak janji"))) return;
          const extra = ["dilayani", "selesai"].includes(s) ? { staffUid: F.isClinical(ctx.fac.role) ? ctx.user.uid : null, staffName: F.isClinical(ctx.fac.role) ? ctx.fac.name : "" } : {};
          if (s === "selesai" && !F.isClinical(ctx.fac.role)) delete extra.staffUid;
          try { await F.setBookingStatus(el.dataset.id, s, Object.fromEntries(Object.entries(extra).filter(([, v]) => v != null && v !== ""))); toast("Status diperbarui."); if (pend.some((p) => p.id === el.dataset.id)) ctx.go(location.hash); } catch (e) { toast("Gagal memperbarui: " + (e.code || e.message)); }
        } });
    } };
}

// ---------- terima pasien (kode/QR) ----------
async function cekin(ctx, fac, [pre]) {
  return { wide: true, html: frame(ctx, fac, "cekin", "Terima pasien", `
    <section class="card" style="max-width:560px;gap:10px"><b>Masukkan kode atau pindai QR di HP pasien</b>
      <form id="cf" class="row" style="gap:8px;flex-wrap:wrap"><input class="in" name="code" id="cc" value="${esc(pre || "")}" placeholder="Contoh: ABCD-EF23" autocomplete="off" autocapitalize="characters" style="flex:1;min-width:180px;font-size:20px;letter-spacing:.08em;text-transform:uppercase" aria-label="Kode kunjungan pasien"><button class="btn">Cari</button></form>
      <button class="btn gray" type="button" data-act="scan">Pindai QR dengan kamera</button>
      <div id="cam" hidden style="position:relative"><video id="vid" playsinline muted style="width:100%;border-radius:12px;background:#000"></video><button class="btn sm gray" type="button" data-act="stopscan" style="position:absolute;top:8px;right:8px">Tutup kamera</button></div>
      <span class="tiny muted">Kode berlaku 24 jam (Kartu Pasien) atau sampai hari janji. Setelah dipakai layanan ini, kode tidak bisa dibuka layanan lain.</span></section>
    <div id="res"></div>`, fac.name),
    mount(r) {
      let stream = null, raf = 0; const res = $("#res", r);
      const stop = () => { cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); stream = null; $("#cam", r).hidden = true; };
      ctx.cleanup.push(stop);
      const show = async (raw) => {
        stop(); res.innerHTML = `<p class="small muted">Mencari…</p>`;
        try {
          const v = await F.lookupVisitCode(raw, fac.id); const p = v.profile || {};
          const used = v.usedFid && v.usedFid === fac.id;
          res.innerHTML = `<section class="card" style="max-width:560px;gap:8px"><span class="small muted">Identitas pendaftaran</span><b style="font-size:20px">${esc(p.realName || p.name || "Pasien")}</b>
            ${p.realName && p.name ? `<span class="small">Nama panggilan: ${esc(p.name)}</span>` : ""}<span class="small">${esc(profileLine(p))}</span>
            ${p.birthDate ? `<span class="small">Tanggal lahir: ${esc(fmtDate(p.birthDate))}</span>` : ""}${p.phone ? `<span class="small">Kontak: ${esc(p.phone)}</span>` : ""}
            <span class="small">ID Temanii: <b>${esc(p.patientId || "-")}</b></span>
            <div><span class="small muted">Data yang diizinkan pasien:</span><br>${scopeBadges(v.scopes)}</div>
            ${v.bookingId ? `<span class="badge">Pasien dengan janji</span>` : `<span class="badge gray">Datang langsung</span>`}${used ? `<span class="tiny muted">Kode ini sudah diterima sebelumnya.</span>` : ""}
            <button class="btn" data-act="accept">Terima pasien${F.isClinical(ctx.fac.role) ? " & buka data" : ""}</button></section>`;
          onAccept = async (btn) => { btn.disabled = true; try { const o = await F.checkIn(v, fac, ctx.fac); toast("Pasien diterima. Izin akses tercatat dan bisa dicabut pasien."); ctx.go("#/fasyankes/pasien/" + o.uid); } catch (e) { btn.disabled = false; toast("Gagal menerima pasien: " + (e.code || e.message), 6000); } };
        } catch (e) { res.innerHTML = `<div class="card warn" style="max-width:560px"><p>${esc(e.message || "Kode tidak bisa dibuka.")}</p></div>`; }
      };
      let onAccept = null;
      $("#cf", r).onsubmit = (e) => { e.preventDefault(); show($("#cc", r).value); };
      if (pre) show(pre);
      onAct(r, { ...goLogout, accept: (el) => onAccept?.(el), stopscan: stop,
        scan: async () => {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
            const vid = $("#vid", r); vid.srcObject = stream; $("#cam", r).hidden = false; await vid.play();
            let det = null; if ("BarcodeDetector" in window) { try { det = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch {} }
            if (!det && !self.jsQR) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "js/vendor/jsqr.min.js"; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
            const cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true });
            const tick = async () => {
              if (!stream) return;
              try {
                let txt = "";
                if (det) { const c = await det.detect(vid); txt = c[0]?.rawValue || ""; }
                else if (vid.videoWidth) { cv.width = vid.videoWidth; cv.height = vid.videoHeight; g.drawImage(vid, 0, 0); const q = self.jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: "dontInvert" }); txt = q?.data || ""; }
                if (/^TEMANII:/i.test(txt)) { $("#cc", r).value = F.fmtCode(F.cleanCode(txt)); navigator.vibrate?.(60); return show(txt); }
              } catch {}
              raf = requestAnimationFrame(() => setTimeout(tick, 120));
            };
            tick();
          } catch (e) { stop(); toast("Kamera tidak bisa dibuka. Ketik kodenya saja.", 5000); }
        } });
    } };
}

// ---------- pasien ----------
function summaryHtml(s) {
  if (!s) return `<p class="small muted">Pasien belum membagikan ringkasan kesehatan (hanya identitas), atau ringkasannya belum tersinkron. Ringkasan diperbarui saat pasien membuka aplikasinya.</p>`;
  const sec = (t, body) => (body ? `<div class="stack" style="gap:4px"><b class="small">${t}</b>${body}</div>` : "");
  const li = (arr, f) => (arr?.length ? `<ul class="small" style="margin:0;padding-left:18px;line-height:1.6">${arr.map((x) => `<li>${f(x)}</li>`).join("")}</ul>` : "");
  return `<div class="stack" style="gap:12px">
    ${s.hiv ? `<div class="card warn" style="gap:2px"><b class="small">Data HIV (izin khusus)</b><span class="small">Status: ${esc({ positif: "HIV positif, dalam pengobatan", negatif: "Negatif", baru: "Baru terdiagnosis", tidak_tahu: "Belum tahu" }[s.hiv.status] || s.hiv.status || "-")}${s.hiv.pregnant ? " · sedang hamil" : ""}</span></div>` : ""}
    ${sec("Obat yang sedang diminum", li(s.meds, (m) => `${esc(m.name)}${m.times?.length ? " · " + esc(m.times.join(", ")) : ""}${m.stock != null ? ` · stok ${esc(m.stock)}` : ""}${m.note ? ` <span class="muted">(${esc(m.note)})</span>` : ""}`))}
    ${sec("Diagnosis & rencana pengobatan", li(s.conds, (c) => `${esc(COND[c.code]?.name || c.code)}${c.stage ? " · " + esc(c.stage) : ""}${c.start ? " · mulai " + esc(fmtShort(c.start)) : ""}`))}
    ${sec("Hasil lab", li(s.labs, (l) => `${esc(LAB_NAME[l.type] || l.type)}: ${l.undetectable ? "tidak terdeteksi" : esc(l.value)} <span class="muted">${esc(l.date ? fmtShort(l.date) : "")}</span>`))}
    ${sec("Tensi, gula darah, berat", li(s.measures, (m) => esc(Object.entries(m).filter(([k]) => !["at", "date", "from"].includes(k)).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(", ")) + ` <span class="muted">${m.at ? ago(m.at) : ""}</span>`))}
    ${sec("Hasil skrining", li(s.screenings, (x) => `${esc(x.title || x.type)}: ${esc(x.level || (x.positive ? "perlu tindak lanjut" : "-"))} <span class="muted">${x.at ? ago(x.at) : ""}</span>`))}
    ${sec("Keluhan & efek samping", li(s.symptoms, (x) => `${esc((x.items || []).join(", "))} <span class="muted">${x.at ? ago(x.at) : ""}</span>`))}
    <span class="tiny muted">Ringkasan diperbarui ${s.at ? ago(s.at) : "-"} dari HP pasien.</span></div>`;
}
export function recordHtml(x, { full = true } = {}) {
  const v = x.vitals || {}, vit = [v.td_s && v.td_d ? `TD ${v.td_s}/${v.td_d}` : "", v.nadi && `Nadi ${v.nadi}`, v.suhu && `Suhu ${v.suhu}°C`, v.rr && `RR ${v.rr}`, v.spo2 && `SpO₂ ${v.spo2}%`, v.bb && `BB ${v.bb} kg`, v.tb && `TB ${v.tb} cm`].filter(Boolean).join(" · ");
  const row = (t, b) => (b ? `<div class="small"><b>${t}:</b> ${b}</div>` : "");
  return `<div class="stack" style="gap:6px">${row("Keluhan", esc(x.complaint))}${full ? row("Pemeriksaan", esc(x.exam)) : ""}${row("Tanda vital", esc(vit))}
    ${row("Diagnosis", (x.dx || []).map((d) => esc([d.code, d.text].filter(Boolean).join(" "))).join("; "))}
    ${x.labs?.length ? row("Lab", x.labs.map((l) => esc(`${l.name} ${l.value ?? ""} ${l.unit || ""}`.trim())).join("; ")) : ""}
    ${x.rx?.length ? `<div class="small"><b>Resep:</b><ul style="margin:2px 0;padding-left:18px">${x.rx.map((r) => `<li>${esc(r.name)} ${esc(r.dose || "")} · ${esc(FREQ.find((f) => f[0] === r.freq)?.[1] || r.freq || "")}${r.days ? ` · ${esc(r.days)} hari` : ""}${r.how ? ` · ${esc(r.how)}` : ""}</li>`).join("")}</ul></div>` : ""}
    ${row("Tindakan", esc(x.proc))}${row("Rencana", esc(x.plan))}${x.control?.date ? row("Kontrol", esc(fmtDate(x.control.date)) + (x.control.note ? " · " + esc(x.control.note) : "")) : ""}
    ${x.ref?.to ? row("Rujukan", esc(x.ref.to) + (x.ref.reason ? " · " + esc(x.ref.reason) : "")) : ""}${row("Pesan untuk pasien", esc(x.note))}</div>`;
}
async function pasien(ctx, fac, [u]) {
  if (u) return pasienDetail(ctx, fac, u);
  const pats = await F.facilityPatients(fac.id).catch(() => []);
  return { wide: true, html: frame(ctx, fac, "pasien", "Pasien", `
    <input class="in" id="q" placeholder="Cari nama atau ID Temanii" style="max-width:360px" aria-label="Cari pasien">
    <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:30%">Pasien</th><th scope="col" style="width:20%">ID Temanii</th><th scope="col" style="width:30%">Izin data</th><th scope="col" style="width:20%">Diterima</th></tr></thead><tbody id="pt">
    ${pats.map((c) => `<tr data-q="${esc(((c.profile?.realName || "") + " " + (c.profile?.name || "") + " " + (c.profile?.patientId || "")).toLowerCase())}"><th scope="row"><a href="#/fasyankes/pasien/${esc(c.uid)}">${esc(c.profile?.realName || c.profile?.name || "Pasien")}</a><br><span class="tiny muted">${esc(profileLine(c.profile))}</span></th><td class="small">${esc(c.profile?.patientId || "-")}</td><td>${scopeBadges(c.scopes)}</td><td class="small">${ago(c.updAt || c.at)}</td></tr>`).join("") || `<tr><td colspan="4">Belum ada pasien. Terima pasien lewat kode/QR.</td></tr>`}</tbody></table></div>
    <p class="tiny muted">Pasien yang mencabut izin otomatis hilang dari daftar ini.</p>`, fac.name),
    mount(r) { onAct(r, goLogout); $("#q", r).oninput = (e) => { const q = e.target.value.toLowerCase().trim(); r.querySelectorAll("#pt tr[data-q]").forEach((tr) => { tr.hidden = q && !tr.dataset.q.includes(q); }); }; } };
}
async function pasienDetail(ctx, fac, u) {
  const c = await F.getConsent(u, fac.id).catch(() => null);
  if (!c || c.active === false) return { wide: true, html: frame(ctx, fac, "pasien", "Izin tidak aktif", `<div class="card warn"><p>Pasien ini belum memberi izin atau sudah mencabutnya. Minta pasien menunjukkan Kartu Pasien (QR) bila ingin dilayani kembali.</p></div><a class="btn gray" href="#/fasyankes/pasien">Kembali</a>`), mount(r) { onAct(r, goLogout); } };
  const clin = F.isClinical(ctx.fac.role), p = c.profile || {};
  const [sum, recs] = clin ? await Promise.all([F.getSummary(c), F.recordsFor(u, fac.id, (c.scopes || []).includes("riwayat"))]) : [null, []];
  return { wide: true, html: frame(ctx, fac, "pasien", esc(p.realName || p.name || "Pasien"), `
    <div class="kpis" style="align-items:start"><div class="kpi"><span class="small muted">Identitas</span><b style="font-size:18px">${esc(p.realName || p.name || "-")}</b><span class="tiny muted">${esc(profileLine(p))}</span></div>
      <div class="kpi"><span class="small muted">ID Temanii</span><b style="font-size:18px">${esc(p.patientId || "-")}</b><span class="tiny muted">${p.birthDate ? "Lahir " + esc(fmtDate(p.birthDate)) : ""}</span></div>
      <div class="kpi"><span class="small muted">Kontak</span><b style="font-size:18px">${esc(p.phone || "-")}</b><span class="tiny muted">diisi pasien</span></div>
      <div class="kpi"><span class="small muted">Izin diberikan</span><span>${scopeBadges(c.scopes)}</span><span class="tiny muted">sejak ${ago(c.at)}</span></div></div>
    ${clin ? `<div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn" href="#/fasyankes/rekam/${esc(u)}">Isi catatan pemeriksaan</a></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:14px;align-items:start">
        <section class="card"><b>Ringkasan kesehatan (dari pasien)</b>${summaryHtml(sum)}</section>
        <section class="card"><b>Catatan pemeriksaan</b>${recs.map((x) => `<details class="card soft" style="gap:4px"><summary class="small"><b>${esc(fmtDate(x.date || ymd(x.at)))}</b> · ${esc(x.facName || "")}${x.fid !== fac.id ? ' <span class="badge gray">layanan lain</span>' : ""} · ${esc(x.byName || "")}${x.accepted ? ' <span class="badge good">disetujui pasien</span>' : ""}</summary>${recordHtml(x)}
          ${x.fid === fac.id && x.by === ctx.user.uid && !x.accepted && Date.now() - x.at < 864e5 ? `<a class="btn sm gray" href="#/fasyankes/rekam/${esc(u)}/${esc(x.id)}" style="align-self:flex-start">Perbaiki (24 jam)</a>` : ""}</details>`).join("") || `<p class="small muted">Belum ada catatan.</p>`}</section></div>`
      : `<section class="card soft small">Sebagai petugas pendaftaran, kamu hanya melihat identitas. Data kesehatan hanya untuk tenaga kesehatan yang melayani.</section>`}`, "Pasien Temanii"),
    mount(r) { onAct(r, goLogout); } };
}

// ---------- catatan pemeriksaan ----------
async function rekam(ctx, fac, [u, rid]) {
  const c = await F.getConsent(u, fac.id).catch(() => null);
  if (!c || c.active === false) { toast("Izin pasien tidak aktif."); ctx.go("#/fasyankes/pasien"); return null; }
  let old = null; if (rid) { try { const s = await getDoc(doc(db, "users", u, "records", rid)); old = s.exists() ? { id: s.id, ...s.data() } : null; } catch {} }
  const o = old || { date: ymd(), vitals: {}, dx: [], labs: [], rx: [], control: {}, ref: {} }, v = o.vitals || {}, p = c.profile || {};
  const inp = (n, l, val, attrs = "") => `<div class="fld"><label class="small" for="r_${n}"><b>${l}</b></label><input class="in" id="r_${n}" name="${n}" value="${esc(val ?? "")}" ${attrs}></div>`;
  const area = (n, l, val, ph = "") => `<div class="fld"><label class="small" for="r_${n}"><b>${l}</b></label><textarea class="in" id="r_${n}" name="${n}" rows="2" placeholder="${esc(ph)}">${esc(val ?? "")}</textarea></div>`;
  const rxRow = (x = {}) => `<div class="card soft rx" style="gap:6px"><div class="grid2"><input class="in" data-k="name" value="${esc(x.name || "")}" placeholder="Nama obat & kekuatan, mis. Amoksisilin 500 mg" aria-label="Nama obat"><input class="in" data-k="dose" value="${esc(x.dose || "")}" placeholder="Dosis, mis. 1 tablet" aria-label="Dosis"></div>
    <div class="grid2"><select class="in" data-k="freq" aria-label="Frekuensi">${FREQ.map(([k, l]) => `<option value="${k}" ${x.freq === k ? "selected" : ""}>${l}</option>`).join("")}</select><input class="in" data-k="days" type="number" min="1" max="365" value="${esc(x.days || "")}" placeholder="Lama (hari)" aria-label="Lama hari"></div>
    <div class="grid2"><input class="in" data-k="how" value="${esc(x.how || "")}" placeholder="Cara minum, mis. sesudah makan" aria-label="Cara minum"><input class="in" data-k="stock" type="number" min="0" value="${esc(x.stock || "")}" placeholder="Jumlah diberikan (butir)" aria-label="Jumlah diberikan"></div>
    <div class="between"><input class="in" data-k="times" value="${esc((x.times || []).join(", "))}" placeholder="Jam minum (otomatis), mis. 07:00, 19:00" aria-label="Jam minum" style="flex:1"><button type="button" class="btn sm gray" data-act="delrow">Hapus</button></div></div>`;
  return { wide: true, html: frame(ctx, fac, "pasien", rid ? "Perbaiki catatan pemeriksaan" : "Catatan pemeriksaan", `
    <section class="card soft small" style="flex-direction:row;flex-wrap:wrap;gap:8px 16px"><b>${esc(p.realName || p.name || "Pasien")}</b><span>${esc(profileLine(p))}</span><span>ID ${esc(p.patientId || "-")}</span></section>
    <form id="rf" class="stack" style="gap:14px;max-width:880px">
      <section class="card" style="gap:10px"><b>Kunjungan</b><div class="grid2">${inp("date", "Tanggal", o.date, 'type="date" required')}${inp("complaint", "Keluhan utama", o.complaint)}</div>${area("exam", "Anamnesis & pemeriksaan fisik", o.exam)}
        <b class="small">Tanda vital</b><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px">${[["td_s", "TD sistolik"], ["td_d", "TD diastolik"], ["nadi", "Nadi /mnt"], ["suhu", "Suhu °C"], ["rr", "Napas /mnt"], ["spo2", "SpO₂ %"], ["bb", "BB kg"], ["tb", "TB cm"]].map(([k, l]) => inp("v_" + k, l, v[k], 'inputmode="decimal"')).join("")}</div></section>
      <section class="card" style="gap:10px"><b>Diagnosis</b>${area("dx", "Satu diagnosis per baris (kode ICD-10 boleh di depan)", (o.dx || []).map((d) => [d.code, d.text].filter(Boolean).join(" ")).join("\n"), "A15.0 TB paru terkonfirmasi bakteriologis\nB20 Penyakit HIV")}
        ${area("labs", "Hasil lab (satu per baris: nama | hasil | satuan)", (o.labs || []).map((l) => [l.name, l.value, l.unit].filter((z) => z != null && z !== "").join(" | ")).join("\n"), "Hb | 12,5 | g/dL\nViral load HIV | tidak terdeteksi")}</section>
      <section class="card" style="gap:10px"><div class="between"><b>Resep</b><button type="button" class="btn sm gray" data-act="addrx">Tambah obat</button></div><div id="rxs" class="stack" style="gap:8px">${(o.rx?.length ? o.rx : []).map(rxRow).join("")}</div>
        <span class="tiny muted">Resep menjadi pengingat minum obat di HP pasien setelah pasien menyetujuinya.</span></section>
      <section class="card" style="gap:10px"><b>Tindak lanjut</b>${area("proc", "Tindakan / konseling", o.proc)}${area("plan", "Rencana", o.plan)}
        <div class="grid2">${inp("c_date", "Tanggal kontrol", o.control?.date, 'type="date"')}${inp("c_note", "Keterangan kontrol", o.control?.note, 'placeholder="mis. ambil obat, cek dahak"')}</div>
        <div class="grid2">${inp("ref_to", "Dirujuk ke (opsional)", o.ref?.to)}${inp("ref_reason", "Alasan rujukan", o.ref?.reason)}</div>
        ${area("note", "Pesan untuk pasien (bahasa sederhana)", o.note, "mis. Minum obat sampai habis walau sudah merasa sehat.")}</section>
      <div class="row" style="gap:8px"><button class="btn big">${rid ? "Simpan perbaikan" : "Simpan & kirim ke pasien"}</button><a class="btn gray" href="#/fasyankes/pasien/${esc(u)}">Batal</a></div>
      <p class="tiny muted">Catatan tersimpan di akun pasien (catatan kesehatan pribadi). Bisa diperbaiki penulisnya dalam 24 jam selama belum disetujui pasien.</p></form>`, fac.name),
    mount(r) {
      const rxs = $("#rxs", r); if (!rxs.children.length) rxs.insertAdjacentHTML("beforeend", rxRow());
      r.addEventListener("change", (e) => { const s = e.target.closest('[data-k="freq"]'); if (!s) return; const t = s.closest(".rx").querySelector('[data-k="times"]'); t.value = (FREQ.find((f) => f[0] === s.value)?.[2] || []).join(", "); });
      onAct(r, { ...goLogout, addrx: () => rxs.insertAdjacentHTML("beforeend", rxRow()), delrow: (el) => el.closest(".rx").remove() });
      $("#rf", r).onsubmit = async (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const btn = e.target.querySelector("button.big");
        const num = (x) => { const n = parseFloat(String(x || "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
        const vitals = Object.fromEntries(["td_s", "td_d", "nadi", "suhu", "rr", "spo2", "bb", "tb"].map((k) => [k, num(f["v_" + k])]).filter(([, x]) => x != null));
        const dx = String(f.dx || "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 12).map((l) => { const m = /^([A-Z][0-9]{2}(?:\.[0-9A-Z]{1,2})?)\s+(.*)$/i.exec(l); return m ? { code: m[1].toUpperCase(), text: m[2].slice(0, 160) } : { code: "", text: l.slice(0, 160) }; });
        const labs = String(f.labs || "").split("\n").map((l) => l.split("|").map((z) => z.trim())).filter((a) => a[0]).slice(0, 20).map(([name, value = "", unit = ""]) => ({ name: name.slice(0, 60), value: value.slice(0, 40), unit: unit.slice(0, 20) }));
        const rx = [...rxs.querySelectorAll(".rx")].map((row) => Object.fromEntries([...row.querySelectorAll("[data-k]")].map((i) => [i.dataset.k, i.value.trim()]))).filter((x) => x.name).slice(0, 15)
          .map((x) => ({ name: x.name.slice(0, 80), dose: x.dose.slice(0, 40), freq: x.freq, days: x.days ? Math.min(365, +x.days) : null, how: x.how.slice(0, 80), stock: x.stock ? +x.stock : null, qty: 1,
            times: x.times.split(/[,\s]+/).map((t) => t.replace(".", ":")).filter((t) => /^\d{1,2}:\d{2}$/.test(t)).map((t) => t.padStart(5, "0")).slice(0, 4) }));
        const data = { date: f.date || ymd(), complaint: String(f.complaint || "").slice(0, 300), exam: String(f.exam || "").slice(0, 2000), vitals, dx, labs, rx, proc: String(f.proc || "").slice(0, 1000), plan: String(f.plan || "").slice(0, 1000),
          control: f.c_date ? { date: f.c_date, note: String(f.c_note || "").slice(0, 160) } : null, ref: f.ref_to ? { to: String(f.ref_to).slice(0, 120), reason: String(f.ref_reason || "").slice(0, 300) } : null, note: String(f.note || "").slice(0, 1000) };
        btn.disabled = true;
        try {
          if (rid) { await updateDoc(doc(db, "users", u, "records", rid), { ...data, editedAt: Date.now() }); toast("Catatan diperbarui."); }
          else { await F.addRecord(u, fac, ctx.fac, data); toast("Catatan tersimpan dan dikirim ke pasien."); }
          ctx.go("#/fasyankes/pasien/" + u);
        } catch (err) { btn.disabled = false; toast("Gagal menyimpan: " + (err.code || err.message), 6000); }
      };
    } };
}

// ---------- ulasan ----------
async function ulasan(ctx, fac) {
  const [rts, notes] = await Promise.all([ratingsForTarget(fac.id), notesForTarget(fac.id)]);
  const sum = summarize(rts.filter((r) => !r.hidden)), mgr = ctx.fac.role === "pengelola";
  const staffAvg = {}; for (const r of rts) if (r.staffName && r.staffStars) { const k = r.staffName; staffAvg[k] = staffAvg[k] || [0, 0]; staffAvg[k][0] += r.staffStars; staffAvg[k][1]++; }
  return { wide: true, html: frame(ctx, fac, "ulasan", "Ulasan & saran", `
    <div class="kpis"><div class="kpi"><span class="small muted">Rata-rata</span><b>${sum.n ? sum.avg.toFixed(1) : "–"}</b><span>${stars(sum.avg)}</span><span class="tiny muted">${sum.n} ulasan</span></div>
      <div class="kpi"><span class="small muted">Paling sering disebut</span><span class="small">${sum.tags.slice(0, 5).map(([t, n]) => `${esc(t)} (${n})`).join("<br>") || "-"}</span></div>
      <div class="kpi"><span class="small muted">Nilai tenaga kesehatan</span><span class="small">${Object.entries(staffAvg).map(([k, [s, n]]) => `${esc(k)}: ${(s / n).toFixed(1)} (${n})`).join("<br>") || "-"}</span></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:14px;align-items:start">
      <section class="card"><b>Ulasan publik</b>${reviewList(rts, { max: 60, reply: mgr })}</section>
      <section class="card"><b>Saran pribadi (tidak publik)</b>${notes.map((n) => `<div class="card soft small" style="gap:2px"><span>${esc(n.text)}</span><span class="tiny muted">${ago(n.at)}</span></div>`).join("") || `<p class="small muted">Belum ada saran.</p>`}
        <span class="tiny muted">Gunakan untuk perbaikan mutu layanan. Penilai ditampilkan dengan nama samaran.</span></section></div>`, fac.name),
    mount(r) { onAct(r, { ...goLogout, reply: async (el) => { const v = await modal(`<form class="stack"><h2>Balas ulasan</h2><textarea class="in" name="t" rows="3" maxlength="500" required placeholder="Terima kasih atas masukannya…"></textarea><div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button class="btn">Kirim</button></div></form>`); if (!v?.t) return; await updateDoc(doc(db, "ratings", el.dataset.id), { reply: v.t.trim().slice(0, 500), replyAt: Date.now() }); toast("Balasan terkirim."); ctx.go(location.hash); } }); } };
}

// ---------- petugas ----------
async function staf(ctx, fac) {
  const [staff, inv] = await Promise.all([F.listStaff(fac.id), F.listInvites(fac.id).catch(() => [])]);
  const link = (c) => location.origin + location.pathname + "#/gabung-layanan/" + c;
  return { wide: true, html: frame(ctx, fac, "staf", "Petugas", `
    <section class="card" style="max-width:620px;gap:8px"><b>Undang petugas</b><span class="small muted">Buat kode undangan sesuai peran. Petugas membuat akun Temanii, lalu membuka tautan atau memasukkan kode di menu "Gabung sebagai petugas layanan". Kode berlaku 7 hari dan sekali pakai.</span>
      <div class="row" style="gap:8px;flex-wrap:wrap"><select class="in" id="role" style="max-width:260px" aria-label="Peran">${F.ROLES.map(([k, l]) => `<option value="${k}" ${k === "perawat" ? "selected" : ""}>${l}</option>`).join("")}</select><button class="btn" data-act="inv">Buat kode undangan</button></div></section>
    ${inv.filter((i) => !i.usedBy && i.expires > Date.now()).length ? `<section class="card" style="gap:6px"><b>Undangan aktif</b>${inv.filter((i) => !i.usedBy && i.expires > Date.now()).map((i) => `<div class="between small" style="flex-wrap:wrap;gap:6px"><span><b style="letter-spacing:.08em">${esc(F.fmtCode(i.id))}</b> · ${esc(F.ROLE[i.role])} · berlaku sampai ${esc(fmtShort(ymd(new Date(i.expires))))}</span><span class="row" style="gap:6px"><button class="btn sm gray" data-act="copy" data-l="${esc(link(i.id))}">Salin tautan</button><button class="btn sm gray" data-act="delinv" data-id="${esc(i.id)}">Hapus</button></span></div>`).join("")}</section>` : ""}
    <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:30%">Nama</th><th scope="col" style="width:30%">Peran</th><th scope="col" style="width:20%">Status</th><th scope="col" style="width:20%">Aksi</th></tr></thead><tbody>
    ${staff.map((s) => `<tr><th scope="row">${esc(s.name || "-")}${s.id === ctx.user.uid ? ' <span class="badge gray">kamu</span>' : ""}</th><td><select class="in" style="min-height:36px" data-role="${esc(s.id)}" ${s.id === ctx.user.uid ? "disabled" : ""}>${F.ROLES.map(([k, l]) => `<option value="${k}" ${s.role === k ? "selected" : ""}>${l}</option>`).join("")}</select></td>
      <td>${s.active === false ? '<span class="badge gray">Nonaktif</span>' : '<span class="badge good">Aktif</span>'}</td><td>${s.id === ctx.user.uid ? "" : `<div class="row" style="gap:6px"><button class="btn sm gray" data-act="toggle" data-id="${esc(s.id)}" data-on="${s.active === false ? 1 : 0}">${s.active === false ? "Aktifkan" : "Nonaktifkan"}</button><button class="btn sm gray" data-act="rm" data-id="${esc(s.id)}">Keluarkan</button></div>`}</td></tr>`).join("")}</tbody></table></div>
    <p class="tiny muted">Petugas pendaftaran hanya melihat identitas pasien. Dokter, perawat, bidan, apoteker, analis, konselor, dan pengelola bisa membuka ringkasan kesehatan sesuai izin pasien dan mengisi catatan pemeriksaan.</p>`, fac.name),
    mount(r) {
      r.addEventListener("change", async (e) => { const s = e.target.closest("select[data-role]"); if (!s) return; await F.updateStaff(s.dataset.role, { role: s.value }); toast("Peran diperbarui."); });
      onAct(r, { ...goLogout,
        inv: async () => { const c = await F.createInvite(fac.id, $("#role", r).value); await modal(`<h2>Kode undangan</h2><p class="small muted">Berikan kepada petugas. Berlaku 7 hari, sekali pakai.</p><b style="font-size:34px;letter-spacing:.12em;text-align:center;color:var(--p-dark)">${esc(F.fmtCode(c))}</b><input class="in" readonly value="${esc(link(c))}" onfocus="this.select()"><button class="btn" data-val="ok">Selesai</button>`); ctx.go(location.hash); },
        copy: async (el) => { try { await navigator.clipboard.writeText(el.dataset.l); toast("Tautan disalin."); } catch { toast(el.dataset.l, 6000); } },
        delinv: async (el) => { await F.deleteInvite(el.dataset.id); ctx.go(location.hash); },
        toggle: async (el) => { await F.updateStaff(el.dataset.id, { active: el.dataset.on === "1" }); ctx.go(location.hash); },
        rm: async (el) => { if (await confirmBox("Keluarkan petugas?", "Petugas ini tidak bisa lagi membuka dasbor layanan.", "Keluarkan")) { await F.removeStaff(el.dataset.id); ctx.go(location.hash); } } });
    } };
}

// ---------- profil layanan ----------
async function profil(ctx, fac) {
  return { wide: true, html: frame(ctx, fac, "profil", "Profil layanan", `
    <form id="pf" class="card stack" style="max-width:640px;gap:10px"><span class="small muted">Nama, jenis, dan alamat resmi diubah lewat admin Temanii. Informasi di bawah tampil di direktori layanan.</span>
      <div class="fld"><label class="small" for="p_phone"><b>Telepon layanan</b></label><input class="in" id="p_phone" name="phone" value="${esc(fac.phone || "")}" type="tel"></div>
      <div class="fld"><label class="small" for="p_wa"><b>WhatsApp layanan (opsional)</b></label><input class="in" id="p_wa" name="wa" value="${esc(fac.wa || "")}" type="tel"></div>
      <div class="fld"><label class="small" for="p_hours"><b>Jam layanan</b></label><input class="in" id="p_hours" name="hours" value="${esc(fac.hours || "")}" placeholder="Senin–Jumat 08.00–14.00"></div>
      <div class="fld"><label class="small" for="p_addr"><b>Petunjuk lokasi</b></label><input class="in" id="p_addr" name="address" value="${esc(fac.address || "")}"></div>
      <div class="fld"><label class="small" for="p_desc"><b>Layanan yang tersedia</b></label><textarea class="in" id="p_desc" name="desc" rows="3" placeholder="Tes HIV, PDP/ARV, PrEP, tes IMS, TB, KIA…">${esc(fac.desc || "")}</textarea></div>
      <div class="fld"><label class="small" for="p_slots"><b>Jam janji yang bisa dipilih pasien</b></label><input class="in" id="p_slots" name="slots" value="${esc((fac.slots || ["08.00", "09.00", "10.00", "11.00", "13.00"]).join(", "))}"><span class="tiny muted">Pisahkan dengan koma.</span></div>
      <label class="row small" style="gap:8px"><input type="checkbox" name="bookable" ${fac.bookable !== false ? "checked" : ""}> Terima janji/antrean dari aplikasi</label>
      <button class="btn">Simpan</button></form>`, fac.name),
    mount(r) { onAct(r, goLogout); $("#pf", r).onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      try { await updateDoc(doc(db, "facilities", fac.id), { phone: f.phone.slice(0, 30), wa: f.wa.slice(0, 30), hours: f.hours.slice(0, 120), address: f.address.slice(0, 200), desc: f.desc.slice(0, 800), slots: f.slots.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 16), bookable: !!f.bookable, updAt: Date.now() }); toast("Profil layanan tersimpan."); }
      catch (err) { toast("Gagal menyimpan: " + (err.code || err.message)); } }; } };
}

// =====================================================================
// Pendaftaran layanan & bergabung sebagai petugas
// =====================================================================
const FIELDS = [["orgName", "Nama layanan (sesuai izin)", "", true], ["address", "Alamat lengkap", "area", true], ["city", "Kabupaten/kota", "", true], ["province", "Provinsi", "", true],
  ["phone", "Telepon layanan", "tel", true], ["email", "Email layanan", "email", false], ["izinNo", "Nomor izin operasional / izin fasyankes", "", false], ["izinExp", "Izin berlaku sampai", "date", false],
  ["faskesCode", "Kode faskes (Kemenkes/BPJS), bila ada", "", false], ["pjName", "Nama penanggung jawab", "", true], ["pjRole", "Jabatan penanggung jawab", "", true], ["pjPhone", "HP penanggung jawab", "tel", true],
  ["hours", "Jam layanan", "", false], ["desc", "Layanan yang tersedia", "area", false]];
function fld([k, label, type, req], v = "") {
  const id = "f_" + k, lab = `<label class="small" for="${id}"><b>${esc(label)}</b>${req ? ' <span aria-hidden="true" style="color:var(--danger)">*</span>' : ""}</label>`;
  if (type === "area") return `<div class="fld">${lab}<textarea class="in" id="${id}" name="${k}" rows="2" ${req ? "required" : ""}>${esc(v)}</textarea></div>`;
  return `<div class="fld">${lab}<input class="in" id="${id}" name="${k}" value="${esc(v)}" ${type ? `type="${type}"` : ""} ${req ? "required" : ""}></div>`;
}
export async function daftar(ctx) {
  if (!ctx.user) return { html: page({ title: "Daftarkan layanan kesehatan", back: "#/sambutan", body: `
    <section class="card hero" style="gap:8px"><span class="label">LAYANAN DI TEMANII</span><span class="big" style="font-size:20px">Terima janji, kenali pasien dengan QR, dan kirim hasil pemeriksaan ke HP pasien</span>
      <span class="note">Untuk Puskesmas, klinik, rumah sakit, laboratorium, apotek, praktik mandiri, dan layanan komunitas.</span></section>
    <section class="card" style="gap:6px"><b>Yang perlu disiapkan</b><ul class="small" style="margin:0;padding-left:20px;line-height:1.6"><li>Data layanan & nomor izin operasional</li><li>Nama dan kontak penanggung jawab</li><li>Foto izin operasional dan KTP penanggung jawab (dienkripsi, hanya dibuka admin)</li></ul>
      <span class="small muted">Setelah disetujui admin, akun ini menjadi <b>pengelola</b> dan bisa mengundang petugas lain (pendaftaran, dokter, perawat, bidan, apoteker, analis, konselor).</span></section>
    <a class="btn big" href="#/daftar" data-act="intent">Buat akun layanan</a><a class="btn ghost" href="#/masuk" data-act="intent">Saya sudah punya akun Temanii</a>
    <a class="btn ghost" href="#/gabung-layanan">Saya petugas, punya kode undangan</a>` }),
    mount(r) { onAct(r, { intent: (el) => { try { localStorage.setItem("t_intent", "layanan"); } catch {} ctx.go(el.getAttribute("href")); } }); } };
  if (ctx.fac) { ctx.go("#/fasyankes"); return null; }
  const P = await import("../premium.js");
  let a = (await F.getFacilityApp()) || { status: "draft", legal: {}, docs: {} };
  if (a.status === "review") return { html: page({ title: "Pendaftaran terkirim", body: `<div class="card soft"><p>Pendaftaran <b>${esc(a.legal?.orgName || "")}</b> sedang ditinjau admin Temanii. Dasbor layanan terbuka otomatis setelah disetujui.</p></div><button class="btn gray" data-act="edit">Ubah data pendaftaran</button><button class="btn ghost" data-act="logout">Keluar</button>` }),
    mount(r) { onAct(r, { ...goLogout, edit: async () => { await F.saveFacilityApp({ status: "draft" }); ctx.go(location.hash); } }); } };
  if (a.status === "approved") return { html: page({ title: "Layanan disetujui", body: `<div class="card soft"><p>Pendaftaran sudah disetujui. Muat ulang untuk membuka dasbor layanan.</p></div><button class="btn" onclick="location.reload()">Muat ulang</button>` }) };
  const DOCS = [["izin", "Foto izin operasional / izin fasyankes", false], ["ktp_pj", "Foto KTP penanggung jawab", false]];
  return { html: page({ title: "Daftarkan layanan kesehatan", back: ctx.profile?.birthDate ? "#/beranda" : "", body: `
    ${a.status === "rejected" ? `<div class="card warn"><b>Perlu diperbaiki</b><p class="small">${esc(a.note || "Admin meminta perbaikan data.")}</p></div>` : ""}
    <form id="ff" class="stack" style="gap:12px"><section class="card" style="gap:10px"><b>Jenis layanan</b><div class="chips" id="kinds">${chips("kind", F.FAC_KINDS, a.kind)}</div></section>
      <section class="card" style="gap:10px"><b>Data layanan</b>${FIELDS.map((x) => fld(x, a.legal?.[x[0]] || "")).join("")}</section>
      <section class="card" style="gap:8px"><b>Dokumen (dienkripsi, hanya pemilik & admin)</b>${DOCS.map(([k, l]) => `<div class="between small" style="flex-wrap:wrap;gap:6px"><span>${esc(l)} ${a.docs?.[k] ? '<span class="badge good">terunggah</span>' : ""}</span><input type="file" accept="image/*,application/pdf" data-doc="${k}" aria-label="${esc(l)}"></div>`).join("")}</section>
      <label class="row small" style="gap:8px"><input type="checkbox" name="agree" required> Saya menyatakan data benar dan layanan akan menjaga kerahasiaan pasien sesuai peraturan.</label>
      <div class="grid2"><button type="button" class="btn gray" data-act="draft">Simpan draf</button><button class="btn">Kirim ke admin</button></div></form>` }),
    mount(r) {
      let kind = a.kind || "";
      r.addEventListener("click", (e) => { const c = e.target.closest('[data-pick="kind"]'); if (!c) return; kind = c.dataset.val; r.querySelectorAll('[data-pick="kind"]').forEach((b) => b.setAttribute("aria-pressed", String(b === c))); });
      r.addEventListener("change", async (e) => { const inp = e.target.closest("[data-doc]"); if (!inp?.files?.[0]) return; toast("Mengenkripsi & mengunggah…", 6000);
        try { const d = await P.uploadPartnerDoc(inp.files[0], inp.dataset.doc); a.docs = { ...(a.docs || {}), [inp.dataset.doc]: d }; await F.saveFacilityApp({ docs: a.docs, status: "draft", kind }); toast("Dokumen tersimpan."); } catch (err) { toast(err.message || "Gagal mengunggah.", 6000); } });
      const collect = () => { const f = Object.fromEntries(new FormData($("#ff", r))); return Object.fromEntries(FIELDS.map(([k]) => [k, String(f[k] || "").trim().slice(0, 300)])); };
      onAct(r, { draft: async () => { try { await F.saveFacilityApp({ legal: collect(), kind, status: "draft", createdAt: a.createdAt || Date.now() }); toast("Draf tersimpan."); } catch (err) { toast("Gagal menyimpan: " + (err.code || err.message)); } } });
      $("#ff", r).onsubmit = async (e) => { e.preventDefault(); if (!kind) return toast("Pilih jenis layanan dulu.");
        try { await F.saveFacilityApp({ legal: collect(), kind, status: "review", submittedAt: Date.now(), createdAt: a.createdAt || Date.now() }); try { localStorage.removeItem("t_intent"); } catch {} toast("Pendaftaran terkirim ke admin."); ctx.go(location.hash); }
        catch (err) { toast("Gagal mengirim: " + (err.code || err.message), 6000); } };
    } };
}
export async function gabung(ctx, [code0]) {
  const code = code0 || localStorage.getItem("t_join") || "";
  if (!ctx.user) return { html: page({ title: "Gabung sebagai petugas layanan", back: "#/sambutan", body: `
    <section class="card" style="gap:6px"><p class="small">Pengelola layananmu memberi kode undangan. Buat akun Temanii (atau masuk), lalu masukkan kode tersebut.</p>${code ? `<span class="small">Kode: <b>${esc(F.fmtCode(code))}</b></span>` : ""}</section>
    <a class="btn big" href="#/daftar" data-act="intent">Buat akun petugas</a><a class="btn ghost" href="#/masuk" data-act="intent">Saya sudah punya akun</a>` }),
    mount(r) { onAct(r, { intent: (el) => { try { localStorage.setItem("t_intent", "gabung"); if (code) localStorage.setItem("t_join", code); } catch {} ctx.go(el.getAttribute("href")); } }); } };
  if (ctx.fac) { ctx.go("#/fasyankes"); return null; }
  return { html: page({ title: "Gabung sebagai petugas layanan", back: ctx.profile?.birthDate ? "#/beranda" : "", body: `
    <form id="jf" class="card stack" style="gap:10px"><div class="fld"><label class="small" for="j_code"><b>Kode undangan</b></label><input class="in" id="j_code" name="code" value="${esc(F.fmtCode(code))}" required autocapitalize="characters" style="letter-spacing:.08em;text-transform:uppercase"></div>
      <div class="fld"><label class="small" for="j_name"><b>Nama & gelar (tampil ke rekan dan pasien)</b></label><input class="in" id="j_name" name="name" value="${esc(ctx.profile?.displayName || "")}" required placeholder="mis. dr. Ayu Lestari"></div>
      <button class="btn big">Gabung</button></form><p class="tiny muted">Sebagai petugas, kamu hanya membuka data pasien yang menyerahkan kodenya ke layananmu, sesuai izin pasien. Semua akses tercatat.</p>` }),
    mount(r) { $("#jf", r).onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
      try { const v = await F.joinWithInvite(f.code, f.name.trim()); try { localStorage.removeItem("t_join"); localStorage.removeItem("t_intent"); } catch {} toast("Berhasil bergabung sebagai " + (F.ROLE[v.role] || v.role) + "."); await ctx.refresh(); ctx.go("#/fasyankes"); }
      catch (err) { toast(err.message || "Gagal bergabung.", 6000); } }; } };
}
