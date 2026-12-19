// Untuk pasien: Kartu Pasien (QR/kode kunjungan), izin akses layanan, catatan pemeriksaan (PHR), kunjungan & antrean,
// pengumuman, dan pengaturan notifikasi.
import { esc, nl2br, onAct, toast, modal, confirmBox, page, $, emptyState } from "../ui.js";
import { ymd, fmtDate, fmtShort, ago } from "../util.js";
import * as F from "../facility.js";
import qrcode from "../vendor/qrcode.min.js";
import { recordHtml } from "./facility.js";
import { syncReminders, pushSupported, pushOn, enablePush, disablePush, refreshPush } from "../reminders.js";
import { rateSheet } from "../rating.js";
import { db, doc, getDoc, getDocs, collection, query, where, limit, updateDoc, deleteDoc } from "../firebase.js";

/** QR sebagai SVG (tanpa gambar dari internet). */
export function qrSvg(text, px = 240) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), m = 2, size = n + m * 2; let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" role="img" aria-label="Kode QR" shape-rendering="crispEdges" style="background:#fff;border-radius:12px"><path d="${d}" fill="#1d1b1c"/></svg>`;
}
const scopeList = (sel) => F.SCOPES.map(([k, l, sub, req]) => `<label class="check-row" style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--line)">
  <input type="checkbox" name="sc" value="${k}" ${sel.includes(k) || req ? "checked" : ""} ${req ? "disabled" : ""} style="width:22px;height:22px;margin-top:2px">
  <span class="stack" style="gap:1px"><span style="font-weight:600;font-size:14px">${esc(l)}${k === "hiv" ? ' <span class="badge warn">khusus</span>' : ""}</span>${sub ? `<span class="tiny muted">${esc(sub)}</span>` : ""}</span></label>`).join("");
const readScopes = (root) => ["identitas", ...[...root.querySelectorAll('input[name="sc"]:checked:not([disabled])')].map((i) => i.value)];
const savedScopes = () => { try { return JSON.parse(localStorage.getItem("t_scopes") || "null") || F.DEFAULT_SCOPES; } catch { return F.DEFAULT_SCOPES; } };
async function confirmHiv(sc) {
  if (!sc.includes("hiv")) return true;
  return confirmBox("Bagikan data HIV?", "Status HIV, obat ARV/PrEP/PEP, viral load, dan CD4 akan terlihat oleh tenaga kesehatan di layanan yang menerima kodemu. Kamu bisa mencabutnya kapan saja di menu Izin akses layanan.", "Ya, bagikan", "Jangan");
}

// ---------- Kartu Pasien ----------
export async function kartu(ctx) {
  const pid = await F.ensurePatientId(ctx);
  let cur = null; try { cur = JSON.parse(localStorage.getItem("t_vcode") || "null"); } catch {}
  if (cur && (cur.exp < Date.now() + 10 * 60e3)) cur = null;
  const sel = savedScopes();
  return { html: page({ title: "Kartu Pasien", back: "#/beranda", sub: "Tunjukkan ke petugas pendaftaran layanan", body: `
    <section class="card" style="align-items:center;text-align:center;gap:6px"><span class="small muted">ID Temanii</span><b style="font-size:22px;letter-spacing:.06em">${esc(pid)}</b>
      <div id="qr" style="min-height:40px"></div><b id="code" style="font-size:30px;letter-spacing:.14em;color:var(--p-dark)"></b><span id="st" class="small muted"></span></section>
    <details class="card" ${cur ? "" : "open"} id="setup"><summary><b>Data yang boleh dibuka layanan</b></summary>
      <p class="small muted" style="margin:6px 0">Petugas pendaftaran hanya melihat identitas. Tenaga kesehatan melihat data yang kamu centang. Izin berlaku di layanan yang menerima kode ini sampai kamu mencabutnya.</p>
      <form id="sf">${scopeList(sel)}
        <div class="fld" style="margin-top:10px"><label class="small" for="k_name"><b>Nama lengkap untuk pendaftaran (opsional)</b></label><input class="in" id="k_name" name="realName" value="${esc(ctx.profile.realName || "")}" placeholder="Sesuai KTP/BPJS bila diperlukan layanan"></div>
        <div class="fld"><label class="small" for="k_phone"><b>Nomor HP untuk layanan (opsional)</b></label><input class="in" id="k_phone" name="phone" type="tel" value="${esc(ctx.profile.contactPhone || "")}"></div>
        <button class="btn big" style="margin-top:10px">${cur ? "Buat kode baru" : "Tampilkan QR"}</button></form></details>
    <section class="card soft small" style="gap:4px"><b>Cara pakai</b><span>1. Di loket, tunjukkan QR atau sebutkan kodenya. 2. Petugas menerimamu, lalu kamu mendapat notifikasi. 3. Hasil pemeriksaan & resep masuk ke <a href="#/rekam">Catatan pemeriksaan</a>.</span>
      <span class="tiny muted">Kode berlaku 24 jam. Setelah dipakai satu layanan, kode tidak bisa dibuka layanan lain. Atur atau cabut izin di <a href="#/akses-layanan">Izin akses layanan</a>.</span></section>` }),
    mount(r) {
      let un = null;
      const show = (c) => {
        $("#qr", r).innerHTML = qrSvg(F.qrText(c.code), Math.min(260, innerWidth - 80)); $("#code", r).textContent = F.fmtCode(c.code);
        $("#st", r).textContent = "Berlaku sampai " + new Date(c.exp).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) + (new Date(c.exp).toDateString() !== new Date().toDateString() ? " besok" : "");
        un?.(); un = F.watchVisitCode(c.code, (v) => { if (v?.usedFid) { $("#st", r).innerHTML = `<b style="color:var(--good-ink)">Diterima oleh layanan.</b> Data kesehatanmu dikirim sesuai izin.`; F.syncConsentSummaries(ctx.profile, true).catch(() => {}); } });
        ctx.cleanup.push(() => un?.());
      };
      if (cur) show(cur);
      $("#sf", r).onsubmit = async (e) => {
        e.preventDefault(); const sc = readScopes(r); if (!(await confirmHiv(sc))) return;
        const f = Object.fromEntries(new FormData(e.target)); const btn = e.target.querySelector("button"); btn.disabled = true;
        try {
          if ((f.realName || "") !== (ctx.profile.realName || "") || (f.phone || "") !== (ctx.profile.contactPhone || "")) { const { saveProfile } = await import("../store.js"); await saveProfile({ realName: f.realName.trim().slice(0, 80), contactPhone: f.phone.trim().slice(0, 24) }); Object.assign(ctx.profile, { realName: f.realName.trim(), contactPhone: f.phone.trim() }); }
          if (cur) F.deleteVisitCode(cur.code);
          const code = await F.createVisitCode(ctx, { scopes: sc, hours: 24 }); cur = { code, exp: Date.now() + 24 * 3600e3 };
          localStorage.setItem("t_vcode", JSON.stringify(cur)); localStorage.setItem("t_scopes", JSON.stringify(sc.filter((k) => k !== "hiv"))); show(cur); $("#setup", r).open = false; scrollTo({ top: 0, behavior: "smooth" });
        } catch (err) { toast("Kode belum bisa dibuat: " + (err.code || err.message), 6000); }
        btn.disabled = false;
      };
    } };
}

// ---------- izin akses layanan ----------
export async function akses(ctx) {
  const cs = await F.myConsents().catch(() => []);
  const card = (c) => `<section class="card" style="gap:6px"><div class="between"><b>${esc(c.facName || "Layanan")}</b>${c.active === false ? '<span class="badge gray">Dicabut</span>' : c.until && c.until < Date.now() ? '<span class="badge gray">Kedaluwarsa</span>' : '<span class="badge good">Aktif</span>'}</div>
    <span class="tiny muted">Sejak ${esc(fmtDate(ymd(new Date(c.at))))}${c.until ? " · sampai " + esc(fmtDate(ymd(new Date(c.until)))) : " · sampai dicabut"}</span>
    <div>${(c.scopes || []).map((k) => `<span class="badge ${k === "hiv" ? "warn" : ""}" style="margin:2px">${esc(F.SCOPE[k] || k)}</span>`).join("")}</div>
    <div class="row" style="gap:6px;flex-wrap:wrap">${c.active === false ? `<button class="btn sm gray" data-act="del" data-id="${esc(c.id)}">Hapus dari daftar</button>` : `<button class="btn sm" data-act="edit" data-id="${esc(c.id)}">Ubah izin</button><button class="btn sm gray" data-act="limit" data-id="${esc(c.id)}">Batas waktu</button><button class="btn sm gray" data-act="revoke" data-id="${esc(c.id)}">Cabut izin</button>`}</div></section>`;
  return { html: page({ title: "Izin akses layanan", back: "#/privasi", body: `
    <p class="small muted">Layanan kesehatan yang pernah menerima Kartu Pasien-mu. Mereka hanya membuka data yang kamu izinkan. Catatan yang sudah ditulis layanan tetap tersimpan di akunmu.</p>
    ${cs.map(card).join("") || emptyState("Belum ada layanan. Tunjukkan Kartu Pasien di loket layanan untuk memberi izin.")}
    <a class="btn gray" href="#/kartu">Buka Kartu Pasien</a>` }),
    mount(r) {
      const get = (id) => cs.find((c) => c.id === id);
      onAct(r, {
        edit: async (el) => { const c = get(el.dataset.id); let sel = [...(c.scopes || [])];
          const p = modal(`<form class="stack" id="ef"><h2>Izin untuk ${esc(c.facName)}</h2>${scopeList(sel)}<div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button type="button" class="btn" data-val="ok">Simpan</button></div></form>`);
          document.querySelector(".modal #ef")?.addEventListener("change", (e) => { sel = readScopes(e.currentTarget); });
          if ((await p) !== "ok") return; if (!(await confirmHiv(sel))) return;
          await F.updateConsent(c.id, { scopes: sel }); await F.syncConsentSummaries(ctx.profile, true).catch(() => {}); toast("Izin diperbarui."); ctx.go(location.hash);
        },
        limit: async (el) => { const v = await modal(`<form class="stack"><h2>Batas waktu izin</h2><p class="small muted">Setelah tanggal ini layanan tidak bisa membuka datamu lagi.</p><input class="in" type="date" name="d" min="${ymd()}" required><div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button class="btn">Simpan</button></div></form>`);
          if (!v?.d) return; await F.updateConsent(el.dataset.id, { until: new Date(v.d + "T23:59:59").getTime() }); toast("Batas waktu disimpan."); ctx.go(location.hash); },
        revoke: async (el) => { if (!(await confirmBox("Cabut izin?", "Layanan ini tidak bisa lagi membuka identitas dan data kesehatanmu. Catatan yang sudah ada tetap tersimpan di akunmu.", "Cabut izin"))) return; await F.revokeConsent(el.dataset.id); toast("Izin dicabut."); ctx.go(location.hash); },
        del: async (el) => { await deleteDoc(doc(db, "consents", el.dataset.id)).catch(() => {}); ctx.go(location.hash); }
      });
    } };
}

// ---------- catatan pemeriksaan (PHR) ----------
export async function rekam(ctx, [id]) {
  if (id) return rekamDetail(ctx, id);
  const recs = (await F.myRecords()).filter((x) => !x.hidden);
  return { html: page({ title: "Catatan pemeriksaan", back: "#/kesehatanku", sub: "Dari layanan kesehatan yang kamu kunjungi", body: `
    ${recs.map((x) => `<a class="card" href="#/rekam/${esc(x.id)}" style="gap:4px;text-decoration:none;color:inherit"><div class="between"><b>${esc(x.facName || "Layanan")}</b>${x.accepted ? '<span class="badge good">Disetujui</span>' : '<span class="badge warn">Baru</span>'}</div>
      <span class="small">${esc(fmtDate(x.date || ymd(new Date(x.at))))} · ${esc(x.byName || "")}</span><span class="small muted">${esc([x.complaint, (x.dx || []).map((d) => d.text).join(", ")].filter(Boolean).join(" · ").slice(0, 120))}</span>
      ${x.rx?.length ? `<span class="tiny muted">${x.rx.length} obat diresepkan</span>` : ""}${x.control?.date ? `<span class="tiny muted">Kontrol ${esc(fmtShort(x.control.date))}</span>` : ""}</a>`).join("") || emptyState("Belum ada catatan. Setelah diperiksa di layanan yang memakai Temanii, hasilnya muncul di sini.")}
    <a class="btn gray" href="#/kartu">Kartu Pasien</a>
    <p class="tiny muted">Ini catatan kesehatan pribadimu (PHR), bukan rekam medis resmi layanan. Kamu bisa mengunduh semuanya di Privasi → Unduh data saya.</p>` }) };
}
async function rekamDetail(ctx, id) {
  const x = await F.getMyRecord(id); if (!x) { toast("Catatan tidak ditemukan."); ctx.go("#/rekam"); return null; }
  return { html: page({ title: esc(x.facName || "Catatan pemeriksaan"), back: "#/rekam", sub: `${esc(fmtDate(x.date || ymd(new Date(x.at))))} · ${esc(x.byName || "")}`, body: `
    <section class="card">${recordHtml(x)}</section>
    ${x.accepted ? `<section class="card soft small"><span>Disetujui ${ago(x.accepted.at)}. ${x.accepted.meds?.length ? `${x.accepted.meds.length} obat masuk ke <a href="#/obatku">Obatku</a> sebagai pengingat. ` : ""}${x.accepted.labs ? `${x.accepted.labs} hasil lab masuk ke catatan lab. ` : ""}${x.accepted.control ? "Jadwal kontrol masuk ke pengingat." : ""}</span></section>`
      : (x.rx?.length || x.labs?.length || x.control?.date) ? `<section class="card" style="gap:8px"><b>Masukkan ke catatanku</b><span class="small muted">Pilih yang ingin dijadikan pengingat dan catatan. Kamu bisa mengubah jam minum obat setelahnya.</span>
        ${x.rx?.length ? `<label class="row small" style="gap:8px"><input type="checkbox" id="a_meds" checked style="width:20px;height:20px"> Jadikan resep sebagai pengingat minum obat (${x.rx.length})</label>` : ""}
        ${x.labs?.length ? `<label class="row small" style="gap:8px"><input type="checkbox" id="a_labs" checked style="width:20px;height:20px"> Simpan hasil lab (${x.labs.length})</label>` : ""}
        ${x.control?.date ? `<label class="row small" style="gap:8px"><input type="checkbox" id="a_ctl" checked style="width:20px;height:20px"> Ingatkan jadwal kontrol ${esc(fmtShort(x.control.date))}</label>` : ""}
        <button class="btn" data-act="accept">Setujui & simpan</button></section>` : `<button class="btn" data-act="accept">Tandai sudah dibaca</button>`}
    <button class="btn ghost" data-act="hide">Sembunyikan catatan ini</button>` }),
    mount(r) { onAct(r, {
      accept: async (el) => { el.disabled = true; try { const d = await F.acceptRecord(x, { meds: !!$("#a_meds", r)?.checked, labs: !!$("#a_labs", r)?.checked, control: !!$("#a_ctl", r)?.checked }); syncReminders(); toast(d.meds.length ? "Pengingat obat dibuat. Atur jamnya di Obatku bila perlu." : "Tersimpan."); ctx.go(location.hash); } catch (e) { el.disabled = false; toast("Gagal menyimpan: " + (e.code || e.message)); } },
      hide: async () => { if (!(await confirmBox("Sembunyikan catatan?", "Catatan tidak tampil di daftar, tetapi tetap ada di data unduhanmu.", "Sembunyikan"))) return; await updateDoc(doc(db, "users", ctx.user.uid, "records", id), { hidden: true }); ctx.go("#/rekam"); } }); } };
}

// ---------- kunjungan & antrean ----------
export async function kunjungan(ctx) {
  return { html: page({ title: "Kunjungan & antrean", back: "#/layanan", body: `<div id="kl"><p class="small muted">Memuat…</p></div><a class="btn gray" href="#/layanan">Cari layanan & buat janji</a>` }),
    mount(r) {
      let rows = [];
      const draw = () => { const fac = rows.filter((x) => x.facilityId);
        $("#kl", r).innerHTML = fac.map((x) => `<section class="card" style="gap:6px"><div class="between"><b>${esc(x.serviceName || "Layanan")}</b><span class="badge ${{ selesai: "good", batal: "gray", tidak_hadir: "gray", baru: "warn" }[x.status] ?? ""}">${esc(F.BOOK_STATUS[x.status] || x.status)}</span></div>
          <span class="small">${esc(fmtDate(x.date))} · ${esc(x.slotLabel || "")}${x.queueNo ? ` · <b>No. antrean ${x.queueNo}</b>` : ""}</span>${x.code ? `<span class="small">Kode: <b style="letter-spacing:.08em">${esc(F.fmtCode(x.code))}</b></span>` : ""}
          <div class="row" style="gap:6px;flex-wrap:wrap">${["baru", "dikonfirmasi"].includes(x.status) && x.code ? `<button class="btn sm" data-act="qr" data-c="${esc(x.code)}">Tunjukkan QR</button><button class="btn sm gray" data-act="cancel" data-id="${esc(x.id)}">Batalkan</button>` : ""}
          ${x.status === "selesai" && !x.rated ? `<button class="btn sm" data-act="rate" data-id="${esc(x.id)}">Beri penilaian</button>` : ""}${x.status === "selesai" ? `<a class="btn sm gray" href="#/rekam">Lihat hasil</a>` : ""}</div></section>`).join("") || emptyState("Belum ada janji di layanan yang memakai Temanii.");
      };
      ctx.cleanup.push(F.watchMyBookings((l) => { rows = l; draw(); }));
      onAct(r, {
        qr: (el) => modal(`<div class="stack" style="align-items:center;text-align:center"><h2>Tunjukkan ke petugas</h2>${qrSvg(F.qrText(el.dataset.c), Math.min(260, innerWidth - 80))}<b style="font-size:28px;letter-spacing:.14em">${esc(F.fmtCode(el.dataset.c))}</b><button class="btn" data-val="ok">Tutup</button></div>`),
        cancel: async (el) => { if (await confirmBox("Batalkan janji?", "Layanan akan diberi tahu.", "Batalkan janji")) { await F.cancelMyBooking(el.dataset.id); const { notifyPeer } = await import("../reminders.js"); notifyPeer("booking", el.dataset.id); toast("Janji dibatalkan."); } },
        rate: async (el) => { const x = rows.find((b) => b.id === el.dataset.id); await rateSheet({ id: "b_" + x.id, targetType: "fac", targetId: x.facilityId, targetName: x.serviceName, staffUid: x.staffUid || null, staffName: x.staffName || "", alias: ctx.profile.alias || "Pengguna", after: () => updateDoc(doc(db, "bookings", x.id), { rated: true }) }); }
      });
    } };
}

// ---------- pengumuman ----------
const annFor = (a, p, roles) => {
  const t = a.target || {}, city = String(p?.city || "").trim().toLowerCase();
  if (t.roles?.length && !t.roles.some((x) => roles.includes(x))) return false;
  if (t.cities?.length && !t.cities.map((c) => String(c).toLowerCase()).includes(city)) return false;
  if (t.topics?.length && !t.topics.some((x) => (p?.topics || []).includes(x))) return false;
  return true;
};
export async function listAnnouncements(ctx) {
  const roles = [ctx.profile?.role || "user", ...(ctx.partner?.status === "approved" ? ["mitra"] : []), ...(ctx.fac ? ["layanan"] : [])];
  const all = (await getDocs(query(collection(db, "announcements"), where("active", "==", true), limit(60))).catch(() => ({ docs: [] }))).docs.map((d) => ({ id: d.id, ...d.data() }));
  return all.filter((a) => (a.sendAt || 0) <= Date.now() && (!a.until || a.until > Date.now()) && annFor(a, ctx.profile, roles)).sort((a, b) => (b.sendAt || b.at) - (a.sendAt || a.at));
}
export async function pengumuman(ctx, [id]) {
  const back = ctx.fac ? "#/fasyankes" : ctx.isStaff ? "#/staf" : ctx.partner && !ctx.profile?.birthDate ? "#/mitra" : "#/beranda";
  if (id) {
    const s = await getDoc(doc(db, "announcements", id)).catch(() => null); const a = s?.exists() ? s.data() : null;
    if (!a || a.active === false) return { html: page({ title: "Pengumuman", back: "#/pengumuman", body: emptyState("Pengumuman ini sudah tidak tersedia.") }) };
    localStorage.setItem("t_ann_seen", String(Math.max(Number(localStorage.getItem("t_ann_seen") || 0), a.sendAt || a.at || 0)));
    return { html: page({ title: "Pengumuman", back: "#/pengumuman", body: `<article class="card" style="gap:8px"><span class="tiny muted">${esc(fmtDate(ymd(new Date(a.sendAt || a.at)), true))}</span><h2 style="margin:0">${esc(a.title)}</h2><div class="small" style="line-height:1.6">${nl2br(a.body)}</div>
      ${a.url ? `<a class="btn" href="${esc(/^#\//.test(a.url) || /^https:\/\//.test(a.url) ? a.url : "#/beranda")}" ${/^https:/.test(a.url) ? 'target="_blank" rel="noopener"' : ""}>${esc(a.cta || "Buka")}</a>` : ""}</article>` }) };
  }
  const list = await listAnnouncements(ctx), seen = Number(localStorage.getItem("t_ann_seen") || 0);
  return { html: page({ title: "Pengumuman", back, body: `${list.map((a) => `<a class="card" href="#/pengumuman/${esc(a.id)}" style="gap:4px;text-decoration:none;color:inherit"><div class="between"><b>${esc(a.title)}</b>${(a.sendAt || a.at) > seen ? '<span class="badge">Baru</span>' : ""}</div><span class="small muted">${esc(String(a.body || "").slice(0, 120))}${String(a.body || "").length > 120 ? "…" : ""}</span><span class="tiny muted">${ago(a.sendAt || a.at)}</span></a>`).join("") || emptyState("Belum ada pengumuman.")}
    <a class="btn ghost" href="#/notifikasi">Pengaturan notifikasi</a>` }) };
}

// ---------- pengaturan notifikasi ----------
const KINDS = [["chat", "Pesan chat masuk"], ["ann", "Pengumuman dari Temanii"], ["booking", "Antrean & janji layanan"], ["record", "Hasil pemeriksaan baru"], ["order", "Pesanan konsultasi"], ["creq", "Permintaan pendampingan"]];
export async function notifikasi(ctx) {
  const mute = JSON.parse(localStorage.getItem("t_mute") || "[]");
  return { html: page({ title: "Notifikasi", back: ctx.fac ? "#/fasyankes" : "#/privasi", body: `
    <section class="card" style="gap:8px"><b>Notifikasi saat aplikasi tertutup</b>
      ${!pushSupported() ? `<p class="small">Peramban ini belum mendukung notifikasi saat aplikasi tertutup. Di iPhone/iPad, pasang Temanii ke Layar Utama (Bagikan → Tambahkan ke Layar Utama), lalu buka dari ikonnya.</p>`
        : pushOn() ? `<p class="small">Aktif di perangkat ini.</p><button class="btn gray" data-act="off">Matikan di perangkat ini</button>` : `<p class="small">Belum aktif di perangkat ini.</p><button class="btn" data-act="on">Aktifkan notifikasi</button>`}
      <span class="tiny muted">Isi notifikasi selalu netral (contoh: "Ada catatan baru"), tanpa nama, isi pesan, atau kata HIV. Isi aslinya hanya terlihat setelah aplikasi dibuka dan PIN dimasukkan.</span></section>
    <section class="card" style="gap:4px"><b>Jenis notifikasi</b>${KINDS.map(([k, l]) => `<label class="between small" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${l}</span><input type="checkbox" data-kind="${k}" ${mute.includes(k) ? "" : "checked"} style="width:22px;height:22px"></label>`).join("")}
      <span class="tiny muted">Pengingat minum obat dan jadwal diatur di <a href="#/pengingat">Pengingat & alarm</a>.</span></section>` }),
    mount(r) {
      r.addEventListener("change", async (e) => { const c = e.target.closest("[data-kind]"); if (!c) return; const m = [...r.querySelectorAll("[data-kind]")].filter((x) => !x.checked).map((x) => x.dataset.kind); localStorage.setItem("t_mute", JSON.stringify(m)); await refreshPush().catch(() => {}); toast("Tersimpan."); });
      onAct(r, { on: async () => { try { await enablePush(); toast("Notifikasi aktif."); ctx.go(location.hash); } catch (e) { toast(e.message, 6000); } }, off: async () => { await disablePush(); toast("Notifikasi dimatikan di perangkat ini."); ctx.go(location.hash); } });
    } };
}
