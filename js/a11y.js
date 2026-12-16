// Tampilan & aksesibilitas: ukuran teks, kontras tinggi, kurangi gerakan, huruf mudah dibaca,
// teks tebal, tombol lebih besar, garis bawah tautan, dan baca layar (suara). Disimpan per perangkat.
import { EN } from "./lang.js";
const KEY = "t_a11y";
export const SCALES = [[1, "Normal"], [1.15, "Besar"], [1.3, "Lebih besar"], [1.5, "Sangat besar"]];
const DEF = { scale: 1, contrast: null, still: null, readable: false, bold: false, big: false, underline: false, tours: true, rate: 0.95, voice: "", pitch: 1 };

export function getA11y() {
  try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEF }; }
}
export function setA11y(patch) {
  const v = { ...getA11y(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {}
  applyA11y(v); return v;
}
/** Terapkan ke <html>. still=null berarti ikuti pengaturan HP (prefers-reduced-motion). */
export function applyA11y(v = getA11y()) {
  const h = document.documentElement;
  h.style.setProperty("zoom", v.scale && v.scale !== 1 ? String(v.scale) : "");
  h.dataset.scale = v.scale > 1 ? "up" : "";
  const sysStill = matchMedia("(prefers-reduced-motion: reduce)").matches, sysContrast = matchMedia("(prefers-contrast: more)").matches;
  h.classList.toggle("a-contrast", v.contrast == null ? sysContrast : !!v.contrast);
  h.classList.toggle("a-still", v.still == null ? sysStill : !!v.still);
  h.classList.toggle("a-readable", !!v.readable);
  h.classList.toggle("a-bold", !!v.bold);
  h.classList.toggle("a-big", !!v.big);
  h.classList.toggle("a-underline", !!v.underline || h.classList.contains("a-contrast"));
}
export const reduceMotion = () => document.documentElement.classList.contains("a-still");

// ---------- baca layar dengan suara HP (Web Speech API, bahasa Indonesia) ----------
export const canSpeak = () => "speechSynthesis" in window;
/** Nilai kealamian suara. Suara neural/daring jauh lebih alami daripada suara ringkas bawaan. */
function rankVoice(v) {
  const n = `${v.name} ${v.voiceURI}`; let s = 0;
  if (/natural|neural|wavenet|premium|siri/i.test(n)) s += 60; if (/enhanced|ditingkatkan/i.test(n)) s += 45; if (/google/i.test(n)) s += 35; if (/network|online/i.test(n)) s += 25;
  if (/compact|espeak|eloquence/i.test(n)) s -= 40; if (!v.localService) s += 8; if (v.default) s += 2; return s;
}
/** Semua suara Indonesia di perangkat ini, paling alami di urutan pertama. */
export const idVoices = () => (canSpeak() ? speechSynthesis.getVoices().filter((v) => (EN ? /^en([-_]|$)/i : /^(id|in)([-_]|$)/i).test(v.lang)).map((v) => ({ v, q: rankVoice(v) })).sort((a, b) => b.q - a.q) : []);
export const voiceLabel = ({ v, q }) => `${v.name.replace(/Microsoft |Online |\(Natural\)|- Indonesian.*$|Google /g, "").replace(/Bahasa Indonesia/i, "Bahasa Indonesia").trim() || "Bahasa Indonesia"}${q >= 35 ? " · alami" : q < 0 ? " · sederhana" : ""}`;
/** Daftar suara dimuat belakangan di sebagian peramban. */
export const whenVoices = () => new Promise((res) => { if (!canSpeak() || speechSynthesis.getVoices().length) return res(); const t = setTimeout(res, 1800); speechSynthesis.addEventListener("voiceschanged", () => { clearTimeout(t); res(); }, { once: true }); });

// Singkatan dan tanda yang sering salah dibaca mesin suara.
const SAY = [[/lenacapavir\s*\(LEN\)/gi, "lenakapavir"], [/lenacapavir/gi, "lenakapavir"], [/\bU\s?=\s?U\b/g, "yu sama dengan yu"], [/\bHIV\b/g, "ha i ve"], [/\bAIDS\b/g, "aids"], [/\bIMS\b/g, "i em es"], [/\bARV\b/g, "a er ve"], [/\bPrEP\b/g, "prep"], [/\bPEP\b/g, "pep"], [/\bLEN\b/g, "lenakapavir"], [/\bTB(C)?\b/g, "te be"], [/\bCD4\b/g, "se de empat"], [/\bODHIV\b/g, "orang dengan ha i ve"], [/\bVL\b/g, "viral load"], [/\bviral load\b/gi, "vairal lod"], [/\bSRQ-?20\b/g, "es er ki dua puluh"], [/\bIGD\b/g, "i ge de"], [/\bRSUD\b/g, "er es u de"], [/\bRS\b/g, "rumah sakit"], [/\bLSM\b/g, "el es em"], [/\bPDP\b/g, "pe de pe"], [/\bAI\b/g, "e ai"], [/\bPIN\b/g, "pin"], [/\bHP\b/g, "ha pe"], [/\bWHO\b/g, "we ha o"], [/\bKemenkes\b/g, "Kementerian Kesehatan"],
  [/\bJl\.\s/g, "Jalan "], [/\bNo\.\s/g, "Nomor "], [/\bdll\.?/g, "dan lain-lain"], [/\bdsb\.?/g, "dan sebagainya"], [/\bdgn\b/g, "dengan"], [/\byg\b/g, "yang"], [/\bmis\.\s/g, "misalnya "], [/\bmaks\.\s?/gi, "maksimal "], [/\bmin\.\s(?=\d)/gi, "minimal "],
  [/(\d+)\s?x sehari/gi, "$1 kali sehari"], [/(\d)\s?mg\b/g, "$1 miligram"], [/(\d)\s?ml\b/gi, "$1 mililiter"], [/(\d)\s?km\b/g, "$1 kilometer"], [/(\d)\s?kg\b/g, "$1 kilogram"], [/(\d)\s?%/g, "$1 persen"], [/±\s?/g, "kurang lebih "], [/(\d{1,2})[.:](\d{2})\s?[–-]\s?(\d{1,2})[.:](\d{2})/g, "$1 lewat $2 sampai $3 lewat $4"], [/(\d)\s?[–-]\s?(\d)/g, "$1 sampai $2"], [/≥\s?/g, "minimal "], [/≤\s?/g, "maksimal "], [/&/g, " dan "], [/\s\/\s|(?<=\p{L})\/(?=\p{L})/gu, " atau "]];
export function speakable(t) {
  let s = String(t).replace(/[⁠​]/g, "").replace(/‑/g, "-").replace(/https?:\/\/\S+/g, "").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}️›‹•★☆*#_~]/gu, " "); if (!EN) for (const [a, b] of SAY) s = s.replace(a, b);
  return s.replace(/\(([^)]{1,80})\)/g, ", $1,").replace(/[“”"]/g, "").replace(/\s*[;:]\s+/g, ", ").replace(/\s[–—-]\s/g, ", ").replace(/\s+,/g, ",").replace(/,\s*(?=[,.!?])/g, "").replace(/[ \t]+/g, " ");
}
/** Potong menjadi kalimat pendek (≤ 200 huruf) agar intonasi turun-naik wajar dan tidak terputus di Chrome. */
export function sentences(t) {
  const out = []; for (const para of speakable(t).split(/\n+/)) for (const x of para.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)/g) || []) { let s = x.trim(); if (!/[\p{L}\p{N}]/u.test(s)) continue;
    while (s.length > 200) { const c = s.lastIndexOf(",", 200), k = c > 60 ? c + 1 : s.lastIndexOf(" ", 200); if (k < 20) break; out.push({ t: s.slice(0, k).trim(), gap: 90 }); s = s.slice(k).trim(); } out.push({ t: s, gap: 260 }); } if (out.length) out.forEach((o, i) => { if (/\?$/.test(o.t)) out[i].gap = 340; }); return out; }
let speaking = false, run = 0;
export function stopSpeak() { run++; if (canSpeak()) speechSynthesis.cancel(); speaking = false; document.documentElement.classList.remove("a-speaking"); }
export function speak(text, onEnd) {
  if (!canSpeak() || !text) return false; stopSpeak(); const me = run, all = idVoices(), A = getA11y();
  if (!all.length && speechSynthesis.getVoices().length) { import("./ui.js").then((m) => m.toast(EN ? "This phone has no English voice yet. Add one in your phone's text-to-speech settings." : "HP ini belum punya suara Bahasa Indonesia. Lihat cara memasangnya di Tampilan & aksesibilitas.", 5000)); return false; }
  const voice = (all.find((x) => x.v.voiceURI === A.voice) || all[0])?.v, parts = sentences(text); let i = 0; speaking = true; document.documentElement.classList.add("a-speaking");
  const end = () => { if (me !== run) return; stopSpeak(); onEnd?.(); };
  const next = () => { if (me !== run) return; if (i >= parts.length) return end(); const p = parts[i++], u = new SpeechSynthesisUtterance(p.t); u.lang = voice?.lang || (EN ? "en-US" : "id-ID"); if (voice) u.voice = voice; u.rate = A.rate || .95; u.pitch = A.pitch || 1;
    u.onend = () => setTimeout(next, p.gap / (A.rate || 1)); u.onerror = (e) => (["interrupted", "canceled"].includes(e.error) ? 0 : end()); speechSynthesis.speak(u); };
  next(); return true;
}
export const isSpeaking = () => speaking;
/** Cara memasang suara yang lebih alami, sesuai perangkat. */
export function voiceHelp() {
  if (EN) return "Add an English voice in your phone's text-to-speech settings, or use Microsoft Edge or Google Chrome while online.";
  const u = navigator.userAgent; if (/iPhone|iPad/.test(u)) return "Di iPhone: Pengaturan → Aksesibilitas → Konten Lisan → Suara → Indonesia, lalu unduh Damayanti versi “Ditingkatkan”.";
  if (/Android/.test(u)) return "Di Android: Setelan → cari “Text-to-speech” → Layanan Ucapan Google → Instal data suara → Bahasa Indonesia, lalu pilih salah satu suara.";
  if (/Edg\//.test(u)) return "Microsoft Edge sudah menyediakan suara Gadis dan Ardi yang alami. Pastikan terhubung ke internet.";
  return "Untuk suara paling alami di komputer, buka Temanii di Microsoft Edge (suara Gadis dan Ardi) atau Google Chrome saat terhubung ke internet.";
}
/** Teks halaman yang terlihat (judul + isi utama), tanpa menu navigasi. */
export function pageText() {
  const root = document.querySelector("#app main") || document.querySelector("#app");
  if (!root) return "";
  const clone = root.cloneNode(true);
  clone.querySelectorAll("script,style,svg,.sr,[aria-hidden=true],input,textarea,select,.bnav,.rail,.listen,.rd-share,.hl-dots,[hidden]").forEach((e) => e.remove());
  clone.querySelectorAll("p,li,h1,h2,h3,b,section,a,button,div,span.small").forEach((e) => e.append("\n"));
  const title = document.querySelector("#app .top h1")?.innerText || "";
  return (title ? title + ".\n" : "") + clone.textContent.replace(/[ \t]*\n\s*/g, "\n");
}
