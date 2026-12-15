// Klien Tanya AI: mengirim pertanyaan ke Cloudflare Worker Temanii (yang meneruskan ke Gemini/Claude/OpenAI)
// dan menerima jawaban bertahap (streaming). Kunci API tidak pernah ada di aplikasi.
import { APP } from "./config.js";
import { auth } from "./firebase.js";

export const configured = () => !!APP.ai?.endpoint;
export const online = () => navigator.onLine !== false;

export class AiError extends Error { constructor(code, msg, retryAfter) { super(msg || code); this.code = code; this.retryAfter = retryAfter; } }

/**
 * Kirim percakapan. onText(teksSejauhIni) dipanggil setiap ada potongan baru.
 * messages: [{role:"user"|"assistant", content}] — pesan terakhir harus dari user.
 */
export async function ask({ system, messages, onText, signal }) {
  if (!configured()) throw new AiError("not_configured");
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new AiError("auth");
  let res;
  try {
    res = await fetch(APP.ai.endpoint.replace(/\/$/, "") + "/chat", {
      method: "POST", signal,
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ system, messages })
    });
  } catch (e) { if (e.name === "AbortError") throw e; throw new AiError("network"); }
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    throw new AiError(res.status === 429 ? "rate_limited" : res.status === 401 ? "auth" : "upstream", j.detail || j.error, j.retryAfter);
  }
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "", text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split("\n\n"); buf = parts.pop();
      for (const p of parts) {
        const d = p.replace(/^data:\s*/, "").trim(); if (!d || d === "[DONE]") continue;
        try { const t = JSON.parse(d).t; if (t) { text += t; onText?.(text); } } catch { /* abaikan */ }
      }
    }
  } catch (e) { if (e.name !== "AbortError" && !text) throw new AiError("network"); }
  return text.trim();
}
