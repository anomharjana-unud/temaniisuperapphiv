// Grafik ringan tanpa pustaka: garis dengan tooltip, bar tersegmen 100%, dan pita harian.
// Warna perasaan: skala divergen merah ↔ abu-abu ↔ biru (diuji untuk buta warna; label teks selalu menyertai).
import { LOC } from "./lang.js";
import { esc } from "./ui.js";

export const MOOD_COLORS = ["#B42318", "#E2735F", "#C9C3C0", "#5B9BE6", "#1F5FA8"];
export const STATUS = {
  good: { c: "#0A8A1F", bg: "#E3F4E6", icon: "✓" }, warning: { c: "#A15C07", bg: "#FCEFD3", icon: "!" },
  serious: { c: "#C2410C", bg: "#FDE8DC", icon: "!" }, critical: { c: "#B91C1C", bg: "#FDE2E2", icon: "!!" }, info: { c: "#45517A", bg: "#E6E9F3", icon: "i" }
};
const fmtD = (t) => new Date(t).toLocaleDateString(LOC, { day: "numeric", month: "short", year: "2-digit" });

/** Grafik garis satu seri. pts: [{t, v, label}]. Opsi: min, max, band [lo, hi, teks], ref [nilai, teks], unit, height. */
export function lineChart(pts, { min = 0, max = 100, band = null, ref = null, height = 150, unit = "", color = "#B23A48", yTicks = null } = {}) {
  if (!pts.length) return "";
  const W = 320, H = height, L = 30, R = 10, T = 10, B = 22;
  const t0 = pts[0].t, t1 = pts.length > 1 ? pts[pts.length - 1].t : t0 + 864e5;
  const x = (t) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R) * (pts.length > 1 ? 1 : 0) + (pts.length > 1 ? 0 : (W - L - R) / 2);
  const y = (v) => T + (1 - (Math.min(max, Math.max(min, v)) - min) / (max - min)) * (H - T - B);
  const ticks = yTicks || [min, (min + max) / 2, max];
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const data = esc(JSON.stringify(pts.map((p) => ({ x: +x(p.t).toFixed(1), y: +y(p.v).toFixed(1), l: p.label ?? `${p.v}${unit}`, d: fmtD(p.t) }))));
  return `<div class="lc" data-pts="${data}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik ${pts.length} hasil, terakhir ${esc(pts[pts.length - 1].label ?? pts[pts.length - 1].v)}">
    ${band ? `<rect x="${L}" y="${y(band[1])}" width="${W - L - R}" height="${y(band[0]) - y(band[1])}" fill="#E3F4E6"/><text x="${W - R - 4}" y="${y(band[1]) + 12}" text-anchor="end" class="lc-bt">${esc(band[2])}</text>` : ""}
    ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="lc-g"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="lc-t">${v}</text>`).join("")}
    ${ref ? `<line x1="${L}" x2="${W - R}" y1="${y(ref[0])}" y2="${y(ref[0])}" class="lc-ref"/><text x="${W - R - 4}" y="${y(ref[0]) - 5}" text-anchor="end" class="lc-bt">${esc(ref[1])}</text>` : ""}
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p) => `<circle cx="${x(p.t)}" cy="${y(p.v)}" r="4.5" fill="${color}" stroke="#fff" stroke-width="2"/>`).join("")}
    <text x="${L}" y="${H - 5}" class="lc-t">${fmtD(t0)}</text>${pts.length > 1 ? `<text x="${W - R}" y="${H - 5}" text-anchor="end" class="lc-t">${fmtD(t1)}</text>` : ""}
    <line class="lc-x" y1="${T}" y2="${H - B}" x1="0" x2="0" visibility="hidden"/></svg><div class="lc-tip" hidden></div></div>`;
}
/** Tooltip + garis bantu untuk semua grafik garis (mouse & sentuh). */
export function mountCharts(root) {
  root.querySelectorAll(".lc").forEach((el) => {
    const pts = JSON.parse(el.dataset.pts), svg = el.querySelector("svg"), tip = el.querySelector(".lc-tip"), cross = el.querySelector(".lc-x");
    const show = (cx) => {
      const r = svg.getBoundingClientRect(), vx = ((cx - r.left) / r.width) * 320;
      const p = pts.reduce((a, b) => (Math.abs(b.x - vx) < Math.abs(a.x - vx) ? b : a));
      cross.setAttribute("x1", p.x); cross.setAttribute("x2", p.x); cross.setAttribute("visibility", "visible");
      tip.hidden = false; tip.innerHTML = `<b>${esc(p.l)}</b><span>${esc(p.d)}</span>`;
      const px = (p.x / 320) * r.width; tip.style.left = Math.min(r.width - 8 - tip.offsetWidth, Math.max(8, px - tip.offsetWidth / 2)) + "px"; tip.style.top = Math.max(0, (p.y / svg.viewBox.baseVal.height) * r.height - 54) + "px";
    };
    const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); };
    el.addEventListener("pointermove", (e) => show(e.clientX)); el.addEventListener("pointerdown", (e) => show(e.clientX)); el.addEventListener("pointerleave", hide);
  });
  root.querySelectorAll("[data-tipcell]").forEach((c) => c.addEventListener("click", () => {
    const box = c.closest("[data-tipbox]"); const out = box?.querySelector("[data-tipout]"); if (out) out.textContent = c.dataset.tipcell;
    box.querySelectorAll("[data-tipcell]").forEach((x) => x.classList.toggle("on", x === c));
  }));
}
/** Bar tersegmen 100% (dengan celah 2px) + label persen. parts: [{label, n, color}]. */
export function segBar(parts) {
  const total = parts.reduce((a, p) => a + p.n, 0) || 1;
  return `<div class="segb" role="img" aria-label="${esc(parts.filter((p) => p.n).map((p) => `${p.label} ${Math.round((p.n / total) * 100)}%`).join(", "))}">${parts.filter((p) => p.n).map((p) => `<i style="flex:${p.n};background:${p.color}" title="${esc(p.label)} ${Math.round((p.n / total) * 100)}%"></i>`).join("")}</div>`;
}
/** Kolom per periode (satu seri). rows: [{l, v, full}]. Arahkan atau ketuk untuk melihat angkanya. */
export function columns(rows, { color = "#B23A48", label = "", height = 130 } = {}) {
  const max = Math.max(1, ...rows.map((r) => r.v)), step = Math.max(1, Math.ceil(rows.length / 7)), last = rows[rows.length - 1];
  return `<div class="cc" data-tipbox role="group" aria-label="${esc(label)}"><div class="cc-y"><span>${max.toLocaleString(LOC)}</span><span>0</span></div><div class="cc-p" style="height:${height}px">${rows.map((r) => `<button type="button" data-tipcell="${esc(`${r.full || r.l}: ${r.v.toLocaleString(LOC)}`)}" title="${esc(`${r.full || r.l}: ${r.v.toLocaleString(LOC)}`)}" aria-label="${esc(`${r.full || r.l}: ${r.v}`)}"><i style="height:${(r.v / max) * 100}%;background:${color}"></i></button>`).join("")}</div>
    <div class="cc-x">${rows.map((r, i) => `<span>${(rows.length - 1 - i) % step === 0 ? esc(r.l) : ""}</span>`).join("")}</div><span class="tiny muted" data-tipout>${last ? esc(`${last.full || last.l}: ${last.v.toLocaleString(LOC)}`) : ""}</span></div>`;
}
/** Batang mendatar dengan label dan angka. rows: [{l, v, t}]; t = teks angka. */
export function hbars(rows, { color = "#B23A48", max = null } = {}) {
  const m = max ?? Math.max(1, ...rows.map((r) => Number(r.v) || 0));
  return `<div class="hb">${rows.map((r) => `<div class="hb-r"><span class="hb-l">${esc(r.l)}</span><span class="hb-b"><i style="width:${Math.max(0, Math.min(100, ((Number(r.v) || 0) / m) * 100))}%;background:${color}"></i></span><b class="hb-v">${esc(r.t ?? r.v)}</b></div>`).join("")}</div>`;
}
