// Komponen tampilan bersama. Semua teks dari pengguna WAJIB lewat esc() untuk mencegah XSS.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const nl2br = (v) => esc(v).replace(/\n/g, "<br>");

const P = (d) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  back: P('<path d="M15 6l-6 6 6 6"/>'),
  next: P('<path d="M9 6l6 6-6 6"/>'),
  lock: P('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  home: P('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  heart: P('<path d="M12 20s-7-4.3-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.7-7 10-7 10z"/><path d="M8 11h2l1-2 2 4 1-2h2"/>'),
  pin: P('<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  chat: P('<path d="M4 5h16v11H9l-5 4z"/>'),
  grid: P('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
  chatS: P('<path d="M4 5h16v11H9l-5 4z" fill="currentColor" fill-opacity=".2"/>'),
  ai: P('<path d="M4 5h16v11H9l-5 4z"/><path d="M9 10h.01M12 10h.01M15 10h.01"/>'),
  coin: P('<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9 11h6"/>'),
  people: P('<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20a6 6 0 0 1 12 0M10 20a6 6 0 0 1 12 0"/>'),
  book: P('<path d="M3 6l9-3 9 3-9 3z"/><path d="M7 8v6c3 2 7 2 10 0V8"/>'),
  check: P('<path d="M5 12l4 4 10-10"/>'),
  x: P('<path d="M6 6l12 12M18 6L6 18"/>'),
  mic: P('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
  send: P('<path d="M4 12l16-8-6 16-3-7z"/>'),
  alert: P('<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'),
  clock: P('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  search: P('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'),
  exit: P('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>'),
  speaker: P('<path d="M4 9.5v5h3.5L12 19V5L7.500 9.500z" fill="currentColor" fill-opacity=".2"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'),
  stop: P('<rect x="6.500" y="6.500" width="11" height="11" rx="2.500" fill="currentColor" fill-opacity=".25"/>'),
  play: P('<path d="M8 5.500l10.500 6.500L8 18.500z" fill="currentColor" fill-opacity=".25"/>'),
  pause: P('<path d="M9 6v12M15 6v12" stroke-width="3"/>'),
  tips: P('<path d="M12 3a6 6 0 0 0-3.600 10.800c.7.600 1.100 1.300 1.100 2.200h5c0-.9.400-1.600 1.100-2.200A6 6 0 0 0 12 3z" fill="currentColor" fill-opacity=".2"/><path d="M9.800 18.500h4.400M10.800 21h2.400"/>'),
  tour: P('<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".15"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>'),
  bell: P('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15z" fill="currentColor" fill-opacity=".2"/><path d="M10 20.500a2.200 2.200 0 0 0 4 0"/>'),
  music: P('<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500" fill="currentColor" fill-opacity=".25"/><circle cx="16.500" cy="16" r="2.500" fill="currentColor" fill-opacity=".25"/>'),
  vibrate: P('<rect x="8" y="4" width="8" height="16" rx="2" fill="currentColor" fill-opacity=".2"/><path d="M5 9v6M2.500 10.500v3M19 9v6M21.500 10.500v3"/>'),
  camera: P('<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z" fill="currentColor" fill-opacity=".15"/><circle cx="12" cy="13" r="3.500"/>'),
  clip: P('<path d="M18.500 11l-7 7a4.200 4.200 0 0 1-6-6l7.500-7.500a2.800 2.800 0 0 1 4 4l-7.500 7.500a1.400 1.400 0 0 1-2-2l6.500-6.500"/>'),
  doc: P('<path d="M6 3h8l4 4v14H6z" fill="currentColor" fill-opacity=".15"/><path d="M14 3v4h4M9 12h6M9 16h6"/>'),
  key: P('<circle cx="8" cy="15" r="4" fill="currentColor" fill-opacity=".2"/><path d="M11 12l8-8M16 7l2.500 2.500M13.500 9.500l2 2"/>'),
  calendar: P('<rect x="4" y="5.500" width="16" height="15" rx="2.500" fill="currentColor" fill-opacity=".12"/><path d="M4 10h16M8 3.500v4M16 3.500v4"/>'),
  bolt: P('<path d="M13 3L5 13.500h6L10.500 21 19 10h-6z" fill="currentColor" fill-opacity=".25"/>'),
  flame: P('<path d="M12 3c1 3.500 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .300 1.500 1 2 1.500 2C10.500 8 11 5.500 12 3z" fill="currentColor" fill-opacity=".25"/>'),
  ban: P('<circle cx="12" cy="12" r="8.500"/><path d="M6.200 6.200l11.600 11.600"/>'),
  star: P('<path d="M12 3.500l2.600 5.500 6 .8-4.400 4.100 1.100 6L12 17l-5.300 2.900 1.100-6L3.400 9.800l6-.8z"/>'),
  starFull: P('<path d="M12 3.500l2.600 5.500 6 .8-4.400 4.100 1.100 6L12 17l-5.300 2.900 1.100-6L3.400 9.800l6-.8z" fill="currentColor"/>'),
  up: P('<path d="M6 15l6-6 6 6"/>'), down: P('<path d="M6 9l6 6 6-6"/>'),
  trash: P('<path d="M5 7h14M9.500 7V4.500h5V7M7 7l1 13h8l1-13" fill="currentColor" fill-opacity=".12"/><path d="M10.500 11v5.500M13.500 11v5.500"/>'),
  copy: P('<rect x="8" y="8" width="12" height="12" rx="2.500" fill="currentColor" fill-opacity=".15"/><path d="M16 8V5.500A1.500 1.500 0 0 0 14.500 4h-9A1.500 1.500 0 0 0 4 5.500v9A1.500 1.500 0 0 0 5.500 16H8"/>'),
  edit: P('<path d="M5 19l1-4L16 5l3 3L9 18z" fill="currentColor" fill-opacity=".2"/><path d="M14 7l3 3"/>'),
  image: P('<rect x="4" y="5" width="16" height="14" rx="2.500" fill="currentColor" fill-opacity=".12"/><circle cx="9" cy="10" r="1.500"/><path d="M5 17l4.500-4 3 2.500L16 12l4 4"/>'),
  download: P('<path d="M12 4v11M8 11l4 4 4-4M5 19.500h14"/>'), upload: P('<path d="M12 15V4M8 8l4-4 4 4M5 19.500h14"/>'),
  target: P('<circle cx="12" cy="12" r="6.500" fill="currentColor" fill-opacity=".15"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>')
};
/** Ikon kecil sejajar dengan teks. */
export const ico = (k, s = 18) => (icon[k] || "").replace('width="22" height="22"', `width="${s}" height="${s}" class="ico"`);
/** Emoji perasaan: 0 Berat … 4 Senang. Satu-satunya tempat emoji dipakai di tampilan; selebihnya ikon flat. */
const MOOD_EMOJI = ["😢", "😟", "😐", "🙂", "😄"];
export const face = (i, s = 30) => `<span class="face" style="font-size:${s}px" aria-hidden="true">${MOOD_EMOJI[i]}</span>`;

const TABS = [
  ["beranda", "#/beranda", "Beranda", icon.home],
  ["kesehatanku", "#/kesehatanku", "Kesehatanku", icon.heart],
  ["layanan", "#/layanan", "Layanan", icon.pin],
  ["dukungan", "#/dukungan", "Dukungan", icon.chat],
  ["semua", "#/menu", "Semua", icon.grid]
];
export const navBar = (active) =>
  `<nav class="bnav" aria-label="Navigasi utama">${TABS.map(([k, h, l, i]) =>
    `<a href="${h}"${k === active ? ' aria-current="page"' : ""}>${i}<span>${l}</span></a>`).join("")}</nav>`;

// Tautan tambahan rail (diatur app.js sesuai peran).
let railExtra = [];
export const setRailExtra = (list) => { railExtra = list || []; };
const EXTRA = [["#/chat", "Chat pendamping", icon.chat], ["#/komunitas", "Komunitas", icon.people], ["#/asisten", "Tanya AI", icon.ai], ["#/privasi", "Privasi", icon.lock]];
export const logoSvg = (s = 30) => `<svg width="${s}" height="${s}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="24" cy="32" r="15" fill="none" stroke="#F0A3AF" stroke-width="5.5"/><circle cx="40" cy="32" r="15" fill="none" stroke="#B23A48" stroke-width="5.5"/></svg>`;
export const railHtml = (active) => rail(active);
const rail = (active) => {
  const cur = location.hash.split("?")[0];
  const item = (h, l, i, on) => `<a class="ri" href="${h}"${on ? ' aria-current="page"' : ""}>${i}<span>${l}</span></a>`;
  return `<aside class="rail" aria-label="Navigasi"><a class="brand" href="#/beranda">${logoSvg()}<span>Temanii</span></a>
    ${TABS.map(([k, h, l, i]) => item(h, l, i, k === active)).join("")}
    <div class="sep"></div><span class="rl">AKSES CEPAT</span>
    ${EXTRA.map(([h, l, i]) => item(h, l, i, cur === h)).join("")}
    ${railExtra.length ? `<div class="sep"></div>${railExtra.map(([h, l]) => item(h, l, icon.grid, cur.startsWith(h))).join("")}` : ""}
  </aside>`;
};

/** Kerangka satu layar. */
export function page({ title, sub = "", back = "", nav = "", body = "", actions = "", bare = false }) {
  document.body.classList.toggle("has-nav", !!nav);
  const backBtn = back ? `<a class="icon-btn plain" href="${back}" aria-label="Kembali">${icon.back}</a>` : "";
  const help = `<button type="button" class="icon-btn help-btn" data-help aria-label="Bantuan, tur, dan aksesibilitas"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.3 9.4a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.3-2.7 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.2" fill="currentColor"/></svg></button>`;
  const head = title === null ? "" : `<header class="top">${backBtn}<div class="flex1"><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ""}</div><div class="actions">${actions}${help}</div></header>`;
  if (bare) return `${head}<main>${body}</main>`;
  return `<div class="shell">${rail(nav)}<div class="pane">${head}<main>${body}</main></div></div>${nav ? navBar(nav) : ""}`;
}

export const quickExitBtn = () => `<button class="icon-btn" data-act="quick-exit" aria-label="Keluar cepat">${icon.exit}</button>`;

export function toast(msg, ms = 2600) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms);
}

/** Dialog sederhana; resolve dengan nilai data-val tombol yang ditekan (atau null). */
export function modal(html) {
  return new Promise((resolve) => {
    const bg = document.createElement("div");
    bg.className = "modal-bg";
    bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(bg);
    const close = (v) => { bg.remove(); resolve(v); };
    bg.addEventListener("click", (e) => {
      if (e.target === bg) return close(null);
      const b = e.target.closest("[data-val]");
      if (b) close(b.dataset.val === "__form" ? Object.fromEntries(new FormData(bg.querySelector("form"))) : b.dataset.val);
    });
    bg.querySelector("form")?.addEventListener("submit", (e) => { e.preventDefault(); close(Object.fromEntries(new FormData(e.target))); });
    setTimeout(() => bg.querySelector("input,button,select,textarea")?.focus(), 30);
  });
}
export const confirmBox = (title, text, ok = "Ya", cancel = "Batal") =>
  modal(`<h2>${title}</h2><p class="muted">${text}</p><div class="grid2"><button class="btn gray" data-val="no">${cancel}</button><button class="btn" data-val="yes">${ok}</button></div>`).then((v) => v === "yes");

/** Pilihan tunggal/ganda sebagai tombol. */
export const chips = (group, options, selected, { multi = false, cls = "chip", danger = [] } = {}) =>
  options.map(([val, label]) => {
    const on = multi ? (selected || []).includes(val) : selected === val;
    return `<button type="button" class="${cls}${danger.includes(val) ? " danger" : ""}" data-pick="${group}" data-val="${esc(val)}" aria-pressed="${on}">${esc(label)}</button>`;
  }).join("");

export const yn = (key, val) =>
  `<div class="yn" role="group"><button type="button" data-yn="${key}" data-val="1" aria-pressed="${val === true}">Ya</button><button type="button" data-yn="${key}" data-val="0" aria-pressed="${val === false}">Tidak</button></div>`;

export const checkbox = (key, label, on, sub = "") =>
  `<button type="button" class="check" role="checkbox" data-check="${key}" aria-checked="${!!on}"><span class="box">${on ? ico("check", 16) : ""}</span><span class="stack" style="gap:1px"><span style="font-size:14px;font-weight:600">${label}</span>${sub ? `<span class="tiny muted">${sub}</span>` : ""}</span></button>`;

export const bar = (pct) => `<div class="bar" role="img" aria-label="${Math.round(pct)} persen"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;

/** Delegasi klik untuk satu layar. handlers: { act: fn(el, e) } berdasarkan data-act. */
export function onAct(root, handlers) {
  root.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el && handlers[el.dataset.act]) { e.preventDefault(); handlers[el.dataset.act](el, e); }
  });
}

export function emptyState(text) { return `<div class="card soft"><p class="muted small">${text}</p></div>`; }
export const logoMark = () => `<span class="logo-mark" aria-hidden="true"><svg viewBox="0 0 64 44" width="64" height="44"><circle cx="24" cy="22" r="15" fill="none" stroke="#F0A3AF" stroke-width="5.5"/><circle cx="40" cy="22" r="15" fill="none" stroke="#B23A48" stroke-width="5.5"/></svg></span>`;
export const loading = () => `<div class="boot">${logoMark()}<p>Memuat…</p></div>`;
