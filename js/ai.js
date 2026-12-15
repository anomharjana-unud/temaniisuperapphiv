// Mesin AI di perangkat: wllama (llama.cpp WebAssembly/WebGPU) + model GGUF kecil.
// Semua percakapan diproses di perangkat; tidak ada teks yang dikirim ke server.
import { APP } from "./config.js";

const VENDOR = new URL("./vendor/wllama/", import.meta.url).href;
let W = null, loadedId = null, loadingP = null;

const quiet = { debug() {}, log() {}, info() {}, warn: (...a) => console.warn("[ai]", ...a), error: (...a) => console.error("[ai]", ...a) };
export const MODELS = APP.ai.models;
export const modelById = (id) => MODELS.find((m) => m.id === id) || MODELS[0];
export const hasWebGPU = () => !!navigator.gpu;
export const deviceMemGB = () => navigator.deviceMemory || (/(Android|iPhone|iPad)/.test(navigator.userAgent) ? 3 : 8);
export const recommended = () => (deviceMemGB() >= 6 && !/(Android|iPhone|iPad)/.test(navigator.userAgent) ? "pintar" : "ringan");
export const chosen = () => localStorage.getItem("t_ai_model");
export const setChosen = (id) => localStorage.setItem("t_ai_model", id);
export const isLoaded = () => !!loadedId;

async function wllama() {
  if (W) return W;
  const { Wllama } = await import("./vendor/wllama/index.js");
  W = new Wllama({ default: VENDOR + "wllama.wasm" }, { allowOffline: true, logger: quiet, parallelDownloads: 3 });
  W.setCompat({ wasm: VENDOR + "compat/wllama.wasm" });
  return W;
}

/** Model mana yang sudah tersimpan di perangkat. */
export async function downloaded() {
  try {
    const w = await wllama(); const list = await w.modelManager.getModels();
    return MODELS.filter((m) => list.some((x) => x.url === m.url && x.validate?.() !== "invalid")).map((m) => m.id);
  } catch { return []; }
}
export async function storageInfo() {
  try { const e = await navigator.storage.estimate(); return { free: (e.quota || 0) - (e.usage || 0), quota: e.quota || 0 }; } catch { return { free: Infinity, quota: 0 }; }
}

/** Unduh model sekali (bisa dilanjutkan jika terputus). onProgress(0..1, loaded, total). */
export async function download(id, onProgress, signal) {
  const m = modelById(id); const w = await wllama();
  navigator.storage?.persist?.().catch(() => {});
  await w.modelManager.downloadModel(m.url, { progressCallback: ({ loaded, total }) => onProgress?.(total ? loaded / total : 0, loaded, total || m.bytes), signal, retries: 8 });
}
export async function remove(id) {
  const m = modelById(id); const w = await wllama();
  if (loadedId === id) await unload();
  const list = await w.modelManager.getModels({ includeInvalid: true }); for (const x of list) if (x.url === m.url) await x.remove();
}
export async function unload() { if (W && loadedId) { await W.exit().catch(() => {}); W = null; loadedId = null; } }

/** Muat model ke memori (sekali per sesi). Mencoba WebGPU dulu, lalu CPU. */
export async function ensureLoaded(id, onStage) {
  if (loadedId === id) return;
  if (loadingP) return loadingP;
  loadingP = (async () => {
    if (loadedId && loadedId !== id) await unload();
    const m = modelById(id);
    const base = { n_ctx: APP.ai.nCtx, useCache: true, reasoning: false, warmup: false, rpc_workers: 0 };
    onStage?.("Menyiapkan AI di perangkatmu…");
    let w = await wllama();
    try { await w.loadModelFromUrl(m.url, { ...base, n_gpu_layers: hasWebGPU() ? 99 : 0 }); }
    catch (e) {
      if (!hasWebGPU()) throw e;
      console.warn("[ai] WebGPU gagal, beralih ke CPU", e); onStage?.("Beralih ke mode CPU…");
      await w.exit().catch(() => {}); W = null; w = await wllama();
      await w.loadModelFromUrl(m.url, { ...base, n_gpu_layers: 0 });
    }
    loadedId = id;
  })().finally(() => { loadingP = null; });
  return loadingP;
}

/** Hasilkan jawaban bertahap. onToken(teksSejauhIni). Mengembalikan {text, truncated}. */
export async function generate(messages, { onToken, signal } = {}) {
  const w = await wllama(); let text = "", finish = null;
  const it = await w.createChatCompletion({
    messages, stream: true, abortSignal: signal,
    max_tokens: APP.ai.maxTokens, temperature: APP.ai.temperature, temp: APP.ai.temperature, top_p: 0.9, top_k: 20, min_p: 0, presence_penalty: 1.2, penalty_present: 1.2,
    chat_template_kwargs: { enable_thinking: false }, cache_prompt: true
  });
  try {
    for await (const ch of it) {
      const c = ch.choices?.[0]; if (!c) continue;
      const d = c.delta?.content; if (d) { text += d; onToken?.(text); }
      if (c.finish_reason) finish = c.finish_reason;
    }
  } catch (e) {
    const aborted = e?.name === "AbortError" || /abort/i.test(String(e?.message));
    if (!aborted && !text) throw e; // gagal sebelum ada teks: tampilkan pesan kesalahan
    if (!aborted) console.warn("[ai] aliran terputus, teks sebagian dipertahankan", e);
  }
  // jaga-jaga bila model tetap menulis blok berpikir
  text = text.replace(/<think>[\s\S]*?<\/think>\s*/g, "").trim();
  return { text, truncated: finish === "length" };
}
