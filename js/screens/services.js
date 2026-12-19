// Navigator layanan: direktori (dikelola admin), filter kebutuhan, peta, telepon, buat janji.
import { listServices, addBooking } from "../store.js";
import { page, esc, onAct, chips, toast, modal, ico } from "../ui.js";
import { TAGS as F, distanceKm, fmtKm, hasCoord } from "../directory.js";
import { code, ymd, addDays, fmtDate } from "../util.js";
import { APP } from "../config.js";
import * as FC from "../facility.js";
import { ratingsOf, summarize, badge, reviewList } from "../rating.js";

// Posisi hanya disimpan di memori selama aplikasi terbuka; tidak pernah dikirim ke server Temanii.
let POS = null; const GKEY = "t_gps"; // "ya" = pernah mengizinkan, "tidak" = memilih tanpa lokasi
const gpsSupported = () => "geolocation" in navigator;
/** Penjelasan sebelum peramban meminta izin, supaya pengguna tahu tujuannya dan bebas menolak. */
async function askGps() {
  const v = await modal(`<div data-gpsask style="text-align:center;color:var(--p)">${ico("target", 44)}</div><h2 style="text-align:center">Cari yang paling dekat denganmu?</h2>
    <p class="small">Dengan izin lokasi (GPS), Temanii mengurutkan layanan dari yang terdekat dan memperbaruinya saat kamu berpindah tempat.</p>
    <ul class="small" style="margin:0;padding-left:18px;line-height:1.6"><li><b>Hanya untuk mencari layanan terdekat</b>, bukan untuk kepentingan lain.</li><li>Lokasimu dihitung di HP ini. Tidak disimpan, tidak dikirim ke server Temanii, dan tidak bisa dilihat pendamping atau admin.</li><li>Pilihanmu bebas. Tanpa lokasi, semua layanan tetap bisa dicari lewat nama atau kota.</li></ul>
    <button class="btn" data-val="ya">Izinkan lokasi</button><button class="btn gray" data-val="tidak">Tidak, cari manual saja</button>`);
  if (v) localStorage.setItem(GKEY, v); return v === "ya";
}

export async function layanan(ctx, [filter]) {
  const dirAll = await listServices();
  // Layanan yang punya akun Temanii: janji langsung masuk ke antrean layanan itu (bukan ke admin).
  const facs = await FC.listFacilities().catch(() => []);
  const byDir = Object.fromEntries(facs.filter((x) => x.dirId).map((x) => [x.dirId, x]));
  const all = [...dirAll.map((d) => (byDir[d.id] ? { ...d, fac: byDir[d.id], phone: d.phone || byDir[d.id].phone, hours: byDir[d.id].hours || d.hours } : d)),
    ...facs.filter((x) => !x.dirId || !dirAll.some((d) => d.id === x.dirId)).map((x) => ({ id: "fac_" + x.id, name: x.name, type: FC.FAC_KIND[x.kind] || "", city: x.city, address: x.address, hours: x.hours, phone: x.phone, tags: [], fac: x }))];
  const sums = {}; await Promise.all(facs.slice(0, 60).map(async (x) => { sums[x.id] = summarize(await ratingsOf(x.id, 100)); }));
  let f = F.some(([k]) => k === filter) ? filter : "", q = "", watch = null, gps = "", max = 30; const root = () => document.querySelector("#svc");
  const city = (ctx.profile.city || "").toLowerCase();
  const view = () => all.filter((s) => (!f || (s.tags || []).includes(f) || (f === "igd" && /igd|24 jam/i.test(s.hours || ""))) && (!q || `${s.name} ${s.city} ${s.address}`.toLowerCase().includes(q)))
    .map((s) => ({ ...s, km: POS && hasCoord(s) ? distanceKm(POS, s) : null }))
    .sort((a, b) => (POS ? (a.km ?? 1e9) - (b.km ?? 1e9) : 0) || (String(b.city).toLowerCase() === city) - (String(a.city).toLowerCase() === city) || (b.friendly ? 1 : 0) - (a.friendly ? 1 : 0));
  const gpsBar = () => POS ? `<section class="card good" style="padding:10px 14px"><div class="between"><span class="small">${ico("target", 16)} Diurutkan dari yang terdekat dengan posisimu sekarang${POS.acc > 1000 ? " (perkiraan kasar)" : ""}.</span><button class="lnk" data-act="gps-off">Matikan</button></div></section>`
    : gps === "cari" ? `<section class="card soft" style="padding:10px 14px"><span class="small">Mencari posisimu…</span></section>`
    : `<section class="card soft" style="padding:12px 14px;gap:8px"><span class="small">${gps === "tolak" ? "<b>Izin lokasi belum aktif.</b> Nyalakan GPS di HP, lalu izinkan lokasi untuk situs ini di pengaturan peramban. Kamu juga bisa tetap mencari lewat nama atau kota." : gps === "gagal" ? "<b>Posisi belum ditemukan.</b> Pastikan GPS menyala dan coba di tempat yang lebih terbuka." : "Nyalakan lokasi untuk melihat layanan terdekat. Opsional, dan hanya dipakai untuk mengurutkan layanan."}</span>${gpsSupported() ? `<button class="btn sm ghost" data-act="gps">${ico("target")} ${gps ? "Coba lagi" : "Gunakan lokasi saya"}</button>` : ""}</section>`;
  const listHtml = () => { const v = view(); return `${gpsBar()}<span class="small muted" aria-live="polite">${v.length} layanan${f ? " · " + esc(F.find((x) => x[0] === f)[1]) : ""}</span>
    ${f === "len" ? `<div class="card warn" style="padding:10px 14px"><span class="small">PrEP suntik (lenacapavir) masih tahap uji coba dan stoknya terbatas. Hubungi layanan dulu sebelum datang.</span></div>` : ""}
    ${v.slice(0, max).map((s) => `<section class="card"><div class="between" style="align-items:flex-start"><b>${esc(s.name)}</b>${s.km != null ? `<span class="badge" style="flex:none">${ico("pin", 14)}&nbsp;${fmtKm(s.km)}</span>` : `<span class="tiny muted" style="flex:none">${esc(s.type || "")}</span>`}</div>
      ${s.fac ? `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><span class="badge good">Antrean online</span>${badge(sums[s.fac.id] || { n: 0 })}${sums[s.fac.id]?.n ? `<button class="lnk small" data-act="rev" data-id="${esc(s.fac.id)}">Ulasan</button>` : ""}</div>` : ""}
      <div class="chips">${s.friendly ? `<span class="badge good">Ramah komunitas</span>` : ""}${(s.tags || []).slice(0, 8).map((t) => `<span class="badge gray">${esc(F.find((x) => x[0] === t)?.[1] || t)}</span>`).join("")}</div>
      <span class="small muted">${esc(s.address || "")}${s.city ? ", " + esc(s.city) : ""}${s.hours ? " · " + esc(s.hours) : ""}</span>
      <div class="grid3"><button class="btn sm" data-act="book" data-id="${esc(s.id)}">Buat janji</button>
        <a class="btn sm gray" target="_blank" rel="noopener" href="${hasCoord(s) ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name} ${s.address || ""} ${s.city || ""}`)}`}">Arah</a>
        ${s.phone ? `<a class="btn sm gray" href="tel:${esc(String(s.phone).replace(/[^\d+]/g, ""))}">Telepon</a>` : `<span></span>`}</div></section>`).join("") || `<p class="small muted">Tidak ada layanan yang cocok. Coba kata lain atau pilih "Semua".</p>`}
    ${v.length > max ? `<button class="btn gray" data-act="more">Tampilkan ${Math.min(30, v.length - max)} lagi</button>` : ""}`; };
  const draw = () => { const r = root(); if (r) r.innerHTML = listHtml(); };
  const stop = () => { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; };
  const startGps = () => { stop(); gps = "cari"; draw(); watch = navigator.geolocation.watchPosition((p) => {
      const n = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; gps = ""; if (POS && distanceKm(POS, n) < 0.1 && n.acc >= POS.acc * .7) return; POS = n; draw(); // diurutkan ulang hanya bila berpindah > 100 m
    }, (e) => { if (POS) return; gps = e.code === 1 ? "tolak" : "gagal"; if (e.code === 1) { localStorage.removeItem(GKEY); stop(); } draw(); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }); };
  const render = () => page({ title: "Cari layanan", nav: "layanan", body: `
    <label class="sr" for="cari">Cari layanan</label><input class="in" id="cari" type="search" placeholder="Cari nama atau kota${ctx.profile.city ? " (" + esc(ctx.profile.city) + ")" : ""}" value="${esc(q)}">
    <div class="chips" id="ft" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px">${chips("f", [["", "Semua"], ...F], f)}</div>
    <div id="svc" class="stack" style="gap:12px">${listHtml()}</div>
    <a class="card soft link" href="#/chat"><b style="color:var(--p-ink)">Tanya tenaga kesehatan</b><span class="small" style="color:var(--p-ink)">Teruskan pertanyaanmu lewat pendamping</span></a>
    <p class="tiny muted" style="text-align:center">Darurat medis: ${APP.emergencyNumber}</p>` });
  return { html: render(), mount(r) {
    ctx.cleanup.push(stop, () => document.querySelector(".modal-bg [data-gpsask]")?.closest(".modal-bg").click()); // tutup penjelasan bila pindah layar
    r.addEventListener("click", (e) => { const b = e.target.closest('[data-pick="f"]'); if (b) { f = b.dataset.val; max = 30; r.querySelectorAll('[data-pick="f"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); } });
    r.addEventListener("input", (e) => { if (e.target.id === "cari") { q = e.target.value.toLowerCase(); max = 30; draw(); } });
    const on = r.querySelector('#ft [aria-pressed="true"]'); if (on && f) on.parentElement.scrollLeft = on.offsetLeft - 60;
    const pref = localStorage.getItem(GKEY);
    if (gpsSupported() && all.some(hasCoord)) { if (pref === "ya") startGps(); else if (!pref) setTimeout(async () => { if (r.isConnected && !document.querySelector(".modal-bg,.tour,.install-sheet") && (await askGps())) startGps(); }, 600); }
    onAct(r, { more: () => { max += 30; draw(); }, gps: async () => { if (await askGps()) startGps(); }, "gps-off": () => { stop(); POS = null; gps = ""; localStorage.setItem(GKEY, "tidak"); draw(); toast("Lokasi dimatikan."); },
      rev: async (el) => { const l = await ratingsOf(el.dataset.id, 60); await modal(`<div class="stack"><h2>Ulasan</h2>${reviewList(l, { max: 30 })}<button class="btn" data-val="ok">Tutup</button></div>`); },
      book: async (el) => { const s = all.find((x) => x.id === el.dataset.id);
      if (s.fac && s.fac.bookable !== false) return bookFac(ctx, s);
      const v = await modal(`<form class="stack"><h2>Buat janji di ${esc(s.name)}</h2><div class="field"><label class="lbl">Keperluan</label><select class="in" name="purpose">${F.filter(([k]) => (s.tags || []).includes(k)).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}<option value="lain">Lainnya</option></select></div>
        <div class="field"><label class="lbl">Tanggal</label><input class="in" type="date" name="date" min="${ymd(addDays(new Date(), 1))}" required></div><div class="field"><label class="lbl">Waktu</label><select class="in" name="time"><option>Pagi</option><option>Siang</option><option>Sore</option></select></div><button class="btn" data-val="__form">Buat janji</button></form>`);
      if (!v) return; const c = "TMN-" + code(4); await addBooking({ purpose: v.purpose === "tes" ? "tes" : v.purpose, serviceId: s.id, serviceName: s.name, date: v.date, slotLabel: `${fmtDate(v.date, true)} · ${v.time}`, code: c });
      await modal(`<h2>Janji dibuat</h2><p>Kode rujukan: <b style="letter-spacing:.08em">${c}</b></p><p class="small muted">Tunjukkan kode di loket. Petugas tidak perlu tahu alasanmu.</p><button class="btn" data-val="ok">Oke</button>`); } });
  } };
}

// Janji ke layanan yang punya akun: nomor antrean + kode/QR kunjungan + pilihan data yang boleh dibuka layanan.
async function bookFac(ctx, s) {
  const fac = s.fac, slots = fac.slots?.length ? fac.slots : ["08.00", "09.00", "10.00", "11.00", "13.00"];
  let sel; try { sel = JSON.parse(localStorage.getItem("t_scopes") || "null") || FC.DEFAULT_SCOPES; } catch { sel = FC.DEFAULT_SCOPES; }
  let scopes = ["identitas", ...sel.filter((k) => k !== "hiv")];
  const p = modal(`<form class="stack" id="bf"><h2>Antre di ${esc(fac.name)}</h2>
    <div class="field"><label class="lbl" for="b_p">Keperluan</label><select class="in" id="b_p" name="purpose">${(s.tags?.length ? F.filter(([k]) => s.tags.includes(k)) : F.slice(0, 6)).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}<option value="kunjungan">Periksa / kontrol</option><option value="lain">Lainnya</option></select></div>
    <div class="grid2"><div class="field"><label class="lbl" for="b_d">Tanggal</label><input class="in" id="b_d" type="date" name="date" min="${ymd()}" value="${ymd(addDays(new Date(), 1))}" required></div><div class="field"><label class="lbl" for="b_t">Jam</label><select class="in" id="b_t" name="time">${slots.map((t) => `<option>${esc(t)}</option>`).join("")}</select></div></div>
    <details><summary class="small"><b>Data yang boleh dibuka layanan</b> <span class="muted">(${scopes.length - 1} jenis + identitas)</span></summary>
      ${FC.SCOPES.map(([k, l, sub, req]) => `<label class="row small" style="gap:8px;padding:6px 0;align-items:flex-start"><input type="checkbox" data-sc="${k}" ${scopes.includes(k) || req ? "checked" : ""} ${req ? "disabled" : ""} style="width:20px;height:20px"><span>${esc(l)}${sub ? `<br><span class="tiny muted">${esc(sub)}</span>` : ""}</span></label>`).join("")}</details>
    <div class="field"><label class="lbl" for="b_ph">Nomor HP untuk layanan (opsional)</label><input class="in" id="b_ph" type="tel" name="phone" value="${esc(ctx.profile.contactPhone || "")}"></div>
    <p class="tiny muted" style="margin:0">Petugas pendaftaran hanya melihat identitasmu. Tenaga kesehatan melihat data yang kamu centang saat kamu datang. Izin bisa dicabut kapan saja.</p>
    <div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button type="button" class="btn" data-val="go">Ambil antrean</button></div></form>`);
  const form = document.querySelector(".modal #bf"); let vals = {};
  const read = () => { vals = Object.fromEntries(new FormData(form)); scopes = ["identitas", ...[...form.querySelectorAll("[data-sc]:checked:not([disabled])")].map((i) => i.dataset.sc)]; };
  form.addEventListener("change", read); form.addEventListener("input", read); read();
  if ((await p) !== "go") return;
  if (scopes.includes("hiv") && !(await confirmHiv())) scopes = scopes.filter((k) => k !== "hiv");
  try {
    const o = await FC.bookFacility(ctx, { fac, service: s.id.startsWith("fac_") ? null : s, date: vals.date, time: vals.time, purpose: vals.purpose, scopes, phone: vals.phone, companionId: ctx.profile.companionId || null });
    const { qrSvg } = await import("./patient.js");
    await modal(`<div class="stack" style="align-items:center;text-align:center"><h2>Antrean dibuat</h2>${o.queueNo ? `<span class="small muted">Nomor antrean</span><b style="font-size:44px;color:var(--p-dark)">${o.queueNo}</b>` : ""}
      <span class="small">${esc(fmtDate(vals.date, true))} · ${esc(vals.time)}</span>${qrSvg(FC.qrText(o.code), Math.min(220, innerWidth - 100))}<b style="font-size:26px;letter-spacing:.12em">${esc(FC.fmtCode(o.code))}</b>
      <span class="small muted">Tunjukkan QR atau kode ini di loket. Status antrean ada di menu Kunjungan & antrean, dan kamu mendapat notifikasi saat dikonfirmasi.</span><a class="btn" href="#/kunjungan" data-val="ok">Lihat kunjungan</a></div>`);
  } catch (e) { toast("Antrean belum bisa dibuat: " + (e.code || e.message), 6000); }
}
const confirmHiv = () => modal(`<h2>Bagikan data HIV?</h2><p class="small muted">Status HIV, obat ARV/PrEP/PEP, viral load, dan CD4 akan terlihat oleh tenaga kesehatan di layanan ini. Kamu bisa mencabutnya kapan saja.</p><div class="grid2"><button class="btn gray" data-val="no">Jangan</button><button class="btn" data-val="yes">Ya, bagikan</button></div>`).then((v) => v === "yes");
