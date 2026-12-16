// Media konten publik (edukasi & sorotan beranda): gambar terkompresi di Firestore, video YouTube mode privasi,
// kartu tautan media sosial, dan penghitung dibaca/dibagikan.
import { EN } from "./lang.js";
import { db, doc, setDoc, deleteDoc } from "./store.js";
import { getDoc, increment } from "./firebase.js";
import { esc } from "./ui.js";

const PM = "pubmedia";
const MAX_BYTES = 650000; // gambar disimpan sebagai data URL dalam satu dokumen (< 1 MiB)

// ---------- gambar ----------
/** Kompres gambar unggahan admin menjadi JPEG ≤ 1600px (metadata EXIF hilang karena digambar ulang). */
export async function compressPublicImage(file) {
  if (!/^image\//.test(file.type)) throw new Error("Pilih berkas gambar (JPG, PNG, atau WebP).");
  const bmp = await createImageBitmap(file);
  for (const [side, q] of [[1600, 0.82], [1280, 0.78], [1024, 0.72], [800, 0.68]]) {
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", q);
    if (url.length * 0.75 <= MAX_BYTES) return { data: url, w: c.width, h: c.height };
  }
  throw new Error("Gambar terlalu besar. Coba gambar lain.");
}
/** Unggah gambar publik; mengembalikan rujukan "pm:<id>". */
export async function uploadPublicImage(file, by) {
  const img = await compressPublicImage(file);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  await setDoc(doc(db, PM, id), { ...img, by, at: Date.now() });
  cache.set("pm:" + id, img.data);
  return "pm:" + id;
}
export const deletePublicImage = (ref) => (String(ref).startsWith("pm:") ? deleteDoc(doc(db, PM, ref.slice(3))).catch(() => {}) : null);

const cache = new Map();
/** Ubah rujukan gambar (pm:id atau URL https) menjadi src yang bisa ditampilkan. */
export async function imgSrc(ref) {
  if (!ref) return "";
  if (/^https:\/\//.test(ref)) return ref;
  if (!String(ref).startsWith("pm:")) return "";
  if (cache.has(ref)) return cache.get(ref);
  const p = getDoc(doc(db, PM, ref.slice(3))).then((s) => (s.exists() ? s.data().data : "")).catch(() => "");
  cache.set(ref, p); const v = await p; cache.set(ref, v); return v;
}
/** Isi semua <img data-ref> dalam elemen. */
export function hydrateImages(root) {
  root.querySelectorAll("img[data-ref]:not([src])").forEach(async (im) => {
    const s = await imgSrc(im.dataset.ref);
    if (s) { im.src = s; im.closest(".skel")?.classList.remove("skel"); } else im.closest("[data-imgwrap]")?.remove();
  });
}
export const imgTag = (ref, alt = "", cls = "") => (ref ? `<span class="skel ${cls}" data-imgwrap><img data-ref="${esc(ref)}" alt="${esc(alt)}" loading="lazy" decoding="async"></span>` : "");

// ---------- video & tautan ----------
const SOCIAL = [
  [/(^|\.)instagram\.com$/, "Instagram", "ig"], [/(^|\.)tiktok\.com$/, "TikTok", "tt"], [/(^|\.)(facebook\.com|fb\.watch)$/, "Facebook", "fb"],
  [/(^|\.)(x\.com|twitter\.com)$/, "X", "x"], [/(^|\.)threads\.(net|com)$/, "Threads", "th"], [/(^|\.)youtube\.com$|^youtu\.be$/, "YouTube", "yt"],
  [/(^|\.)kemkes\.go\.id$/, "Kemenkes RI", "web"], [/(^|\.)who\.int$/, "WHO", "web"], [/(^|\.)unaids\.org$/, "UNAIDS", "web"]
];
/** Kenali tautan: YouTube (id), media sosial, atau situs biasa. */
export function linkInfo(url) {
  let u; try { u = new URL(String(url).trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let yt = null;
  if (host === "youtu.be") yt = u.pathname.slice(1).split("/")[0];
  else if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) yt = u.searchParams.get("v") || (u.pathname.match(/^\/(shorts|embed|live)\/([\w-]{6,})/) || [])[2];
  if (yt && /^[\w-]{6,20}$/.test(yt)) {
    const t = parseInt(u.searchParams.get("t") || u.searchParams.get("start") || "0", 10) || 0;
    return { kind: "yt", id: yt, start: t, url: u.href, platform: "YouTube", code: "yt", host };
  }
  const s = SOCIAL.find(([re]) => re.test(host));
  return { kind: s && s[2] !== "web" ? "social" : "web", platform: s ? s[1] : host, code: s ? s[2] : "web", url: u.href, host };
}
const PLAT = {
  yt: `<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="4" fill="#E53935"/><path d="M10 9l5 3-5 3z" fill="#fff"/></svg>`,
  ig: `<svg viewBox="0 0 24 24"><defs><linearGradient id="igg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#F9A825"/><stop offset=".5" stop-color="#E1306C"/><stop offset="1" stop-color="#7B3FBF"/></linearGradient></defs><rect x="3" y="3" width="18" height="18" rx="5.5" fill="url(#igg)"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="17" cy="7" r="1.2" fill="#fff"/></svg>`,
  tt: `<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#111"/><path d="M13.5 6v8.2a2.6 2.6 0 1 1-2.2-2.6" fill="none" stroke="#25F4EE" stroke-width="2" transform="translate(-.6 .4)"/><path d="M13.5 6v8.2a2.6 2.6 0 1 1-2.2-2.6M13.5 6c.4 1.8 1.7 3 3.6 3.2" fill="none" stroke="#fff" stroke-width="2"/></svg>`,
  fb: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#1877F2"/><path d="M13.2 19v-5.6h1.9l.3-2.2h-2.2V9.8c0-.6.2-1.1 1.1-1.1h1.2v-2a15 15 0 0 0-1.7-.1c-1.7 0-2.9 1-2.9 2.9v1.7H9v2.2h1.9V19z" fill="#fff"/></svg>`,
  x: `<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#111"/><path d="M7 7l10 10M17 7L7 17" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>`,
  th: `<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#111"/><path d="M15.5 11.3c-.3-2-1.6-3-3.5-3-2.2 0-3.6 1.6-3.6 3.9 0 2.4 1.5 4 3.8 4 1.8 0 3.2-1 3.2-2.5 0-1.4-1.2-2.2-3-2.2-1.4 0-2.2.6-2.2 1.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  web: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#7A2E3B"/><path d="M2.5 12h19M12 2.5c2.6 2.7 3.8 6 3.8 9.5s-1.2 6.8-3.8 9.5c-2.6-2.7-3.8-6-3.8-9.5S9.4 5.2 12 2.5z" fill="none" stroke="#fff" stroke-width="1.4"/></svg>`
};
/** Kartu tautan yang membuka aplikasi/situs aslinya (tanpa memuat skrip pelacak pihak ketiga). */
export function linkCard(url, label = "") {
  const i = linkInfo(url); if (!i) return "";
  const title = label || (i.kind === "social" ? `Lihat di ${i.platform}` : i.kind === "yt" ? "Tonton di YouTube" : i.platform);
  return `<a class="lcard" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"><span class="lci">${PLAT[i.code] || PLAT.web}</span><span class="lct"><b>${esc(title)}</b><small>${esc(i.host)}</small></span><svg class="lcx" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`;
}
/** Blok video: YouTube diputar di aplikasi (youtube-nocookie, dimuat setelah diketuk); lainnya jadi kartu tautan. */
export function videoBlock(url, poster = "") {
  const i = linkInfo(url); if (!i) return "";
  if (i.kind !== "yt") return linkCard(url, i.kind === "social" ? `Tonton video di ${i.platform}` : "");
  return `<div class="vid" data-yt="${esc(i.id)}" data-start="${i.start}">${poster ? imgTag(poster, "", "vposter") : ""}
    <button class="vplay" type="button" aria-label="Putar video"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="rgba(0,0,0,.55)"/><path d="M26 20l20 12-20 12z" fill="#fff"/></svg></button>
    <span class="vnote">Video YouTube · mode privasi, dimuat saat diputar</span></div>`;
}
/** Pasang pemutar: iframe baru dibuat saat pengguna mengetuk (YouTube tidak dihubungi sebelum itu). */
export function mountVideos(root) {
  root.querySelectorAll(".vid[data-yt]").forEach((v) => v.addEventListener("click", () => {
    if (v.querySelector("iframe")) return;
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.dataset.yt)}?autoplay=1&rel=0&modestbranding=1&playsinline=1${+v.dataset.start ? `&start=${+v.dataset.start}` : ""}`;
    f.title = "Video"; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true; f.referrerPolicy = "strict-origin-when-cross-origin";
    v.innerHTML = ""; v.appendChild(f); v.classList.add("on");
  }));
}
/** "Label | https://…" per baris → [{label, url}]. */
export function parseLinks(text) {
  return String(text || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.split("|"); const url = (m.length > 1 ? m.slice(1).join("|") : m[0]).trim(); const label = m.length > 1 ? m[0].trim() : "";
    return linkInfo(url) ? { label, url } : null;
  }).filter(Boolean);
}

// ---------- dibaca & dibagikan ----------
const STATS = "contentStats";
/** Hitung "dibaca" sekali per perangkat per hari. key: id materi, atau "s-<id>" untuk sorotan. */
export async function countRead(key) {
  const k = `t_rd_${key}`, today = new Date().toISOString().slice(0, 10);
  try { if (localStorage.getItem(k) === today) return; localStorage.setItem(k, today); } catch {}
  await setDoc(doc(db, STATS, key), { reads: increment(1) }, { merge: true }).catch(() => {});
}
export const countShare = (key) => setDoc(doc(db, STATS, key), { shares: increment(1) }, { merge: true }).catch(() => {});
export async function getStats(key) { try { const s = await getDoc(doc(db, STATS, key)); return s.exists() ? s.data() : {}; } catch { return {}; } }
export const fmtCount = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "") + (EN ? "M" : " jt") : n >= 1e3 ? (n / 1e3).toFixed(1).replace(".0", "") + (EN ? "K" : " rb") : String(n || 0));

/** Tautan publik ke materi: membuka Temanii langsung di halaman lengkapnya. */
export const publicLink = (path) => `${location.origin}${location.pathname.replace(/index\.html$/, "")}#/${path}`;
/** Bagikan lewat menu berbagi perangkat, atau salin tautan. Mengembalikan true bila dibagikan/disalin. */
export async function shareLink({ title, text, url }) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return true; } catch (e) { if (e?.name === "AbortError") return false; }
  }
  try { await navigator.clipboard.writeText(`${title}\n${text ? text + "\n" : ""}${url}`); return "copied"; } catch { return false; }
}
