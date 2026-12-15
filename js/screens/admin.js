// Panel admin: moderasi komunitas, verifikasi poin dan hadiah, pengguna dan peran, konten, layanan, hadiah, permintaan, laporan agregat.
import { db, doc, collection, query, where, setDoc, updateDoc, deleteDoc, addDoc, list, sortBy, uid, listRooms } from "../store.js";
import { getDoc, deleteField, getCountFromServer } from "../firebase.js";
import { decryptRoom } from "../chatdata.js";
import { staffBackground } from "../bg.js";
import { esc, onAct, toast, modal, confirmBox, $ } from "../ui.js";
import { ago, fmtDate, ymd, download, csv } from "../util.js";
import { DEFAULTS } from "../defaults.js";
import { uploadPublicImage, deletePublicImage, hydrateImages, imgTag, linkInfo, fmtCount } from "../media.js";
import { staffShell, staffLogout } from "./staff.js";

// Skema formulir untuk koleksi yang dikelola admin. Jenis: area, number, bool, list, image, gallery, video, url, date, select:a|b, sep.
const TONE_OPT = "select:|rose|coral|plum|sage|amber|slate";
const SCHEMA = {
  highlights: { label: "Sorotan beranda (carousel)", title: "title", view: "info", fields: [["title", "Judul"], ["cat", "Label kecil, contoh Info, Tips, Fakta, Penting, Acara"], ["summary", "Ringkasan 1–2 kalimat (tampil di carousel)", "area"],
    ["active", "Tayang", "bool", true], ["order", "Urutan", "number"], ["start", "Mulai tayang (boleh kosong)", "date"], ["end", "Berhenti tayang (boleh kosong)", "date"], ["tone", "Warna latar bila tanpa gambar", TONE_OPT],
    ["—", "Media", "sep"], ["image", "Gambar", "image"], ["video", "Video: tautan YouTube (diputar di aplikasi) atau Instagram/TikTok/Facebook (kartu tautan)", "video"], ["link", "Tautan media sosial / situs (opsional)", "url"], ["linkLabel", "Teks tautan, contoh Lihat di Instagram"],
    ["—", "Isi & ajakan", "sep"], ["body", "Isi lengkap (markdown sederhana)", "area"], ["cta", "Teks tombol, contoh Skrining TB"], ["ctaLink", "Tujuan tombol: #/tb, #/pep, atau https://…"], ["contentId", "ID materi edukasi terkait (opsional)"],
    ["—", "Sumber", "sep"], ["source", "Nama sumber"], ["sourceUrl", "Tautan sumber asli", "url"]] },
  content: { label: "Edukasi", title: "title", view: "baca", fields: [["title", "Judul"], ["cat", "Kategori (Dasar, Pengobatan, Pencegahan, Hak, Keluarga, Psikososial, Rohani, Produktif)"], ["meta", "Keterangan singkat, contoh 3 menit"], ["summary", "Ringkasan (tampil di daftar dan saat dibagikan)", "area"], ["order", "Urutan", "number"], ["active", "Tayang", "bool", true],
    ["—", "Media", "sep"], ["cover", "Gambar sampul", "image"], ["video", "Video: tautan YouTube (diputar di aplikasi) atau Instagram/TikTok (kartu tautan)", "video"], ["gallery", "Galeri gambar", "gallery"],
    ["—", "Isi", "sep"], ["body", "Isi. Markdown sederhana: **tebal**, *miring*, - daftar, ## subjudul, [teks](https://…). Baris kosong = paragraf baru", "area"], ["links", "Tautan terkait, satu per baris: Label | https://… (Instagram, TikTok, YouTube, situs)", "area"],
    ["—", "Sumber", "sep"], ["source", "Nama sumber, contoh Kemenkes RI 2024"], ["sourceUrl", "Tautan sumber asli", "url"]] },
  quiz: { label: "Kuis mitos/fakta", title: "statement", fields: [["statement", "Pernyataan", "area"], ["answer", "Jawaban: mitos atau fakta"], ["explain", "Penjelasan", "area"]] },
  faq: { label: "Asisten (FAQ)", title: "q", fields: [["q", "Pertanyaan"], ["keywords", "Kata kunci, pisahkan koma", "list"], ["a", "Jawaban", "area"], ["source", "Sumber"], ["link", "Tautan di aplikasi, contoh #/obat"]] },
  rooms: { label: "Ruang komunitas", title: "name", fields: [["name", "Nama ruang"], ["desc", "Deskripsi"], ["order", "Urutan", "number"]] },
  services: { label: "Layanan", title: "name", fields: [["name", "Nama layanan"], ["type", "Jenis (Puskesmas, RS, Klinik, LSM, Hukum, Psikolog)"], ["city", "Kota"], ["address", "Alamat"], ["hours", "Jam buka"], ["phone", "Telepon"], ["lat", "Lintang", "number"], ["lng", "Bujur", "number"], ["friendly", "Ramah populasi kunci", "bool"], ["tags", "Layanan: tes, prep, pep, arv, ims, tb, kia, kondom, hivst, napza, hukum, psikolog", "list"]] },
  rewards: { label: "Hadiah", title: "name", fields: [["name", "Nama hadiah"], ["cost", "Poin", "number"], ["active", "Aktif", "bool", true]] },
  qol: { label: "Kuesioner kualitas hidup", title: "text", fields: [["text", "Pertanyaan", "area"], ["domain", "Domain"], ["order", "Urutan", "number"]] }
};
const imgRefs = (col, x) => SCHEMA[col].fields.flatMap(([k, , t]) => (t === "image" ? [x?.[k]] : t === "gallery" ? x?.[k] || [] : [])).filter((r) => String(r || "").startsWith("pm:"));

const prevHtml = (refs, k) => refs.filter(Boolean).map((ref) => `<span class="pv">${imgTag(ref, "")}<button type="button" data-rm="${esc(ref)}" data-k="${k}" aria-label="Hapus gambar">×</button></span>`).join("");
function formFor(col, item = {}) {
  const f = SCHEMA[col].fields.map(([k, l, t, def]) => {
    const v = item[k] ?? (item.id ? "" : def ?? "");
    if (t === "sep") return `<div class="fsep">${l}</div>`;
    if (t === "area") return `<label class="small">${l}<textarea class="in" name="${k}" rows="${k === "body" ? 8 : 3}">${esc(v)}</textarea></label>`;
    if (t === "bool") return `<label class="row small"><input type="checkbox" name="${k}" value="1" ${v ? "checked" : ""}> ${l}</label>`;
    if (t === "list") return `<label class="small">${l}<input class="in" name="${k}" value="${esc((v || []).join(", "))}"></label>`;
    if (t?.startsWith("select:")) return `<label class="small">${l}<select class="in" name="${k}">${t.slice(7).split("|").map((o) => `<option value="${o}" ${o === v ? "selected" : ""}>${o || "otomatis"}</option>`).join("")}</select></label>`;
    if (t === "image" || t === "gallery") {
      const refs = t === "gallery" ? v || [] : v ? [v] : [];
      return `<div class="up small" data-up="${k}" data-multi="${t === "gallery" ? 1 : ""}"><span>${l}</span><input type="hidden" name="${k}" value="${esc(refs.join("\n"))}">
        <div class="up-prev">${prevHtml(refs, k)}</div>
        <div class="up-row"><label class="btn sm gray" style="cursor:pointer">Unggah gambar<input type="file" accept="image/*" ${t === "gallery" ? "multiple" : ""} hidden data-file="${k}"></label>
        <input class="in" type="url" placeholder="atau tempel tautan gambar https://…" data-url="${k}"></div><span class="admin-hint">Dikompres otomatis (maks. ±650 KB), data lokasi foto dihapus. Pastikan tidak ada wajah atau identitas orang tanpa izin.</span></div>`;
    }
    if (t === "video") return `<label class="small">${l}<input class="in" type="url" name="${k}" value="${esc(v)}" placeholder="https://youtu.be/… atau https://www.instagram.com/reel/…"><span class="admin-hint" data-vinfo="${k}"></span></label>`;
    return `<label class="small">${l}<input class="in" name="${k}" ${t === "number" ? 'type="number" step="any"' : t === "date" ? 'type="date"' : t === "url" ? 'type="url" placeholder="https://…"' : ""} value="${esc(v)}"></label>`;
  }).join("");
  return `<form class="stack" style="max-height:78vh;overflow:auto"><h2>${item.id ? "Ubah" : "Tambah"} ${SCHEMA[col].label}</h2>
    ${item.id ? "" : `<label class="small">ID (huruf kecil dan tanda hubung, boleh kosong)<input class="in" name="__id" pattern="[a-z0-9-]*"></label>`}${f}
    <button class="btn" data-val="__form">Simpan</button></form>`;
}
// Unggahan gambar & pratinjau video di dalam formulir admin (didelegasikan, aktif selama dialog terbuka).
let upBound = false;
function bindUploads() {
  if (upBound) return; upBound = true;
  const setRefs = (box, refs) => { box.querySelector("input[type=hidden]").value = refs.join("\n"); box.querySelector(".up-prev").innerHTML = prevHtml(refs, box.dataset.up); hydrateImages(box); };
  const refsOf = (box) => box.querySelector("input[type=hidden]").value.split("\n").filter(Boolean);
  document.addEventListener("change", async (e) => {
    const inp = e.target.closest(".modal [data-file]"); if (!inp) return;
    const box = inp.closest("[data-up]"); const multi = !!box.dataset.multi;
    for (const f of [...inp.files].slice(0, multi ? 8 : 1)) {
      try { toast("Mengunggah gambar…"); const ref = await uploadPublicImage(f, uid()); setRefs(box, multi ? [...refsOf(box), ref] : [ref]); toast("Gambar siap. Jangan lupa Simpan."); }
      catch (err) { toast(err.message || "Gambar gagal diunggah."); }
    }
    inp.value = "";
  });
  document.addEventListener("keydown", (e) => {
    const u = e.target.closest?.(".modal [data-url]"); if (!u || e.key !== "Enter") return; e.preventDefault(); u.dispatchEvent(new Event("change", { bubbles: true }));
  });
  document.addEventListener("change", (e) => {
    const u = e.target.closest(".modal [data-url]"); if (!u) return;
    const box = u.closest("[data-up]"); const url = u.value.trim(); if (!/^https:\/\/\S+$/.test(url)) { if (url) toast("Tautan gambar harus diawali https://"); return; }
    setRefs(box, box.dataset.multi ? [...refsOf(box), url] : [url]); u.value = "";
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".modal [data-rm]"); if (!b) return; e.preventDefault();
    const box = b.closest("[data-up]"); setRefs(box, refsOf(box).filter((r) => r !== b.dataset.rm));
  });
  document.addEventListener("input", (e) => {
    const v = e.target.closest(".modal input[name=video]"); if (!v) return;
    const i = linkInfo(v.value); const h = v.parentElement.querySelector("[data-vinfo]");
    if (h) h.textContent = !v.value.trim() ? "" : !i ? "Tautan tidak dikenali." : i.kind === "yt" ? "✓ YouTube: diputar langsung di aplikasi (mode privasi)." : `✓ ${i.platform}: tampil sebagai kartu yang membuka ${i.platform}.`;
  });
}
function parse(col, v) {
  const out = {};
  for (const [k, , t] of SCHEMA[col].fields) {
    if (t === "sep") continue;
    const x = v[k];
    if (t === "number") { if (x !== "" && x != null) out[k] = Number(x); }
    else if (t === "bool") out[k] = x === "1";
    else if (t === "list") out[k] = String(x || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (t === "gallery") out[k] = String(x || "").split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 12);
    else if (t === "url" || t === "video") { const u = String(x || "").trim(); out[k] = /^https?:\/\//.test(u) ? u : ""; }
    else out[k] = String(x || "").trim();
  }
  if ("summary" in out || "body" in out) out.updatedAt = Date.now();
  return out;
}

// Isi pratinjau gambar di dialog yang baru terbuka.
function openPreview() { const t = setTimeout(() => document.querySelectorAll(".modal [data-up]").forEach(hydrateImages), 60); return () => clearTimeout(t); }

async function crud(ctx, cols, active, title, intro = "") {
  const data = {}; for (const c of cols) data[c] = await list(collection(db, c));
  bindUploads();
  const stats = cols.some((c) => SCHEMA[c].view) ? Object.fromEntries((await list(collection(db, "contentStats")).catch(() => [])).map((x) => [x.id, x])) : {};
  const statOf = (c, x) => { if (!SCHEMA[c].view) return ""; const s = stats[(c === "highlights" ? "s-" : "") + x.id] || {}; return `<br><span class="tiny muted">${fmtCount(s.reads || 0)} dibaca · ${fmtCount(s.shares || 0)} dibagikan${x.video ? " · ▶ video" : ""}${x.cover || x.image ? " · 🖼" : ""}</span>`; };
  const body = cols.map((c) => `<section class="card"><div class="between" style="flex-wrap:wrap;gap:8px"><b>${SCHEMA[c].label} (${data[c].length})</b><div class="row" style="flex-wrap:wrap">
      ${!data[c].length && DEFAULTS[c]?.length ? `<button class="btn sm gray" data-act="seed" data-col="${c}">Impor contoh bawaan</button>` : ""}${SCHEMA[c].view ? `<button class="btn sm gray" data-act="gc">Bersihkan gambar</button>` : ""}<button class="btn sm" data-act="add" data-col="${c}">Tambah</button></div></div>
      ${!data[c].length ? `<span class="small muted">Belum ada di server. Aplikasi memakai contoh bawaan sampai kamu menambah data.</span>` : ""}
      <div class="tbl-wrap"><table class="t"><tbody>${sortBy(data[c], "order", 1).map((x) => `<tr><td style="width:70%">${esc(String(x[SCHEMA[c].title] || x.id).slice(0, 120))}${x.active === false ? ` <span class="badge">nonaktif</span>` : ""}${c === "services" && /^\[/.test(x.name || "") ? ` <span class="badge warn">contoh</span>` : ""}${statOf(c, x)}</td>
        <td><div class="row">${SCHEMA[c].view ? `<a class="btn sm gray" href="#/${SCHEMA[c].view}/${esc(x.id)}" target="_blank" rel="noopener">Lihat</a>` : ""}<button class="btn sm gray" data-act="edit" data-col="${c}" data-id="${esc(x.id)}">Ubah</button><button class="btn sm gray" data-act="del" data-col="${c}" data-id="${esc(x.id)}">Hapus</button></div></td></tr>`).join("")}</tbody></table></div></section>`).join("");
  return { wide: true, html: staffShell(ctx, active, title, (intro ? `<p class="small muted">${intro}</p>` : "") + body),
    mount(r) { onAct(r, { ...staffLogout,
      add: async (el) => { const c = el.dataset.col; const pv = openPreview(); const v = await modal(formFor(c)); pv(); if (!v) return; const d = parse(c, v);
        if (v.__id) await setDoc(doc(db, c, v.__id), d); else await addDoc(collection(db, c), d); toast("Tersimpan."); ctx.refreshRoute(); },
      edit: async (el) => { const c = el.dataset.col; const it = data[c].find((x) => x.id === el.dataset.id); const pv = openPreview(); const v = await modal(formFor(c, it)); pv(); if (!v) return;
        const d = parse(c, v); await setDoc(doc(db, c, it.id), d);
        const keep = new Set(imgRefs(c, d)); imgRefs(c, it).filter((r) => !keep.has(r)).forEach(deletePublicImage);
        toast("Tersimpan."); ctx.refreshRoute(); },
      del: async (el) => { if (!(await confirmBox("Hapus data ini?", "Data yang dihapus tidak bisa dikembalikan.", "Hapus"))) return;
        const c = el.dataset.col, it = data[c].find((x) => x.id === el.dataset.id);
        await deleteDoc(doc(db, c, el.dataset.id)); imgRefs(c, it).forEach(deletePublicImage); ctx.refreshRoute(); },
      gc: async () => { // gambar yang diunggah tapi tidak dipakai (misalnya formulir dibatalkan)
        const used = new Set(); for (const c of ["content", "highlights"]) for (const x of await list(collection(db, c))) imgRefs(c, x).forEach((r) => used.add(r));
        const all = await list(collection(db, "pubmedia")); const orphan = all.filter((m) => !used.has("pm:" + m.id) && Date.now() - (m.at || 0) > 864e5);
        if (!orphan.length) return toast("Tidak ada gambar yang tak terpakai.");
        if (!(await confirmBox(`Hapus ${orphan.length} gambar tak terpakai?`, "Gambar yang tidak dipakai materi atau sorotan mana pun (lebih dari 1 hari).", "Hapus"))) return;
        for (const m of orphan) await deleteDoc(doc(db, "pubmedia", m.id)); toast("Dibersihkan.");
      },
      seed: async (el) => { const c = el.dataset.col; for (const x of DEFAULTS[c]) { const { id, ...d } = x; await setDoc(doc(db, c, id), d); } toast("Contoh bawaan diimpor."); ctx.refreshRoute(); }
    }); } };
}

export async function admin(ctx, [tab = "moderasi", ...rest]) {
  ctx.refreshRoute = () => ctx.go(location.hash);
  if (tab === "mitra") return (await import("./adminpremium.js")).mitraAdmin(ctx, rest[0]);
  if (tab === "tarif") return (await import("./adminpremium.js")).tarifAdmin(ctx);
  if (tab === "keuangan") return (await import("./adminpremium.js")).keuanganAdmin(ctx);
  if (tab === "sorotan") return crud(ctx, ["highlights"], "a-sorotan", "Sorotan beranda", "Kartu info & tips yang berputar di beranda pengguna. Bisa berisi gambar, video YouTube, atau tautan Instagram/TikTok. Materi tampil setelah disimpan, jadi telaah dulu bersama tim klinis.");
  if (tab === "konten") return crud(ctx, ["content", "quiz", "faq", "rooms", "qol"], "a-konten", "Konten", "Materi edukasi bisa dibagikan pengguna lewat tautan publik (terbaca tanpa masuk). Semua konten tampil setelah disimpan. Pastikan sudah ditelaah tim klinis.");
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
