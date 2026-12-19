// Panel admin: moderasi komunitas, verifikasi poin dan hadiah, pengguna dan peran, konten, layanan, hadiah, permintaan, laporan agregat.
import { db, doc, collection, query, where, setDoc, updateDoc, deleteDoc, addDoc, list, sortBy, uid, listRooms } from "../store.js";
import { getDoc, deleteField, getCountFromServer } from "../firebase.js";
import { decryptRoom } from "../chatdata.js";
import { staffBackground } from "../bg.js";
import { esc, onAct, toast, modal, confirmBox, ico, $ } from "../ui.js";
import { writeBatch } from "../firebase.js";
import { servicesToXlsx, parseServices, PACK, packSig, TAGS, KINDS } from "../directory.js";
import { XLSX_MIME } from "../xlsx.js";
import { uploadAudio, deleteAudio, recordAudio } from "../voice.js";
import { ago, fmtDate, ymd, download, csv } from "../util.js";
import { DEFAULTS } from "../defaults.js";
import { uploadPublicImage, deletePublicImage, hydrateImages, imgTag, linkInfo, fmtCount } from "../media.js";
import { staffShell, staffLogout } from "./staff.js";

// Skema formulir untuk koleksi yang dikelola admin. Jenis: area, number, bool, list, image, gallery, video, url, date, select:a|b, sep.
const TONE_OPT = "select:|rose|coral|plum|sage|amber|slate";
const SCHEMA = {
  highlights: { label: "Sorotan beranda (carousel)", title: "title", view: "info", fields: [["title", "Judul"], ["cat", "Label kecil, contoh Info, Tips, Fakta, Penting, Acara"], ["summary", "Ringkasan 1–2 kalimat (tampil di carousel)", "area"],
    ["active", "Tayang", "bool", true], ["order", "Urutan", "number"], ["start", "Mulai tayang (boleh kosong)", "date"], ["end", "Berhenti tayang (boleh kosong)", "date"], ["tone", "Warna latar bila tanpa gambar", TONE_OPT],
    ["—", "Media", "sep"], ["image", "Gambar", "image"], ["video", "Video: tautan YouTube (diputar di aplikasi) atau Instagram/TikTok/Facebook (kartu tautan)", "video"], ["audio", "Rekaman suara (dibacakan manusia)", "audio"], ["link", "Tautan media sosial / situs (opsional)", "url"], ["linkLabel", "Teks tautan, contoh Lihat di Instagram"],
    ["—", "Isi & ajakan", "sep"], ["body", "Isi lengkap (markdown sederhana)", "area"], ["cta", "Teks tombol, contoh Skrining TB"], ["ctaLink", "Tujuan tombol: #/tb, #/pep, atau https://…"], ["contentId", "ID materi edukasi terkait (opsional)"],
    ["—", "Sumber", "sep"], ["source", "Nama sumber"], ["sourceUrl", "Tautan sumber asli", "url"]] },
  content: { label: "Edukasi", title: "title", view: "baca", fields: [["title", "Judul"], ["cat", "Kategori (Dasar, Pengobatan, Pencegahan, Hak, Keluarga, Psikososial, Rohani, Produktif)"], ["meta", "Keterangan singkat, contoh 3 menit"], ["summary", "Ringkasan (tampil di daftar dan saat dibagikan)", "area"], ["order", "Urutan", "number"], ["active", "Tayang", "bool", true],
    ["—", "Media", "sep"], ["cover", "Gambar sampul", "image"], ["video", "Video: tautan YouTube (diputar di aplikasi) atau Instagram/TikTok (kartu tautan)", "video"], ["gallery", "Galeri gambar", "gallery"], ["audio", "Rekaman suara (dibacakan manusia)", "audio"],
    ["—", "Isi", "sep"], ["body", "Isi. Markdown sederhana: **tebal**, *miring*, - daftar, ## subjudul, [teks](https://…). Baris kosong = paragraf baru", "area"], ["links", "Tautan terkait, satu per baris: Label | https://… (Instagram, TikTok, YouTube, situs)", "area"],
    ["—", "Sumber", "sep"], ["source", "Nama sumber, contoh Kemenkes RI 2024"], ["sourceUrl", "Tautan sumber asli", "url"]] },
  quiz: { label: "Kuis mitos/fakta", title: "statement", fields: [["statement", "Pernyataan", "area"], ["answer", "Jawaban: mitos atau fakta"], ["explain", "Penjelasan", "area"]] },
  faq: { label: "Asisten (FAQ)", title: "q", fields: [["q", "Pertanyaan"], ["keywords", "Kata kunci, pisahkan koma", "list"], ["a", "Jawaban", "area"], ["source", "Sumber"], ["link", "Tautan di aplikasi, contoh #/obat"]] },
  rooms: { label: "Ruang komunitas", title: "name", fields: [["name", "Nama ruang"], ["desc", "Deskripsi"], ["order", "Urutan", "number"]] },
  services: { label: "Layanan", title: "name", fields: [["name", "Nama layanan"], ["type", "Jenis", "select:" + ["", ...KINDS].join("|")], ["province", "Provinsi"], ["city", "Kota/Kabupaten"], ["address", "Alamat"], ["hours", "Jam buka"], ["phone", "Telepon"], ["lat", "Lintang, contoh -8.6705", "number"], ["lng", "Bujur, contoh 115.2126", "number"], ["active", "Tampilkan ke pengguna", "bool", true], ["friendly", "Ramah populasi kunci", "bool"], ["tags", "Layanan: " + TAGS.map((t) => t[0]).join(", "), "list"]] },
  rewards: { label: "Hadiah", title: "name", fields: [["name", "Nama hadiah"], ["cost", "Poin", "number"], ["active", "Aktif", "bool", true]] },
  qol: { label: "Kuesioner kualitas hidup", title: "text", fields: [["text", "Pertanyaan", "area"], ["domain", "Domain"], ["order", "Urutan", "number"]] }
};
// Kolom yang punya versi Inggris (opsional). Disimpan sebagai <kolom>_en; pengguna berbahasa Inggris melihatnya otomatis.
const EN_OF = { highlights: ["title", "cat", "summary", "body", "cta", "linkLabel"], content: ["title", "cat", "meta", "summary", "body"], quiz: ["statement", "explain"], faq: ["q", "a"], rooms: ["name", "desc"], rewards: ["name"], qol: ["text"] };
for (const [c, ks] of Object.entries(EN_OF)) SCHEMA[c].en = ks.map((k) => { const f = SCHEMA[c].fields.find((x) => x[0] === k); return [k + "_en", f[1].split(/[,(:.]/)[0].trim(), f[2] === "area" ? "area" : undefined]; });
const fieldsOf = (c) => [...SCHEMA[c].fields, ...(SCHEMA[c].en || [])];
const imgRefs = (col, x) => SCHEMA[col].fields.flatMap(([k, , t]) => (t === "image" ? [x?.[k]] : t === "gallery" ? x?.[k] || [] : [])).filter((r) => String(r || "").startsWith("pm:"));

const prevHtml = (refs, k) => refs.filter(Boolean).map((ref) => `<span class="pv">${imgTag(ref, "")}<button type="button" data-rm="${esc(ref)}" data-k="${k}" aria-label="Hapus gambar">×</button></span>`).join("");
function formFor(col, item = {}) {
  const draw = ([k, l, t, def]) => {
    const v = item[k] ?? (item.id ? (t === "bool" ? def ?? "" : "") : def ?? ""); // data lama tanpa kolom "Tayang" dianggap tayang
    if (t === "sep") return `<div class="fsep">${l}</div>`;
    if (t === "area") return `<label class="small">${l}<textarea class="in" name="${k}" rows="${k.startsWith("body") ? 8 : 3}">${esc(v)}</textarea></label>`;
    if (t === "bool") return `<label class="row small"><input type="checkbox" name="${k}" value="1" ${v ? "checked" : ""}> ${l}</label>`;
    if (t === "list") return `<label class="small">${l}<input class="in" name="${k}" value="${esc((v || []).join(", "))}"></label>`;
    if (t?.startsWith("select:")) return `<label class="small">${l}<select class="in" name="${k}">${t.slice(7).split("|").concat(v && !t.slice(7).split("|").includes(v) ? [v] : []).map((o) => `<option value="${esc(o)}" ${o === v ? "selected" : ""}>${o || (k === "tone" ? "otomatis" : "Pilih…")}</option>`).join("")}</select></label>`;
    if (t === "image" || t === "gallery") {
      const refs = t === "gallery" ? v || [] : v ? [v] : [];
      return `<div class="up small" data-up="${k}" data-multi="${t === "gallery" ? 1 : ""}"><span>${l}</span><input type="hidden" name="${k}" value="${esc(refs.join("\n"))}">
        <div class="up-prev">${prevHtml(refs, k)}</div>
        <div class="up-row"><label class="btn sm gray" style="cursor:pointer">Unggah gambar<input type="file" accept="image/*" ${t === "gallery" ? "multiple" : ""} hidden data-file="${k}"></label>
        <input class="in" type="url" placeholder="atau tempel tautan gambar https://…" data-url="${k}"></div><span class="admin-hint">Dikompres otomatis (maks. ±650 KB), data lokasi foto dihapus. Pastikan tidak ada wajah atau identitas orang tanpa izin.</span></div>`;
    }
    if (t === "audio") return `<div class="up small" data-au="${k}"><span>${l}</span><input type="hidden" name="${k}" value="${esc(v)}"><span data-aus>${v ? "Rekaman tersimpan" : "Belum ada rekaman"}</span><div class="up-row"><button type="button" class="btn sm gray" data-aurec>${ico("mic")} Rekam langsung</button><label class="btn sm gray" style="cursor:pointer">${ico("upload")} Unggah audio<input type="file" accept="audio/*" hidden data-aufile></label><button type="button" class="btn sm gray" data-audel ${v ? "" : "hidden"}>Hapus</button></div><span class="admin-hint">MP3 atau M4A, maks. 3 MB (±6 menit pada 64 kbps). Rekaman suara manusia dipakai untuk tombol Dengarkan, menggantikan suara HP. Pastikan pembaca memberi izin.</span></div>`;
    if (t === "video") return `<label class="small">${l}<input class="in" type="url" name="${k}" value="${esc(v)}" placeholder="https://youtu.be/… atau https://www.instagram.com/reel/…"><span class="admin-hint" data-vinfo="${k}"></span></label>`;
    return `<label class="small">${l}<input class="in" name="${k}" ${t === "number" ? 'type="number" step="any"' : t === "date" ? 'type="date"' : t === "url" ? 'type="url" placeholder="https://…"' : ""} value="${esc(v)}"></label>`;
  }, en = SCHEMA[col].en || [], f = SCHEMA[col].fields.map(draw).join("") + (en.length ? `<details ${en.some(([k]) => item[k]) ? "open" : ""}><summary class="fsep" style="cursor:pointer">Versi Inggris (opsional)</summary><span class="admin-hint">Kosongkan bila belum ada; pengguna berbahasa Inggris tetap melihat versi Indonesianya.</span><div class="stack">${en.map(draw).join("")}</div></details>` : "");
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
  // Rekaman suara materi
  const auSet = (box, ref, msg) => { box.querySelector("input[type=hidden]").value = ref; box.querySelector("[data-aus]").textContent = msg; box.querySelector("[data-audel]").hidden = !ref; };
  const auUp = async (box, blob) => { auSet(box, box.querySelector("input[type=hidden]").value, "Mengunggah…"); try { const ref = await uploadAudio(blob, uid()); auSet(box, ref, "Rekaman siap. Jangan lupa Simpan."); } catch (err) { auSet(box, box.querySelector("input[type=hidden]").value, err.message || "Gagal mengunggah."); } };
  document.addEventListener("change", (e) => { const i = e.target.closest(".modal [data-aufile]"); if (i?.files[0]) { auUp(i.closest("[data-au]"), i.files[0]); i.value = ""; } });
  document.addEventListener("click", async (e) => { const box = e.target.closest(".modal [data-au]"); if (!box) return;
    if (e.target.closest("[data-audel]")) return auSet(box, "", "Rekaman dilepas. Jangan lupa Simpan.");
    const b = e.target.closest("[data-aurec]"); if (!b) return; if (box._rec) { box._rec.stop(); return; }
    try { const rec = await recordAudio((sec) => { box.querySelector("[data-aus]").textContent = `Merekam ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`; }); box._rec = rec; b.textContent = "Selesai merekam"; const blob = await rec.done; box._rec = null; b.innerHTML = `${ico("mic")} Rekam ulang`; await auUp(box, blob); } catch (err) { box._rec = null; toast(err.message || "Mikrofon tidak bisa dipakai."); } });
  document.addEventListener("input", (e) => {
    const v = e.target.closest(".modal input[name=video]"); if (!v) return;
    const i = linkInfo(v.value); const h = v.parentElement.querySelector("[data-vinfo]");
    if (h) h.textContent = !v.value.trim() ? "" : !i ? "Tautan tidak dikenali." : i.kind === "yt" ? "YouTube: diputar langsung di aplikasi (mode privasi)." : `${i.platform}: tampil sebagai kartu yang membuka ${i.platform}.`;
  });
}
function parse(col, v) {
  const out = {};
  for (const [k, , t] of fieldsOf(col)) {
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

/** Terbitkan direktori sebagai paket hemat kuota. Dilewati bila isinya sama dengan terbitan terakhir. */
export async function publishServices(rows, force = false) {
  const meta = (await getDoc(doc(db, "servicePacks", "p0")).catch(() => null))?.data?.(), sig = packSig(rows); if (!force && meta?.sig === sig) return false;
  const packs = []; for (let i = 0; i < Math.max(1, rows.length); i += PACK) packs.push(rows.slice(i, i + PACK).map((x) => JSON.parse(JSON.stringify(x))));
  const old = (await list(collection(db, "servicePacks"))).map((p) => p.id), b = writeBatch(db); packs.forEach((items, i) => b.set(doc(db, "servicePacks", "p" + i), { items, ...(i === 0 ? { sig, n: rows.length, at: Date.now() } : {}) }));
  old.filter((id) => Number(id.slice(1)) >= packs.length).forEach((id) => b.delete(doc(db, "servicePacks", id))); await b.commit(); return true;
}
async function afterServices(c) { if (c === "services") await publishServices(await list(collection(db, "services"))).catch((e) => { console.warn(e); toast("Data tersimpan, tetapi belum terbit ke pengguna. Buka ulang halaman ini."); }); }
async function layananAdmin(ctx) {
  const base = await crud(ctx, ["services"], "a-layanan", "Direktori layanan", "Layanan tampil di menu Cari layanan. Ganti semua data contoh bertanda [ ] dengan layanan nyata yang sudah dikonfirmasi."), rows = base.data.services; let parsed = null;
  if (rows.length) publishServices(rows).catch(() => {}); const noCo = rows.filter((x) => !Number.isFinite(x.lat) || !Number.isFinite(x.lng)).length;
  const box = `<section class="card" id="bulk"><b>Unggah banyak layanan lewat Excel</b><ol class="small" style="margin:0;padding-left:18px;line-height:1.6"><li>Unduh templat, lalu isi satu baris untuk satu layanan. Petunjuk ada di lembar kedua.</li><li>Unggah berkasnya di sini. Data diperiksa dulu dan belum disimpan.</li><li>Tinjau hasilnya, lalu simpan.</li></ol>
      <div class="row" style="flex-wrap:wrap"><button class="btn sm gray" data-act="tpl">${ico("download")} Unduh templat kosong</button>${rows.length ? `<button class="btn sm gray" data-act="exp">${ico("download")} Unduh direktori saat ini (${rows.length})</button>` : ""}<button class="btn sm" data-act="pick">${ico("upload")} Unggah Excel</button><input type="file" id="bf" accept=".xlsx,.csv" hidden></div>${noCo ? `<span class="admin-hint">${noCo} layanan belum punya koordinat, jadi tidak ikut diurutkan berdasarkan jarak.</span>` : ""}<div id="bp" class="stack"></div></section><label class="sr" for="sq">Cari layanan</label><input class="in" id="sq" placeholder="Cari di daftar layanan" style="max-width:360px">`;
  base.html = base.html.replace("<!--top-->", box); const m = base.mount;
  const ST = { baru: ["Baru", "good"], ubah: ["Diperbarui", ""], galat: ["Perlu diperbaiki", "danger"] };
  const prev = () => { const n = (s) => parsed.filter((x) => x.status === s).length, ok = n("baru") + n("ubah"), ord = [...parsed].sort((a, b) => (a.status === "galat" ? 0 : a.warns.length ? 1 : 2) - (b.status === "galat" ? 0 : b.warns.length ? 1 : 2)); return `<div class="row" style="flex-wrap:wrap"><span class="badge good">${n("baru")} baru</span><span class="badge">${n("ubah")} diperbarui</span>${n("galat") ? `<span class="badge danger">${n("galat")} perlu diperbaiki, tidak disimpan</span>` : ""}</div>
      <div class="tbl-wrap" style="max-height:46vh;overflow:auto"><table class="t"><thead><tr><th scope="col">Baris</th><th scope="col">Layanan</th><th scope="col">Status</th><th scope="col">Catatan</th></tr></thead><tbody>${ord.slice(0, 200).map((x) => `<tr><td data-label="Baris">${x.n}</td><td data-label="Layanan"><b>${esc(x.data.name || "-")}</b><br><span class="tiny muted">${esc(x.data.city)} · ${x.data.tags.length} layanan</span></td><td data-label="Status"><span class="badge ${ST[x.status][1]}">${ST[x.status][0]}</span></td><td data-label="Catatan"><span class="small" style="color:${x.errors.length ? "var(--danger-ink)" : "var(--muted)"}">${esc([...x.errors, ...x.warns].join("; ") || "-")}</span></td></tr>`).join("")}</tbody></table></div>${parsed.length > 200 ? `<span class="tiny muted">Menampilkan 200 dari ${parsed.length} baris; yang bermasalah di atas.</span>` : ""}<div class="row"><button class="btn sm" data-act="bsave" ${ok ? "" : "disabled"}>Simpan ${ok} layanan</button><button class="btn sm gray" data-act="bcancel">Batal</button></div>`; };
  base.mount = (r) => { m(r); $("#sq", r).oninput = (e) => { const q = e.target.value.toLowerCase(); r.querySelectorAll("tr[data-srv]").forEach((t) => (t.hidden = !t.textContent.toLowerCase().includes(q))); };
    $("#bf", r).onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; $("#bp", r).innerHTML = `<span class="small muted">Membaca ${esc(f.name)}…</span>`; try { parsed = await parseServices(f, rows); if (!parsed.length) throw new Error("Belum ada baris yang terisi di lembar Layanan."); $("#bp", r).innerHTML = prev(); } catch (x) { console.warn(x); $("#bp", r).innerHTML = `<div class="card danger"><span class="small">${esc(x.message || "Berkas tidak bisa dibaca.")}</span></div>`; } };
    onAct(r, { tpl: () => download("templat-direktori-layanan.xlsx", servicesToXlsx([]), XLSX_MIME), exp: () => download(`direktori-layanan-${ymd()}.xlsx`, servicesToXlsx(rows), XLSX_MIME), pick: () => $("#bf", r).click(), bcancel: () => { parsed = null; $("#bp", r).innerHTML = ""; },
      bsave: async (el) => { const ok = parsed.filter((x) => x.status !== "galat"); el.disabled = true; el.textContent = "Menyimpan…"; try { for (let i = 0; i < ok.length; i += 400) { const b = writeBatch(db); for (const x of ok.slice(i, i + 400)) { const ref = x.id ? doc(db, "services", x.id) : doc(collection(db, "services")); x.id = ref.id; b.set(ref, { ...x.data, updatedAt: Date.now() }, { merge: true }); } await b.commit(); }
          await afterServices("services"); toast(`${ok.length} layanan tersimpan dan sudah tampil untuk pengguna.`, 4000); ctx.refreshRoute(); } catch (x) { console.error(x); toast("Sebagian data gagal disimpan. Coba unggah lagi; data yang sama tidak akan dobel.", 5000); el.disabled = false; el.textContent = "Coba lagi"; } } }); };
  return base;
}

async function crud(ctx, cols, active, title, intro = "") {
  const data = {}; for (const c of cols) data[c] = await list(collection(db, c));
  bindUploads();
  const stats = cols.some((c) => SCHEMA[c].view) ? Object.fromEntries((await list(collection(db, "contentStats")).catch(() => [])).map((x) => [x.id, x])) : {};
  const statOf = (c, x) => { if (!SCHEMA[c].view) return ""; const s = stats[(c === "highlights" ? "s-" : "") + x.id] || {}; return `<br><span class="tiny muted">${fmtCount(s.reads || 0)} dibaca · ${fmtCount(s.shares || 0)} dibagikan${x.video ? " · video" : ""}${x.cover || x.image ? " · gambar" : ""}</span>`; };
  const body = cols.map((c) => `<section class="card"><div class="between" style="flex-wrap:wrap;gap:8px"><b>${SCHEMA[c].label} (${data[c].length})</b><div class="row" style="flex-wrap:wrap">
      ${!data[c].length && DEFAULTS[c]?.length ? `<button class="btn sm gray" data-act="seed" data-col="${c}">Impor contoh bawaan</button>` : ""}${SCHEMA[c].view ? `<button class="btn sm gray" data-act="gc">Bersihkan gambar</button>` : ""}<button class="btn sm" data-act="add" data-col="${c}">Tambah</button></div></div>
      ${!data[c].length ? `<span class="small muted">Belum ada di server. Aplikasi memakai contoh bawaan sampai kamu menambah data.</span>` : ""}
      <div class="tbl-wrap"><table class="t"><tbody>${sortBy(data[c], "order", 1).map((x) => `<tr ${c === "services" ? "data-srv" : ""}><td style="width:70%">${esc(String(x[SCHEMA[c].title] || x.id).slice(0, 120))}${x.active === false ? ` <span class="badge">nonaktif</span>` : ""}${c === "services" && /^\[/.test(x.name || "") ? ` <span class="badge warn">contoh</span>` : ""}${statOf(c, x)}</td>
        <td><div class="row">${SCHEMA[c].view ? `<a class="btn sm gray" href="#/${SCHEMA[c].view}/${esc(x.id)}" target="_blank" rel="noopener">Lihat</a>` : ""}<button class="btn sm gray" data-act="edit" data-col="${c}" data-id="${esc(x.id)}">Ubah</button><button class="btn sm gray" data-act="del" data-col="${c}" data-id="${esc(x.id)}">Hapus</button></div></td></tr>`).join("")}</tbody></table></div></section>`).join("");
  return { wide: true, data, html: staffShell(ctx, active, title, (intro ? `<p class="small muted">${intro}</p>` : "") + "<!--top-->" + body),
    mount(r) { onAct(r, { ...staffLogout,
      add: async (el) => { const c = el.dataset.col; const pv = openPreview(); const v = await modal(formFor(c)); pv(); if (!v) return; const d = parse(c, v);
        if (v.__id) await setDoc(doc(db, c, v.__id), d); else await addDoc(collection(db, c), d); await afterServices(c); toast("Tersimpan."); ctx.refreshRoute(); },
      edit: async (el) => { const c = el.dataset.col; const it = data[c].find((x) => x.id === el.dataset.id); const pv = openPreview(); const v = await modal(formFor(c, it)); pv(); if (!v) return;
        const d = parse(c, v); await setDoc(doc(db, c, it.id), d);
        const keep = new Set(imgRefs(c, d)); imgRefs(c, it).filter((r) => !keep.has(r)).forEach(deletePublicImage); if (it.audio && it.audio !== d.audio) deleteAudio(it.audio); await afterServices(c);
        toast("Tersimpan."); ctx.refreshRoute(); },
      del: async (el) => { if (!(await confirmBox("Hapus data ini?", "Data yang dihapus tidak bisa dikembalikan.", "Hapus"))) return;
        const c = el.dataset.col, it = data[c].find((x) => x.id === el.dataset.id);
        await deleteDoc(doc(db, c, el.dataset.id)); imgRefs(c, it).forEach(deletePublicImage); if (it.audio) deleteAudio(it.audio); await afterServices(c); ctx.refreshRoute(); },
      gc: async () => { // gambar yang diunggah tapi tidak dipakai (misalnya formulir dibatalkan)
        const used = new Set(); for (const c of ["content", "highlights"]) for (const x of await list(collection(db, c))) { imgRefs(c, x).forEach((r) => used.add(r)); for (const a of String(x.audio || "").startsWith("pa:") ? x.audio.slice(3).split("|")[0].split(",") : []) used.add("pm:" + a); }
        const all = await list(collection(db, "pubmedia")); const orphan = all.filter((m) => !used.has("pm:" + m.id) && Date.now() - (m.at || 0) > 864e5);
        if (!orphan.length) return toast("Tidak ada gambar yang tak terpakai.");
        if (!(await confirmBox(`Hapus ${orphan.length} gambar tak terpakai?`, "Gambar yang tidak dipakai materi atau sorotan mana pun (lebih dari 1 hari).", "Hapus"))) return;
        for (const m of orphan) await deleteDoc(doc(db, "pubmedia", m.id)); toast("Dibersihkan.");
      },
      seed: async (el) => { const c = el.dataset.col; for (const x of DEFAULTS[c]) { const { id, ...d } = x; await setDoc(doc(db, c, id), d); } await afterServices(c); toast("Contoh bawaan diimpor."); ctx.refreshRoute(); }
    }); } };
}

/** Status PrEP LEN berubah cepat, jadi teksnya dikelola admin dan bukan ditulis mati di kode. */
async function withLen(ctx, base) {
  const { LEN_STATUS } = await import("./prevention.js"), cur = { ...LEN_STATUS, ...((await getDoc(doc(db, "settings", "len")).catch(() => null))?.data?.() || {}) }, m = base.mount;
  base.html = base.html.replace("<!--top-->", `<details class="card"><summary><b>Status PrEP LEN (suntik 6 bulanan)</b> <span class="small muted">· diperbarui ${esc(cur.date || "-")}</span></summary><form id="lenf" class="stack" style="padding-top:10px"><label class="small">Label singkat<input class="in" name="label" maxlength="40" value="${esc(cur.label)}"></label><label class="small">Penjelasan ketersediaan<textarea class="in" name="text" rows="4" maxlength="800">${esc(cur.text)}</textarea></label><div class="grid2"><label class="small">Sumber<input class="in" name="source" maxlength="80" value="${esc(cur.source)}"></label><label class="small">Tautan sumber<input class="in" name="url" type="url" value="${esc(cur.url)}"></label></div><button class="btn sm" type="submit">Simpan status</button></form></details>`);
  base.mount = (r) => { m(r); $("#lenf", r).onsubmit = async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); if (v.url && !/^https:\/\//.test(v.url)) return toast("Tautan harus diawali https://"); try { await setDoc(doc(db, "settings", "len"), { ...v, date: ymd() }); toast("Status PrEP LEN diperbarui."); } catch { toast("Gagal menyimpan."); } }; };
  return base;
}

export async function admin(ctx, [tab = "moderasi", ...rest]) {
  ctx.refreshRoute = () => ctx.go(location.hash);
  if (["pengumuman", "fasyankes", "pendamping", "ulasan"].includes(tab)) return (await import("./adminext.js")).adminExt(ctx, tab, rest);
  if (tab === "mitra") return (await import("./adminpremium.js")).mitraAdmin(ctx, rest[0]);
  if (tab === "tarif") return (await import("./adminpremium.js")).tarifAdmin(ctx);
  if (tab === "keuangan") return (await import("./adminpremium.js")).keuanganAdmin(ctx);
  if (tab === "sorotan") return crud(ctx, ["highlights"], "a-sorotan", "Sorotan beranda", "Kartu info & tips yang berputar di beranda pengguna. Bisa berisi gambar, video YouTube, atau tautan Instagram/TikTok. Materi tampil setelah disimpan, jadi telaah dulu bersama tim klinis.");
  if (tab === "konten") return withLen(ctx, await crud(ctx, ["content", "quiz", "faq", "rooms", "qol"], "a-konten", "Konten", "Materi edukasi bisa dibagikan pengguna lewat tautan publik (terbaca tanpa masuk). Semua konten tampil setelah disimpan. Pastikan sudah ditelaah tim klinis."));
  if (tab === "layanan") return layananAdmin(ctx);
  if (tab === "instrumen") return (await import("./builder.js")).instrumenAdmin(ctx, rest[0]);
  if (tab === "laporan") return (await import("./report.js")).laporan(ctx, rest, communityCounts);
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

  // Moderasi (bawaan): laporan pesan grup komunitas. Isi pesan terenkripsi; admin bisa membacanya bila sudah anggota grup.
  const reports = sortBy((await list(query(collection(db, "reports"), where("status", "==", "baru")))), "at");
  const rooms = await listRooms(); const roomName = (id) => rooms.find((x) => x.id === id)?.name || id;
  const R = { identitas: "Membuka identitas orang", jualan: "Menjual obat atau iklan", kasar: "Kasar atau menghina", bahaya: "Info kesehatan berbahaya", lain: "Lainnya" };
  const items = await Promise.all(reports.filter((x) => x.roomId).map(async (x) => {
    const snap = await getDoc(doc(db, "rooms", x.roomId, "messages", x.msgId)).catch(() => null);
    if (!snap?.exists()) return { x, gone: true };
    const d = snap.data(); if (d.type === "deleted") return { x, gone: true };
    const [m] = await decryptRoom(x.roomId, [{ id: snap.id, data: () => d, metadata: {} }]).catch(() => [null]);
    return { x, d, text: m && !m.locked ? (m.img ? "Foto" + (m.text ? " · " + m.text : "") : m.text) : null };
  }));
  return { wide: true, html: staffShell(ctx, "a-moderasi", "Moderasi komunitas", `
    <p class="small muted">Pesan grup dienkripsi end-to-end. Isi yang dilaporkan hanya tampil bila akunmu sudah menjadi anggota grup (otomatis saat membuka dasbor). Hapus pesan yang menghina, membuka identitas, berjualan, atau berisi info kesehatan berbahaya.</p>
    <h2>Laporan baru (${items.length})</h2>
    ${items.map(({ x, d, text, gone }) => `<div class="card soft" style="gap:8px"><div class="between small" style="flex-wrap:wrap"><b>${esc(roomName(x.roomId))}</b><span class="muted">${ago(x.at)}</span></div>
      <span class="small" style="color:var(--danger-ink)">Alasan: ${esc(R[x.reason] || x.reason)} · Pengirim: <b>${esc(x.senderName || "Anggota")}</b></span>
      ${gone ? `<span class="small muted">Pesan sudah dihapus.</span>` : text != null ? `<p style="background:#fff;border-radius:12px;padding:10px 12px;font-size:14px;white-space:pre-wrap">${esc(text)}</p>` : `<span class="small muted">Belum bisa dibaca: kunci grup belum diterima akun ini.</span>`}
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
