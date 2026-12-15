// Alarm di dalam aplikasi: musik (disintesis di perangkat, tanpa berkas atau lisensi pihak luar), getaran, dan layar alarm netral.
import { APP } from "./config.js";
import { icon, ico } from "./ui.js";

// Nada: [ketukan, nomor nada MIDI, panjang]. Semua melodi ini digubah untuk Temanii.
export const TUNES = {
  embun: { name: "Embun pagi", desc: "Marimba lembut", bpm: 92, beats: 16, voice: "marimba", notes: [[0, 67, 1], [1, 72, 1], [2, 74, 1], [3, 76, 1.5], [4.5, 74, .5], [5, 72, 1], [6, 69, 2], [8, 67, 1], [9, 72, 1], [10, 76, 1], [11, 79, 1.5], [12.5, 76, .5], [13, 74, 1], [14, 72, 2]], bass: [[0, 48], [4, 53], [8, 45], [12, 55]] },
  senja: { name: "Senja", desc: "Kotak musik yang tenang", bpm: 76, beats: 16, voice: "bell", notes: [[0, 76, 1], [1, 79, 1], [2, 84, 2], [4, 83, 1], [5, 79, 1], [6, 76, 2], [8, 74, 1], [9, 77, 1], [10, 81, 2], [12, 79, 1], [13, 76, 1], [14, 72, 2]], bass: [[0, 48], [4, 52], [8, 50], [12, 55]] },
  riang: { name: "Riang", desc: "Petikan ceria", bpm: 126, beats: 16, voice: "pluck", notes: [[0, 72, .5], [.5, 76, .5], [1, 79, .5], [1.5, 76, .5], [2, 81, 1], [3, 79, 1], [4, 77, .5], [4.5, 76, .5], [5, 74, 1], [6, 76, 1.5], [8, 72, .5], [8.5, 76, .5], [9, 79, .5], [9.5, 84, .5], [10, 83, 1], [11, 79, 1], [12, 81, .5], [12.5, 79, .5], [13, 74, 1], [14, 72, 1.5]], bass: [[0, 48], [2, 55], [4, 50], [6, 55], [8, 48], [10, 52], [12, 53], [14, 55]] },
  klasik: { name: "Alarm klasik", desc: "Bip tegas, paling mudah terdengar", bpm: 120, beats: 4, voice: "beep", notes: [[0, 84, .3], [.5, 84, .3], [1, 84, .3], [1.5, 84, .3]], bass: [] }
};
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const VOICE = { marimba: [[1, .5, "sine", 1], [3.93, .1, "sine", .18], [2, .12, "sine", .4]], bell: [[1, .34, "sine", 1.5], [2.01, .16, "sine", .9], [5.4, .05, "sine", .35]], pluck: [[1, .34, "triangle", .6], [2, .12, "triangle", .3], [3, .05, "sine", .16]], beep: [[1, .3, "square", 0], [2, .06, "sine", 0]] };
/** Jadwalkan satu putaran lagu mulai t0. Mengembalikan panjangnya (detik). Juga dipakai untuk uji dengan OfflineAudioContext. */
export function scheduleTune(ac, dest, key, t0) {
  const T = TUNES[key] || TUNES.embun, b = 60 / T.bpm;
  const hit = (f, at, len, parts, k = 1) => { for (const [mul, g, type, dec] of parts) { const o = ac.createOscillator(), v = ac.createGain(), end = dec ? at + Math.max(dec, .1) : at + len; o.type = type; o.frequency.value = f * mul;
    v.gain.setValueAtTime(.0001, at); v.gain.exponentialRampToValueAtTime(g * k, at + .006); if (dec) v.gain.exponentialRampToValueAtTime(.0001, end); else { v.gain.setValueAtTime(g * k, end - .02); v.gain.exponentialRampToValueAtTime(.0001, end); } o.connect(v).connect(dest); o.start(at); o.stop(end + .03); } };
  for (const [at, m, len] of T.notes) hit(hz(m), t0 + at * b, len * b, VOICE[T.voice]);
  for (const [at, m] of T.bass) hit(hz(m), t0 + at * b, 1, [[1, .26, "sine", 1.3], [2, .07, "triangle", .7]], .9);
  return T.beats * b;
}

let ac = null, playing = null;
function audio() { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; if (!ac || ac.state === "closed") ac = new A(); return ac; }
/** Peramban hanya mengizinkan suara setelah layar pernah disentuh; siapkan pada sentuhan pertama. */
export function unlockAudio() { const f = () => { const a = audio(); a?.resume?.().catch(() => {}); if (a?.state === "running") ["pointerdown", "keydown"].forEach((e) => removeEventListener(e, f, true)); }; ["pointerdown", "keydown"].forEach((e) => addEventListener(e, f, true)); }
export function stopTune() { if (!playing) return; const p = playing; playing = null; clearTimeout(p.t); clearTimeout(p.end); try { p.g.gain.cancelScheduledValues(ac.currentTime); p.g.gain.setTargetAtTime(0, ac.currentTime, .06); } catch {} setTimeout(() => { try { p.g.disconnect(); } catch {} }, 400); }
/** Putar lagu berulang selama secs detik. Mengembalikan false bila suara masih diblokir peramban. */
export function playTune(key, vol = .7, secs = 60) {
  stopTune(); const a = audio(); if (!a) return false; a.resume?.().catch(() => {});
  const g = a.createGain(), c = a.createDynamicsCompressor(); g.gain.setValueAtTime(.0001, a.currentTime); g.gain.linearRampToValueAtTime(Math.max(.05, vol), a.currentTime + (secs > 10 ? 3 : .2)); g.connect(c).connect(a.destination);
  const me = (playing = { g }); let at = a.currentTime + .08; const loop = () => { if (playing !== me) return; const len = scheduleTune(a, g, key, at); at += len; me.t = setTimeout(loop, Math.max(50, (at - a.currentTime - .25) * 1000)); }; loop();
  me.end = setTimeout(() => playing === me && stopTune(), secs * 1000); return a.state === "running";
}
export const canVibrate = () => "vibrate" in navigator;
export const VIB = [500, 250, 500, 250, 900, 600];
let vibT = 0;
export const stopVibrate = () => { clearInterval(vibT); vibT = 0; if (canVibrate()) navigator.vibrate(0); };
export function startVibrate(secs = 60) { if (!canVibrate()) return; stopVibrate(); const go = () => navigator.vibrate(VIB); go(); vibT = setInterval(go, VIB.reduce((a, b) => a + b, 0) + 100); setTimeout(stopVibrate, secs * 1000); }

/** Layar alarm. Teksnya netral: tidak menyebut obat atau HIV, karena bisa muncul di atas layar kunci PIN. */
export function showAlarm({ prefs, text = "Waktunya catatan harian", onOpen, onSnooze } = {}) {
  document.querySelector(".alarm")?.remove(); const d = new Date(), el = document.createElement("div"); el.className = "alarm"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "al-t");
  el.innerHTML = `<div class="al-bell">${icon.bell}</div><div class="al-time">${String(d.getHours()).padStart(2, "0")}.${String(d.getMinutes()).padStart(2, "0")}</div><h2 id="al-t">${APP.disguiseName}</h2><p>${text}</p><span class="al-hint" hidden>Ketuk layar untuk menyalakan suara</span>
    <button type="button" class="btn light big" data-al="open">Buka catatan</button><button type="button" class="btn outline-light" data-al="snooze">${ico("clock")} Ingatkan 10 menit lagi</button><button type="button" class="btn outline-light" data-al="off">Matikan</button>`;
  document.body.appendChild(el);
  const start = () => prefs.sound && playTune(prefs.tune, prefs.vol, prefs.secs); if (prefs.sound) { start(); setTimeout(() => { if (el.isConnected && ac && ac.state !== "running") el.querySelector(".al-hint").hidden = false; }, 400); }
  if (prefs.vibrate) startVibrate(prefs.secs);
  const close = () => { stopTune(); stopVibrate(); el.remove(); document.removeEventListener("keydown", esc); }, esc = (e) => e.key === "Escape" && close(); document.addEventListener("keydown", esc);
  el.addEventListener("click", (e) => { const b = e.target.closest("[data-al]")?.dataset.al; if (!b) { const h = el.querySelector(".al-hint"); if (!h.hidden) { h.hidden = true; start(); } return; } close(); if (b === "open") onOpen?.(); if (b === "snooze") onSnooze?.(); });
  el.querySelector("[data-al=open]").focus(); return close;
}
