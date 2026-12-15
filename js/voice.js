// Suara: memilih suara Indonesia paling alami yang ada di HP, merapikan teks agar enak didengar,
// dan rekaman suara manusia untuk materi (diunggah admin, disimpan sebagai beberapa potongan di pubmedia).
import { db, doc, setDoc, deleteDoc, getDoc } from "./store.js";
import { icon, toast } from "./ui.js";
import { getA11y, speak, stopSpeak, canSpeak } from "./a11y.js";

// ---------- rekaman ----------
const PART = 630000, MAX = 3e6, MIME = { "audio/mpeg": "audio/mpeg", "audio/mp3": "audio/mpeg", "audio/mp4": "audio/mp4", "audio/x-m4a": "audio/mp4", "audio/m4a": "audio/mp4", "audio/aac": "audio/aac", "audio/ogg": "audio/ogg", "audio/webm": "audio/webm", "audio/wav": "audio/wav", "audio/x-wav": "audio/wav", "audio/wave": "audio/wav" };
const toB64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s); };
/** Unggah rekaman → rujukan "pa:id1,id2|mime". */
export async function uploadAudio(blob, by) {
  const mime = MIME[(blob.type || "").split(";")[0]] || (/\.mp3$/i.test(blob.name || "") ? "audio/mpeg" : /\.m4a$/i.test(blob.name || "") ? "audio/mp4" : ""); if (!mime) throw new Error("Format tidak didukung. Pakai MP3 atau M4A.");
  if (blob.size > MAX) throw new Error("Rekaman terlalu besar (maks. 3 MB). Turunkan kualitas ke 64 kbps mono."); if (blob.size < 1000) throw new Error("Rekaman kosong.");
  const u8 = new Uint8Array(await blob.arrayBuffer()), ids = []; for (let i = 0, k = 0; i < u8.length; i += PART, k++) { const id = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + k; await setDoc(doc(db, "pubmedia", id), { data: `data:${mime};base64,${toB64(u8.subarray(i, i + PART))}`, by, at: Date.now() }); ids.push(id); }
  return `pa:${ids.join(",")}|${mime}`;
}
const idsOf = (ref) => (String(ref).startsWith("pa:") ? ref.slice(3).split("|")[0].split(",") : []);
export const deleteAudio = (ref) => Promise.all(idsOf(ref).map((id) => deleteDoc(doc(db, "pubmedia", id)).catch(() => {})));
const cache = new Map();
async function audioUrl(ref) { if (cache.has(ref)) return cache.get(ref); const parts = await Promise.all(idsOf(ref).map(async (id) => { const s = await getDoc(doc(db, "pubmedia", id)); if (!s.exists()) throw new Error("hilang"); return Uint8Array.from(atob(s.data().data.split(",")[1]), (c) => c.charCodeAt(0)); })); const u = URL.createObjectURL(new Blob(parts, { type: ref.split("|")[1] || "audio/mpeg" })); cache.set(ref, u); return u; }
/** Rekam dari mikrofon. Mengembalikan {stop(), done: Promise<Blob>}; berhenti sendiri setelah 10 menit. */
export async function recordAudio(onTick) {
  let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, channelCount: 1 } }); } catch { throw new Error("Izinkan mikrofon untuk merekam."); }
  const mime = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/ogg;codecs=opus"].find((x) => MediaRecorder.isTypeSupported?.(x)) || "", mr = new MediaRecorder(st, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 40000 }), ch = []; let s = 0;
  const t = setInterval(() => { onTick?.(++s); if (s >= 600) mr.stop(); }, 1000); mr.ondataavailable = (e) => e.data.size && ch.push(e.data);
  const done = new Promise((res) => { mr.onstop = () => { clearInterval(t); st.getTracks().forEach((x) => x.stop()); res(new Blob(ch, { type: mr.mimeType || "audio/webm" })); }; }); mr.start(500); onTick?.(0); return { stop: () => mr.state !== "inactive" && mr.stop(), done };
}

// ---------- tombol Dengarkan pada materi ----------
export const listenBtn = (x) => (x.audio || canSpeak() ? `<button type="button" class="listen" data-act="listen" aria-pressed="false"><span class="li-i">${icon.play}</span><span class="li-t"><b>Dengarkan</b><small>${x.audio ? "Dibacakan oleh tim Temanii" : "Dibacakan dengan suara HP"}</small></span></button>` : "");
let player = null;
export function stopListen() { player?.pause(); player = null; stopSpeak(); }
export async function toggleListen(btn, x, text) {
  const ui = (on) => { btn.setAttribute("aria-pressed", String(on)); btn.querySelector(".li-i").innerHTML = on ? icon.pause : icon.play; btn.querySelector("b").textContent = on ? "Berhenti" : "Dengarkan"; };
  if (btn.getAttribute("aria-pressed") === "true") { if (player) player.pause(); else stopSpeak(); ui(false); return; }
  if (x.audio) { try { if (!player || player._ref !== x.audio) { player = new Audio(await audioUrl(x.audio)); player._ref = x.audio; player.onended = () => ui(false); } player.playbackRate = getA11y().rate || 1; await player.play(); ui(true); return; } catch (e) { console.warn(e); player = null; toast("Rekaman tidak bisa diputar. Memakai suara HP."); } }
  if (speak(text, () => ui(false))) ui(true);
}
