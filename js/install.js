// Pilihan "Pasang aplikasi" atau "Lanjut di browser" pada pembukaan pertama.
// Chrome/Edge/Samsung/Opera (Android & desktop): memakai beforeinstallprompt, sekali ketuk.
// iPhone/iPad (Safari) tidak mengizinkan pemasangan otomatis, jadi ditampilkan langkah bergambar.
import { toast, icon } from "./ui.js";
import { L } from "./lang.js";
import { inApp } from "./viewport.js";

const KEY = "t_install";
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: window-controls-overlay)").matches || navigator.standalone === true;
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isIOSSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA/.test(ua);
const isSamsung = /SamsungBrowser/.test(ua);
const isFirefox = /Firefox|FxiOS/.test(ua);
const isAndroid = /Android/.test(ua);
/** Golongan perangkat untuk statistik pemasangan (bukan ID perangkat). */
export const platformName = () => (isIOS ? "ios" : isAndroid ? "android" : "desktop");
export const canPrompt = () => !!window.__bip;

const shareIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>`;
const addIcon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;

function manualSteps() {
  if (isIOS && !isIOSSafari) return `<div class="ios-steps"><div class="st"><b>1</b><span>Buka alamat ini di <strong>Safari</strong>. Di iPhone/iPad, aplikasi hanya bisa dipasang dari Safari.</span></div>
    <button class="btn sm ghost" data-i="copy">Salin alamat</button></div>`;
  if (isIOS) return `<div class="ios-steps">
    <div class="st"><b>1</b><span>Ketuk tombol Bagikan ${shareIcon} di bilah Safari (bawah atau atas layar).</span></div>
    <div class="st"><b>2</b><span>Gulir, lalu pilih <strong>Tambah ke Layar Utama</strong> ${addIcon}.</span></div>
    <div class="st"><b>3</b><span>Ketuk <strong>Tambah</strong>. Ikon “Catatan” muncul di layar utama.</span></div></div>`;
  if (isSamsung) return `<div class="ios-steps"><div class="st"><b>1</b><span>Ketuk menu ☰ di bawah layar.</span></div><div class="st"><b>2</b><span>Pilih <strong>Tambahkan halaman ke</strong> → <strong>Layar Utama</strong>.</span></div></div>`;
  if (isFirefox && isAndroid) return `<div class="ios-steps"><div class="st"><b>1</b><span>Ketuk menu ⋮ di pojok kanan.</span></div><div class="st"><b>2</b><span>Pilih <strong>Instal</strong> atau <strong>Tambahkan ke layar Beranda</strong>.</span></div></div>`;
  if (isAndroid) return `<div class="ios-steps"><div class="st"><b>1</b><span>Ketuk menu ⋮ di pojok kanan atas browser.</span></div><div class="st"><b>2</b><span>Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</span></div></div>`;
  return `<div class="ios-steps"><div class="st"><b>1</b><span>Di Chrome atau Edge, klik ikon pasang ${addIcon} di ujung kanan bilah alamat.</span></div><div class="st"><b>2</b><span>Atau buka menu ⋮ → <strong>Instal Catatan Harian</strong> / <strong>Aplikasi → Instal</strong>.</span></div></div>`;
}

export async function promptInstall() {
  const e = window.__bip; if (!e) return false;
  e.prompt(); const { outcome } = await e.userChoice.catch(() => ({ outcome: "dismissed" }));
  window.__bip = null;
  if (outcome === "accepted") { localStorage.setItem(KEY, "installed"); toast("Aplikasi sedang dipasang di perangkatmu."); }
  return outcome === "accepted";
}

/** Tampilkan lembar pilihan. force = tampilkan walau pernah memilih. */
export function showInstallChoice(force = false) {
  if (isStandalone() || document.querySelector(".install-sheet")) return;
  if (!force && (inApp || localStorage.getItem(KEY))) return; // di dalam aplikasi lain tidak bisa dipasang
  const el = document.createElement("div");
  el.className = "install-sheet";
  el.innerHTML = `<div class="install-card" role="dialog" aria-modal="true" aria-labelledby="ins-t">
    <div class="appline"><img src="icons/icon-192.png" alt=""><div><h2 id="ins-t" style="margin:0;font-size:19px">Pasang di perangkatmu?</h2>
      <span class="small muted">Tampil sebagai “Catatan Harian” agar tetap rahasia.</span></div></div>
    <ul><li><i>1</i>Buka lebih cepat, langsung dari layar utama</li><li><i>2</i>Tetap bisa dipakai saat sinyal lemah</li><li><i>3</i>Layar penuh, tanpa bilah alamat browser</li></ul>
    <div data-slot></div>
    <button class="btn big" data-i="install">Pasang aplikasi</button>
    <button class="btn ghost" data-i="browser">Lanjut di browser</button>
    <span class="tiny muted" style="text-align:center">Pilihan ini bisa diubah lagi di menu Semua → Pasang aplikasi.</span></div>`;
  document.body.appendChild(el);
  const close = () => { el.style.animation = "fadeIn .2s reverse forwards"; setTimeout(() => el.remove(), 180); };
  el.addEventListener("click", async (ev) => {
    if (ev.target === el) { localStorage.setItem(KEY, "browser"); return close(); }
    const b = ev.target.closest("[data-i]"); if (!b) return;
    if (b.dataset.i === "browser") { localStorage.setItem(KEY, "browser"); close(); }
    else if (b.dataset.i === "copy") { navigator.clipboard?.writeText(location.href.split("#")[0]); toast("Alamat disalin. Tempel di Safari."); }
    else if (b.dataset.i === "install") {
      if (window.__bip) { const ok = await promptInstall(); if (ok) close(); return; }
      // Tunggu sebentar: tawaran pemasangan kadang datang beberapa detik setelah halaman dimuat.
      b.disabled = true; b.textContent = "Menyiapkan…";
      const got = await new Promise((res) => { if (window.__bip) return res(true); const t = setTimeout(() => res(false), 1500); document.addEventListener("bip", () => { clearTimeout(t); res(true); }, { once: true }); });
      b.disabled = false; b.textContent = "Pasang aplikasi";
      if (got) { const ok = await promptInstall(); if (ok) close(); return; }
      el.querySelector("[data-slot]").innerHTML = manualSteps();
      b.textContent = "Sudah, tutup"; b.dataset.i = "done"; localStorage.setItem(KEY, "manual");
    } else if (b.dataset.i === "done") close();
  });
}

window.addEventListener("appinstalled", () => { import("./usage.js").then((m) => m.trackInstall()).catch(() => {}); localStorage.setItem(KEY, "installed"); toast("Terpasang. Buka lewat ikon “Catatan” di layar utama."); });

/** Dibuka dari dalam Instagram, Facebook, TikTok, dll.: sarankan pindah ke browser agar layar penuh dan pengingat berfungsi. */
export function openInBrowserBar() {
  if (!inApp || isStandalone() || document.querySelector(".oib")) return;
  try { if (sessionStorage.getItem("t_oib")) return; } catch {}
  const el = document.createElement("div"); el.className = "oib"; el.setAttribute("role", "note"); el.setAttribute("data-notr", "");
  el.innerHTML = `<span class="flex1">${isIOS ? L("Tampilan lebih lega di Safari. Salin alamat, lalu tempel di Safari.", "More room in Safari. Copy the address and paste it there.") : L("Tampilan lebih lega di browser HP-mu.", "More room in your phone's browser.")}</span>
    <button type="button" class="btn sm" data-o="go">${isIOS ? L("Salin", "Copy") : L("Buka", "Open")}</button><button type="button" class="icon-btn plain" data-o="x" style="margin:0" aria-label="${L("Tutup", "Close")}">${icon.x}</button>`;
  el.addEventListener("click", async (e) => {
    const o = e.target.closest("[data-o]")?.dataset.o; if (!o) return;
    if (o === "go" && !isIOS) { location.href = `intent://${location.href.replace(/^https?:\/\//, "")}#Intent;scheme=${location.protocol.replace(":", "")};end`; return; }
    if (o === "go") { try { await navigator.clipboard.writeText(location.href); toast(L("Alamat disalin. Tempel di Safari.", "Address copied. Paste it in Safari.")); } catch { toast(L("Ketuk menu ••• lalu pilih Buka di browser.", "Tap the ••• menu, then Open in browser.")); } return; }
    try { sessionStorage.setItem("t_oib", "1"); } catch {} el.remove();
  });
  document.body.insertBefore(el, document.getElementById("app"));
}
