// Penerjemah tampilan untuk layar lama. Kamus di js/en.js: {"teks Indonesia": "English"}; bagian yang berubah-ubah ditulis {0}, {1}, dst.
// Yang tidak diterjemahkan: isi chat, unggahan komunitas, isian formulir, dan apa pun di dalam [data-notr].
import { EN as DICT } from "./en.js";
import { dict } from "./lang.js";
const SKIP = "[data-notr],.bub .tx,.bub .ai-md,.wa-cap,.wa-body .msg,.rd-body,textarea,script,style,code,[contenteditable]", norm = (s) => s.replace(/[⁠​]/g, "").replace(/‑/g, "-").replace(/\s+/g, " ").trim();
const exact = new Map(), pats = [];
for (const [k, v] of Object.entries(DICT)) { const n = norm(k); if (!/\{\d\}/.test(n)) { exact.set(n, v); continue; }
  pats.push({ re: new RegExp("^" + n.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\d)\}/g, "(.*?)") + "$", "s"), ids: [...n.matchAll(/\{(\d)\}/g)].map((m) => +m[1]), v, head: n.split(/\{\d\}/)[0], w: n.replace(/\{\d\}/g, "").length }); }
pats.sort((a, b) => b.w - a.w); const cache = new Map();
const one = (s) => { if (exact.has(s)) return exact.get(s); for (const p of pats) { if (p.head && !s.startsWith(p.head)) continue; const m = p.re.exec(s); if (m) { if (p.w <= 12 && !p.head && !/^[\d.,+–-]+$/.test(m[1].trim())) continue; const g = {}; p.ids.forEach((id, i) => (g[id] = part(m[i + 1]))); return p.v.replace(/\{(\d)\}/g, (_, d) => g[d] ?? ""); } } return null; };
dict.get = (s) => exact.get(norm(s)) ?? s;
/** Potongan di dalam kalimat: diterjemahkan bila persis ada di kamus. */
const part = (s) => { const t = s.trim(); if (!t || !/[a-z]/i.test(t)) return s; const x = exact.get(t) ?? (/ · |, /.test(t) ? t.split(/( · |, )/).map((y) => exact.get(y.trim()) ?? y).join("") : null); return x == null ? s : s.replace(t, () => x); };
export function tr(raw) {
  const s = norm(String(raw ?? "")); if (s.length < 2 || !/[A-Za-z]/.test(s)) return raw; if (cache.has(s)) { const c = cache.get(s); return c == null ? raw : raw.replace(/\S[\s\S]*\S|\S/, () => c); }
  let v = one(s); if (v == null && s.includes(" · ")) { const ps = s.split(" · "), ts = ps.map((p) => one(p) ?? p); if (ts.some((t, i) => t !== ps[i])) v = ts.join(" · "); }
  if (v == null && /[.:,]$/.test(s)) { const t = one(s.slice(0, -1)); if (t != null) v = t + s.slice(-1); }
  if (v != null) v = v.replace(/(^|[^\d.,])1 (time|pill|day|month|dose|question|minute|point|member|service|message|star|review)s\b/g, "$11 $2");
  if (cache.size > 4000) cache.clear(); cache.set(s, v); return v == null ? raw : raw.replace(/\S[\s\S]*\S|\S/, () => v);
}
const done = new WeakMap(); // hasil terjemahan tidak diterjemahkan ulang
const put = (t) => { if (done.get(t) === t.data) return; const o = t.data, v = tr(o); if (v !== o) { done.set(t, v); t.data = v; } };
const ATTR = ["aria-label", "placeholder", "title", "alt", "data-label", "data-tipcell"];
const attrs = (e) => { if (e.closest("[data-notr]")) return; for (const a of ATTR) if (e.hasAttribute(a)) { const o = e.getAttribute(a), n = tr(o); if (n !== o) e.setAttribute(a, n); } };
function walk(n) {
  if (n.nodeType === 3) { if (n.parentElement && !n.parentElement.closest(SKIP)) put(n); return; }
  if (n.nodeType !== 1) return; attrs(n); if (n.matches("script,style,[data-notr]")) return; n.querySelectorAll(ATTR.map((a) => `[${a}]`).join(",")).forEach(attrs);
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), q = []; for (let t; (t = w.nextNode());) q.push(t); for (const t of q) if (t.parentElement && !t.parentElement.closest(SKIP)) put(t);
}
/** Pengamat berjalan sebelum layar digambar, jadi teks Indonesia tidak sempat terlihat. */
export function startTranslate() {
  document.documentElement.lang = "en"; walk(document.body); document.addEventListener("splashdone", () => walk(document.body), { once: true });
  new MutationObserver((ms) => { for (const m of ms) if (m.type === "childList") m.addedNodes.forEach(walk); else if (m.type === "characterData") walk(m.target); else attrs(m.target); }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
}
