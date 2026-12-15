// Markdown ringan (tebal, miring, daftar, judul, tautan) yang aman: teks di-escape lebih dulu.
import { esc } from "./ui.js";

/** Ubah teks markdown sederhana menjadi HTML aman. */
export function md(t) {
  const inline = (x) => x.replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|#\/[^\s)]+)\)/g, (m, l, u) => `<a href="${u}" ${u.startsWith("http") ? 'target="_blank" rel="noopener noreferrer"' : ""}>${l}</a>`);
  const lines = esc(t).split("\n"); let out = "", list = null;
  const close = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const raw of lines) {
    const l = raw.trimEnd(); const ul = l.match(/^\s*[-•*]\s+(.*)/), ol = l.match(/^\s*\d+[.)]\s+(.*)/);
    if (ul || ol) { const k = ul ? "ul" : "ol"; if (list !== k) { close(); out += `<${k}>`; list = k; } out += `<li>${inline((ul || ol)[1])}</li>`; continue; }
    close();
    if (!l.trim()) { out += `<span class="gap"></span>`; continue; }
    if (/^#{1,4}\s/.test(l)) { out += `<b class="h">${inline(l.replace(/^#{1,4}\s/, ""))}</b>`; continue; }
    out += `<p>${inline(l)}</p>`;
  }
  close(); return out;
}
