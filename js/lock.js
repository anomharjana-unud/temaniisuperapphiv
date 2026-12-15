// Kunci PIN lokal, kunci otomatis, dan keluar cepat (tombol & goyang ponsel).
import { APP } from "./config.js";
import { $, esc } from "./ui.js";
import { sha256 } from "./util.js";

const K = { hash: "t_pin_hash", salt: "t_pin_salt", shake: "t_shake", lockAfter: "t_lock_after" };
let hiddenAt = 0;

export async function rememberPin(pin) {
  let salt = localStorage.getItem(K.salt);
  if (!salt) { salt = crypto.getRandomValues(new Uint32Array(4)).join("-"); localStorage.setItem(K.salt, salt); }
  localStorage.setItem(K.hash, await sha256(salt + ":" + pin));
}
export const forgetPin = () => { localStorage.removeItem(K.hash); };
export const hasPin = () => !!localStorage.getItem(K.hash);
async function checkPin(pin) { return (await sha256(localStorage.getItem(K.salt) + ":" + pin)) === localStorage.getItem(K.hash); }

export const settings = {
  get shake() { return localStorage.getItem(K.shake) !== "0"; }, set shake(v) { localStorage.setItem(K.shake, v ? "1" : "0"); },
  get lockAfter() { return Number(localStorage.getItem(K.lockAfter) || APP.lockAfterMs); }, set lockAfter(v) { localStorage.setItem(K.lockAfter, String(v)); }
};

export function showLock(onForgot) {
  if (!hasPin()) return;
  const el = $("#lock"); let entered = "";
  const draw = (err = "") => {
    el.innerHTML = `
      <div class="logo-mark" aria-hidden="true"></div>
      <h1 style="margin:0;font-size:22px">${esc(APP.disguiseName)}</h1>
      <p class="muted">Masukkan PIN untuk membuka</p>
      <div class="pin-dots" role="img" aria-label="${entered.length} dari ${APP.pinLength} angka">${Array.from({ length: APP.pinLength }, (_, i) => `<span class="${i < entered.length ? "on" : ""}"></span>`).join("")}</div>
      <p class="err" role="alert">${err}</p>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join("")}<span></span><button data-k="0">0</button><button data-k="del" aria-label="Hapus angka">⌫</button></div>
      <button class="btn gray sm" data-k="forgot">Lupa PIN? Masuk ulang</button>`;
  };
  draw(); el.hidden = false;
  el.onclick = async (e) => {
    const k = e.target.closest("[data-k]")?.dataset.k; if (!k) return;
    if (k === "forgot") { el.hidden = true; onForgot?.(); return; }
    if (k === "del") entered = entered.slice(0, -1); else if (entered.length < APP.pinLength) entered += k;
    if (entered.length === APP.pinLength) {
      if (await checkPin(entered)) { el.hidden = true; el.innerHTML = ""; return; }
      entered = ""; draw("PIN salah. Coba lagi."); return;
    }
    draw();
  };
}

export function quickExit() {
  showLock();
  location.replace(APP.quickExitUrl);
}

export function initGuards(isLoggedIn, onForgot) {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (isLoggedIn() && hiddenAt && Date.now() - hiddenAt > settings.lockAfter) showLock(onForgot);
  });
  let last = 0;
  window.addEventListener("devicemotion", (e) => {
    if (!settings.shake || !isLoggedIn()) return;
    const a = e.accelerationIncludingGravity; if (!a) return;
    const f = Math.abs(a.x || 0) + Math.abs(a.y || 0) + Math.abs(a.z || 0);
    if (f > 45 && Date.now() - last > 1500) { last = Date.now(); quickExit(); }
  });
  document.addEventListener("click", (e) => { if (e.target.closest('[data-act="quick-exit"]')) { e.preventDefault(); quickExit(); } });
}
