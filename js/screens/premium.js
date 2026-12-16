// Layanan Premium untuk pasien: cari nakes, profil & ulasan, pesan, lacak pesanan (dialihkan otomatis bila
// tidak direspons), bayar lewat Mayar, chat konsultasi terenkripsi, dan beri rating. Juga layar chat konsultasi untuk nakes.
import { LOC } from "../lang.js";
import { auth, EmailAuthProvider, reauthenticateWithCredential, db, doc, onSnapshot, setDoc } from "../firebase.js";
import { page, esc, onAct, toast, modal, confirmBox, icon, railHtml, ico } from "../ui.js";
import { ensureKeys, peerHasKey, clearPeerCache } from "../crypto.js";
import { mountChat, avatar, LOCK } from "../wachat.js";
import * as CD from "../chatdata.js";
import { imgTag, hydrateImages } from "../media.js";
import * as P from "../premium.js";

const verifyPin = (pin) => reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, pin));
const me = () => auth.currentUser?.uid;
const stars = (avg, n) => (n ? `<span class="stars" aria-label="Rating ${avg.toFixed(1)} dari 5, ${n} ulasan">★ ${avg.toFixed(1)} <span class="muted">(${n})</span></span>` : `<span class="stars muted">Baru</span>`);
const pic = (p, size = "") => p.photo ? `<span class="pv-ph ${size}">${imgTag(p.photo, "")}</span>` : `<span class="pv-ph ${size}">${avatar(p.name || "?")}</span>`;
const dot = (p) => `<span class="odot ${P.isOnline(p) ? "on" : ""}">${P.isOnline(p) ? "Online" : "Offline"}</span>`;
const alias = (ctx) => ctx.profile?.communityName || ctx.profile?.alias || "Pasien";

// ================= Daftar layanan & nakes =================
export async function premium(ctx) {
  const [cat, provs, st] = await Promise.all([P.listCatalog(), P.listProviders(), P.getPremiumSettings()]);
  await Promise.all(provs.map(async (p) => { p.rt = P.ratingOf(await P.reviewsOf(p.id)); }));
  let mode = "all", cid = "", online = true;
  const offered = new Set(provs.flatMap((p) => p.services.map((s) => s.catalogId)));
  const render = () => {
    const cats = cat.filter((c) => mode === "all" || c.mode === mode).sort((a, b) => offered.has(b.id) - offered.has(a.id));
    const ps = provs.filter((p) => (!online || P.isOnline(p)) && p.services.some((s) => (!cid || s.catalogId === cid) && (mode === "all" || s.mode === mode)))
      .sort((a, b) => P.isOnline(b) - P.isOnline(a) || b.rt.avg - a.rt.avg);
    const c = cat.find((x) => x.id === cid);
    return page({ title: "Layanan Premium", sub: "Konsultasi dengan tenaga kesehatan terverifikasi", back: "#/beranda", nav: "beranda",
      actions: `<a class="btn sm gray" href="#/pesanan">Pesananku</a>`, body: `
      ${st.active === false ? `<div class="card warn"><b>Layanan Premium sedang ditutup sementara.</b></div>` : ""}
      <details class="card soft pr-how"><summary><b>Cara kerja</b> <span class="small muted">· 4 langkah</span></summary><ol class="pr-steps"><li>Pilih layanan dan nakes yang <b>online</b></li><li>Nakes menerima dalam ${Math.round(st.respondSec / 60)} menit; jika tidak, dialihkan ke nakes lain</li><li>Bayar lewat QRIS, VA, atau e-wallet (Mayar)</li><li>Konsultasi lewat chat terenkripsi atau datang ke tempat praktik</li></ol></details>
      <div class="chips" role="tablist" aria-label="Jenis layanan">${[["all", "Semua"], ["chat", "Chat"], ["visit", "Tatap muka"]].map(([k, l]) => `<button class="chip ${mode === k ? "on" : ""}" role="tab" aria-selected="${mode === k}" data-act="mode" data-k="${k}">${l}</button>`).join("")}</div>
      <section class="pr-svc stack" style="gap:8px"><div class="between"><b>Pilih layanan</b><span class="tiny muted">geser →</span></div><div class="pr-svcs" role="group" aria-label="Daftar layanan">${cats.map((x) => `<button type="button" class="pr-sv ${cid === x.id ? "on" : ""}" data-act="cat" data-id="${esc(x.id)}" aria-pressed="${cid === x.id}">
        <b>${esc(x.name)}</b><span class="tiny muted">${P.MODE[x.mode]} · ${x.duration} menit · mulai ${P.rp(x.price)}</span>${offered.has(x.id) ? "" : `<span class="tiny muted">Belum ada nakes</span>`}</button>`).join("")}</div></section>
      ${c ? `<section class="card pr-quick"><div><b>${esc(c.name)}</b><p class="small muted" style="margin:4px 0 0">${esc(c.desc || "")}</p></div>
        <button class="btn" data-act="quick" ${ps.some(P.isOnline) ? "" : "disabled"}>${ico("bolt")} Konsultasi cepat: cari nakes online</button></section>` : ""}
      <div class="between"><b>${ps.length} nakes ${online ? "online" : ""}</b><label class="row small" style="gap:8px"><input type="checkbox" data-act="online" ${online ? "checked" : ""}> Hanya yang online</label></div>
      <div class="pr-list stack" style="gap:10px">${ps.map((p) => { const svcs = p.services.filter((s) => (!cid || s.catalogId === cid)); const min = Math.min(...svcs.map((s) => s.price));
        return `<a class="card link pv-card ${P.isOnline(p) ? "" : "off"}" href="#/nakes/${esc(p.id)}">${pic(p)}<span class="flex1" style="min-width:0"><b>${esc(p.name)}</b>
          <span class="small muted">${esc(P.KIND[p.kind] || p.kindLabel || "")}${p.city ? " · " + esc(p.city) : ""}</span>
          <span class="row small" style="gap:10px;flex-wrap:wrap">${stars(p.rt.avg, p.rt.n)}${dot(p)}${p.verified ? `<span class="vbadge">${ico("check", 13)} Terverifikasi</span>` : ""}</span>
          <span class="small"><b>${P.rp(min)}</b> <span class="muted">· ${svcs.length} layanan</span></span></span>${icon.next}</a>`; }).join("") ||
        `<div class="card soft"><b>${online ? "Belum ada nakes yang online untuk pilihan ini." : "Belum ada nakes untuk pilihan ini."}</b><span class="small muted">Coba lagi beberapa saat lagi, atau matikan "Hanya yang online" untuk melihat semua nakes.</span></div>`}</div>
      <a class="card link" href="#/mitra-daftar" style="flex-direction:row;align-items:center;padding:14px"><span class="flex1"><b>Kamu tenaga kesehatan, klinik, atau komunitas?</b><br><span class="small muted">Daftar sebagai mitra Temanii</span></span>${icon.next}</a>` });
  };
  return { html: render(), mount(r) {
    const re = () => { r.innerHTML = render(); hydrateImages(r); };
    hydrateImages(r);
    const t = setInterval(() => { if (!document.hidden) re(); }, 60000); ctx.cleanup.push(() => clearInterval(t));
    onAct(r, {
      mode: (el) => { mode = el.dataset.k; re(); },
      cat: (el) => { cid = cid === el.dataset.id ? "" : el.dataset.id; re(); },
      online: (el) => { online = el.checked; re(); },
      quick: async () => {
        const c = cat.find((x) => x.id === cid); const n = await P.findNext(cid, []);
        if (!n) return toast("Belum ada nakes online untuk layanan ini.");
        await book(ctx, n.p, n.s, { auto: true, st, cat: c });
      }
    });
  } };
}

/** Konfirmasi pesanan lalu buat. */
async function book(ctx, p, s, { auto = false, st } = {}) {
  if (!P.isOnline(p)) return toast("Nakes ini sedang offline.");
  if (p.id === me()) return toast("Tidak bisa memesan layanan sendiri.");
  const v = await modal(`<form class="stack"><h2>${auto ? "Konsultasi cepat" : "Pesan layanan"}</h2>
    <div class="card soft" style="gap:4px"><b>${esc(s.name)}</b><span class="small">${esc(auto ? "Nakes online terbaik: " : "")}${esc(p.name)}</span><span class="small muted">${P.MODE[s.mode]} · ${s.duration || 30} menit</span><span class="big" style="font-size:22px">${P.rp(s.price)}</span></div>
    ${s.mode === "visit" ? `<label class="small">Waktu kunjungan yang kamu inginkan<input class="in" name="schedule" type="datetime-local" required min="${new Date(Date.now() + 3600e3).toISOString().slice(0, 16)}"></label>
      <span class="tiny muted">Nakes akan mengonfirmasi waktunya. Alamat praktik tampil setelah pembayaran.</span>` : ""}
    <ul class="small pr-notes"><li>Nakes punya waktu ${Math.round((st?.respondSec || 180) / 60)} menit untuk menerima. Jika tidak, pesananmu otomatis dialihkan ke nakes lain yang online dengan tarif yang sama.</li>
      <li>Kamu baru membayar setelah nakes menerima.</li><li>Yang dilihat nakes hanya nama samaranmu: <b>${esc(alias(ctx))}</b>. Ceritakan keluhanmu di chat terenkripsi setelah membayar.</li></ul>
    <button class="btn" data-val="__form">Kirim pesanan</button></form>`);
  if (!v) return;
  try {
    const id = await P.createOrder({ provider: p, service: s, alias: alias(ctx), schedule: v.schedule ? new Date(v.schedule).toLocaleString(LOC, { dateStyle: "medium", timeStyle: "short" }) : "", auto, respondSec: st?.respondSec || 180 });
    ctx.go("#/pesanan/" + id);
  } catch (e) { console.warn(e); toast("Pesanan gagal dibuat. Nakes mungkin baru saja offline; coba nakes lain."); }
}

// ================= Profil nakes =================
export async function nakes(ctx, [id]) {
  const [p0, services, reviews, st] = await Promise.all([P.getProvider(id), P.listServices(id), P.reviewsOf(id), P.getPremiumSettings()]);
  if (!p0 || !p0.active) return { html: page({ title: "Nakes tidak ditemukan", back: "#/premium", body: `<p>Profil ini tidak tersedia.</p>` }) };
  let p = p0; const svcs = services.filter((s) => s.status === "approved"); const rt = P.ratingOf(reviews);
  const render = () => page({ title: esc(p.name), sub: esc(P.KIND[p.kind] || ""), back: "#/premium", body: `
    <section class="card pv-head">${pic(p, "lg")}<div class="stack" style="gap:6px;min-width:0"><b style="font-size:19px">${esc(p.name)}</b>
      <span class="small muted">${esc(P.KIND[p.kind] || "")}${p.instName ? " · " + esc(p.instName) : ""}${p.city ? " · " + esc(p.city) : ""}</span>
      <span class="row small" style="gap:10px;flex-wrap:wrap">${stars(rt.avg, rt.n)}${dot(p)}</span></div></section>
    ${p.licenses?.length ? `<section class="card" style="gap:6px"><b>Verifikasi</b>${p.licenses.map((l) => `<span class="small"><span class="vbadge">${ico("check", 13)}</span> ${esc(l)}</span>`).join("")}<span class="tiny muted">Dokumen diperiksa admin Temanii saat pendaftaran.</span></section>` : ""}
    ${p.bio ? `<section class="card" style="gap:6px"><b>Tentang</b><p class="small" style="margin:0;white-space:pre-line">${esc(p.bio)}</p>${p.years ? `<span class="small muted">Pengalaman ${esc(p.years)} tahun</span>` : ""}${p.langs ? `<span class="small muted">Bahasa: ${esc(p.langs)}</span>` : ""}${p.schedule ? `<span class="small muted">Jadwal: ${esc(p.schedule)}</span>` : ""}</section>` : ""}
    <h2>Layanan</h2>
    ${svcs.map((s) => `<section class="card pv-svc"><div class="between" style="align-items:flex-start;gap:10px"><div style="min-width:0"><b>${esc(s.name)}</b><br><span class="small muted">${P.MODE[s.mode]} · ${s.duration || 30} menit</span></div><b class="nowrap">${P.rp(s.price)}</b></div>
      ${s.desc ? `<p class="small" style="margin:0;white-space:pre-line">${esc(s.desc)}</p>` : ""}
      <button class="btn ${P.isOnline(p) ? "" : "gray"}" data-act="book" data-id="${esc(s.id)}" ${P.isOnline(p) ? "" : "disabled"}>${P.isOnline(p) ? "Pesan" : "Nakes sedang offline"}</button></section>`).join("") || `<p class="small muted">Belum ada layanan.</p>`}
    <h2>Ulasan pasien</h2>
    ${reviews.slice(0, 30).map((rv) => `<section class="card" style="gap:4px"><div class="between"><b class="small">${esc(rv.alias || "Pasien")}</b><span class="stars">${"★".repeat(rv.stars)}<span class="muted">${"★".repeat(5 - rv.stars)}</span></span></div>
      <span class="tiny muted">${esc(rv.svcName || "")} · ${new Date(rv.at).toLocaleDateString(LOC, { dateStyle: "medium" })}</span>${rv.text ? `<p class="small" style="margin:0">${esc(rv.text)}</p>` : ""}</section>`).join("") || `<p class="small muted">Belum ada ulasan.</p>`}` });
  return { html: render(), mount(r) {
    hydrateImages(r);
    ctx.cleanup.push(P.watchProvider(id, (x) => { if (x) { p = x; r.innerHTML = render(); hydrateImages(r); } }));
    onAct(r, { book: (el) => book(ctx, p, svcs.find((s) => s.id === el.dataset.id), { st }) });
  } };
}

// ================= Pesanan =================
const STEPS = [["requested", "Menunggu nakes"], ["accepted", "Bayar"], ["paid", "Konsultasi"], ["completed", "Selesai"]];
export async function pesanan(ctx, [id]) {
  if (!id) return pesananList(ctx);
  const st = await P.getPremiumSettings();
  let o = null, prov = null, busy = false;
  const render = () => {
    if (!o) return page({ title: "Pesanan", back: "#/pesanan", body: `<div class="card soft"><span class="small">Memuat…</span></div>` });
    const mine = o.userId === me();
    const idx = STEPS.findIndex(([k]) => k === o.status); const ended = ["cancelled", "no_provider", "refunded", "expired", "declined"].includes(o.status);
    const left = Math.max(0, Math.ceil((o.deadline - Date.now()) / 1000));
    const code = o.id.slice(0, 8).toUpperCase();
    return page({ title: "Pesanan #" + code, sub: esc(o.svcName), back: mine ? "#/pesanan" : "#/mitra", body: `
      <section class="card" style="gap:12px"><ol class="ostep">${STEPS.map(([k, l], i) => `<li class="${ended ? "" : i < idx || o.status === "completed" ? "done" : i === idx ? "now" : ""}"><span>${i + 1}</span>${l}</li>`).join("")}</ol>
        <div class="between"><b>${P.STATUS_LABEL[o.status] || o.status}</b><b>${P.rp(o.price)}</b></div>
        ${prov ? `<a class="pv-mini" href="#/nakes/${esc(prov.id)}">${pic(prov)}<span style="min-width:0"><b>${esc(prov.name)}</b><br><span class="small muted">${esc(P.KIND[prov.kind] || "")} · ${P.isOnline(prov) ? "online" : "offline"}</span></span></a>` : ""}
        ${o.schedule ? `<span class="small">${ico("calendar", 15)} Waktu yang diminta: <b>${esc(o.schedule)}</b></span>` : ""}${o.visitAt ? `<span class="small">${ico("check", 15)} Dikonfirmasi nakes: <b>${esc(o.visitAt)}</b></span>` : ""}${o.provNote ? `<span class="small">${ico("chatS", 15)} ${esc(o.provNote)}</span>` : ""}</section>
      ${o.status === "requested" ? `<section class="card soft" style="gap:8px"><b>Menunggu ${esc(prov?.name || "nakes")} menerima…</b>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${st.respondSec}" aria-valuenow="${left}"><i style="width:${(left / st.respondSec) * 100}%"></i></div>
        <span class="small muted">${left > 0 ? `Sisa ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}. Jika tidak direspons, kami alihkan otomatis ke nakes lain yang online.` : "Mengalihkan ke nakes lain…"}</span>
        ${(o.tried || []).length > 1 ? `<span class="tiny muted">Sudah dialihkan ${o.tried.length - 1} kali.</span>` : ""}</section>` : ""}
      ${o.status === "accepted" && mine ? `<section class="card" style="gap:10px"><b>Nakes menerima pesananmu</b><span class="small">Selesaikan pembayaran untuk membuka konsultasi.</span>
        ${P.payConfigured() ? `<button class="btn big" data-act="pay" ${busy ? "disabled" : ""}>Bayar ${P.rp(o.price)}</button>
          <button class="btn gray sm" data-act="check" ${busy ? "disabled" : ""}>Saya sudah bayar, cek status</button>
          <span class="tiny muted">Pembayaran diproses Mayar (QRIS, virtual account, e-wallet). Nama layanan tidak tercantum di tagihan.</span>` : `<div class="card warn small">Pembayaran belum diaktifkan admin.</div>`}</section>` : ""}
      ${o.status === "accepted" && !mine ? `<section class="card soft"><b>Menunggu pasien membayar.</b><span class="small muted">Chat terbuka setelah pembayaran terkonfirmasi.</span></section>` : ""}
      ${["paid", "completed"].includes(o.status) ? `<a class="btn big" href="#/konsultasi/${esc(o.id)}">${ico("chatS")} ${o.status === "paid" ? "Buka chat konsultasi" : "Lihat riwayat chat"}</a>` : ""}
      ${o.status === "paid" && o.mode === "visit" && prov?.address ? `<section class="card" style="gap:4px"><b>Lokasi praktik</b><span class="small">${esc(prov.address)}</span></section>` : ""}
      ${o.status === "paid" ? `<button class="btn gray" data-act="done">Konsultasi sudah selesai</button>` : ""}
      ${o.status === "completed" && mine && !o.rated ? `<section class="card" style="gap:10px"><b>Bagaimana konsultasinya?</b>
        <div class="rate" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="false" aria-label="${n} bintang" data-act="star" data-n="${n}">★</button>`).join("")}</div>
        <textarea class="in" id="rvt" maxlength="500" placeholder="Ceritakan pengalamanmu (opsional). Jangan tulis data pribadi."></textarea><button class="btn" data-act="rate" disabled>Kirim ulasan</button></section>` : ""}
      ${o.status === "completed" && o.rated ? `<div class="card soft small">Terima kasih atas ulasanmu.</div>` : ""}
      ${["no_provider", "cancelled", "expired", "declined"].includes(o.status) && mine ? `<section class="card soft" style="gap:8px"><b>${o.status === "no_provider" ? "Belum ada nakes online lain untuk layanan ini." : "Pesanan ini sudah berakhir."}</b><a class="btn" href="#/premium">Cari nakes lain</a></section>` : ""}
      ${mine && ["requested", "accepted"].includes(o.status) ? `<button class="btn ghost" data-act="cancel">Batalkan pesanan</button>` : ""}
      ${o.status === "paid" && mine ? `<p class="tiny muted">Ada masalah dengan layanan? Hubungi admin lewat menu Bantuan. Pengembalian dana diproses admin.</p>` : ""}` });
  };
  let selStars = 0;
  return { html: render(), async mount(r) {
    const re = () => { r.innerHTML = render(); hydrateImages(r); };
    let provId = null, stopProv = null, reassigning = false;
    ctx.cleanup.push(P.watchOrder(id, async (x) => {
      o = x; if (!o) { r.innerHTML = page({ title: "Pesanan tidak ditemukan", back: "#/pesanan", body: "" }); return; }
      if (o.providerId !== provId) { provId = o.providerId; stopProv?.(); stopProv = P.watchProvider(provId, (p) => { prov = p; re(); }); ctx.cleanup.push(() => stopProv?.()); }
      re(); await guard();
      if (o.status === "accepted" && o.pay?.id && !busy) check(true);
    }));
    // pengalihan otomatis: hanya dijalankan perangkat pasien
    async function guard() {
      if (!o || o.userId !== me() || reassigning) return;
      if ((o.status === "requested" && Date.now() > o.deadline) || o.status === "declined") {
        reassigning = true;
        try { const n = await P.reassign(o, st.respondSec); toast(n ? `Dialihkan ke ${n.name}` : "Belum ada nakes online lain."); } catch (e) { console.warn(e); }
        reassigning = false;
      }
    }
    const t = setInterval(() => { if (o?.status === "requested") { re(); guard(); } }, 1000); ctx.cleanup.push(() => clearInterval(t));
    // menunggu pembayaran: cek ke Mayar tiap 20 detik selama halaman terbuka (pasien maupun nakes)
    const tp = setInterval(() => { if (!document.hidden && o?.status === "accepted" && o.pay?.id && !busy) check(true); }, 20000); ctx.cleanup.push(() => clearInterval(tp));
    const vis = () => { if (!document.hidden && o?.status === "accepted" && o.pay?.id) check(true); };
    document.addEventListener("visibilitychange", vis); ctx.cleanup.push(() => document.removeEventListener("visibilitychange", vis));
    async function check(silent) {
      try { busy = true; const res = await P.payCheck(id); if (!silent) toast(res.status === "paid" ? "Pembayaran diterima. Chat konsultasi terbuka." : "Pembayaran belum diterima."); }
      catch (e) { if (!silent) toast(e.message || "Gagal memeriksa pembayaran."); } finally { busy = false; }
    }
    onAct(r, {
      pay: async () => {
        busy = true; re();
        try { const res = await P.payCreate(id); if (res.link) { location.href = res.link; return; } if (res.status === "paid") toast("Sudah dibayar."); }
        catch (e) { toast(e.message || "Link pembayaran gagal dibuat."); }
        busy = false; re();
      },
      check: () => check(false),
      cancel: async () => { if (await confirmBox("Batalkan pesanan?", "Pesanan yang belum dibayar bisa dibatalkan tanpa biaya.", "Batalkan")) { await P.cancelOrder(id, "dibatalkan pasien"); toast("Pesanan dibatalkan."); } },
      done: async () => { if (await confirmBox("Konsultasi sudah selesai?", "Setelah ditandai selesai, pembayaran diteruskan ke nakes.", "Ya, selesai")) await P.completeOrder(id); },
      star: (el) => { selStars = +el.dataset.n; r.querySelectorAll("[data-act=star]").forEach((b) => { b.classList.toggle("on", +b.dataset.n <= selStars); b.setAttribute("aria-checked", String(+b.dataset.n === selStars)); }); r.querySelector("[data-act=rate]").disabled = false; },
      rate: async () => { if (!selStars) return; await P.rateOrder(o, selStars, r.querySelector("#rvt").value, alias(ctx)); toast("Terima kasih!"); }
    });
  } };
}
async function pesananList(ctx) {
  let orders = [];
  const render = () => page({ title: "Pesananku", back: "#/premium", nav: "beranda", body: `
    ${orders.map((o) => `<a class="card link" href="#/pesanan/${esc(o.id)}" style="gap:4px"><div class="between"><b>${esc(o.svcName)}</b><b class="nowrap">${P.rp(o.price)}</b></div>
      <span class="small"><span class="ostat s-${o.status}">${P.STATUS_LABEL[o.status] || o.status}</span> · ${new Date(o.createdAt).toLocaleString(LOC, { dateStyle: "medium", timeStyle: "short" })}</span></a>`).join("") ||
      `<div class="card soft"><b>Belum ada pesanan.</b><a class="btn" href="#/premium">Cari nakes</a></div>`}` });
  let checked = false;
  return { html: render(), mount(r) { ctx.cleanup.push(P.watchMyOrders((x) => { orders = x; r.innerHTML = render();
    if (!checked) { checked = true; x.filter((o) => o.status === "accepted" && o.pay?.id).slice(0, 5).forEach((o) => P.payCheck(o.id).catch(() => {})); } })); } };
}

// ================= Chat konsultasi (pasien & nakes) =================
export async function konsultasi(ctx, [id]) {
  let o = null;
  await new Promise((res) => { let stop = null, done = false; stop = P.watchOrder(id, (x) => { o = x; if (!done) { done = true; res(); setTimeout(() => stop?.(), 0); } }); if (done) setTimeout(() => stop?.(), 0); });
  if (!o || !["paid", "completed"].includes(o.status)) return { html: page({ title: "Chat konsultasi", back: "#/pesanan/" + id, body: `<div class="card soft">Chat terbuka setelah pembayaran terkonfirmasi.</div>` }) };
  const isPatient = o.userId === me();
  const peerUid = isPatient ? o.providerId : o.userId;
  const prov = await P.getProvider(o.providerId);
  const peerName = isPatient ? prov?.name || "Nakes" : o.alias || "Pasien";
  const handle = CD.consultHandle(id, o.userId);
  const who = isPatient ? "user" : "staff", other = isPatient ? "staff" : "user";
  return {
    html: `<div class="wa-shell">${railHtml(isPatient ? "beranda" : "")}<div class="wa-holder" style="display:contents"></div></div>`,
    async mount(r) {
      const holder = r.querySelector(".wa-holder");
      let meta = {}, dec = [], first = true; const urls = {}; let chat;
      const loadMedia = async (m) => { if (urls[m.id] || !m.raw.media) return urls[m.id]; try { urls[m.id] = await CD.conversationMedia(handle, m); chat.setMessages(view()); return urls[m.id]; } catch { return null; } };
      const sub = `${esc(o.svcName)} · ${o.status === "completed" ? "selesai" : "berjalan"}`;
      chat = mountChat({
        root: holder, meId: me(), myName: isPatient ? o.alias : prov?.name || "Saya",
        head: { title: peerName, sub, back: "#/pesanan/" + id, onHead: () => ctx.go("#/pesanan/" + id) },
        notes: [`${LOCK} Chat konsultasi dienkripsi end-to-end. Hanya kamu dan ${esc(peerName)} yang bisa membacanya; admin Temanii tidak bisa.`,
          ...(isPatient ? ["Ceritakan keluhanmu: sejak kapan, gejala, obat yang sedang diminum. Jangan kirim KTP atau data yang tidak perlu."] : [])],
        menu: [{ label: "Lihat pesanan", act: "order" }, ...(o.status === "paid" ? [{ label: "Tandai konsultasi selesai", act: "done" }] : [])],
        onMenu: async (a) => { if (a === "order") ctx.go("#/pesanan/" + id); if (a === "done" && await confirmBox("Konsultasi sudah selesai?", "Chat tetap bisa dibaca, tapi tidak bisa mengirim pesan baru.", "Ya, selesai")) { await P.completeOrder(id); ctx.go("#/pesanan/" + id); } },
        onSend: (msg) => CD.sendConversation(handle, isPatient ? "user" : "pendamping", peerUid, msg),
        onTyping: (on) => setDoc(doc(db, "orders", id, "chat", "meta"), { [who + "TypingAt"]: on ? Date.now() : 0 }, { merge: true }).catch(() => {}),
        onReact: (m, e) => CD.reactConversation(handle, m, e),
        onDeleteForAll: async (msgs) => { for (const m of msgs) await CD.deleteConversationMsg(handle, m); },
        onDeleteForMe: (ids) => CD.hideForMe(ids),
        onEdit: (m, text) => CD.editConversationMsg(handle, m, text),
        onStar: (msgs, on) => CD.setStar(msgs.map((m) => m.id), on, "o:" + id),
        loadMedia, onSeen: () => read()
      });
      ctx.cleanup.push(() => chat.destroy());
      if (!(await ensureKeys(ctx.user.uid, verifyPin).catch(() => false))) { chat.setBlocked(`${LOCK} Masukkan PIN untuk membuka chat terenkripsi.`); return; }
      if (o.status !== "paid") chat.setBlocked("Konsultasi sudah selesai. Riwayat chat tetap bisa dibaca.");
      const P2 = { hidden: {}, star: {} };
      ctx.cleanup.push(CD.watchPrefs((d) => { P2.hidden = d.hidden || {}; P2.star = d.star || {}; if (dec.length) chat.setMessages(view()); }));
      const view = () => dec.filter((m) => !P2.hidden[m.id]).map((m) => { const mine = m.raw.sender === me();
        return { ...m, mine, senderId: m.raw.sender, senderName: mine ? "Kamu" : peerName, status: mine ? CD.convStatus(m, meta, other) : null, mediaUrl: urls[m.id] || null, starred: !!P2.star[m.id] }; });
      // tulis "dibaca" hanya bila ada pesan baru dari lawan bicara (mencegah putaran tulis-baca tanpa henti)
      const read = () => {
        const lastOther = dec.reduce((t, m) => (m.raw.sender !== me() && m.at > t ? m.at : t), 0);
        if (document.hidden || !lastOther || lastOther <= (meta[who + "ReadAt"] || 0)) return;
        meta = { ...meta, [who + "ReadAt"]: Date.now() };
        setDoc(doc(db, "orders", id, "chat", "meta"), { [who + "ReadAt"]: Date.now(), [who + "DeliveredAt"]: Date.now() }, { merge: true }).catch(() => {});
      };
      ctx.cleanup.push(onSnapshot(doc(db, "orders", id, "chat", "meta"), (s) => { meta = s.exists() ? s.data() : {}; const on = Date.now() - (meta[other + "TypingAt"] || 0) < 6000; chat.setSub(on ? "sedang mengetik…" : sub, on); if (dec.length) chat.setMessages(view()); }, () => {}));
      ctx.cleanup.push(CD.watchConversation(handle, async (d) => { dec = await CD.decryptConversation(handle, d); chat.setMessages(view(), first ? { unreadAfter: meta[who + "ReadAt"] || 0 } : {}); first = false; dec.filter((m) => m.img && !urls[m.id]).forEach(loadMedia); read(); }));
      if (!(await peerHasKey(peerUid).catch(() => false))) {
        chat.setBlocked(`${LOCK} Menunggu <b>${esc(peerName)}</b> mengaktifkan enkripsi (otomatis saat ia membuka aplikasi).`);
        ctx.cleanup.push(onSnapshot(doc(db, "keys", peerUid), (s) => { if (s.exists()) { clearPeerCache(peerUid); if (o.status === "paid") chat.setBlocked(null); } }, () => {}));
      }
    }
  };
}
