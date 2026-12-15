// Titik masuk: autentikasi, router, dan penjaga alur.
import { APP } from "./config.js";
import { auth, configured, onAuthStateChanged } from "./firebase.js";
import { getProfile, touch, setContext } from "./store.js";
import { startChatWatch, applyBadges, setViewing } from "./chatmeta.js";
import { $, page, loading, toast } from "./ui.js";
import { initGuards, showLock, forgetPin } from "./lock.js";

document.title = APP.disguiseName;

// [modul, fungsi, opsi]. public = bisa dibuka tanpa masuk; staff = khusus pendamping/admin; admin = khusus admin.
const R = {
  sambutan: ["onboarding", "sambutan", { public: true }], masuk: ["onboarding", "masuk", { public: true }],
  daftar: ["onboarding", "daftar", { public: true }], profil: ["onboarding", "profil"], status: ["onboarding", "status"],
  beranda: ["home", "beranda"], kesehatanku: ["home", "kesehatanku"], menu: ["home", "menu"],
  skrining: ["screening", "skrining"], "hasil-skrining": ["screening", "hasil"], tes: ["screening", "tes"],
  "cegah": ["prevention", "berandaCegah"], prep: ["prevention", "prep"], "ajak-tes": ["prevention", "ajakTes"], pep: ["prevention", "pep"], ims: ["prevention", "ims"], undangan: ["prevention", "undangan", { any: true }],
  obat: ["treatment", "obat"], kepatuhan: ["treatment", "kepatuhan"], catatan: ["treatment", "catatan"], "baru-tahu": ["treatment", "baruTahu"],
  "mulai-arv": ["treatment", "mulaiArv"], kembali: ["treatment", "kembali"], pindah: ["treatment", "pindah"], dosis: ["treatment", "dosisHarian"],
  efek: ["clinical", "efek"], tb: ["clinical", "tb"], hamil: ["clinical", "hamil"], napza: ["clinical", "napza"],
  srq: ["mental", "srq"], "srq-hasil": ["mental", "srqHasil"], kualitas: ["mental", "kualitas"],
  chat: ["support", "chat"], asisten: ["support", "asisten"], dukungan: ["support", "dukungan"], edukasi: ["support", "edukasi"],
  komunitas: ["community", "komunitas"], ruang: ["community", "ruang"], post: ["community", "post"],
  checkin: ["engage", "checkin"], poin: ["engage", "poin"], pencapaian: ["engage", "pencapaian"],
  layanan: ["services", "layanan"], privasi: ["settings", "privasi"], akses: ["settings", "akses"],
  staf: ["staff", "dasbor", { staff: true }], dampingan: ["staff", "dampingan", { staff: true }],
  admin: ["admin", "admin", { admin: true }]
};

export const ctx = {
  user: null, profile: null, cleanup: [],
  go: (h) => { if (location.hash === h) route(); else location.hash = h; },
  async refresh() { ctx.profile = ctx.user ? await getProfile(ctx.user.uid) : null; setContext(ctx.profile); startChatWatch(ctx.user ? ctx.profile : null); return ctx.profile; },
  get isStaff() { return ["pendamping", "admin"].includes(ctx.profile?.role); },
  get isAdmin() { return ctx.profile?.role === "admin"; }
};

let root = $("#app");
let ready = false;

function homeFor(p) {
  if (!ctx.user) return localStorage.getItem("t_seen") ? "#/masuk" : "#/sambutan";
  if (!p) return "#/profil";
  if (p.role === "admin") return "#/admin";
  if (p.role === "pendamping") return "#/staf";
  if (!p.birthDate) return "#/profil";
  if (!p.hivStatus) return "#/status";
  return "#/beranda";
}

let seq = 0;
async function route() {
  if (!ready) return;
  const my = ++seq;
  ctx.cleanup.forEach((f) => { try { f(); } catch {} }); ctx.cleanup = [];
  const [seg = "", ...params] = location.hash.replace(/^#\/?/, "").split("?")[0].split("/").map(decodeURIComponent);
  let def = R[seg];
  if (!def) { ctx.go(ctx.user ? homeFor(ctx.profile) : (localStorage.getItem("t_seen") ? "#/masuk" : "#/sambutan")); return; }
  const [mod, fn, opt = {}] = def;
  if (!ctx.user && !opt.public && !opt.any) { ctx.go("#/masuk"); return; }
  if (ctx.user && opt.public) { ctx.go(homeFor(ctx.profile)); return; }
  if (ctx.user && !ctx.isStaff && !["profil", "status", "privasi", "undangan"].includes(seg)) {
    const need = homeFor(ctx.profile);
    if (need === "#/profil" || need === "#/status") { if (location.hash !== need) { ctx.go(need); return; } }
  }
  if (opt.staff && !ctx.isStaff) { ctx.go("#/beranda"); return; }
  if (opt.admin && !ctx.isAdmin) { ctx.go(homeFor(ctx.profile)); return; }
  // Wadah baru setiap layar, agar pendengar klik layar sebelumnya tidak menumpuk.
  const fresh = root.cloneNode(false); root.replaceWith(fresh); root = fresh;
  root.className = ""; root.innerHTML = loading();
  try {
    const m = await import(`./screens/${mod}.js`);
    const s = await m[fn](ctx, params);
    if (!s || my !== seq) return; // layar lain sudah dibuka selama memuat
    root.className = s.wide ? "wide" : "";
    root.innerHTML = s.html;
    setViewing(null);
    s.mount?.(root);
    applyBadges(root);
    if (!params.length || s.scrollTop !== false) window.scrollTo(0, 0);
  } catch (e) {
    console.error(e);
    root.innerHTML = page({ title: "Terjadi kendala", back: "#/beranda", body: `<div class="card warn"><p>Halaman tidak bisa dimuat. Periksa koneksi internet, lalu coba lagi.</p><p class="tiny">${String(e.code || e.message || e).slice(0, 160)}</p></div><button class="btn" onclick="location.reload()">Muat ulang</button>` });
  }
}

function notConfigured() {
  root.innerHTML = page({ title: "Belum dikonfigurasi", body: `<div class="card warn"><p>Isi <b>js/config.js</b> dengan konfigurasi proyek Firebase Anda, lalu publikasikan ulang. Lihat README.md.</p></div>` });
}

if (!configured) notConfigured();
else {
  onAuthStateChanged(auth, async (u) => {
    ctx.user = u;
    try { await ctx.refresh(); } catch (e) { console.warn(e); ctx.profile = null; }
    if (u) touch();
    ready = true;
    route();
  });
  window.addEventListener("hashchange", route);
  initGuards(() => !!ctx.user, async () => {
    const { signOut } = await import("./firebase.js"); forgetPin(); await signOut(auth); toast("Silakan masuk lagi dengan nama dan PIN."); ctx.go("#/masuk");
  });
  if (localStorage.getItem("t_pin_hash")) showLock(async () => { const { signOut } = await import("./firebase.js"); forgetPin(); await signOut(auth); ctx.go("#/masuk"); });
}

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
