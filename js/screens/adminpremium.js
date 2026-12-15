// Admin Layanan Premium: verifikasi mitra, katalog & tarif standar, tinjau usulan layanan, keuangan & pencairan.
import { db, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, addDoc, query, where, limit } from "../firebase.js";
import { esc, onAct, toast, modal, confirmBox } from "../ui.js";
import { staffShell } from "./staff.js";
import { ensureKeys, keysReady } from "../crypto.js";
import { auth, EmailAuthProvider, reauthenticateWithCredential } from "../firebase.js";
const verifyPin = (pin) => reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pin));
import * as P from "../premium.js";

const list = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const fmt = (t) => (t ? new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "-");
const me = () => auth.currentUser?.uid;
const ST = { draft: "Draf", review: "Menunggu verifikasi", approved: "Disetujui", rejected: "Perlu perbaikan", suspended: "Dinonaktifkan" };

/** Pastikan admin ini terdaftar sebagai penerima dokumen terenkripsi mitra. */
async function registerAdminKey() {
  try {
    if (!keysReady()) return false;
    const s = await getDoc(doc(db, "settings", "admins")); const uids = s.exists() ? s.data().uids || [] : [];
    if (!uids.includes(me())) await setDoc(doc(db, "settings", "admins"), { uids: [...uids, me()], at: Date.now() }, { merge: true });
    return true;
  } catch { return false; }
}

// ================= Verifikasi mitra =================
export async function mitraAdmin(ctx, sel) {
  await registerAdminKey();
  const partners = (await list(collection(db, "partners"))).sort((a, b) => (b.submittedAt || b.updatedAt || 0) - (a.submittedAt || a.updatedAt || 0));
  const order = ["review", "rejected", "approved", "suspended", "draft"];
  const name = (p) => (p.type === "institusi" ? p.legal?.orgName : p.identity?.name) || "(belum diisi)";
  if (sel) return mitraDetail(ctx, partners.find((p) => p.id === sel));
  const html = staffShell(ctx, "a-mitra", "Mitra Premium", `
    <p class="small muted">Periksa data dan dokumen setiap pendaftar. Pastikan STR/SIP/izin masih berlaku (cek juga di situs resmi Konsil/KKI, SATUSEHAT SDMK, atau OSS). Dokumen terbuka hanya di perangkat admin.</p>
    ${order.map((s) => { const xs = partners.filter((p) => (p.status || "draft") === s); return xs.length ? `<section class="card" style="gap:8px"><b>${ST[s]} (${xs.length})</b>
      <div class="tbl-wrap"><table class="t"><thead><tr><th>Nama</th><th>Jenis</th><th>Kota</th><th>Dikirim</th><th></th></tr></thead><tbody>${xs.map((p) => `<tr><th scope="row">${esc(name(p))}</th><td>${esc(P.KIND[p.kind] || "-")}</td><td>${esc((p.identity || p.legal || {}).city || "-")}</td><td>${fmt(p.submittedAt)}</td><td><a class="btn sm ${s === "review" ? "" : "gray"}" href="#/admin/mitra/${esc(p.id)}">${s === "review" ? "Periksa" : "Buka"}</a></td></tr>`).join("")}</tbody></table></div></section>` : ""; }).join("") || `<div class="card soft">Belum ada pendaftar mitra.</div>`}`);
  return { html };
}
async function mitraDetail(ctx, p) {
  if (!p) return { html: staffShell(ctx, "a-mitra", "Mitra", `<p>Tidak ditemukan.</p>`) };
  const prov = await P.getProvider(p.id); const services = prov ? await P.listServices(p.id) : []; const catalog = await P.listCatalog();
  const data = p.type === "institusi" ? p.legal || {} : p.identity || {};
  const rows = Object.entries(data).filter(([, v]) => v).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td style="white-space:pre-line">${esc(v)}</td></tr>`).join("");
  const docs = Object.entries(p.docs || {});
  const html = staffShell(ctx, "a-mitra", esc((p.type === "institusi" ? data.orgName : data.name) || "Mitra"), `
    <a class="small" href="#/admin/mitra">← Semua mitra</a>
    <section class="card" style="gap:6px"><div class="between"><b>${esc(P.KIND[p.kind] || "")} · ${p.type === "institusi" ? "Institusi" : "Praktik mandiri"}</b><span class="badge ${p.status === "approved" ? "ok" : p.status === "review" ? "warn" : ""}">${ST[p.status] || p.status}</span></div>
      <span class="small muted">Dikirim ${fmt(p.submittedAt)}${p.reviewedAt ? ` · ditinjau ${fmt(p.reviewedAt)}` : ""}</span>${p.note ? `<span class="small">Catatan: ${esc(p.note)}</span>` : ""}</section>
    <section class="card" style="gap:6px"><b>Data ${p.type === "institusi" ? "lembaga" : "identitas & izin"}</b><div class="tbl-wrap"><table class="t kv"><tbody>${rows || `<tr><td>Belum diisi</td></tr>`}</tbody></table></div></section>
    <section class="card" style="gap:8px"><b>Dokumen (${docs.length})</b>${docs.map(([k, d]) => `<div class="between" style="gap:10px"><span class="small"><b>${esc(k)}</b> · ${esc(d.name || "")} · ${Math.round((d.size || 0) / 1024)} KB</span><button class="btn sm gray" data-act="doc" data-id="${esc(d.id)}">Buka</button></div>`).join("") || `<span class="small muted">Belum ada.</span>`}
      <span class="tiny muted">Dokumen didekripsi di perangkat ini saja. Jangan mengunduh atau meneruskannya.</span></section>
    <section class="card" style="gap:8px"><b>Rekening</b><span class="small">${esc(p.bank?.bank || "-")} · ${esc(p.bank?.number || "-")} · a.n. ${esc(p.bank?.holder || "-")}</span></section>
    ${p.status !== "approved" ? `<section class="card" style="gap:8px"><b>Usulan layanan & tarif</b><span class="small muted">Tetapkan tarif akhir. Tarif standar katalog ditampilkan sebagai acuan.</span>
      ${(p.proposals || []).map((x, i) => `<div class="fld"><label class="small" for="pr${i}"><b>${esc(x.name)}</b> · ${P.MODE[x.mode]} · usulan ${P.rp(x.proposedPrice)} · standar ${P.rp(catalog.find((c) => c.id === x.catalogId)?.price ?? x.stdPrice)}</label>
        <input class="in" id="pr${i}" data-price="${i}" type="number" min="0" step="1000" value="${catalog.find((c) => c.id === x.catalogId)?.price ?? x.stdPrice}">${x.desc ? `<span class="tiny muted">${esc(x.desc)}</span>` : ""}</div>`).join("") || `<span class="small muted">Tidak ada usulan.</span>`}</section>` : ""}
    ${p.status === "approved" && prov ? `<section class="card" style="gap:6px"><b>Profil publik</b><span class="small">${esc(prov.name)} · ${prov.active ? "aktif" : "nonaktif"} · ${services.length} layanan</span><a class="btn sm gray" href="#/nakes/${esc(p.id)}" target="_blank">Lihat profil</a></section>` : ""}
    <div class="row" style="flex-wrap:wrap;gap:8px">
      ${p.status !== "approved" ? `<button class="btn" data-act="approve">Setujui & tayangkan</button><button class="btn gray" data-act="reject">Minta perbaikan</button>` : `<button class="btn gray" data-act="suspend">Nonaktifkan mitra</button>`}
      ${p.status === "suspended" ? `<button class="btn" data-act="reactivate">Aktifkan lagi</button>` : ""}</div>`);
  return { html, mount(r) {
    onAct(r, {
      doc: async (el) => {
        if (!(await ensureKeys(me(), verifyPin).catch(() => false))) return toast("Buka kunci enkripsi dulu (masuk ulang dengan PIN).");
        try { const url = await P.openPartnerDoc(el.dataset.id); const isPdf = (Object.values(p.docs).find((d) => d.id === el.dataset.id)?.mime || "").includes("pdf");
          await modal(`<h2>Dokumen</h2>${isPdf ? `<iframe src="${url}" title="Dokumen" style="width:100%;height:65vh;border:0"></iframe>` : `<img src="${url}" alt="Dokumen" style="width:100%;border-radius:12px">`}<button class="btn gray" data-val="x">Tutup</button>`); URL.revokeObjectURL(url);
        } catch (e) { toast(e.message || "Dokumen tidak bisa dibuka."); }
      },
      approve: async () => {
        const prices = [...r.querySelectorAll("[data-price]")].map((i) => Math.round(+i.value || 0));
        if (prices.some((x) => x <= 0)) return toast("Isi semua tarif akhir.");
        if (!(await confirmBox("Setujui mitra ini?", "Profil dan layanannya akan tampil untuk pasien.", "Setujui"))) return;
        const lic = p.type === "institusi" ? [data.nib && "NIB terverifikasi", data.izinNo && "Izin operasional terverifikasi", data.akta && "Akta/SK terverifikasi"].filter(Boolean)
          : [data.strNo && "STR terverifikasi", data.sipNo && `${p.kind === "psikolog" ? "SIPP" : p.kind === "apoteker" ? "SIPA" : "SIP"} terverifikasi${data.sipExp ? " (berlaku s.d. " + new Date(data.sipExp).toLocaleDateString("id-ID", { dateStyle: "medium" }) + ")" : ""}`, data.cert && "Sertifikat konselor terverifikasi"].filter(Boolean);
        await setDoc(doc(db, "providers", p.id), { name: (p.type === "institusi" ? data.orgName : data.name) || "Mitra", kind: p.kind, type: p.type, city: data.city || "", province: data.province || "",
          address: data.address || "", years: data.years || "", instName: p.type === "praktik" ? data.sipPlace || "" : "", licenses: lic, verified: true, active: true, online: false, lastSeen: 0, createdAt: Date.now() }, { merge: true });
        for (const [i, x] of (p.proposals || []).entries()) await addDoc(collection(db, "providers", p.id, "services"), { catalogId: x.catalogId, name: x.name, mode: x.mode, duration: x.duration, desc: x.desc || "", proposedPrice: x.proposedPrice, price: prices[i], status: "approved", updatedAt: Date.now() });
        await updateDoc(doc(db, "partners", p.id), { status: "approved", reviewedAt: Date.now(), reviewedBy: me(), note: "", proposals: [] });
        toast("Mitra disetujui."); ctx.go("#/admin/mitra");
      },
      reject: async () => { const v = await modal(`<form class="stack"><h2>Minta perbaikan</h2><textarea class="in" name="n" rows="4" required placeholder="Contoh: SIP sudah kedaluwarsa, unggah SIP terbaru."></textarea><button class="btn" data-val="__form">Kirim ke mitra</button></form>`);
        if (!v) return; await updateDoc(doc(db, "partners", p.id), { status: "rejected", note: v.n.slice(0, 500), reviewedAt: Date.now(), reviewedBy: me() }); toast("Dikirim ke mitra."); ctx.go("#/admin/mitra"); },
      suspend: async () => { const v = await modal(`<form class="stack"><h2>Nonaktifkan mitra</h2><textarea class="in" name="n" rows="3" required placeholder="Alasan (dilihat mitra)"></textarea><button class="btn danger" data-val="__form">Nonaktifkan</button></form>`);
        if (!v) return; await updateDoc(doc(db, "providers", p.id), { active: false, online: false }); await updateDoc(doc(db, "partners", p.id), { status: "suspended", note: v.n.slice(0, 500), reviewedAt: Date.now(), reviewedBy: me() }); ctx.go("#/admin/mitra"); },
      reactivate: async () => { await updateDoc(doc(db, "providers", p.id), { active: true }); await updateDoc(doc(db, "partners", p.id), { status: "approved", note: "", reviewedAt: Date.now(), reviewedBy: me() }); ctx.go("#/admin/mitra/" + p.id); }
    });
  } };
}

// ================= Katalog & tarif =================
export async function tarifAdmin(ctx) {
  const [cat, provs] = await Promise.all([P.listCatalog({ all: true }), list(collection(db, "providers"))]);
  const pending = [];
  for (const pv of provs) for (const s of await P.listServices(pv.id)) if (s.status === "proposed") pending.push({ ...s, prov: pv });
  const kinds = [...P.PRAKTIK, ...P.INSTITUSI];
  const html = staffShell(ctx, "a-tarif", "Layanan & tarif", `
    <section class="card" style="gap:8px"><b>Usulan layanan menunggu (${pending.length})</b>${pending.map((s) => `<div class="card soft" style="gap:4px"><b>${esc(s.prov.name)}</b><span class="small">${esc(s.name)} · usulan ${P.rp(s.proposedPrice)} · standar ${P.rp(cat.find((c) => c.id === s.catalogId)?.price || 0)}${s.price ? ` · tarif sekarang ${P.rp(s.price)}` : ""}</span>${s.desc ? `<span class="tiny muted">${esc(s.desc)}</span>` : ""}
      <div class="row" style="gap:8px;flex-wrap:wrap"><input class="in" style="max-width:160px" type="number" min="0" step="1000" value="${cat.find((c) => c.id === s.catalogId)?.price || s.proposedPrice}" data-p="${esc(s.prov.id)}/${esc(s.id)}" aria-label="Tarif akhir">
      <button class="btn sm" data-act="okprop" data-k="${esc(s.prov.id)}/${esc(s.id)}">Setujui</button><button class="btn sm gray" data-act="noprop" data-k="${esc(s.prov.id)}/${esc(s.id)}">Tolak</button></div></div>`).join("") || `<span class="small muted">Tidak ada.</span>`}</section>
    <section class="card" style="gap:8px"><div class="between"><b>Katalog layanan & tarif standar (${cat.length})</b><div class="row" style="gap:6px;flex-wrap:wrap">${cat.some((c) => c.sample) ? `<button class="btn sm gray" data-act="seed">Simpan contoh ke katalog</button>` : ""}<button class="btn sm" data-act="add">Tambah</button></div></div>
      ${cat.some((c) => c.sample) ? `<div class="card warn small">Katalog masih memakai <b>contoh bawaan</b> dengan tarif contoh. Simpan lalu ubah tarifnya sesuai keputusan lembaga.</div>` : ""}
      <div class="tbl-wrap"><table class="t"><thead><tr><th>Layanan</th><th>Jenis</th><th>Durasi</th><th>Tarif standar</th><th>Mitra (5%)</th><th>Status</th><th></th></tr></thead><tbody>
        ${cat.map((c) => `<tr><th scope="row">${esc(c.name)}</th><td>${P.MODE[c.mode]}</td><td>${c.duration} mnt</td><td>${P.rp(c.price)}</td><td>${P.rp(c.price * 0.95)}</td><td>${c.active === false ? "Nonaktif" : "Aktif"}</td><td>${c.sample ? "" : `<button class="btn sm gray" data-act="edit" data-id="${esc(c.id)}">Ubah</button>`}</td></tr>`).join("")}</tbody></table></div>
      <span class="tiny muted">Mengubah tarif standar tidak otomatis mengubah tarif layanan mitra yang sudah disetujui. Sesuaikan lewat usulan.</span></section>`);
  const form = (c = {}) => modal(`<form class="stack" style="max-height:78vh;overflow:auto"><h2>${c.id ? "Ubah" : "Tambah"} layanan</h2>
    ${c.id ? "" : `<label class="small">ID (huruf kecil-tanda hubung)<input class="in" name="id" required pattern="[a-z0-9-]+"></label>`}
    <label class="small">Nama layanan<input class="in" name="name" required value="${esc(c.name || "")}"></label>
    <label class="small">Jenis<select class="in" name="mode">${Object.entries(P.MODE).map(([k, l]) => `<option value="${k}" ${c.mode === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="small">Durasi (menit)<input class="in" name="duration" type="number" min="5" value="${c.duration || 30}"></label>
    <label class="small">Tarif standar (Rp)<input class="in" name="price" type="number" min="0" step="1000" required value="${c.price || ""}"></label>
    <label class="small">Deskripsi untuk pasien<textarea class="in" name="desc" rows="3">${esc(c.desc || "")}</textarea></label>
    <fieldset class="stack" style="border:0;padding:0"><legend class="small"><b>Boleh ditawarkan oleh</b></legend><div class="chk-grid">${kinds.map(([k, l]) => `<label class="row small" style="gap:6px"><input type="checkbox" name="k_${k}" value="1" ${(c.kinds || []).includes(k) ? "checked" : ""}>${l}</label>`).join("")}</div></fieldset>
    <label class="small">Urutan<input class="in" name="order" type="number" value="${c.order ?? 50}"></label>
    <label class="row small" style="gap:6px"><input type="checkbox" name="active" value="1" ${c.active === false ? "" : "checked"}> Aktif</label>
    <button class="btn" data-val="__form">Simpan</button></form>`);
  const save = async (id, v) => setDoc(doc(db, "catalog", id), { name: v.name.trim(), mode: v.mode, duration: +v.duration || 30, price: Math.round(+v.price), desc: (v.desc || "").trim(), kinds: kinds.map(([k]) => k).filter((k) => v["k_" + k]), order: +v.order || 50, active: v.active === "1", updatedAt: Date.now() });
  return { html, mount(r) {
    onAct(r, {
      add: async () => { const v = await form(); if (!v) return; await save(v.id, v); ctx.go(location.hash); },
      edit: async (el) => { const c = cat.find((x) => x.id === el.dataset.id); const v = await form(c); if (!v) return; await save(c.id, v); ctx.go(location.hash); },
      seed: async () => { for (const { id, ...c } of P.CATALOG_DEFAULT) await setDoc(doc(db, "catalog", id), { ...c, active: true, updatedAt: Date.now() }); toast("Katalog contoh disimpan. Sesuaikan tarifnya."); ctx.go(location.hash); },
      okprop: async (el) => { const [pid, sid] = el.dataset.k.split("/"); const price = Math.round(+r.querySelector(`[data-p="${el.dataset.k}"]`).value || 0); if (price <= 0) return toast("Isi tarif.");
        await updateDoc(doc(db, "providers", pid, "services", sid), { status: "approved", price, note: "", updatedAt: Date.now() }); toast("Disetujui."); ctx.go(location.hash); },
      noprop: async (el) => { const [pid, sid] = el.dataset.k.split("/"); const v = await modal(`<form class="stack"><h2>Tolak usulan</h2><textarea class="in" name="n" rows="3" required placeholder="Alasan untuk mitra"></textarea><button class="btn" data-val="__form">Kirim</button></form>`);
        if (!v) return; await updateDoc(doc(db, "providers", pid, "services", sid), { status: "rejected", note: v.n.slice(0, 300), updatedAt: Date.now() }); ctx.go(location.hash); }
    });
  } };
}

// ================= Keuangan =================
export async function keuanganAdmin(ctx) {
  const [st, orders, payouts, provs] = await Promise.all([P.getPremiumSettings(), list(query(collection(db, "orders"), limit(2000))), list(collection(db, "payouts")), list(collection(db, "providers"))]);
  const pname = (id) => esc(provs.find((p) => p.id === id)?.name || "?");
  const paid = orders.filter((o) => ["paid", "completed"].includes(o.status));
  const sum = (a, f) => a.reduce((t, x) => t + Number(f(x) || 0), 0);
  const kpi = { gmv: sum(paid, (o) => o.price), fee: sum(paid, (o) => o.fee), done: orders.filter((o) => o.status === "completed").length,
    owed: sum(orders.filter((o) => o.status === "completed"), (o) => o.net) - sum(payouts.filter((p) => p.status !== "rejected"), (p) => p.amount),
    queue: payouts.filter((p) => p.status === "requested") };
  orders.sort((a, b) => b.createdAt - a.createdAt);
  const html = staffShell(ctx, "a-keuangan", "Keuangan Premium", `
    <div class="kpis"><div class="kpi"><b>${P.rp(kpi.gmv)}</b><span>Total pembayaran</span></div><div class="kpi"><b>${P.rp(kpi.fee)}</b><span>Pendapatan aplikasi (${st.feePct}%)</span></div>
      <div class="kpi"><b>${P.rp(Math.max(0, kpi.owed))}</b><span>Saldo mitra belum ditarik</span></div><div class="kpi"><b>${kpi.queue.length}</b><span>Penarikan menunggu</span></div></div>
    <section class="card" style="gap:8px"><b>Penarikan menunggu transfer</b>${kpi.queue.map((p) => `<div class="card soft" style="gap:4px"><div class="between"><b>${pname(p.providerId)}</b><b>${P.rp(p.transfer)}</b></div>
      <span class="small">${esc(p.bank?.bank)} · <b>${esc(p.bank?.number)}</b> · a.n. ${esc(p.bank?.holder)}</span><span class="tiny muted">Diminta ${fmt(p.requestedAt)} · saldo ${P.rp(p.amount)} − biaya ${P.rp(p.fee)}</span>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="done" data-id="${p.id}">Tandai sudah ditransfer</button><button class="btn sm gray" data-act="rej" data-id="${p.id}">Tolak</button></div></div>`).join("") || `<span class="small muted">Tidak ada.</span>`}
      <span class="tiny muted">Transfer lewat Mayar (fitur disbursement di dasbor Mayar) atau transfer bank manual, lalu tandai di sini dengan nomor referensi.</span></section>
    <section class="card" style="gap:8px"><b>Pengaturan</b><form class="grid2" data-f="set" style="align-items:end">
      <label class="small">Potongan aplikasi (%)<input class="in" name="feePct" type="number" min="0" max="50" step="0.5" value="${st.feePct}"></label>
      <label class="small">Minimal penarikan (Rp)<input class="in" name="minPayout" type="number" min="0" step="1000" value="${st.minPayout}"></label>
      <label class="small">Biaya transfer ditanggung mitra (Rp)<input class="in" name="payoutFee" type="number" min="0" step="500" value="${st.payoutFee}"></label>
      <label class="small">Batas respons nakes (detik)<input class="in" name="respondSec" type="number" min="60" max="900" step="30" value="${st.respondSec}"></label>
      <label class="small">Link bayar berlaku (menit)<input class="in" name="payExpireMin" type="number" min="15" max="1440" value="${st.payExpireMin}"></label>
      <label class="row small" style="gap:6px;min-height:48px"><input type="checkbox" name="active" value="1" ${st.active === false ? "" : "checked"}> Layanan Premium dibuka</label>
      <button class="btn">Simpan pengaturan</button></form><span class="tiny muted">Perubahan potongan berlaku untuk pembayaran berikutnya.</span></section>
    <section class="card" style="gap:8px"><div class="between"><b>Transaksi (${orders.length})</b><button class="btn sm gray" data-act="csv">Unduh CSV</button></div>
      <div class="tbl-wrap"><table class="t"><thead><tr><th>Tanggal</th><th>Kode</th><th>Mitra</th><th>Layanan</th><th>Tarif</th><th>Potongan</th><th>Mitra</th><th>Status</th><th></th></tr></thead><tbody>
      ${orders.slice(0, 300).map((o) => `<tr><td>${fmt(o.createdAt)}</td><td>${o.id.slice(0, 8).toUpperCase()}</td><td>${pname(o.providerId)}</td><td>${esc(o.svcName)}</td><td>${P.rp(o.price)}</td><td>${P.rp(o.fee || 0)}</td><td>${P.rp(o.net || 0)}</td><td>${P.STATUS_LABEL[o.status] || o.status}</td>
        <td>${o.status === "paid" ? `<button class="btn sm gray" data-act="refund" data-id="${o.id}">Refund</button>` : ""}</td></tr>`).join("")}</tbody></table></div>
      <span class="tiny muted">Admin melihat jenis layanan untuk keperluan keuangan, tetapi tidak bisa membaca isi chat konsultasi.</span></section>`);
  return { html, mount(r) {
    r.querySelector("[data-f=set]").addEventListener("submit", async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target));
      await P.savePremiumSettings({ feePct: +v.feePct, minPayout: +v.minPayout, payoutFee: +v.payoutFee, respondSec: +v.respondSec, payExpireMin: +v.payExpireMin, active: v.active === "1", updatedAt: Date.now() }); toast("Pengaturan disimpan."); });
    onAct(r, {
      done: async (el) => { const v = await modal(`<form class="stack"><h2>Sudah ditransfer?</h2><label class="small">Nomor referensi transfer / ID Mayar<input class="in" name="ref" required></label><button class="btn" data-val="__form">Tandai selesai</button></form>`);
        if (!v) return; await updateDoc(doc(db, "payouts", el.dataset.id), { status: "transferred", ref: v.ref.slice(0, 80), transferredAt: Date.now(), by: me() }); toast("Ditandai sudah ditransfer."); ctx.go(location.hash); },
      rej: async (el) => { const v = await modal(`<form class="stack"><h2>Tolak penarikan</h2><textarea class="in" name="n" rows="3" required placeholder="Alasan, misalnya nama rekening tidak sesuai"></textarea><button class="btn" data-val="__form">Tolak</button></form>`);
        if (!v) return; await updateDoc(doc(db, "payouts", el.dataset.id), { status: "rejected", adminNote: v.n.slice(0, 300), by: me() }); ctx.go(location.hash); },
      refund: async (el) => { const v = await modal(`<form class="stack"><h2>Tandai dana dikembalikan</h2><span class="small">Kembalikan dana lewat dasbor Mayar dulu, lalu catat di sini. Pesanan tidak dihitung ke saldo mitra.</span><label class="small">Referensi refund<input class="in" name="ref" required></label><button class="btn danger" data-val="__form">Tandai refund</button></form>`);
        if (!v) return; await updateDoc(doc(db, "orders", el.dataset.id), { status: "refunded", refundAt: Date.now(), refundRef: v.ref.slice(0, 80) }); ctx.go(location.hash); },
      csv: () => { const rows = [["tanggal", "kode", "mitra", "layanan", "tarif", "potongan", "bersih_mitra", "status"], ...orders.map((o) => [new Date(o.createdAt).toISOString(), o.id.slice(0, 8).toUpperCase(), provs.find((p) => p.id === o.providerId)?.name || "", o.svcName, o.price, o.fee || 0, o.net || 0, o.status])];
        const blob = new Blob([rows.map((x) => x.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `temanii-transaksi-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); }
    });
  } };
}
