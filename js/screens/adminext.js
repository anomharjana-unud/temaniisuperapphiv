// Admin v8: pengumuman & push, verifikasi layanan kesehatan, verifikasi & daftar pendamping, moderasi ulasan.
import { db, auth, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, addDoc, query, where, limit, writeBatch } from "../firebase.js";
import { esc, onAct, toast, modal, confirmBox, $ } from "../ui.js";
import { staffShell } from "./staff.js";
import { ensureKeys, keysReady } from "../crypto.js";
import { EmailAuthProvider, reauthenticateWithCredential } from "../firebase.js";
import { TOPICS } from "../care.js";
import { FAC_KIND, FAC_KINDS } from "../facility.js";
import * as P from "../premium.js";

const list = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const fmt = (t) => (t ? new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "-");
const me = () => auth.currentUser?.uid;
const ST = { draft: "Draf", review: "Menunggu verifikasi", approved: "Disetujui", rejected: "Perlu perbaikan" };
const verifyPin = (pin) => reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pin));
async function registerAdminKey() {
  try { if (!keysReady()) return; const s = await getDoc(doc(db, "settings", "admins")); const uids = s.exists() ? s.data().uids || [] : [];
    if (!uids.includes(me())) await setDoc(doc(db, "settings", "admins"), { uids: [...uids, me()], at: Date.now() }, { merge: true }); } catch {}
}
async function openDoc(id, mime) {
  if (!(await ensureKeys(me(), verifyPin).catch(() => false))) return toast("Buka kunci enkripsi dulu (masuk ulang dengan PIN).");
  try { const url = await P.openPartnerDoc(id); await modal(`<h2>Dokumen</h2>${String(mime).includes("pdf") ? `<iframe src="${url}" title="Dokumen" style="width:100%;height:65vh;border:0"></iframe>` : `<img src="${url}" alt="Dokumen" style="width:100%;border-radius:12px">`}<button class="btn gray" data-val="x">Tutup</button>`); URL.revokeObjectURL(url); }
  catch (e) { toast(e.message || "Dokumen tidak bisa dibuka."); }
}
const docsHtml = (docs = {}) => `<section class="card" style="gap:8px"><b>Dokumen (${Object.keys(docs).length})</b>${Object.entries(docs).map(([k, d]) => `<div class="between" style="gap:10px"><span class="small"><b>${esc(k)}</b> · ${esc(d.name || "")} · ${Math.round((d.size || 0) / 1024)} KB</span><button class="btn sm gray" data-act="doc" data-id="${esc(d.id)}" data-mime="${esc(d.mime || "")}">Buka</button></div>`).join("") || `<span class="small muted">Belum ada.</span>`}<span class="tiny muted">Dokumen didekripsi di perangkat ini saja.</span></section>`;
const kv = (o) => `<div class="tbl-wrap"><table class="t kv"><tbody>${Object.entries(o).filter(([, v]) => v !== "" && v != null).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td style="white-space:pre-line">${esc(Array.isArray(v) ? v.join(", ") : v)}</td></tr>`).join("") || `<tr><td>Belum diisi</td></tr>`}</tbody></table></div>`;

export async function adminExt(ctx, tab, rest = []) {
  if (tab === "pengumuman") return pengumumanAdmin(ctx, rest[0]);
  if (tab === "fasyankes") return fasAdmin(ctx, rest[0]);
  if (tab === "pendamping") return pendAdmin(ctx, rest[0]);
  if (tab === "ulasan") return ulasanAdmin(ctx);
  return null;
}

// ================= Pengumuman & push =================
const ROLES = [["user", "Pengguna"], ["pendamping", "Pendamping"], ["mitra", "Mitra Premium"], ["layanan", "Petugas layanan"], ["admin", "Admin"]];
const STA = { draft: "Draf", scheduled: "Terjadwal", sending: "Sedang dikirim", sent: "Terkirim" };
async function pengumumanAdmin(ctx, sel) {
  const anns = (await list(query(collection(db, "announcements"), limit(100)))).sort((a, b) => (b.at || 0) - (a.at || 0));
  const content = [...(await list(query(collection(db, "content"), limit(150))).catch(() => [])).map((c) => ["#/baca/" + c.id, "Materi: " + (c.title || c.id)]), ...(await list(query(collection(db, "highlights"), limit(60))).catch(() => [])).map((h) => ["#/beranda", "Sorotan: " + (h.title || h.id)])];
  const a = sel ? anns.find((x) => x.id === sel) || {} : null;
  const form = (x = {}) => `<form id="af" class="card stack" style="gap:10px;max-width:760px"><b>${x.id ? "Ubah pengumuman" : "Pengumuman baru"}</b>
    <div class="fld"><label class="small" for="a_from"><b>Ambil dari konten (opsional)</b></label><select class="in" id="a_from"><option value="">—</option>${content.map(([u, l]) => `<option value="${esc(u)}" data-t="${esc(l.replace(/^(Materi|Sorotan): /, ""))}">${esc(l)}</option>`).join("")}</select></div>
    <div class="fld"><label class="small" for="a_title"><b>Judul</b></label><input class="in" id="a_title" name="title" value="${esc(x.title || "")}" maxlength="80" required></div>
    <div class="fld"><label class="small" for="a_body"><b>Isi</b></label><textarea class="in" id="a_body" name="body" rows="5" maxlength="2000" required>${esc(x.body || "")}</textarea></div>
    <div class="grid2"><div class="fld"><label class="small" for="a_url"><b>Tautan tombol (opsional)</b></label><input class="in" id="a_url" name="url" value="${esc(x.url || "")}" placeholder="#/baca/... atau https://..."></div><div class="fld"><label class="small" for="a_cta"><b>Teks tombol</b></label><input class="in" id="a_cta" name="cta" value="${esc(x.cta || "")}" placeholder="Baca selengkapnya"></div></div>
    <fieldset class="stack" style="gap:6px;border:0;padding:0"><legend class="small"><b>Sasaran</b> (kosongkan = semua)</legend>
      <div class="row" style="flex-wrap:wrap;gap:10px">${ROLES.map(([k, l]) => `<label class="row small" style="gap:6px"><input type="checkbox" name="roles" value="${k}" ${(x.target?.roles || []).includes(k) ? "checked" : ""}>${l}</label>`).join("")}</div>
      <input class="in" name="cities" value="${esc((x.target?.cities || []).join(", "))}" placeholder="Kota, pisahkan koma (mis. Denpasar, Badung)" aria-label="Kota sasaran">
      <div class="row" style="flex-wrap:wrap;gap:10px">${TOPICS.map(([k, l]) => `<label class="row small" style="gap:6px"><input type="checkbox" name="topics" value="${k}" ${(x.target?.topics || []).includes(k) ? "checked" : ""}>${esc(l)}</label>`).join("")}</div></fieldset>
    <label class="row small" style="gap:8px"><input type="checkbox" name="push" ${x.push !== false ? "checked" : ""}> Kirim sebagai notifikasi push ke perangkat sasaran</label>
    <label class="row small" style="gap:8px"><input type="checkbox" name="showText" ${x.showText ? "checked" : ""}> Tampilkan judul & isi di layar kunci <span class="muted">(bawaan: teks netral "Ada pengumuman baru". Jangan nyalakan untuk topik sensitif.)</span></label>
    <div class="fld"><label class="small" for="a_send"><b>Waktu kirim</b> (kosong = sekarang)</label><input class="in" id="a_send" name="sendAt" type="datetime-local" value="${x.sendAt ? new Date(x.sendAt - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ""}" style="max-width:260px"></div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn">${x.id ? "Simpan" : "Terbitkan"}</button><button type="button" class="btn gray" data-act="draft">Simpan sebagai draf</button>${x.id ? `<a class="btn ghost" href="#/admin/pengumuman">Batal</a>` : ""}</div>
    <span class="tiny muted">Push dikirim bertahap oleh server (±40 perangkat per menit pada paket gratis Cloudflare; lebih cepat bila PUSH_BATCH dinaikkan di paket berbayar). Pengumuman juga tampil di menu Pengumuman aplikasi.</span></form>`;
  return { wide: true, html: staffShell(ctx, "a-pengumuman", "Pengumuman & push", `${form(a || {})}
    <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:30%">Judul</th><th scope="col" style="width:18%">Sasaran</th><th scope="col" style="width:16%">Status</th><th scope="col" style="width:14%">Waktu</th><th scope="col" style="width:22%">Aksi</th></tr></thead><tbody>
    ${anns.map((x) => `<tr><th scope="row">${esc(x.title)}${x.active === false ? ' <span class="badge gray">disembunyikan</span>' : ""}</th><td class="small">${esc([(x.target?.roles || []).join("/"), (x.target?.cities || []).join("/"), (x.target?.topics || []).join("/")].filter(Boolean).join(" · ") || "Semua")}</td>
      <td class="small">${esc(STA[x.status] || x.status || "-")}${x.push !== false && x.status !== "draft" ? `<br><span class="tiny muted">${x.sent || 0} perangkat</span>` : ""}</td><td class="small">${fmt(x.sendAt || x.at)}</td>
      <td><div class="row" style="gap:6px;flex-wrap:wrap"><a class="btn sm gray" href="#/admin/pengumuman/${esc(x.id)}">Ubah</a><button class="btn sm gray" data-act="vis" data-id="${esc(x.id)}" data-on="${x.active === false ? 1 : 0}">${x.active === false ? "Tampilkan" : "Sembunyikan"}</button>${x.status === "sending" || x.status === "scheduled" ? `<button class="btn sm gray" data-act="stop" data-id="${esc(x.id)}">Hentikan push</button>` : ""}<button class="btn sm gray" data-act="del" data-id="${esc(x.id)}">Hapus</button></div></td></tr>`).join("") || `<tr><td colspan="5">Belum ada pengumuman.</td></tr>`}</tbody></table></div>`),
    mount(r) {
      $("#a_from", r).onchange = (e) => { const o = e.target.selectedOptions[0]; if (!o?.value) return; $("#a_url", r).value = o.value; if (!$("#a_title", r).value) $("#a_title", r).value = o.dataset.t.slice(0, 80); if (!$("#a_cta", r).value) $("#a_cta", r).value = "Baca selengkapnya"; };
      const save = async (draft) => {
        const fd = new FormData($("#af", r)), f = Object.fromEntries(fd);
        if (!f.title?.trim() || !f.body?.trim()) return toast("Isi judul dan isi pengumuman.");
        const push = !!f.push && !draft, sendAt = f.sendAt ? new Date(f.sendAt).getTime() : Date.now();
        const data = { title: f.title.trim().slice(0, 80), body: f.body.trim().slice(0, 2000), url: f.url.trim().slice(0, 300), cta: f.cta.trim().slice(0, 40),
          target: { roles: fd.getAll("roles"), cities: f.cities.split(",").map((c) => c.trim().toLowerCase()).filter(Boolean).slice(0, 20), topics: fd.getAll("topics") },
          push: !!f.push, showText: !!f.showText, sendAt, active: !draft, by: me(), updAt: Date.now() };
        if (!a?.id || a.status === "draft" || draft) Object.assign(data, { status: draft ? "draft" : push ? "scheduled" : "sent", sent: 0, cursor: "", startedAt: 0 });
        if (data.showText && !(await confirmBox("Tampilkan teks di layar kunci?", "Judul dan isi akan terlihat oleh siapa pun yang melihat layar HP penerima, juga melewati server notifikasi Google/Apple. Pastikan tidak menyinggung HIV atau hal sensitif.", "Ya, tampilkan"))) return;
        try { if (a?.id) await updateDoc(doc(db, "announcements", a.id), data); else await addDoc(collection(db, "announcements"), { ...data, at: Date.now() });
          toast(draft ? "Draf tersimpan." : push ? (sendAt > Date.now() + 60e3 ? "Terjadwal." : "Diterbitkan. Push mulai dikirim dalam 1 menit.") : "Diterbitkan di aplikasi."); ctx.go("#/admin/pengumuman"); }
        catch (e) { toast("Gagal menyimpan: " + (e.code || e.message), 6000); }
      };
      $("#af", r).onsubmit = (e) => { e.preventDefault(); save(false); };
      onAct(r, { draft: () => save(true),
        vis: async (el) => { await updateDoc(doc(db, "announcements", el.dataset.id), { active: el.dataset.on === "1" }); ctx.go(location.hash); },
        stop: async (el) => { await updateDoc(doc(db, "announcements", el.dataset.id), { push: false, status: "sent" }); toast("Push dihentikan."); ctx.go(location.hash); },
        del: async (el) => { if (await confirmBox("Hapus pengumuman?", "Pengumuman hilang dari aplikasi.", "Hapus")) { await deleteDoc(doc(db, "announcements", el.dataset.id)); ctx.go("#/admin/pengumuman"); } } });
    } };
}

// ================= Layanan kesehatan =================
async function fasAdmin(ctx, sel) {
  await registerAdminKey();
  const [apps, facs, dir] = await Promise.all([list(collection(db, "facilityApps")), list(collection(db, "facilities")), list(collection(db, "services")).catch(() => [])]);
  apps.sort((a, b) => (b.submittedAt || b.updatedAt || 0) - (a.submittedAt || a.updatedAt || 0));
  if (sel) {
    const a = apps.find((x) => x.id === sel); const f = facs.find((x) => x.id === sel);
    if (!a && !f) return { wide: true, html: staffShell(ctx, "a-fasyankes", "Layanan", `<p>Tidak ditemukan.</p>`) };
    const L = a?.legal || {};
    return { wide: true, html: staffShell(ctx, "a-fasyankes", esc(L.orgName || f?.name || "Layanan"), `<a class="small" href="#/admin/fasyankes">← Semua layanan</a>
      ${a ? `<section class="card" style="gap:6px"><div class="between"><b>${esc(FAC_KIND[a.kind] || a.kind || "-")}</b><span class="badge ${a.status === "approved" ? "ok" : a.status === "review" ? "warn" : ""}">${esc(ST[a.status] || a.status)}</span></div><span class="small muted">Dikirim ${fmt(a.submittedAt)}</span>${a.note ? `<span class="small">Catatan: ${esc(a.note)}</span>` : ""}</section>
        <section class="card" style="gap:6px"><b>Data pendaftaran</b>${kv(L)}</section>${docsHtml(a.docs)}` : ""}
      <form id="fx" class="card stack" style="gap:10px"><b>${f ? "Profil publik layanan" : "Setujui & buat profil layanan"}</b>
        <div class="grid2"><div class="fld"><label class="small" for="x_name"><b>Nama</b></label><input class="in" id="x_name" name="name" value="${esc(f?.name || L.orgName || "")}" required></div>
          <div class="fld"><label class="small" for="x_kind"><b>Jenis</b></label><select class="in" id="x_kind" name="kind">${FAC_KINDS.map(([k, l]) => `<option value="${k}" ${(f?.kind || a?.kind) === k ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
        <div class="grid2"><div class="fld"><label class="small" for="x_city"><b>Kota</b></label><input class="in" id="x_city" name="city" value="${esc(f?.city || L.city || "")}"></div><div class="fld"><label class="small" for="x_prov"><b>Provinsi</b></label><input class="in" id="x_prov" name="province" value="${esc(f?.province || L.province || "")}"></div></div>
        <div class="fld"><label class="small" for="x_addr"><b>Alamat</b></label><input class="in" id="x_addr" name="address" value="${esc(f?.address || L.address || "")}"></div>
        <div class="grid2"><div class="fld"><label class="small" for="x_phone"><b>Telepon</b></label><input class="in" id="x_phone" name="phone" value="${esc(f?.phone || L.phone || "")}"></div><div class="fld"><label class="small" for="x_hours"><b>Jam</b></label><input class="in" id="x_hours" name="hours" value="${esc(f?.hours || L.hours || "")}"></div></div>
        <div class="fld"><label class="small" for="x_dir"><b>Sambungkan ke entri direktori layanan</b></label><select class="in" id="x_dir" name="dirId"><option value="">— Tampilkan sebagai entri baru —</option>${dir.map((s) => `<option value="${esc(s.id)}" ${f?.dirId === s.id ? "selected" : ""}>${esc(s.name || s.id)}${s.city ? " · " + esc(s.city) : ""}</option>`).join("")}</select>
          <span class="tiny muted">Bila disambungkan, tombol "Buat janji" di direktori langsung masuk ke antrean layanan ini (bukan ke admin).</span></div>
        <div class="row" style="gap:8px;flex-wrap:wrap">${f ? `<button class="btn">Simpan</button><button type="button" class="btn gray" data-act="toggle" data-on="${f.active === false ? 1 : 0}">${f.active === false ? "Aktifkan" : "Nonaktifkan"}</button>` : `<button class="btn">Setujui & aktifkan</button><button type="button" class="btn gray" data-act="reject">Minta perbaikan</button>`}</div>
        ${!f ? `<span class="tiny muted">Akun pendaftar menjadi <b>pengelola</b> layanan ini dan bisa mengundang petugas lain.</span>` : ""}</form>`),
      mount(r) {
        onAct(r, { doc: (el) => openDoc(el.dataset.id, el.dataset.mime),
          reject: async () => { const v = await modal(`<form class="stack"><h2>Minta perbaikan</h2><textarea class="in" name="t" rows="3" required></textarea><div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button class="btn">Kirim</button></div></form>`); if (!v?.t) return; await updateDoc(doc(db, "facilityApps", sel), { status: "rejected", note: v.t.slice(0, 500), reviewedBy: me(), reviewedAt: Date.now() }); ctx.go("#/admin/fasyankes"); },
          toggle: async (el) => { await updateDoc(doc(db, "facilities", sel), { active: el.dataset.on === "1" }); ctx.go(location.hash); } });
        $("#fx", r).onsubmit = async (e) => { e.preventDefault(); const x = Object.fromEntries(new FormData(e.target));
          const pub = { name: x.name.slice(0, 100), kind: x.kind, city: x.city.slice(0, 60), province: x.province.slice(0, 60), address: x.address.slice(0, 200), phone: x.phone.slice(0, 30), hours: x.hours.slice(0, 120), dirId: x.dirId || "" };
          try {
            if (f) { await updateDoc(doc(db, "facilities", sel), pub); toast("Tersimpan."); }
            else { if (!(await confirmBox("Setujui layanan ini?", "Layanan tampil di direktori dan bisa menerima janji. Akun pendaftar menjadi pengelola.", "Setujui"))) return;
              const b = writeBatch(db);
              b.set(doc(db, "facilities", sel), { ...pub, desc: (L.desc || "").slice(0, 800), owner: sel, active: true, bookable: true, slots: ["08.00", "09.00", "10.00", "11.00", "13.00"], at: Date.now() });
              b.set(doc(db, "facStaff", sel), { fid: sel, role: "pengelola", name: (L.pjName || "Pengelola").slice(0, 60), active: true, at: Date.now(), by: me() });
              b.update(doc(db, "facilityApps", sel), { status: "approved", fid: sel, reviewedBy: me(), reviewedAt: Date.now() });
              await b.commit(); toast("Layanan disetujui."); }
            ctx.go("#/admin/fasyankes");
          } catch (err) { toast("Gagal: " + (err.code || err.message), 6000); } };
      } };
  }
  const order = ["review", "rejected", "draft"];
  return { wide: true, html: staffShell(ctx, "a-fasyankes", "Layanan kesehatan", `<p class="small muted">Verifikasi Puskesmas, klinik, RS, lab, apotek, dan layanan komunitas. Periksa izin operasional (mis. di OSS/SATUSEHAT). Janji pasien ke layanan yang sudah aktif masuk ke dasbor layanan itu, tidak ke admin. Admin tidak membuka data pasien layanan.</p>
    ${order.map((s) => { const xs = apps.filter((a) => (a.status || "draft") === s); return xs.length ? `<section class="card" style="gap:8px"><b>${ST[s]} (${xs.length})</b><div class="tbl-wrap"><table class="t"><thead><tr><th>Nama</th><th>Jenis</th><th>Kota</th><th>Dikirim</th><th></th></tr></thead><tbody>${xs.map((a) => `<tr><th scope="row">${esc(a.legal?.orgName || "(belum diisi)")}</th><td>${esc(FAC_KIND[a.kind] || "-")}</td><td>${esc(a.legal?.city || "-")}</td><td>${fmt(a.submittedAt)}</td><td><a class="btn sm ${s === "review" ? "" : "gray"}" href="#/admin/fasyankes/${esc(a.id)}">${s === "review" ? "Periksa" : "Buka"}</a></td></tr>`).join("")}</tbody></table></div></section>` : ""; }).join("")}
    <section class="card" style="gap:8px"><b>Layanan aktif (${facs.length})</b><div class="tbl-wrap"><table class="t"><thead><tr><th>Nama</th><th>Jenis</th><th>Kota</th><th>Direktori</th><th></th></tr></thead><tbody>${facs.map((f) => `<tr><th scope="row">${esc(f.name)}${f.active === false ? ' <span class="badge gray">nonaktif</span>' : ""}</th><td>${esc(FAC_KIND[f.kind] || "-")}</td><td>${esc(f.city || "-")}</td><td class="small">${f.dirId ? esc(dir.find((d) => d.id === f.dirId)?.name || f.dirId) : "entri sendiri"}</td><td><a class="btn sm gray" href="#/admin/fasyankes/${esc(f.id)}">Ubah</a></td></tr>`).join("") || `<tr><td colspan="5">Belum ada.</td></tr>`}</tbody></table></div></section>`) };
}

// ================= Pendamping =================
async function pendAdmin(ctx, sel) {
  await registerAdminKey();
  const [apps, comps, staff] = await Promise.all([list(collection(db, "companionApps")), list(collection(db, "companions")), list(query(collection(db, "users"), where("role", "==", "pendamping")))]);
  if (sel) {
    const a = apps.find((x) => x.id === sel) || {}, c = comps.find((x) => x.id === sel), u = staff.find((x) => x.id === sel);
    return { wide: true, html: staffShell(ctx, "a-pendamping", esc(a.name || c?.name || u?.displayName || "Pendamping"), `<a class="small" href="#/admin/pendamping">← Semua pendamping</a>
      ${a.status ? `<section class="card" style="gap:6px"><div class="between"><b>Pendaftaran</b><span class="badge ${a.status === "approved" ? "ok" : a.status === "review" ? "warn" : ""}">${esc(ST[a.status] || a.status)}</span></div>${kv({ "Nama tampil": a.name, "Nama lengkap": a.realName, Organisasi: a.org, Kota: a.city, HP: a.phone, Peran: a.role, Pengalaman: a.years, Pelatihan: a.training, Bahasa: a.langs, Jam: a.hours, Fokus: a.focus, Perkenalan: a.bio })}</section>${docsHtml(a.docs)}` : ""}
      <form id="px" class="card stack" style="gap:10px;max-width:640px"><b>${c ? "Profil di daftar pendamping" : "Setujui & masukkan ke daftar"}</b>
        <div class="grid2"><div class="fld"><label class="small" for="p_name"><b>Nama tampil</b></label><input class="in" id="p_name" name="name" value="${esc(c?.name || a.name || u?.displayName || "")}" required></div><div class="fld"><label class="small" for="p_org"><b>Organisasi</b></label><input class="in" id="p_org" name="org" value="${esc(c?.org || a.org || u?.org || "")}"></div></div>
        <div class="grid2"><div class="fld"><label class="small" for="p_city"><b>Kota</b></label><input class="in" id="p_city" name="city" value="${esc(c?.city || a.city || "")}"></div><div class="fld"><label class="small" for="p_quota"><b>Kuota dampingan</b></label><input class="in" id="p_quota" name="quota" type="number" min="1" max="500" value="${esc(c?.quota || 30)}"></div></div>
        <label class="row small" style="gap:8px"><input type="checkbox" name="listed" ${c?.listed !== false ? "checked" : ""}> Tampil di daftar yang bisa dipilih pengguna</label>
        <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn">${c ? "Simpan" : "Setujui"}</button>${!c && a.status ? `<button type="button" class="btn gray" data-act="reject">Minta perbaikan</button>` : ""}</div>
        ${!c ? `<span class="tiny muted">Menyetujui mengubah peran akun menjadi pendamping (dasbor pendamping) dan menampilkannya di daftar.</span>` : ""}</form>`),
      mount(r) {
        onAct(r, { doc: (el) => openDoc(el.dataset.id, el.dataset.mime),
          reject: async () => { const v = await modal(`<form class="stack"><h2>Minta perbaikan</h2><textarea class="in" name="t" rows="3" required></textarea><div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button class="btn">Kirim</button></div></form>`); if (!v?.t) return; await updateDoc(doc(db, "companionApps", sel), { status: "rejected", note: v.t.slice(0, 500), reviewedBy: me(), reviewedAt: Date.now() }); ctx.go("#/admin/pendamping"); } });
        $("#px", r).onsubmit = async (e) => { e.preventDefault(); const x = Object.fromEntries(new FormData(e.target));
          const pub = { name: x.name.slice(0, 60), org: x.org.slice(0, 80), city: x.city.slice(0, 60), quota: Math.max(1, Math.min(500, +x.quota || 30)), listed: !!x.listed };
          try {
            if (c) await updateDoc(doc(db, "companions", sel), pub);
            else { if (!(await confirmBox("Setujui pendamping?", "Akun ini menjadi akun pendamping.", "Setujui"))) return;
              const b = writeBatch(db);
              b.set(doc(db, "companions", sel), { ...pub, bio: (a.bio || "").slice(0, 400), langs: String(a.langs || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8), focus: a.focus || [], hours: a.hours || u?.hours || "", online: false, lastSeen: 0, at: Date.now() });
              if (!u) b.update(doc(db, "users", sel), { role: "pendamping", roleChangedBy: me(), org: pub.org, displayName: pub.name });
              if (a.status) b.update(doc(db, "companionApps", sel), { status: "approved", reviewedBy: me(), reviewedAt: Date.now() });
              await b.commit(); }
            toast("Tersimpan."); ctx.go("#/admin/pendamping");
          } catch (err) { toast("Gagal: " + (err.code || err.message), 6000); } };
      } };
  }
  const pend = apps.filter((a) => a.status === "review");
  return { wide: true, html: staffShell(ctx, "a-pendamping", "Pendamping", `<p class="small muted">Verifikasi pendaftaran pendamping/konselor dan atur siapa yang tampil di daftar "Pilih pendamping". Pendamping tetap bisa memakai kode pendamping.</p>
    ${pend.length ? `<section class="card" style="gap:8px"><b>Menunggu verifikasi (${pend.length})</b><div class="tbl-wrap"><table class="t"><tbody>${pend.map((a) => `<tr><th scope="row">${esc(a.name || "-")}</th><td>${esc(a.org || "-")}</td><td>${esc(a.city || "-")}</td><td>${fmt(a.submittedAt)}</td><td><a class="btn sm" href="#/admin/pendamping/${esc(a.id)}">Periksa</a></td></tr>`).join("")}</tbody></table></div></section>` : ""}
    <section class="card" style="gap:8px"><b>Akun pendamping (${staff.length})</b><div class="tbl-wrap"><table class="t"><thead><tr><th>Nama</th><th>Organisasi</th><th>Di daftar</th><th>Kuota</th><th></th></tr></thead><tbody>${staff.map((u) => { const c = comps.find((x) => x.id === u.id); return `<tr><th scope="row">${esc(c?.name || u.displayName || u.alias)}</th><td>${esc(c?.org || u.org || "-")}</td><td>${c ? (c.listed !== false ? '<span class="badge ok">Tampil</span>' : '<span class="badge gray">Tersembunyi</span>') : '<span class="badge gray">Belum</span>'}</td><td>${c?.quota || "-"}${c?.full ? " (penuh)" : ""}</td><td><a class="btn sm gray" href="#/admin/pendamping/${esc(u.id)}">${c ? "Ubah" : "Masukkan ke daftar"}</a></td></tr>`; }).join("") || `<tr><td colspan="5">Belum ada.</td></tr>`}</tbody></table></div></section>`) };
}

// ================= Moderasi ulasan =================
async function ulasanAdmin(ctx) {
  const [rts, revs] = await Promise.all([list(query(collection(db, "ratings"), limit(300))).catch(() => []), list(query(collection(db, "reviews"), limit(200))).catch(() => [])]);
  const all = [...rts.map((x) => ({ ...x, col: "ratings", tname: x.targetName, kind: x.targetType === "comp" ? "Pendamping" : "Layanan" })), ...revs.map((x) => ({ ...x, col: "reviews", tname: x.svcName, kind: "Mitra Premium" }))].sort((a, b) => (b.at || 0) - (a.at || 0));
  const low = all.filter((x) => x.stars <= 2 && !x.hidden).length;
  return { wide: true, html: staffShell(ctx, "a-ulasan", "Ulasan", `<p class="small muted">Sembunyikan ulasan yang berisi data pribadi, ujaran kebencian, atau tidak relevan. Ulasan bintang rendah (${low}) bisa ditindaklanjuti bersama layanan untuk peningkatan mutu.</p>
    <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:16%">Target</th><th scope="col" style="width:10%">Bintang</th><th scope="col" style="width:44%">Ulasan</th><th scope="col" style="width:12%">Waktu</th><th scope="col" style="width:18%">Aksi</th></tr></thead><tbody>
    ${all.map((x) => `<tr><th scope="row" class="small">${esc(x.tname || "-")}<br><span class="tiny muted">${x.kind}</span></th><td>${"★".repeat(x.stars || 0)}</td><td class="small">${esc((x.tags || []).join(", "))}${x.text ? `<br>${esc(x.text)}` : ""}${x.reply ? `<br><i>Balasan: ${esc(x.reply)}</i>` : ""}<br><span class="tiny muted">${esc(x.alias || "")}</span></td><td class="small">${fmt(x.at)}</td>
      <td><button class="btn sm gray" data-act="hide" data-col="${x.col}" data-id="${esc(x.id)}" data-on="${x.hidden ? 0 : 1}">${x.hidden ? "Tampilkan" : "Sembunyikan"}</button></td></tr>`).join("") || `<tr><td colspan="5">Belum ada ulasan.</td></tr>`}</tbody></table></div>`),
    mount(r) { onAct(r, { hide: async (el) => { await updateDoc(doc(db, el.dataset.col, el.dataset.id), { hidden: el.dataset.on === "1", hiddenBy: me() }); ctx.go(location.hash); } }); } };
}
