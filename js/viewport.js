// Bingkai aplikasi mengikuti bagian layar yang benar-benar terlihat.
// Halaman (dokumen) tidak digulir; yang digulir hanya #app. Dengan begitu bilah browser tidak naik-turun
// dan menu bawah selalu berada di atasnya. Papan ketik juga tidak menutupi kolom yang sedang diisi.
const H = document.documentElement, vv = window.visualViewport;
const ua = navigator.userAgent;
/** Dibuka di dalam aplikasi lain (Instagram, Facebook, TikTok, WebView Android). WhatsApp di iPhone memakai Safari, jadi tidak perlu dibedakan. */
export const inApp = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|TikTok|BytedanceWebview|Line\/|WhatsApp|; wv\)/i.test(ua);
const zoom = () => parseFloat(getComputedStyle(H).zoom) || 1;
const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || /^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === "INPUT" && !/^(button|submit|checkbox|radio|range|file|color)$/.test(a.type))); };

let full = {}, raf = 0, last = "";
function measure() {
  raf = 0;
  if (vv && vv.scale > 1.02) return; // pengguna sedang mencubit untuk memperbesar
  const z = zoom(), h = vv ? vv.height : innerHeight, top = vv ? Math.max(0, vv.offsetTop) : 0, w = Math.round(innerWidth);
  if (!typing()) full[w] = h; else full[w] = Math.max(full[w] || 0, h, innerHeight);
  const kb = typing() && full[w] - h > 120, key = [h, top, z, kb].join();
  if (key === last) return; last = key;
  H.style.setProperty("--vvh", h / z + "px"); H.style.setProperty("--vvt", top / z + "px");
  const was = H.classList.contains("kb"); H.classList.toggle("kb", kb);
  if (kb && !was) setTimeout(() => { if (typing()) document.activeElement.scrollIntoView({ block: "nearest" }); }, 60);
}
const ask = () => { if (!raf) raf = requestAnimationFrame(measure); };

// Tinggi kepala halaman, supaya elemen yang menempel di bawahnya tidak tertutup.
const ro = window.ResizeObserver ? new ResizeObserver(() => headH()) : null; let head = null;
function headH() {
  const el = document.querySelector("#app .top, #app .sbar, #app .guest-h");
  if (el !== head) { if (head) ro?.unobserve(head); head = el; if (el) ro?.observe(el); }
  // Kepala dua baris (nama + deretan tombol) ikut tergulir agar tidak memakan layar.
  const a = el?.querySelector(":scope > .actions"), t = el?.querySelector(":scope > .flex1");
  if (a && t) el.classList.toggle("tall", a.offsetTop >= t.offsetTop + t.offsetHeight - 4);
  H.style.setProperty("--toph", (el && getComputedStyle(el).position === "sticky" ? el.offsetHeight : 0) + "px");
}

export function startViewport() {
  H.classList.toggle("iab", inApp); measure(); headH();
  vv?.addEventListener("resize", ask); vv?.addEventListener("scroll", ask); addEventListener("resize", () => { ask(); headH(); });
  addEventListener("orientationchange", () => setTimeout(ask, 250)); addEventListener("pageshow", ask);
  document.addEventListener("focusin", ask);
  // Safari iPhone kadang membiarkan halaman bergeser setelah papan ketik ditutup.
  document.addEventListener("focusout", () => setTimeout(() => { if (!typing()) { if (scrollY || scrollX) window.scrollTo(0, 0); ask(); } }, 120));
  new MutationObserver(() => { headH(); ask(); }).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(ask).observe(H, { attributes: true, attributeFilter: ["style"] });
}
export const scroller = () => document.getElementById("app");
export const toTop = () => { scroller().scrollTop = 0; };
export const pageY = (y) => { if (y !== undefined) scroller().scrollTop = y; return scroller().scrollTop; };
/** Bagian layar yang terlihat, dalam satuan CSS aplikasi (sudah dibagi skala teks). */
export const viewBox = () => { const z = zoom(); return { top: (vv ? Math.max(0, vv.offsetTop) : 0) / z, h: (vv ? vv.height : innerHeight) / z, w: innerWidth / z, z }; };
