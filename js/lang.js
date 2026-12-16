// Bahasa aplikasi. Teks baru ditulis berpasangan dengan L("Indonesia", "English").
// Layar lama tetap berbahasa Indonesia di kodenya; js/en.js menerjemahkannya saat tampil (lihat js/translate.js).
let saved = "id"; try { saved = localStorage.getItem("t_lang") || "id"; } catch { /* mode privat */ }
export const EN = saved === "en", LANG = EN ? "en" : "id", LOC = EN ? "en-GB" : "id-ID";
export const L = (id, en) => (EN ? en : id);
export function setLang(l) { try { localStorage.setItem("t_lang", l === "en" ? "en" : "id"); } catch { /* abaikan */ } location.reload(); }
/** Diisi js/translate.js: mencari terjemahan persis untuk konten bawaan. */
export const dict = { get: null };
const TX = new Set(["title", "cat", "meta", "summary", "body", "linkLabel", "cta", "statement", "explain", "q", "a", "name", "desc", "text", "label", "l", "hint", "advice", "thanks", "minLabel", "maxLabel", "ackLabel", "hours"]);
/** Konten admin: pakai kolom *_en bila bahasa Inggris dipilih dan kolomnya terisi; bila kosong, coba kamus bawaan. Berlaku juga untuk isi bertingkat. */
export function localize(x) {
  if (!EN || !x || typeof x !== "object") return x; if (Array.isArray(x)) return x.map(localize);
  const o = {}; for (const [k, v] of Object.entries(x)) o[k] = v && typeof v === "object" ? localize(v) : typeof v === "string" && TX.has(k) && dict.get ? dict.get(v) : v;
  for (const k of Object.keys(x)) if (k.endsWith("_en") && String(x[k] ?? "").trim()) o[k.slice(0, -3)] = x[k];
  return o;
}
/** Tombol pilihan bahasa (dipakai di sambutan, masuk, dan pengaturan). */
export const langSwitch = (cls = "") => `<div class="langs ${cls}" role="group" aria-label="Bahasa / Language" data-notr>${[["id", "Indonesia"], ["en", "English"]].map(([k, l]) => `<button type="button" data-lang="${k}" lang="${k}" aria-pressed="${LANG === k}">${l}</button>`).join("")}</div>`;
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-lang]"); if (b && b.dataset.lang !== LANG) setLang(b.dataset.lang); });
