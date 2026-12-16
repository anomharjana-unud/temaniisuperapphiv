// Mitra Temanii: pendaftaran (praktik mandiri / institusi) dan dasbor mitra (online, pesanan, layanan, profil, keuangan).
import { toTop } from "../viewport.js";
import { auth } from "../firebase.js";
import { page, esc, onAct, toast, modal, confirmBox, icon, ico } from "../ui.js";
import { db, doc, setDoc, deleteDoc, updateDoc, addDoc, collection, onSnapshot } from "../store.js";
import { imgTag, hydrateImages, uploadPublicImage } from "../media.js";
import { beep, notifyNeutral } from "../chatmeta.js";
import * as P from "../premium.js";

const me = () => auth.currentUser?.uid;
const BANKS = ["BCA", "BRI", "BNI", "Mandiri", "BSI", "CIMB Niaga", "Permata", "Danamon", "BTN", "Bank Jago", "SeaBank", "BPD", "Lainnya"];
const MED = ["dokter", "dokter_sp", "dokter_gigi", "perawat", "bidan", "apoteker", "gizi", "fisioterapis"];
const FASKES = ["klinik_pratama", "klinik_utama", "rs", "puskesmas", "lab", "apotek"];

// Field: [key, label, type, required(bool|fn), hint]
const F_PRAKTIK = (k) => [
  ["name", "Nama lengkap sesuai KTP, dengan gelar", "text", true],
  ["nik", "NIK (16 angka)", "nik", true],
  ["birth", "Tanggal lahir", "date", true], ["sex", "Jenis kelamin", "select:Perempuan|Laki-laki", true],
  ["phone", "Nomor HP/WhatsApp aktif", "tel", true], ["email", "Email", "email", true],
  ...(k === "dokter_sp" ? [["spec", "Spesialisasi (contoh: Sp.PD-KPTI)", "text", true]] : []),
  ...(k === "konselor" ? [["cert", "Nomor sertifikat pelatihan konseling", "text", true], ["certBy", "Lembaga penerbit sertifikat", "text", true]]
    : [["strNo", "Nomor STR", "text", true, "Surat Tanda Registrasi dari Konsil/KKI"], ["strExp", "Masa berlaku STR (kosongkan bila seumur hidup)", "date", false],
      ["sipNo", k === "psikolog" ? "Nomor SIPP (Surat Izin Praktik Psikolog)" : k === "apoteker" ? "Nomor SIPA" : "Nomor SIP (Surat Izin Praktik)", "text", true],
      ["sipExp", "SIP berlaku sampai", "date", true], ["sipPlace", "Tempat praktik sesuai SIP", "text", true]]),
  ["orgNo", k === "psikolog" ? "Nomor anggota HIMPSI" : "Organisasi profesi & nomor anggota (IDI/PDGI/PPNI/IBI/IAI/PERSAGI, dst.)", "text", k !== "konselor"],
  ["edu", "Pendidikan terakhir & tahun lulus", "text", true], ["years", "Lama pengalaman praktik (tahun)", "number", true],
  ["address", "Alamat praktik", "area", true], ["city", "Kota/kabupaten", "text", true], ["province", "Provinsi", "text", true],
  ["npwp", "NPWP (opsional)", "text", false]
];
const F_INST = (k) => [
  ["orgName", "Nama lembaga", "text", true],
  ["legalForm", "Bentuk badan", "select:PT|CV|Yayasan|Perkumpulan|Koperasi|Instansi pemerintah|Komunitas tanpa badan hukum", true],
  ["nib", "NIB (Nomor Induk Berusaha, 13 angka)", "nib", !["puskesmas", "komunitas"].includes(k), "Dari OSS (oss.go.id). Kosongkan bila instansi pemerintah/komunitas tanpa badan hukum."],
  ...(FASKES.includes(k) ? [["izinNo", "Nomor izin operasional / izin fasyankes", "text", true], ["izinExp", "Izin berlaku sampai", "date", true], ["faskesCode", "Kode faskes Kemenkes/BPJS (opsional)", "text", false]] : []),
  ...(["lsm", "komunitas"].includes(k) ? [["akta", "Nomor akta pendirian & SK Kemenkumham (bila ada)", "text", k === "lsm"]] : []),
  ["npwp", "NPWP badan", "text", !["puskesmas", "komunitas"].includes(k)],
  ["phone", "Telepon lembaga", "tel", true], ["email", "Email lembaga", "email", true], ["website", "Situs web / media sosial (opsional)", "text", false],
  ["address", "Alamat lengkap", "area", true], ["city", "Kota/kabupaten", "text", true], ["province", "Provinsi", "text", true],
  ["pjName", "Nama penanggung jawab", "text", true], ["pjRole", "Jabatan penanggung jawab", "text", true], ["pjNik", "NIK penanggung jawab (16 angka)", "nik", true], ["pjPhone", "HP penanggung jawab", "tel", true],
  ["staff", "Tenaga kesehatan yang melayani (satu per baris: nama, profesi, nomor STR/SIP)", "area", FASKES.includes(k)]
];
const DOCS = (t, k) => t === "praktik"
  ? [["ktp", "Foto KTP", true], ...(k === "konselor" ? [["cert", "Sertifikat pelatihan konseling", true]] : [["str", "STR", true], ["sip", k === "psikolog" ? "SIPP" : k === "apoteker" ? "SIPA" : "SIP", true]]), ["ijazah", "Ijazah terakhir", false], ["selfie", "Foto diri memegang KTP", true]]
  : [["nib", "NIB / dokumen OSS", !["puskesmas", "komunitas"].includes(k)], ...(FASKES.includes(k) ? [["izin", "Izin operasional / izin fasyankes", true]] : []), ["npwp", "NPWP badan", !["puskesmas", "komunitas"].includes(k)],
    ...(["lsm", "komunitas"].includes(k) ? [["akta", "Akta pendirian / SK Kemenkumham", k === "lsm"]] : []), ["ktp_pj", "KTP penanggung jawab", true]];
const fieldsOf = (pt) => (pt.type === "institusi" ? F_INST(pt.kind) : F_PRAKTIK(pt.kind));
const nameOf = (pt) => (pt.type === "institusi" ? pt.legal?.orgName : pt.identity?.name) || "Mitra";

function input([k, label, type, req, hint], v = "") {
  const r = req ? "required" : ""; const id = "f_" + k;
  const lab = `<label class="small" for="${id}"><b>${esc(label)}</b>${req ? ` <span aria-hidden="true" style="color:var(--danger)">*</span>` : ""}</label>`;
  const h = hint ? `<span class="tiny muted">${esc(hint)}</span>` : "";
  if (type === "area") return `<div class="fld">${lab}<textarea class="in" id="${id}" name="${k}" rows="3" ${r}>${esc(v)}</textarea>${h}</div>`;
  if (type.startsWith("select:")) return `<div class="fld">${lab}<select class="in" id="${id}" name="${k}" ${r}><option value="">Pilih…</option>${type.slice(7).split("|").map((o) => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("")}</select>${h}</div>`;
  const attrs = type === "nik" ? `inputmode="numeric" pattern="\\d{16}" maxlength="16" title="16 angka"` : type === "nib" ? `inputmode="numeric" pattern="\\d{13}" maxlength="13" title="13 angka"` : type === "number" ? `type="number" min="0" max="70" inputmode="numeric"` : type === "date" ? `type="date"` : type === "tel" ? `type="tel" inputmode="tel" autocomplete="tel"` : type === "email" ? `type="email" autocomplete="email"` : "";
  return `<div class="fld">${lab}<input class="in" id="${id}" name="${k}" value="${esc(v)}" ${attrs} ${r}>${h}</div>`;
}
const formVals = (form) => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, String(v).trim()]));

// ================= Pendaftaran =================
export async function mitraDaftar(ctx, [step]) {
  if (!ctx.user) {
    return { html: page({ title: "Daftar sebagai mitra", back: "#/sambutan", body: `
      <section class="card hero" style="gap:8px"><span class="label">MITRA TEMANII</span><span class="big" style="font-size:20px">Layani pasien HIV & IMS dengan aman dan bermartabat</span>
        <span class="note">Untuk dokter, dokter gigi, psikolog, perawat, bidan, apoteker, ahli gizi, konselor, klinik, rumah sakit, laboratorium, komunitas, LSM, dan yayasan.</span></section>
      <section class="card" style="gap:8px"><b>Yang perlu disiapkan</b><ul class="small" style="margin:0;padding-left:20px;line-height:1.6">
        <li><b>Praktik mandiri:</b> KTP, STR, SIP/SIPP/SIPA yang masih berlaku, foto diri memegang KTP</li><li><b>Institusi:</b> NIB, izin operasional/fasyankes, NPWP badan, akta (LSM/yayasan), KTP penanggung jawab</li>
        <li>Rekening bank untuk pencairan</li><li>Daftar layanan dan usulan tarif</li></ul></section>
      <section class="card soft small" style="gap:4px"><b>Bagi hasil</b><span>Temanii memotong 5% dari tarif yang disetujui admin. Saldo bisa dicairkan minimal Rp100.000; biaya transfer ditanggung mitra.</span></section>
      <a class="btn big" href="#/daftar" data-act="intent">Buat akun mitra</a><a class="btn ghost" href="#/masuk" data-act="intent">Saya sudah punya akun Temanii</a>` }),
      mount(r) { onAct(r, { intent: (el) => { try { localStorage.setItem("t_intent", "mitra"); } catch {} ctx.go(el.getAttribute("href")); } }); } };
  }
  let pt = (await P.getPartner()) || { type: "", kind: "", status: "draft", identity: {}, legal: {}, docs: {}, bank: {}, proposals: [] };
  if (pt.status === "approved") { ctx.go("#/mitra"); return null; }
  if (pt.status === "review" && step !== "edit") return { html: page({ title: "Pendaftaran terkirim", back: "#/mitra", body: `<div class="card soft">Pendaftaranmu sedang ditinjau admin. Kami beri tahu di dasbor mitra.</div><a class="btn" href="#/mitra">Buka dasbor mitra</a>` }) };
  const catalog = await P.listCatalog();
  const STEPS = ["Jenis", "Data", "Dokumen", "Layanan", "Rekening", "Kirim"];
  let s = Math.max(0, Math.min(5, Number(localStorage.getItem("t_mstep") || 0)));
  if (!pt.type) s = 0;
  const save = async (patch) => {
    pt = { ...pt, ...patch, status: patch.status || (pt.status === "rejected" ? "draft" : pt.status || "draft") };
    pt.createdAt = pt.createdAt || Date.now();
    await P.savePartner({ ...patch, type: pt.type, kind: pt.kind, status: pt.status, createdAt: pt.createdAt });
    ctx.partner = { ...pt }; // router: akun mitra tidak wajib profil pasien
  };
  const go = (n) => { s = n; try { localStorage.setItem("t_mstep", n); } catch {} };
  const body = () => {
    const head = `<ol class="wz" aria-label="Langkah pendaftaran">${STEPS.map((l, i) => `<li class="${i < s ? "done" : i === s ? "now" : ""}" ${i === s ? 'aria-current="step"' : ""}><span>${i + 1}</span><small>${l}</small></li>`).join("")}</ol>
      ${pt.status === "rejected" && pt.note ? `<div class="card warn small"><b>Catatan admin:</b> ${esc(pt.note)}</div>` : ""}`;
    if (s === 0) return head + `<form class="stack" data-f="0"><fieldset class="stack" style="border:0;padding:0;margin:0"><legend><b>Daftar sebagai</b></legend>
      ${[["praktik", "Praktik mandiri", "Dokter, psikolog, perawat, bidan, apoteker, ahli gizi, konselor"], ["institusi", "Institusi", "Klinik, RS, puskesmas, lab, apotek, komunitas, LSM, yayasan"]].map(([v, l, d]) => `<label class="opt-card"><input type="radio" name="type" value="${v}" ${pt.type === v ? "checked" : ""} required><span><b>${l}</b><br><span class="small muted">${d}</span></span></label>`).join("")}</fieldset>
      <div class="fld"><label class="small" for="f_kind"><b>Profesi / jenis lembaga</b></label><select class="in" id="f_kind" name="kind" required><option value="">Pilih…</option>
        <optgroup label="Praktik mandiri">${P.PRAKTIK.map(([v, l]) => `<option value="${v}" ${pt.kind === v ? "selected" : ""}>${l}</option>`).join("")}</optgroup>
        <optgroup label="Institusi">${P.INSTITUSI.map(([v, l]) => `<option value="${v}" ${pt.kind === v ? "selected" : ""}>${l}</option>`).join("")}</optgroup></select></div>
      <button class="btn">Lanjut</button></form>`;
    if (s === 1) { const data = pt.type === "institusi" ? pt.legal || {} : pt.identity || {};
      return head + `<form class="stack" data-f="1"><p class="small muted" style="margin:0">Isi sesuai dokumen resmi. Data ini hanya dilihat admin untuk verifikasi.</p>${fieldsOf(pt).map((f) => input(f, data[f[0]] || "")).join("")}
        <div class="grid2"><button type="button" class="btn gray" data-act="back">Kembali</button><button class="btn">Simpan & lanjut</button></div></form>`; }
    if (s === 2) return head + `<div class="stack"><p class="small muted" style="margin:0">Foto dokumen dengan jelas (seluruh sisi terlihat). Foto dikompres lalu <b>dienkripsi</b>; hanya kamu dan admin yang bisa membukanya.</p>
      ${DOCS(pt.type, pt.kind).map(([k, l, req]) => { const d = pt.docs?.[k]; return `<div class="card doc-row" style="flex-direction:row;align-items:center;gap:12px;padding:12px"><span class="doc-ic ${d ? "ok" : ""}" aria-hidden="true">${d ? "✓" : ico("doc")}</span>
        <span class="flex1" style="min-width:0"><b class="small">${esc(l)}${req ? ` <span style="color:var(--danger)">*</span>` : ""}</b><br><span class="tiny muted">${d ? `${esc(d.name)} · ${Math.round(d.size / 1024)} KB` : "Belum diunggah"}</span></span>
        <label class="btn sm ${d ? "gray" : ""}" style="cursor:pointer">${d ? "Ganti" : "Unggah"}<input type="file" accept="image/*,application/pdf" hidden data-doc="${k}"></label></div>`; }).join("")}
      <div class="grid2"><button class="btn gray" data-act="back">Kembali</button><button class="btn" data-act="docsnext">Lanjut</button></div></div>`;
    if (s === 3) { const props = pt.proposals || []; const avail = catalog.filter((c) => !c.kinds?.length || c.kinds.includes(pt.kind));
      return head + `<div class="stack"><p class="small muted" style="margin:0">Pilih layanan yang kamu sediakan dan usulkan tarifnya. Admin akan meninjau dan menetapkan tarif akhir sesuai standar.</p>
        ${props.map((x, i) => `<section class="card" style="gap:6px"><div class="between" style="gap:10px;align-items:flex-start"><b>${esc(x.name)}</b><button class="btn sm gray" data-act="rmprop" data-i="${i}">Hapus</button></div>
          <span class="small">${P.MODE[x.mode]} · ${x.duration} menit · usulan <b>${P.rp(x.proposedPrice)}</b> <span class="muted">(standar ${P.rp(x.stdPrice)})</span></span>${x.desc ? `<span class="small muted">${esc(x.desc)}</span>` : ""}</section>`).join("") || `<div class="card soft small">Belum ada layanan dipilih.</div>`}
        <button class="btn gray" data-act="addprop" ${avail.length ? "" : "disabled"}>+ Tambah layanan</button>
        <div class="grid2"><button class="btn gray" data-act="back">Kembali</button><button class="btn" data-act="propnext" ${props.length ? "" : "disabled"}>Lanjut</button></div></div>`; }
    if (s === 4) { const b = pt.bank || {}; const owner = nameOf(pt);
      return head + `<form class="stack" data-f="4"><p class="small muted" style="margin:0">Rekening untuk pencairan saldo. Nama pemilik harus sama dengan ${pt.type === "institusi" ? "nama lembaga" : "nama di KTP"}.</p>
        ${input(["bank", "Bank", "select:" + BANKS.join("|"), true], b.bank || "")}${input(["number", "Nomor rekening", "text", true], b.number || "")}${input(["holder", "Nama pemilik rekening", "text", true], b.holder || owner)}
        <div class="grid2"><button type="button" class="btn gray" data-act="back">Kembali</button><button class="btn">Simpan & lanjut</button></div></form>`; }
    const missing = checkMissing(pt);
    return head + `<form class="stack" data-f="5"><section class="card" style="gap:6px"><b>Ringkasan</b><span class="small">${esc(P.KIND[pt.kind] || "")} · ${esc(nameOf(pt))}</span>
        <span class="small">${Object.keys(pt.docs || {}).length} dokumen · ${(pt.proposals || []).length} layanan · rekening ${esc(pt.bank?.bank || "-")}</span></section>
      ${missing.length ? `<div class="card warn small"><b>Masih kurang:</b><ul style="margin:4px 0 0;padding-left:18px">${missing.map((m) => `<li>${esc(m)}</li>`).join("")}</ul></div>` : ""}
      ${[["a1", "Data dan dokumen yang saya kirim benar dan masih berlaku."], ["a2", "Saya menjaga kerahasiaan pasien dan mematuhi kode etik profesi serta ketentuan telemedisin yang berlaku."],
        ["a3", "Saya setuju potongan 5% dari tarif yang disetujui, penarikan minimal Rp100.000, dan biaya transfer ditanggung mitra."], ["a4", "Saya akan merespons pesanan saat berstatus online; pesanan yang tidak direspons dialihkan ke mitra lain."]]
        .map(([k, l]) => `<label class="check"><input type="checkbox" name="${k}" required> <span class="small">${l}</span></label>`).join("")}
      <div class="grid2"><button type="button" class="btn gray" data-act="back">Kembali</button><button class="btn" ${missing.length ? "disabled" : ""}>Kirim untuk diverifikasi</button></div></form>`;
  };
  const render = () => page({ title: pt.status === "rejected" ? "Perbaiki pendaftaran mitra" : "Pendaftaran mitra", sub: `Langkah ${s + 1} dari 6: ${STEPS[s]}`, back: "#/mitra", body: body() });
  return { html: render(), mount(r) {
    const re = () => { r.innerHTML = render(); toTop(); };
    r.addEventListener("submit", async (e) => {
      e.preventDefault(); const f = e.target; const v = formVals(f); const n = +f.dataset.f;
      try {
        if (n === 0) { const inst = P.INSTITUSI.some(([k]) => k === v.kind); if ((v.type === "institusi") !== inst) return toast(v.type === "institusi" ? "Pilih jenis lembaga dari bagian Institusi." : "Pilih profesi dari bagian Praktik mandiri.");
          pt.type = v.type; pt.kind = v.kind; await save({ type: v.type, kind: v.kind, agree: null }); go(1); }
        if (n === 1) { await save(pt.type === "institusi" ? { legal: v } : { identity: v }); go(2); }
        if (n === 4) { if (!/^\d{6,20}$/.test(v.number.replace(/[\s-]/g, ""))) return toast("Nomor rekening hanya angka."); await save({ bank: { ...v, number: v.number.replace(/[\s-]/g, "") } }); go(5); }
        if (n === 5) { if (checkMissing(pt).length) return; await save({ status: "review", submittedAt: Date.now(), agree: { all: true, at: Date.now() } }); try { localStorage.removeItem("t_mstep"); localStorage.removeItem("t_intent"); } catch {}
          toast("Pendaftaran terkirim. Admin akan meninjau dalam 1–3 hari kerja."); ctx.go("#/mitra"); return; }
        re();
      } catch (err) { console.warn(err); toast(saveError(err), 6000); }
    });
    r.addEventListener("change", async (e) => {
      const inp = e.target.closest("[data-doc]"); if (!inp?.files?.[0]) return;
      const k = inp.dataset.doc; toast("Mengenkripsi & mengunggah…", 6000);
      try { const d = await P.uploadPartnerDoc(inp.files[0], k); const old = pt.docs?.[k]; await save({ docs: { ...(pt.docs || {}), [k]: d } }); if (old?.id) P.deletePartnerDoc(old.id); toast("Dokumen tersimpan."); re(); }
      catch (err) { toast(err.message || "Gagal mengunggah."); }
    });
    onAct(r, {
      back: () => { go(Math.max(0, s - 1)); re(); },
      docsnext: () => { const miss = DOCS(pt.type, pt.kind).filter(([k, , req]) => req && !pt.docs?.[k]); if (miss.length) return toast("Unggah dulu: " + miss.map((m) => m[1]).join(", ")); go(3); re(); },
      propnext: () => { go(4); re(); },
      rmprop: async (el) => { const p = [...(pt.proposals || [])]; p.splice(+el.dataset.i, 1); await save({ proposals: p }); re(); },
      addprop: async () => {
        const avail = catalog.filter((c) => (!c.kinds?.length || c.kinds.includes(pt.kind)) && !(pt.proposals || []).some((x) => x.catalogId === c.id));
        if (!avail.length) return toast("Semua layanan yang sesuai sudah dipilih.");
        const v = await modal(`<form class="stack"><h2>Tambah layanan</h2><div class="fld"><label class="small" for="pc"><b>Layanan</b></label><select class="in" id="pc" name="c" required>${avail.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${P.MODE[c.mode]}, standar ${P.rp(c.price)})</option>`).join("")}</select></div>
          <div class="fld"><label class="small" for="pp"><b>Usulan tarif (Rp)</b></label><input class="in" id="pp" name="p" type="number" min="10000" step="1000" inputmode="numeric" required placeholder="contoh 50000"><span class="tiny muted">Admin menetapkan tarif akhir sesuai standar Temanii.</span></div>
          <div class="fld"><label class="small" for="pd"><b>Rincian layanan</b></label><textarea class="in" id="pd" name="d" rows="3" maxlength="600" placeholder="Apa saja yang termasuk, persiapan pasien, dsb."></textarea></div><button class="btn" data-val="__form">Tambahkan</button></form>`);
        if (!v) return; const c = catalog.find((x) => x.id === v.c);
        await save({ proposals: [...(pt.proposals || []), { catalogId: c.id, name: c.name, mode: c.mode, duration: c.duration, stdPrice: c.price, proposedPrice: Math.round(+v.p), desc: String(v.d || "").slice(0, 600) }] }); re();
      }
    });
  } };
}
/** Pesan galat yang menjelaskan penyebabnya (bukan selalu "periksa koneksi"). */
export function saveError(err) {
  const c = String(err?.code || err?.message || "");
  if (/permission/.test(c)) return "Ditolak server (aturan keamanan). Minta admin memastikan firestore.rules terbaru sudah di-Publish. Kode: " + c;
  if (/unavailable|network|offline/i.test(c)) return "Tidak ada koneksi internet. Coba lagi setelah tersambung.";
  if (/too large|INVALID_ARGUMENT|exceeds/i.test(c)) return "Data terlalu besar. Kecilkan foto dokumen lalu coba lagi.";
  return "Gagal menyimpan (" + (c || "tidak diketahui") + "). Coba lagi.";
}
function checkMissing(pt) {
  const m = [];
  const data = pt.type === "institusi" ? pt.legal || {} : pt.identity || {};
  fieldsOf(pt).filter(([k, , , req]) => req && !data[k]).forEach(([, l]) => m.push(l));
  DOCS(pt.type, pt.kind).filter(([k, , req]) => req && !pt.docs?.[k]).forEach(([, l]) => m.push("Dokumen: " + l));
  if (!(pt.proposals || []).length) m.push("Minimal satu layanan");
  if (!pt.bank?.number) m.push("Rekening bank");
  return m;
}

// ================= Dasbor mitra =================
let incomingStop = null, lastIncoming = new Set();
/** Dipanggil saat masuk: bunyi + notifikasi untuk pesanan baru (selama aplikasi terbuka). */
export function startIncomingWatch() {
  if (incomingStop || !me()) return;
  incomingStop = P.watchIncoming((list) => {
    const fresh = list.filter((o) => !lastIncoming.has(o.id) && o.deadline > Date.now());
    lastIncoming = new Set(list.map((o) => o.id));
    if (fresh.length) {
      beep(true); if (document.hidden) notifyNeutral("Ada catatan baru yang perlu dibalas segera.", "#/mitra");
      document.querySelectorAll(".mt-badge").forEach((b) => (b.textContent = list.length));
      if (!location.hash.startsWith("#/mitra")) toast("Pesanan baru! Buka Dasbor mitra.", 5000);
    }
    document.dispatchEvent(new CustomEvent("incoming", { detail: list }));
  });
}
export function stopIncomingWatch() { incomingStop?.(); incomingStop = null; lastIncoming = new Set(); P.stopHeartbeat(); }

const TABS = [["", "Ringkasan"], ["pesanan", "Pesanan"], ["layanan", "Layanan"], ["profil", "Profil"], ["keuangan", "Keuangan"]];
export async function mitra(ctx, [tab = ""]) {
  const pt = await P.getPartner();
  if (!pt) { ctx.go("#/mitra-daftar"); return null; }
  if (pt.status !== "approved") {
    const msg = { draft: ["Pendaftaran belum selesai", "Lanjutkan mengisi data pendaftaran.", "Lanjutkan pendaftaran"], review: ["Sedang ditinjau admin", "Biasanya 1–3 hari kerja. Kamu akan melihat statusnya di sini.", "Lihat / ubah data"],
      rejected: ["Pendaftaran perlu diperbaiki", pt.note || "Admin meminta perbaikan data.", "Perbaiki pendaftaran"], suspended: ["Akun mitra dinonaktifkan", pt.note || "Hubungi admin Temanii.", ""] }[pt.status] || ["Status tidak dikenal", "", ""];
    return { html: page({ title: "Dasbor mitra", back: "#/menu", body: `<section class="card ${pt.status === "rejected" ? "warn" : "soft"}" style="gap:8px"><b>${msg[0]}</b><span class="small">${esc(msg[1])}</span></section>
      ${msg[2] ? `<a class="btn" href="#/mitra-daftar/${pt.status === "review" ? "edit" : ""}">${msg[2]}</a>` : ""}` }),
      mount() { // berpindah otomatis saat admin menyetujui / meminta perbaikan
        ctx.cleanup.push(onSnapshot(doc(db, "partners", me()), (s) => { const d = s.data(); if (d && d.status !== pt.status) { ctx.partner = { id: s.id, ...d }; if (d.status === "approved") startIncomingWatch(); ctx.go("#/mitra"); } }, () => {}));
      } };
  }
  let prov = await P.getProvider(me()); let orders = [], payouts = [], services = await P.listServices(me()); const st = await P.getPremiumSettings(); const catalog = await P.listCatalog();
  const nav = `<nav class="mt-tabs" aria-label="Menu mitra">${TABS.map(([k, l]) => `<a href="#/mitra/${k}" class="${tab === k ? "on" : ""}" ${tab === k ? 'aria-current="page"' : ""}>${l}${k === "pesanan" ? ` <span class="mt-badge" aria-label="pesanan baru"></span>` : ""}</a>`).join("")}</nav>`;
  const isOn = () => P.isOnline(prov) && P.heartbeatOn();
  const head = () => { const onl = isOn(); return `<section class="card mt-online ${onl ? "on" : ""}"><div class="flex1"><b>${onl ? "Kamu sedang online" : "Kamu sedang offline"}</b><br><span class="small">${onl ? "Pasien bisa memesan. Biarkan aplikasi terbuka." : "Nyalakan untuk mulai menerima pesanan."}</span></div>
    <button type="button" role="switch" class="sw ${onl ? "on" : ""}" aria-checked="${onl}" aria-label="Status online" data-act="online"><span></span></button></section>`; };
  const fmt = (t) => new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  const orderCard = (o) => { const left = Math.max(0, Math.ceil((o.deadline - Date.now()) / 1000));
    return `<section class="card ${o.status === "requested" ? "mt-req" : ""}" style="gap:8px"><div class="between" style="gap:8px;align-items:flex-start"><b>${esc(o.svcName)}</b><b class="nowrap">${P.rp(o.price)}</b></div>
      <span class="small">${esc(o.alias)} · ${P.MODE[o.mode] || ""}${o.schedule ? ` · minta ${esc(o.schedule)}` : ""}</span><span class="small"><span class="ostat s-${o.status}">${P.STATUS_LABEL[o.status]}</span> · ${fmt(o.createdAt)}</span>
      ${o.status === "requested" ? `<span class="small" data-left="${o.deadline}"><b>Sisa ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</b> untuk menerima. Anda menerima ${P.rp(o.price - Math.round(o.price * st.feePct / 100))} setelah potongan ${st.feePct}%.</span>
        <div class="grid2"><button class="btn gray" data-act="decline" data-id="${o.id}">Tolak</button><button class="btn" data-act="accept" data-id="${o.id}">Terima</button></div>` : ""}
      ${["paid", "completed", "accepted"].includes(o.status) ? `<a class="btn sm ${o.status === "paid" ? "" : "gray"}" href="#/${o.status === "accepted" ? "pesanan" : "konsultasi"}/${o.id}">${o.status === "paid" ? "Buka chat konsultasi" : o.status === "accepted" ? "Lihat pesanan" : "Riwayat chat"}</a>` : ""}</section>`; };
  const bal = () => P.balanceOf(orders, payouts);
  const views = {
    "": () => { const req = orders.filter((o) => o.status === "requested" && o.deadline > Date.now()); const act = orders.filter((o) => ["accepted", "paid"].includes(o.status)); const b = bal();
      return `${head()}${req.length ? `<h2>Pesanan baru</h2>${req.map(orderCard).join("")}` : `<div class="card soft small">Belum ada pesanan baru.${isOn() ? " Pesanan akan berbunyi saat masuk." : ""}</div>`}
        ${act.length ? `<h2>Sedang berjalan</h2>${act.map(orderCard).join("")}` : ""}
        <div class="kpis"><div class="kpi"><b>${P.rp(b.available)}</b><span>Saldo bisa ditarik</span></div><div class="kpi"><b>${orders.filter((o) => o.status === "completed").length}</b><span>Konsultasi selesai</span></div></div>`; },
    pesanan: () => `${orders.map(orderCard).join("") || `<div class="card soft small">Belum ada pesanan.</div>`}`,
    layanan: () => `<p class="small muted" style="margin:0">Layanan baru atau yang diubah akan ditinjau admin sebelum tampil ke pasien.</p>
      ${services.map((s) => `<section class="card" style="gap:6px"><div class="between" style="gap:10px;align-items:flex-start"><b>${esc(s.name)}</b><span class="badge ${s.status === "approved" ? "ok" : s.status === "rejected" ? "warn" : ""}">${{ approved: "Tayang", proposed: "Ditinjau", rejected: "Ditolak" }[s.status] || s.status}</span></div>
        <span class="small">${P.MODE[s.mode]} · ${s.duration || 30} menit · ${s.price ? `tarif <b>${P.rp(s.price)}</b>` : ""} ${s.proposedPrice && s.proposedPrice !== s.price ? `<span class="muted">(usulan ${P.rp(s.proposedPrice)})</span>` : ""}</span>
        ${s.desc ? `<span class="small muted" style="white-space:pre-line">${esc(s.desc)}</span>` : ""}${s.note ? `<span class="small" style="color:var(--danger)">Catatan admin: ${esc(s.note)}</span>` : ""}
        <div class="grid2"><button class="btn sm gray" data-act="editsvc" data-id="${s.id}">Ubah</button><button class="btn sm gray" data-act="delsvc" data-id="${s.id}">Hapus</button></div></section>`).join("") || `<div class="card soft small">Belum ada layanan.</div>`}
      <button class="btn" data-act="addsvc">+ Tambah layanan</button>`,
    profil: () => `<form class="stack" data-f="prof"><section class="card" style="gap:10px"><b>Profil publik</b>
        <div class="row" style="gap:12px"><span class="pv-ph lg">${prov.photo ? imgTag(prov.photo, "") : `<span class="small muted">Foto</span>`}</span><label class="btn sm gray" style="cursor:pointer">Ganti foto<input type="file" accept="image/*" hidden data-photo></label></div>
        <span class="small"><b>${esc(prov.name)}</b> · ${esc(P.KIND[prov.kind] || "")}</span><span class="tiny muted">Nama, profesi, dan nomor izin diubah lewat admin.</span>
        ${input(["bio", "Tentang saya / lembaga", "area", false], prov.bio || "")}${input(["years", "Pengalaman (tahun)", "number", false], prov.years || "")}
        ${input(["langs", "Bahasa yang dikuasai", "text", false], prov.langs || "")}${input(["schedule", "Jadwal praktik (contoh: Sen–Jum 08.00–16.00)", "text", false], prov.schedule || "")}
        ${input(["city", "Kota", "text", false], prov.city || "")}<button class="btn">Simpan profil</button></section></form>
      <form class="stack" data-f="bank"><section class="card" style="gap:10px"><b>Rekening pencairan</b>
        ${input(["bank", "Bank", "select:" + BANKS.join("|"), true], pt.bank?.bank || "")}${input(["number", "Nomor rekening", "text", true], pt.bank?.number || "")}${input(["holder", "Nama pemilik rekening", "text", true], pt.bank?.holder || "")}
        <button class="btn gray">Simpan rekening</button></section></form>`,
    keuangan: () => { const b = bal(); const pend = payouts.find((p) => p.status === "requested");
      return `<div class="kpis"><div class="kpi"><b>${P.rp(b.available)}</b><span>Saldo bisa ditarik</span></div><div class="kpi"><b>${P.rp(b.pending)}</b><span>Menunggu konsultasi selesai</span></div>
        <div class="kpi"><b>${P.rp(b.earned)}</b><span>Total pendapatan bersih</span></div><div class="kpi"><b>${P.rp(b.withdrawn)}</b><span>Sudah ditarik / diproses</span></div></div>
        <section class="card" style="gap:8px"><b>Tarik saldo</b><span class="small">Minimal ${P.rp(st.minPayout)} · biaya transfer ${P.rp(st.payoutFee)} ditanggung mitra · ke ${esc(pt.bank?.bank || "-")} ${esc(String(pt.bank?.number || "").replace(/.(?=.{4})/g, "•"))}</span>
          ${pend ? `<div class="card soft small">Penarikan ${P.rp(pend.amount)} sedang diproses admin (${fmt(pend.requestedAt)}).</div>` : `<button class="btn" data-act="payout" ${b.available >= st.minPayout && P.payConfigured() ? "" : "disabled"}>Tarik ${P.rp(b.available)}</button>`}
          ${b.available < st.minPayout ? `<span class="tiny muted">Saldo belum mencapai minimal penarikan.</span>` : ""}</section>
        <h2>Riwayat penarikan</h2>${payouts.map((p) => `<div class="card" style="gap:2px"><div class="between"><b>${P.rp(p.amount)}</b><span class="badge ${p.status === "transferred" ? "ok" : p.status === "rejected" ? "warn" : ""}">${{ requested: "Diproses", transferred: "Ditransfer", rejected: "Ditolak" }[p.status]}</span></div>
          <span class="tiny muted">${fmt(p.requestedAt)} · diterima ${P.rp(p.transfer)} (biaya ${P.rp(p.fee)})${p.ref ? " · ref " + esc(p.ref) : ""}${p.adminNote ? " · " + esc(p.adminNote) : ""}</span></div>`).join("") || `<p class="small muted">Belum ada penarikan.</p>`}
        <h2>Transaksi</h2><div class="tbl-wrap"><table class="t"><thead><tr><th>Tanggal</th><th>Layanan</th><th>Tarif</th><th>Potongan</th><th>Bersih</th><th>Status</th></tr></thead><tbody>
          ${orders.filter((o) => ["paid", "completed", "refunded"].includes(o.status)).map((o) => `<tr><td>${new Date(o.paidAt || o.createdAt).toLocaleDateString("id-ID")}</td><td>${esc(o.svcName)}</td><td>${P.rp(o.price)}</td><td>${P.rp(o.fee || 0)}</td><td>${P.rp(o.net || 0)}</td><td>${P.STATUS_LABEL[o.status]}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">Belum ada transaksi.</td></tr>`}</tbody></table></div>`; }
  };
  const render = () => page({ title: TABS.find(([k]) => k === tab)?.[1] === "Ringkasan" ? "Dasbor mitra" : TABS.find(([k]) => k === tab)?.[1] || "Dasbor mitra", sub: esc(prov?.name || nameOf(pt)), back: "#/menu", body: nav + (views[tab] || views[""])() });
  return { html: render(), mount(r) {
    const re = () => { r.innerHTML = render(); hydrateImages(r); r.querySelectorAll(".mt-badge").forEach((b) => (b.textContent = orders.filter((o) => o.status === "requested" && o.deadline > Date.now()).length || "")); };
    hydrateImages(r);
    if (prov.online && !P.heartbeatOn()) P.setOnline(true).then(re).catch(() => {});
    startIncomingWatch();
    ctx.cleanup.push(P.watchProviderOrders((x) => { orders = x; re(); }));
    ctx.cleanup.push(P.watchPayouts((x) => { payouts = x; if (tab === "keuangan") re(); }));
    ctx.cleanup.push(P.watchProvider(me(), (x) => { if (x) prov = x; }));
    const t = setInterval(() => r.querySelectorAll("[data-left]").forEach((el) => { const left = Math.max(0, Math.ceil((+el.dataset.left - Date.now()) / 1000)); const b = el.querySelector("b"); if (b) b.textContent = `Sisa ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; if (!left) re(); }), 1000);
    ctx.cleanup.push(() => clearInterval(t));
    // pesanan yang menunggu pembayaran pasien: cek status ke Mayar tiap 60 detik selama dasbor terbuka
    const tp = setInterval(() => { if (document.hidden) return; orders.filter((o) => o.status === "accepted" && o.pay?.id).slice(0, 3).forEach((o) => P.payCheck(o.id).catch(() => {})); }, 60000);
    ctx.cleanup.push(() => clearInterval(tp));
    r.addEventListener("submit", async (e) => {
      e.preventDefault(); const f = e.target, v = formVals(f);
      if (f.dataset.f === "prof") { await updateDoc(doc(db, "providers", me()), { bio: v.bio.slice(0, 1500), years: v.years, langs: v.langs.slice(0, 120), schedule: v.schedule.slice(0, 160), city: v.city.slice(0, 60) }); prov = { ...prov, ...v }; toast("Profil disimpan."); }
      if (f.dataset.f === "bank") { if (!/^\d{6,20}$/.test(v.number.replace(/[\s-]/g, ""))) return toast("Nomor rekening hanya angka."); await P.savePartner({ bank: { ...v, number: v.number.replace(/[\s-]/g, ""), changedAt: Date.now() } }); pt.bank = v; toast("Rekening disimpan."); }
    });
    r.addEventListener("change", async (e) => {
      if (!e.target.matches("[data-photo]") || !e.target.files[0]) return;
      try { toast("Mengunggah foto…"); const ref = await uploadPublicImage(e.target.files[0], me()); await updateDoc(doc(db, "providers", me()), { photo: ref }); prov.photo = ref; re(); toast("Foto diperbarui."); } catch (err) { toast(err.message || "Gagal mengunggah."); }
    });
    onAct(r, {
      online: async () => { const on = !isOn(); try { await P.setOnline(on); prov = { ...prov, online: on, lastSeen: Date.now() }; if (on && "Notification" in window && Notification.permission === "default") Notification.requestPermission(); re(); } catch { toast("Gagal mengubah status."); } },
      accept: async (el) => { const o = orders.find((x) => x.id === el.dataset.id); let extra = {};
        if (o.mode === "visit") { const v = await modal(`<form class="stack"><h2>Konfirmasi kunjungan</h2><span class="small">Pasien meminta: <b>${esc(o.schedule || "-")}</b></span>
            <div class="fld"><label class="small" for="va"><b>Waktu yang kamu konfirmasi</b></label><input class="in" id="va" name="v" value="${esc(o.schedule || "")}" required></div>
            <div class="fld"><label class="small" for="vn"><b>Catatan untuk pasien (opsional)</b></label><textarea class="in" id="vn" name="n" rows="2" maxlength="300" placeholder="Contoh: datang 10 menit lebih awal, bawa hasil lab"></textarea></div><button class="btn" data-val="__form">Terima pesanan</button></form>`);
          if (!v) return; extra = { visitAt: v.v.slice(0, 120), provNote: String(v.n || "").slice(0, 300) }; }
        try { await P.acceptOrder(o.id, extra); toast("Pesanan diterima. Menunggu pembayaran pasien."); P.payCreate(o.id).catch(() => {}); } catch { toast("Pesanan sudah tidak tersedia (mungkin sudah dialihkan)."); } },
      decline: async (el) => { try { await P.declineOrder(el.dataset.id); toast("Pesanan ditolak dan dialihkan ke mitra lain."); } catch { toast("Pesanan sudah tidak tersedia."); } },
      addsvc: () => svcForm(null), editsvc: (el) => svcForm(services.find((s) => s.id === el.dataset.id)),
      delsvc: async (el) => { if (!(await confirmBox("Hapus layanan ini?", "Pasien tidak bisa memesan layanan ini lagi.", "Hapus"))) return; await deleteDoc(doc(db, "providers", me(), "services", el.dataset.id)); services = await P.listServices(me()); re(); },
      payout: async () => { const b = bal(); if (!(await confirmBox(`Tarik ${P.rp(b.available)}?`, `Biaya transfer ${P.rp(st.payoutFee)}. Diterima ${P.rp(b.available - st.payoutFee)} ke rekening ${pt.bank?.bank || ""}.`, "Tarik saldo"))) return;
        try { await P.requestPayout(b.available); toast("Permintaan penarikan terkirim. Admin akan mentransfer."); } catch (e) { toast(e.message || "Gagal."); } }
    });
    async function svcForm(s) {
      const avail = catalog.filter((c) => (!c.kinds?.length || c.kinds.includes(pt.kind)) && (s ? c.id === s.catalogId : !services.some((x) => x.catalogId === c.id)));
      if (!avail.length) return toast("Semua layanan yang sesuai sudah ditambahkan.");
      const v = await modal(`<form class="stack"><h2>${s ? "Ubah" : "Tambah"} layanan</h2>
        <div class="fld"><label class="small" for="sc"><b>Layanan</b></label><select class="in" id="sc" name="c" ${s ? "disabled" : ""}>${avail.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} (${P.MODE[c.mode]}, standar ${P.rp(c.price)})</option>`).join("")}</select></div>
        <div class="fld"><label class="small" for="sp"><b>Usulan tarif (Rp)</b></label><input class="in" id="sp" name="p" type="number" min="10000" step="1000" required value="${s?.proposedPrice || s?.price || ""}"></div>
        <div class="fld"><label class="small" for="sd"><b>Rincian layanan</b></label><textarea class="in" id="sd" name="d" rows="3" maxlength="600">${esc(s?.desc || "")}</textarea></div>
        <span class="tiny muted">Perubahan akan ditinjau admin. Selama ditinjau, layanan ini tidak tampil ke pasien.</span><button class="btn" data-val="__form">Kirim untuk ditinjau</button></form>`);
      if (!v) return; const c = catalog.find((x) => x.id === (s?.catalogId || v.c));
      const data = { catalogId: c.id, name: c.name, mode: c.mode, duration: c.duration, proposedPrice: Math.round(+v.p), desc: String(v.d || "").slice(0, 600), status: "proposed", updatedAt: Date.now(), note: "" };
      if (s) await updateDoc(doc(db, "providers", me(), "services", s.id), data); else await addDoc(collection(db, "providers", me(), "services"), data);
      services = await P.listServices(me()); toast("Dikirim ke admin untuk ditinjau."); re();
    }
  } };
}
