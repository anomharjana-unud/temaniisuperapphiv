// Panel admin: moderasi komunitas, verifikasi poin dan hadiah, pengguna dan peran, konten, layanan, hadiah, permintaan, laporan agregat.
import { db, doc, collection, query, where, setDoc, updateDoc, deleteDoc, addDoc, list, sortBy, uid, listRooms } from "../store.js";
import { getDoc, deleteField, getCountFromServer } from "../firebase.js";
import { decryptRoom } from "../chatdata.js";
import { staffBackground } from "../bg.js";
import { esc, onAct, toast, modal, confirmBox, $ } from "../ui.js";
import { ago, fmtDate, ymd, download, csv } from "../util.js";
import { DEFAULTS } from "../defaults.js";
import { staffShell, staffLogout } from "./staff.js";

// Skema formulir untuk koleksi yang dikelola admin.
const SCHEMA = {
  content: { label: "Edukasi", title: "title", fields: [["title", "Judul"], ["cat", "Kategori (Dasar, Pengobatan, Pencegahan, Hak, Keluarga, Psikososial, Rohani, Produktif)"], ["meta", "Keterangan singkat, contoh 3 menit"], ["order", "Urutan", "number"], ["body", "Isi (baris kosong = paragraf baru)", "area"], ["source", "Sumber"]] },
  quiz: { label: "Kuis mitos/fakta", title: "statement", fields: [["statement", "Pernyataan", "area"], ["answer", "Jawaban: mitos atau fakta"], ["explain", "Penjelasan", "area"]] },
  faq: { label: "Asisten (FAQ)", title: "q", fields: [["q", "Pertanyaan"], ["keywords", "Kata kunci, pisahkan koma", "list"], ["a", "Jawaban", "area"], ["source", "Sumber"], ["link", "Tautan di aplikasi, contoh #/obat"]] },
  rooms: { label: "Ruang komunitas", title: "name", fields: [["name", "Nama ruang"], ["desc", "Deskripsi"], ["order", "Urutan", "number"]] },
  services: { label: "Layanan", title: "name", fields: [["name", "Nama layanan"], ["type", "Jenis (Puskesmas, RS, Klinik, LSM, Hukum, Psikolog)"], ["city", "Kota"], ["address", "Alamat"], ["hours", "Jam buka"], ["phone", "Telepon"], ["lat", "Lintang", "number"], ["lng", "Bujur", "number"], ["friendly", "Ramah populasi kunci", "bool"], ["tags", "Layanan: tes, prep, pep, arv, ims, tb, kia, kondom, hivst, napza, hukum, psikolog", "list"]] },
  rewards: { label: "Hadiah", title: "name", fields: [["name", "Nama hadiah"], ["cost", "Poin", "number"], ["active", "Aktif", "bool"]] },
  qol: { label: "Kuesioner kualitas hidup", title: "text", fields: [["text", "Pertanyaan", "area"], ["domain", "Domain"], ["order", "Urutan", "number"]] }
};

function formFor(col, item = {}) {
  const f = SCHEMA[col].fields.map(([k, l, t]) => {
    const v = item[k] ?? "";
    if (t === "area") return `<label class="small">${l}<textarea class="in" name="${k}" rows="5">${esc(v)}</textarea></label>`;
    if (t === "bool") return `<label class="row small"><input type="checkbox" name="${k}" value="1" ${v ? "checked" : ""}> ${l}</label>`;
    if (t === "list") return `<label class="small">${l}<input class="in" name="${k}" value="${esc((v || []).join(", "))}"></label>`;
    return `<label class="small">${l}<input class="in" name="${k}" ${t === "number" ? 'type="number" step="any"' : ""} value="${esc(v)}"></label>`;
  }).join("");
  return `<form class="stack" style="max-height:75vh;overflow:auto"><h2>${item.id ? "Ubah" : "Tambah"} ${SCHEMA[col].label}</h2>
    ${item.id ? "" : `<label class="small">ID (huruf kecil dan tanda hubung, boleh kosong)<input class="in" name="__id" pattern="[a-z0-9-]*"></label>`}${f}
    <button class="btn" data-val="__form">Simpan</button></form>`;
}
function parse(col, v) {
  const out = {};
  for (const [k, , t] of SCHEMA[col].fields) {
    const x = v[k];
    if (t === "number") { if (x !== "" && x != null) out[k] = Number(x); }
    else if (t === "bool") out[k] = x === "1";
    else if (t === "list") out[k] = String(x || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    else out[k] = String(x || "").trim();
  }
  return out;
}

async function crud(ctx, cols, active, title, intro = "") {
  const data = {}; for (const c of cols) data[c] = await list(collection(db, c));
  const body = cols.map((c) => `<section class="card"><div class="between"><b>${SCHEMA[c].label} (${data[c].length})</b><div class="row">
      ${!data[c].length && DEFAULTS[c]?.length ? `<button class="btn sm gray" data-act="seed" data-col="${c}">Impor contoh bawaan</button>` : ""}<button class="btn sm" data-act="add" data-col="${c}">Tambah</button></div></div>
      ${!data[c].length ? `<span class="small muted">Belum ada di server. Aplikasi memakai contoh bawaan sampai kamu menambah data.</span>` : ""}
      <div class="tbl-wrap"><table class="t"><tbody>${sortBy(data[c], "order", 1).map((x) => `<tr><td style="width:70%">${esc(String(x[SCHEMA[c].title] || x.id).slice(0, 120))}${x.active === false ? ` <span class="badge">nonaktif</span>` : ""}${c === "services" && /^\[/.test(x.name || "") ? ` <span class="badge warn">contoh</span>` : ""}</td>
        <td><div class="row"><button class="btn sm gray" data-act="edit" data-col="${c}" data-id="${esc(x.id)}">Ubah</button><button class="btn sm gray" data-act="del" data-col="${c}" data-id="${esc(x.id)}">Hapus</button></div></td></tr>`).join("")}</tbody></table></div></section>`).join("");
  return { wide: true, html: staffShell(ctx, active, title, (intro ? `<p class="small muted">${intro}</p>` : "") + body),
    mount(r) { onAct(r, { ...staffLogout,
      add: async (el) => { const c = el.dataset.col; const v = await modal(formFor(c)); if (!v) return; const d = parse(c, v);
        if (v.__id) await setDoc(doc(db, c, v.__id), d); else await addDoc(collection(db, c), d); toast("Tersimpan."); ctx.refreshRoute(); },
      edit: async (el) => { const c = el.dataset.col; const it = data[c].find((x) => x.id === el.dataset.id); const v = await modal(formFor(c, it)); if (!v) return;
        await setDoc(doc(db, c, it.id), parse(c, v)); toast("Tersimpan."); ctx.refreshRoute(); },
      del: async (el) => { if (!(await confirmBox("Hapus data ini?", "Data yang dihapus tidak bisa dikembalikan.", "Hapus"))) return; await deleteDoc(doc(db, el.dataset.col, el.dataset.id)); ctx.refreshRoute(); },
      seed: async (el) => { const c = el.dataset.col; for (const x of DEFAULTS[c]) { const { id, ...d } = x; await setDoc(doc(db, c, id), d); } toast("Contoh bawaan diimpor."); ctx.refreshRoute(); }
    }); } };
}

export async function admin(ctx, [tab = "moderasi"]) {
  ctx.refreshRoute = () => ctx.go(location.hash);
  if (tab === "konten") return crud(ctx, ["content", "quiz", "faq", "rooms", "qol"], "a-konten", "Konten", "Semua konten tampil ke pengguna setelah disimpan. Pastikan sudah ditelaah tim klinis.");
  if (tab === "layanan") return crud(ctx, ["services"], "a-layanan", "Direktori layanan", "Ganti semua data contoh bertanda [ ] dengan layanan nyata yang sudah dikonfirmasi.");
  if (tab === "hadiah") {
    const base = await crud(ctx, ["rewards"], "a-hadiah", "Hadiah dan penukaran");
    const red = sortBy((await list(collection(db, "redemptions"))).filter((x) => x.status === "menunggu"), "at");
    const users = await list(collection(db, "users"));
    const nm = (id) => esc(users.find((u) => u.id === id)?.displayName || users.find((u) => u.id === id)?.alias || "?");
    base.html = base.html.replace(/<\/div><\/div>$/, `<section class="card"><b>Penukaran menunggu (${red.length})</b>
      <div class="tbl-wrap"><table class="t"><tbody>${red.map((x) => `<tr><th scope="row">${nm(x.uid)}</th><td>${esc(x.name)} (${x.cost} poin)</td><td>${ago(x.at)}</td><td><div class="row"><button class="btn sm" data-act="rok" data-id="${esc(x.id)}">Sudah dikirim</button><button class="btn sm gray" data-act="rno" data-id="${esc(x.id)}">Tolak</button></div></td></tr>`).join("") || `<tr><td>Tidak ada.</td></tr>`}</tbody></table></div>
      <span class="tiny muted">Kirim hadiah lewat pendamping. Jangan mencatat nomor telepon di aplikasi.</span></section></div></div>`);
    const m = base.mount;
    base.mount = (r) => { m(r); onAct(r, {
      rok: async (el) => { await updateDoc(doc(db, "redemptions", el.dataset.id), { status: "dikirim", reviewer: uid(), reviewedAt: Date.now() }); ctx.refreshRoute(); },
      rno: async (el) => { await updateDoc(doc(db, "redemptions", el.dataset.id), { status: "ditolak", reviewer: uid(), reviewedAt: Date.now() }); ctx.refreshRoute(); } }); };
    return base;
  }

  if (tab === "pengguna") {
    const users = sortBy(await list(collection(db, "users")), "createdAt");
    const staff = users.filter((u) => ["pendamping", "admin"].includes(u.role));
    const cnt = (id) => users.filter((u) => u.companionId === id).length;
    return { wide: true, html: staffShell(ctx, "a-pengguna", "Pengguna dan peran", `
      <p class="small muted">Admin hanya melihat nama samaran. Ubah peran ke <b>pendamping</b> untuk petugas LSM/layanan setelah identitasnya diverifikasi di luar aplikasi. Setiap perubahan dicatat.</p>
      <input class="in" id="q" placeholder="Cari nama samaran atau kota" style="max-width:360px">
      <div class="tbl-wrap"><table class="t" id="ut"><thead><tr><th scope="col" style="width:22%">Nama</th><th scope="col" style="width:14%">Kota</th><th scope="col" style="width:16%">Peran</th><th scope="col" style="width:28%">Pendamping</th><th scope="col" style="width:20%">Terdaftar</th></tr></thead><tbody>
      ${users.map((u) => `<tr data-s="${esc(((u.displayName || "") + " " + (u.alias || "") + " " + (u.city || "")).toLowerCase())}"><th scope="row">${esc(u.displayName || u.alias || u.id.slice(0, 6))}${u.id === uid() ? " (kamu)" : ""}${u.role !== "user" ? `<br><span class="tiny muted">${cnt(u.id)} dampingan</span>` : ""}</th><td>${esc(u.city || "-")}</td>
        <td><select class="in" style="min-height:36px" data-role="${esc(u.id)}" ${u.id === uid() ? "disabled" : ""}>${["user", "pendamping", "admin"].map((r) => `<option value="${r}" ${u.role === r ? "selected" : ""}>${{ user: "Pengguna", pendamping: "Pendamping", admin: "Admin" }[r]}</option>`).join("")}</select></td>
        <td>${u.role === "user" ? `<select class="in" style="min-height:36px" data-comp="${esc(u.id)}"><option value="">Belum ada</option>${staff.map((s) => `<option value="${esc(s.id)}" ${u.companionId === s.id ? "selected" : ""}>${esc(s.displayName || s.alias)}${s.org ? " · " + esc(s.org) : ""}</option>`).join("")}</select>` : `<span class="small muted">-</span>`}</td>
        <td>${u.createdAt ? fmtDate(ymd(new Date(u.createdAt))) : "-"}<br><span class="tiny muted">aktif ${ago(u.lastSeen)}</span></td></tr>`).join("")}</tbody></table></div>`),
      mount(r) { onAct(r, staffLogout);
        $("#q", r).oninput = (e) => { const q = e.target.value.toLowerCase(); r.querySelectorAll("#ut tbody tr").forEach((tr) => (tr.style.display = tr.dataset.s.includes(q) ? "" : "none")); };
        r.addEventListener("change", async (e) => {
          const s = e.target;
          if (s.dataset.role) {
            if (!(await confirmBox(`Ubah peran menjadi ${s.value}?`, "Peran menentukan data apa yang bisa dibuka akun ini.", "Ubah"))) { ctx.refreshRoute(); return; }
            await updateDoc(doc(db, "users", s.dataset.role), { role: s.value, roleChangedBy: uid(), roleChangedAt: Date.now() });
            await addDoc(collection(db, "accessLogs"), { subjectUid: s.dataset.role, viewer: uid(), viewerName: ctx.profile.displayName || "Admin", what: "mengubah peran menjadi " + s.value, at: Date.now() });
            toast("Peran diperbarui."); ctx.refreshRoute();
          } else if (s.dataset.comp !== undefined) {
            const st = staff.find((x) => x.id === s.value);
            let codeData = null;
            if (st) codeData = (await list(query(collection(db, "companionCodes"), where("uid", "==", st.id))))[0];
            await updateDoc(doc(db, "users", s.dataset.comp), st ? { companionId: st.id, companionName: codeData?.name || st.displayName || "Pendamping", companionOrg: codeData?.org || st.org || "", companionHours: codeData?.hours || "" } : { companionId: null, companionName: "", companionOrg: "", companionHours: "" });
            toast("Pendamping diperbarui. Pengguna bisa melihat dan mengubahnya di Privasi.");
          }
        });
      } };
  }

  if (tab === "laporan") {
    const [stats, users, claims, reqs, books, posts0] = await Promise.all([list(collection(db, "stats")), list(collection(db, "users")), list(collection(db, "claims")), list(collection(db, "requests")), list(collection(db, "bookings")), communityCounts()]);
    const p = location.hash.split("?")[1] || "";
    const posts = { total: posts0.total, month: () => posts0.byMonth[(new URLSearchParams(p).get("bulan") || ymd().slice(0, 7))] ?? "" }; const month = new URLSearchParams(p).get("bulan") || ymd().slice(0, 7);
    const inM = (t) => t && (typeof t === "number" ? ymd(new Date(t)) : String(t)).slice(0, 7) === month;
    const regs = users.filter((u) => u.role === "user");
    const C = [
      ["Pengguna terdaftar (kumulatif)", regs.length, regs.filter((u) => inM(u.createdAt)).length],
      ["Melakukan skrining risiko", stats.filter((s) => s.lastScreeningAt).length, stats.filter((s) => inM(s.lastScreeningAt)).length],
      ["Melaporkan hasil tes HIV", stats.filter((s) => s.lastTestDate).length, stats.filter((s) => inM(s.lastTestDate)).length],
      ["  · tes mandiri (HIVST)", stats.filter((s) => s.testMethod === "mandiri").length, stats.filter((s) => s.testMethod === "mandiri" && inM(s.lastTestDate)).length],
      ["Hasil reaktif dilaporkan", stats.filter((s) => s.everReactive).length, stats.filter((s) => inM(s.reactiveAt)).length],
      ["Memulai/melanjutkan ARV", stats.filter((s) => s.arvStart).length, stats.filter((s) => inM(s.arvStart)).length],
      ["Viral load tercatat", stats.filter((s) => s.vlDate).length, stats.filter((s) => inM(s.vlDate)).length],
      ["  · tersupresi/tidak terdeteksi", stats.filter((s) => s.vlSuppressed).length, stats.filter((s) => s.vlSuppressed && inM(s.vlDate)).length],
      ["PrEP aktif", stats.filter((s) => s.prepActive).length, stats.filter((s) => s.prepActive && inM(s.prepStart)).length],
      ["Aktif 30 hari terakhir", stats.filter((s) => s.lastSeen && Date.now() - s.lastSeen < 30 * 864e5).length, ""],
      ["Klaim Poin Sehat disetujui", claims.filter((c) => c.status === "disetujui").length, claims.filter((c) => c.status === "disetujui" && inM(c.reviewedAt || c.at)).length],
      ["Permintaan alat tes mandiri", reqs.filter((r) => r.type === "hivst").length, reqs.filter((r) => r.type === "hivst" && inM(r.at)).length],
      ["Notifikasi pasangan (via petugas)", reqs.filter((r) => r.type === "notif_pasangan").length, reqs.filter((r) => r.type === "notif_pasangan" && inM(r.at)).length],
      ["Laporan diskriminasi", reqs.filter((r) => r.type === "diskriminasi").length, reqs.filter((r) => r.type === "diskriminasi" && inM(r.at)).length],
      ["Janji layanan dibuat", books.length, books.filter((b) => inM(b.at)).length],
      ["Pesan di grup komunitas", posts.total, posts.month(month)]
    ];
    const byCity = {}; for (const s of stats) { const c = s.city || "(tidak diisi)"; byCity[c] = (byCity[c] || 0) + 1; }
    const small = (n) => (typeof n === "number" && n > 0 && n < 5 ? "<5" : n); // sel kecil disamarkan agar tidak bisa mengenali orang
    const kp = {}; for (const s of stats) for (const k of s.keyPop || []) kp[k] = (kp[k] || 0) + 1;
    return { wide: true, html: staffShell(ctx, "a-laporan", "Laporan agregat", `
      <div class="row" style="flex-wrap:wrap"><label class="small">Bulan <input class="in" type="month" id="bm" value="${month}" style="min-height:38px"></label>
        <button class="btn sm" data-act="csv">Unduh CSV</button><button class="btn sm gray" data-act="print">Cetak</button></div>
      <p class="small muted">Tanpa identitas. Angka 1–4 ditampilkan sebagai "&lt;5" untuk mencegah pengenalan individu. Angka berasal dari laporan mandiri pengguna dan verifikasi pendamping, bukan pengganti SIHA.</p>
      <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:60%">Indikator</th><th scope="col" style="width:20%">Kumulatif</th><th scope="col" style="width:20%">${month}</th></tr></thead><tbody>
      ${C.map(([l, a, b]) => `<tr><th scope="row" style="white-space:pre">${esc(l)}</th><td>${small(a)}</td><td>${small(b)}</td></tr>`).join("")}</tbody></table></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:14px">
      <section class="card"><b>Sebaran kota</b>${Object.entries(byCity).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<div class="between small"><span>${esc(c)}</span><b>${small(n)}</b></div>`).join("") || `<span class="small muted">Belum ada data.</span>`}</section>
      <section class="card"><b>Populasi kunci (dari skrining)</b>${Object.entries(kp).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<div class="between small"><span>${esc(c)}</span><b>${small(n)}</b></div>`).join("") || `<span class="small muted">Belum ada data.</span>`}</section></div>`),
      mount(r) { onAct(r, { ...staffLogout,
        csv: () => download(`temanii-laporan-${month}.csv`, csv([["Indikator", "Kumulatif", month], ...C.map(([l, a, b]) => [l.trim(), small(a), small(b)]), [], ["Kota", "Jumlah"], ...Object.entries(byCity).map(([c, n]) => [c, small(n)])]), "text/csv"),
        print: () => window.print() });
        $("#bm", r).onchange = (e) => ctx.go(`#/admin/laporan?bulan=${e.target.value}`); } };
  }

  // Moderasi (bawaan): laporan pesan grup komunitas. Isi pesan terenkripsi; admin bisa membacanya bila sudah anggota grup.
  const reports = sortBy((await list(query(collection(db, "reports"), where("status", "==", "baru")))), "at");
  const rooms = await listRooms(); const roomName = (id) => rooms.find((x) => x.id === id)?.name || id;
  const R = { identitas: "Membuka identitas orang", jualan: "Menjual obat atau iklan", kasar: "Kasar atau menghina", bahaya: "Info kesehatan berbahaya", lain: "Lainnya" };
  const items = await Promise.all(reports.filter((x) => x.roomId).map(async (x) => {
    const snap = await getDoc(doc(db, "rooms", x.roomId, "messages", x.msgId)).catch(() => null);
    if (!snap?.exists()) return { x, gone: true };
    const d = snap.data(); if (d.type === "deleted") return { x, gone: true };
    const [m] = await decryptRoom(x.roomId, [{ id: snap.id, data: () => d, metadata: {} }]).catch(() => [null]);
    return { x, d, text: m && !m.locked ? (m.img ? "📷 Foto" + (m.text ? " · " + m.text : "") : m.text) : null };
  }));
  return { wide: true, html: staffShell(ctx, "a-moderasi", "Moderasi komunitas", `
    <p class="small muted">Pesan grup dienkripsi end-to-end. Isi yang dilaporkan hanya tampil bila akunmu sudah menjadi anggota grup (otomatis saat membuka dasbor). Hapus pesan yang menghina, membuka identitas, berjualan, atau berisi info kesehatan berbahaya.</p>
    <h2>Laporan baru (${items.length})</h2>
    ${items.map(({ x, d, text, gone }) => `<div class="card soft" style="gap:8px"><div class="between small" style="flex-wrap:wrap"><b>${esc(roomName(x.roomId))}</b><span class="muted">${ago(x.at)}</span></div>
      <span class="small" style="color:var(--danger-ink)">Alasan: ${esc(R[x.reason] || x.reason)} · Pengirim: <b>${esc(x.senderName || "Anggota")}</b></span>
      ${gone ? `<span class="small muted">Pesan sudah dihapus.</span>` : text != null ? `<p style="background:#fff;border-radius:12px;padding:10px 12px;font-size:14px;white-space:pre-wrap">${esc(text)}</p>` : `<span class="small muted">🔒 Belum bisa dibaca: kunci grup belum diterima akun ini.</span>`}
      <div class="row" style="flex-wrap:wrap">${gone ? "" : `<button class="btn sm danger" data-act="del" data-room="${esc(x.roomId)}" data-msg="${esc(x.msgId)}" data-r="${esc(x.id)}">Hapus pesan</button>`}
        <a class="btn sm gray" href="#/ruang/${esc(x.roomId)}">Buka grup</a><button class="btn sm gray" data-act="keep" data-r="${esc(x.id)}">${gone ? "Tutup laporan" : "Tidak melanggar"}</button></div></div>`).join("") || `<p class="small muted">Tidak ada laporan baru.</p>`}`),
    mount(r) { staffBackground(ctx); onAct(r, { ...staffLogout,
      del: async (el) => { if (!(await confirmBox("Hapus pesan ini?", "Semua anggota akan melihat “Pesan ini dihapus moderator”.", "Hapus"))) return;
        await updateDoc(doc(db, "rooms", el.dataset.room, "messages", el.dataset.msg), { type: "deleted", delBy: "mod", modBy: uid(), ct: deleteField(), iv: deleteField(), media: deleteField(), reactions: deleteField(), delAt: Date.now() });
        await updateDoc(doc(db, "reports", el.dataset.r), { status: "ditindak", by: uid(), at2: Date.now() }); toast("Pesan dihapus."); ctx.refreshRoute(); },
      keep: async (el) => { await updateDoc(doc(db, "reports", el.dataset.r), { status: "ditolak", by: uid(), at2: Date.now() }); ctx.refreshRoute(); }
    }); } };
}

// Jumlah pesan grup (tanpa isi): total dan bulan berjalan, dihitung di server.
async function communityCounts() {
  const rooms = await listRooms().catch(() => []); const m = ymd().slice(0, 7);
  const start = new Date(m + "-01T00:00:00").getTime(), end = new Date(new Date(start).setMonth(new Date(start).getMonth() + 1)).getTime();
  let total = 0, month = 0;
  for (const r of rooms) {
    try { const col = collection(db, "rooms", r.id, "messages"); total += (await getCountFromServer(col)).data().count; month += (await getCountFromServer(query(col, where("at", ">=", start), where("at", "<", end)))).data().count; } catch { /* belum anggota */ }
  }
  return { total, byMonth: { [m]: month } };
}
