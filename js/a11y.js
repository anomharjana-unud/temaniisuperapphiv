// Tampilan & aksesibilitas: ukuran teks, kontras tinggi, kurangi gerakan, huruf mudah dibaca,
// teks tebal, tombol lebih besar, garis bawah tautan, dan baca layar (suara). Disimpan per perangkat.
const KEY = "t_a11y";
export const SCALES = [[1, "Normal"], [1.15, "Besar"], [1.3, "Lebih besar"], [1.5, "Sangat besar"]];
const DEF = { scale: 1, contrast: null, still: null, readable: false, bold: false, big: false, underline: false, tours: true, rate: 1 };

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

// ---------- baca layar dengan suara (Web Speech API, bahasa Indonesia) ----------
export const canSpeak = () => "speechSynthesis" in window;
let speaking = false;
export function stopSpeak() { if (canSpeak()) speechSynthesis.cancel(); speaking = false; document.documentElement.classList.remove("a-speaking"); }
export function speak(text, onEnd) {
  if (!canSpeak() || !text) return false;
  stopSpeak();
  const voices = speechSynthesis.getVoices(); const id = voices.find((x) => /^id(-|_|$)/i.test(x.lang));
  // potong per kalimat agar tidak terhenti di sebagian peramban
  const parts = String(text).replace(/\s+/g, " ").match(/[^.!?\n]+[.!?]*/g) || [text];
  let i = 0; speaking = true; document.documentElement.classList.add("a-speaking");
  const next = () => {
    if (!speaking || i >= parts.length) { stopSpeak(); onEnd?.(); return; }
    const u = new SpeechSynthesisUtterance(parts[i++].trim()); u.lang = "id-ID"; if (id) u.voice = id; u.rate = getA11y().rate || 1;
    u.onend = next; u.onerror = () => { stopSpeak(); onEnd?.(); };
    speechSynthesis.speak(u);
  };
  next(); return true;
}
export const isSpeaking = () => speaking;
/** Teks halaman yang terlihat (judul + isi utama), tanpa menu navigasi. */
export function pageText() {
  const root = document.querySelector("#app main") || document.querySelector("#app");
  if (!root) return "";
  const clone = root.cloneNode(true);
  clone.querySelectorAll("script,style,svg,.sr,[aria-hidden=true],input,textarea,select,.bnav,.rail").forEach((e) => e.remove());
  const title = document.querySelector("#app .top h1")?.innerText || "";
  return (title ? title + ". " : "") + clone.innerText.replace(/\n{2,}/g, ". ").replace(/\n/g, ". ");
}
