// Titik masuk: autentikasi, router, dan penjaga alur.
import { toTop, startViewport } from "./viewport.js";
import { bindHelp, maybeAutoTour, closeTour } from "./help.js";
import { applyA11y } from "./a11y.js";
import { APP } from "./config.js";
import { auth, configured, onAuthStateChanged } from "./firebase.js";
import { getProfile, touch, setContext } from "./store.js";
import { startChatWatch, applyBadges, setViewing } from "./chatmeta.js";
import { $, page, loading, toast, setRailExtra } from "./ui.js";
import { showInstallChoice, openInBrowserBar } from "./install.js";
import { setUid } from "./chatdata.js";
import { loadLocalKeys } from "./crypto.js";
import { startKeyService, stopKeyService } from "./bg.js";
import { initGuards, showLock } from "./lock.js";
import { syncReminders, catchUp, stopReminders, setDeviceInfo } from "./reminders.js";
import { unlockAudio } from "./alarm.js";
import { stopSpeak } from "./a11y.js";
import { trackVisit, trackActive } from "./usage.js";
import { EN, LANG } from "./lang.js";
import { topicsOf } from "./care.js";

document.title = APP.disguiseName;

// [modul, fungsi, opsi]. public = bisa dibuka tanpa masuk; staff = khusus pendamping/admin; admin = khusus admin.
const R = {
  sambutan: ["onboarding", "sambutan", { public: true }], masuk: ["onboarding", "masuk", { public: true }],
  daftar: ["onboarding", "daftar", { public: true }], profil: ["onboarding", "profil"], status: ["onboarding", "status"],
  beranda: ["home", "beranda"], kesehatanku: ["home", "kesehatanku"], menu: ["home", "menu"],
  skrining: ["screening", "skrining"], "hasil-skrining": ["screening", "hasil"], tes: ["screening", "tes"],
  "cegah": ["prevention", "berandaCegah"], prep: ["prevention", "prep"], "ajak-tes": ["prevention", "ajakTes"], pep: ["prevention", "pep"], undangan: ["prevention", "undangan", { any: true }],
  obat: ["treatment", "obat"], kepatuhan: ["treatment", "kepatuhan"], catatan: ["treatment", "catatan"], "baru-tahu": ["treatment", "baruTahu"],
  "mulai-arv": ["treatment", "mulaiArv"], kembali: ["treatment", "kembali"], pindah: ["treatment", "pindah"], dosis: ["treatment", "dosisHarian"],
  topik: ["care", "topik"], tb: ["care", "tb"], ims: ["care", "ims"], sifilis: ["care", "sifilis"], hepatitis: ["care", "hepatitis"], rawat: ["care", "rawat"], obatku: ["meds", "obatku"],
  "cek-jantung": ["ptm", "cekJantung"], ukur: ["ptm", "ukur"], paru: ["ptm", "paru"], kanker: ["ptm", "kanker"], "masa-depan": ["future", "masaDepan"], rencana: ["future", "rencana"],
  efek: ["clinical", "efek"], hamil: ["clinical", "hamil"], napza: ["clinical", "napza"],
  srq: ["mental", "srq"], "srq-hasil": ["mental", "srqHasil"], kualitas: ["mental", "kualitas"],
  chat: ["chat", "userChat"], asisten: ["assistant", "asisten"], dukungan: ["support", "dukungan"], edukasi: ["support", "edukasi"],
  komunitas: ["chat", "komunitas"], ruang: ["chat", "ruang"], post: ["chat", "komunitas"],
  pesan: ["chat", "pesan", { staff: true }],
  checkin: ["engage", "checkin"], poin: ["engage", "poin"], pencapaian: ["engage", "pencapaian"],
  layanan: ["services", "layanan"], privasi: ["settings", "privasi"], akses: ["settings", "akses"], tampilan: ["settings", "tampilan", { any: true }],
  staf: ["staff", "dasbor", { staff: true }], dampingan: ["staff", "dampingan", { staff: true }],
  admin: ["admin", "admin", { admin: true }],
  premium: ["premium", "premium"], nakes: ["premium", "nakes"], pesanan: ["premium", "pesanan"], konsultasi: ["premium", "konsultasi"],
  mitra: ["partner", "mitra"], "mitra-daftar": ["partner", "mitraDaftar", { any: true }],
  nilai: ["feedback", "nilai"], instrumen: ["instrument", "instrumen"], pengingat: ["alarm", "pengingat"],
  baca: ["read", "baca", { any: true }], info: ["read", "info", { any: true }], riwayat: ["history", "riwayat"],
  // v8: layanan kesehatan (fasyankes), kartu pasien, catatan pemeriksaan, pengumuman, dan pilih pendamping
  fasyankes: ["facility", "fasyankes", { fac: true }], "fasyankes-daftar": ["facility", "daftar", { any: true }], "gabung-layanan": ["facility", "gabung", { any: true }],
  kartu: ["patient", "kartu"], "akses-layanan": ["patient", "akses"], rekam: ["patient", "rekam"], kunjungan: ["patient", "kunjungan"],
  pengumuman: ["patient", "pengumuman"], notifikasi: ["patient", "notifikasi"],
  "pilih-pendamping": ["companions", "pilih"], "pendamping-daftar": ["companions", "daftar", { any: true }]
};

export const ctx = {
  user: null, profile: null, partner: null, cleanup: [],
  go: (h) => { if (location.hash === h) route(); else location.hash = h; },
  async refresh() {
    setUid(ctx.user?.uid || null); ctx.profile = ctx.user ? await getProfile(ctx.user.uid) : null; setContext(ctx.profile); if (ctx.user) await loadLocalKeys(ctx.user.uid).catch(() => {}); startChatWatch(ctx.user ? ctx.profile : null);
    ctx.partner = ctx.user ? await import("./premium.js").then((m) => m.getPartner(ctx.user.uid)).catch(() => null) : null;
    ctx.fac = ctx.user ? await import("./facility.js").then((m) => m.myStaff(ctx.user.uid)).catch(() => null) : null;
    if (ctx.fac && ctx.fac.active === false) ctx.fac = null;
    import("./screens/companions.js").then((m) => (ctx.profile?.role === "pendamping" ? m.startCompanionBeat() : m.stopCompanionBeat())).catch(() => {});
    // Info perangkat untuk notifikasi: peran, kota, topik (sasaran pengumuman). Akun kerja tidak menerima pengingat obat.
    const p = ctx.profile || {}, roles = [p.role || "user", ...(ctx.partner?.status === "approved" ? ["mitra"] : []), ...(ctx.fac ? ["layanan"] : [])];
    setDeviceInfo({ role: p.role || "user", roles, city: String(p.city || "").trim().toLowerCase().slice(0, 40), topics: (p.topics || []).slice(0, 12), noMeds: ["admin", "pendamping"].includes(p.role) || (!p.birthDate && (!!ctx.partner || !!ctx.fac)) });
    import("./screens/partner.js").then((m) => (ctx.partner?.status === "approved" ? m.startIncomingWatch() : m.stopIncomingWatch())).catch(() => {});
    document.body.classList.toggle("authed", !!(ctx.user && ctx.profile));
    setRailExtra([...(ctx.isStaff ? [["#/staf", "Dasbor pendamping"], ...(ctx.isAdmin ? [["#/admin", "Panel admin"]] : [])] : []), ...(ctx.fac ? [["#/fasyankes", "Dasbor layanan"]] : [])]);
    return ctx.profile;
  },
  get isStaff() { return ["pendamping", "admin"].includes(ctx.profile?.role); },
  get isAdmin() { return ctx.profile?.role === "admin"; }
};

let root = $("#app");
applyA11y(); startViewport(); bindHelp();
["(prefers-reduced-motion: reduce)", "(prefers-contrast: more)"].forEach((q) => matchMedia(q).addEventListener?.("change", () => applyA11y()));
document.documentElement.lang = LANG;
const trReady = EN ? import("./translate.js").then((m) => m.startTranslate()).catch((e) => console.warn("bahasa", e)) : null;
let ready = false;

function homeFor(p) {
  if (!ctx.user) return localStorage.getItem("t_seen") ? "#/masuk" : "#/sambutan";
  if (!p) return "#/profil";
  if (p.role === "admin") return "#/admin";
  if (p.role === "pendamping") return "#/staf";
  // akun petugas layanan kesehatan langsung ke dasbor layanan
  if (ctx.fac && !p.birthDate) return "#/fasyankes";
  const intent = localStorage.getItem("t_intent");
  if (!p.birthDate && !ctx.fac && intent === "layanan") return "#/fasyankes-daftar";
  if (!p.birthDate && intent === "pendamping") return "#/pendamping-daftar";
  // akun mitra tidak wajib mengisi profil pasien
  if (!p.birthDate && (ctx.partner || localStorage.getItem("t_intent") === "mitra")) return ctx.partner && ctx.partner.status !== "draft" ? "#/mitra" : "#/mitra-daftar";
  if (!p.birthDate) return "#/profil";
  if (!topicsOf(p).length) return "#/topik";
  if (!p.hivStatus && topicsOf(p).includes("hiv")) return "#/status";
  return "#/beranda";
}

let seq = 0;
async function route() {
  if (!ready) return; await trReady;
  const my = ++seq; closeTour(); stopSpeak(); document.querySelector(".help-sheet")?.remove();
  ctx.cleanup.forEach((f) => { try { f(); } catch {} }); ctx.cleanup = [];
  let [seg = "", ...params] = location.hash.replace(/^#\/?/, "").split("?")[0].split("/").map(decodeURIComponent);
  if (seg === "staf" && params[0] === "pesan") { seg = "pesan"; params = params.slice(1); } // kotak masuk pendamping
  let def = R[seg];
  if (!def) { ctx.go(ctx.user ? homeFor(ctx.profile) : (localStorage.getItem("t_seen") ? "#/masuk" : "#/sambutan")); return; }
  const [mod, fn, opt = {}] = def;
  if (!ctx.user && !opt.public && !opt.any) { ctx.go("#/masuk"); return; }
  if (ctx.user && opt.public) { ctx.go(homeFor(ctx.profile)); return; }
  const intent = localStorage.getItem("t_intent");
  const partnerMode = !!(ctx.partner || intent === "mitra") && !ctx.profile?.birthDate;
  const workMode = !!(ctx.fac || ["layanan", "pendamping"].includes(intent)) && !ctx.profile?.birthDate;
  const WORK = ["fasyankes", "fasyankes-daftar", "gabung-layanan", "pendamping-daftar", "pengumuman", "notifikasi", "tampilan", "baca", "info", "pengingat"];
  if (ctx.user && !ctx.isStaff && !["profil", "status", "topik", "privasi", "undangan"].includes(seg)
    && !(partnerMode && ["mitra", "mitra-daftar", "konsultasi", "pesanan", "tampilan", "nakes", "premium", "baca", "info", "pengingat", "nilai", "pengumuman", "notifikasi"].includes(seg))
    && !(workMode && WORK.includes(seg))) {
    const need = homeFor(ctx.profile);
    if (["#/profil", "#/status", "#/topik"].includes(need)) { if (location.hash !== need) { ctx.go(need); return; } }
  }
  if (opt.staff && !ctx.isStaff) { ctx.go("#/beranda"); return; }
  if (opt.admin && !ctx.isAdmin) { ctx.go(homeFor(ctx.profile)); return; }
  if (opt.fac && !ctx.fac) { ctx.go(homeFor(ctx.profile)); return; }
  // Wadah baru setiap layar, agar pendengar klik layar sebelumnya tidak menumpuk.
  const fresh = root.cloneNode(false); root.replaceWith(fresh); root = fresh;
  root.className = ""; root.innerHTML = loading();
  try {
    const m = await import(`./screens/${mod}.js`);
    const s = await m[fn](ctx, params);
    if (!s || my !== seq) return; // layar lain sudah dibuka selama memuat
    root.className = s.wide ? "wide" : "";
    // Dasbor pendamping, admin, dan mitra hanya tersedia dalam bahasa Indonesia.
    const idOnly = EN && ["staff", "admin", "adminpremium", "adminext", "builder", "report", "partner", "facility"].includes(mod); root.toggleAttribute("data-notr", idOnly); root.lang = idOnly ? "id" : "";
    root.innerHTML = (idOnly ? `<p class="id-only" lang="en">This area is available in Indonesian only.</p>` : "") + s.html;
    setViewing(null);
    s.mount?.(root);
    labelTables(root);
    applyBadges(root);
    firstPaint();
    maybeAutoTour();
    if (!params.length || s.scrollTop !== false) toTop();
  } catch (e) {
    console.error(e); firstPaint();
    root.innerHTML = page({ title: "Terjadi kendala", back: "#/beranda", body: `<div class="card warn"><p>Halaman tidak bisa dimuat. Periksa koneksi internet, lalu coba lagi.</p><p class="tiny">${String(e.code || e.message || e).slice(0, 160)}</p></div><button class="btn" onclick="location.reload()">Muat ulang</button>` });
  }
}

// Tabel menjadi kartu di layar sempit: setiap sel diberi label kolomnya.
// Kata bertanda hubung ("berturut-turut", "HIV-mu") dan rentang jam tidak dipatahkan di akhir baris.
const NB_HY = /([\p{L}\p{N}])-(?=[\p{L}\p{N}])/gu, NB_RANGE = /(\d)\s?[–-]\s?(\d)/g;
function keepWords(root) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest("input,textarea,select,option,optgroup,datalist,script,style,code,[contenteditable],.bub,a[href^=http]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  for (let n; (n = tw.nextNode());) {
    const t = n.textContent; if (t.indexOf("-") < 0 && t.indexOf("–") < 0) continue;
    const v = t.replace(NB_RANGE, "$1\u2060–\u2060$2").replace(NB_HY, "$1\u2011");
    if (v !== t) n.textContent = v;
  }
}
let kwT = 0;
new MutationObserver(() => { clearTimeout(kwT); kwT = setTimeout(() => { const a = document.getElementById("app"); if (a) keepWords(a); document.querySelectorAll(".modal,.tour").forEach(keepWords); }, 40); })
  .observe(document.body, { childList: true, subtree: true });

function labelTables(r) {
  r.querySelectorAll("table.t").forEach((t) => {
    const heads = [...t.querySelectorAll("thead th")].map((th) => th.textContent.trim());
    if (!heads.length) return;
    t.querySelectorAll("tbody tr").forEach((tr) => [...tr.children].forEach((c, i) => { if (c.tagName === "TD" && heads[i] && !c.dataset.label) c.dataset.label = heads[i]; }));
  });
}
// Layar pembuka ditutup setelah layar pertama siap; lalu tawarkan pemasangan (sekali).
let painted = false;
function firstPaint() { if (painted) return; painted = true; window.__appReady?.(); }
// Pengunjung tautan materi yang dibagikan tidak langsung ditawari pemasangan.
document.addEventListener("splashdone", () => setTimeout(() => { if (!/^#\/(baca|info)\//.test(location.hash)) showInstallChoice(); openInBrowserBar(); }, 250));
// Laci menu pendamping/admin di layar sempit.
document.addEventListener("click", (e) => {
  const st = e.target.closest(".staff"); if (!st) return;
  if (e.target.closest('[data-act="drawer"]')) { st.classList.toggle("open"); return; }
  if (e.target.closest(".scrim") || e.target.closest("aside a")) st.classList.remove("open");
});

function notConfigured() {
  firstPaint();
  root.innerHTML = page({ title: "Belum dikonfigurasi", body: `<div class="card warn"><p>Isi <b>js/config.js</b> dengan konfigurasi proyek Firebase Anda, lalu publikasikan ulang. Lihat README.md.</p></div>` });
}

if (!configured) notConfigured();
else {
  onAuthStateChanged(auth, async (u) => {
    ctx.user = u;
    try { await ctx.refresh(); } catch (e) { console.warn(e); ctx.profile = null; }
    trackVisit(!!u);
    if (u) { touch(); startKeyService(ctx).catch(() => {}); if (ctx.profile) { syncReminders(); if (!ctx.isStaff && ctx.profile.birthDate) { import("./facility.js").then((m) => m.syncConsentSummaries(ctx.profile)).catch(() => {}); import("./screens/companions.js").then((m) => m.linkAccepted(ctx)).catch(() => {}); } } } else { stopKeyService(); stopReminders(); }
    ready = true;
    route();
  });
  window.addEventListener("hashchange", route); unlockAudio();
  document.addEventListener("visibilitychange", () => { if (document.hidden || !ready) return; trackVisit(!!ctx.user); if (ctx.user) trackActive(); catchUp(); });
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "push-alarm") catchUp(); if (e.data?.type === "push-inbox") document.dispatchEvent(new CustomEvent("push-inbox")); });
  initGuards(() => !!ctx.user, async () => {
    const { endSession } = await import("./session.js"); await endSession(); toast("Silakan masuk lagi dengan nama dan PIN."); ctx.go("#/masuk");
  });
  if (localStorage.getItem("t_pin_hash")) showLock(async () => { const { endSession } = await import("./session.js"); await endSession(); ctx.go("#/masuk"); });
}

// Pembaruan otomatis: periksa versi baru saat aplikasi dibuka/kembali aktif dan tiap 30 menit.
// Bila versi baru mengambil alih, tawarkan muat ulang (tidak memaksa, agar ketikan pengguna tidak hilang).
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
    setInterval(check, 30 * 60e3);
  }).catch(() => {});
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) { hadController = true; return; } // pemasangan pertama, bukan pembaruan
    if (document.querySelector(".upd-bar")) return;
    const bar = document.createElement("div");
    bar.className = "upd-bar"; bar.setAttribute("role", "status");
    bar.innerHTML = `<span>Versi baru Temanii sudah siap.</span><button type="button" class="btn sm light">Muat ulang</button>`;
    bar.querySelector("button").onclick = () => location.reload();
    document.body.appendChild(bar);
  });
}
