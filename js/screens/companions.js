// Pilih pendamping dari daftar (selain memakai kode), dan pendaftaran pendamping/konselor (disetujui admin).
import { esc, onAct, toast, modal, confirmBox, page, $, emptyState, chips } from "../ui.js";
import { ago } from "../util.js";
import { db, auth, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, limit } from "../firebase.js";
import { saveProfile } from "../store.js";
import { ratingsOf, summarize, badge, reviewList } from "../rating.js";
import { notifyPeer } from "../reminders.js";

const uid = () => auth.currentUser?.uid;
export const FOCUS = [["hiv", "HIV & ARV"], ["prep", "PrEP & pencegahan"], ["tb", "TB"], ["ims", "IMS"], ["jiwa", "Kesehatan jiwa"], ["napza", "Napza"], ["remaja", "Remaja"], ["perempuan", "Perempuan & ibu hamil"], ["lsl", "LSL"], ["waria", "Transpuan"], ["hukum", "Bantuan hukum & diskriminasi"]];
const FOC = Object.fromEntries(FOCUS);
export const isOnline = (c) => !!c.online && Date.now() - (c.lastSeen || 0) < 5 * 60e3;
const dot = (c) => `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${isOnline(c) ? "#2E9E5B" : "#B9B3B5"};margin-right:6px" aria-hidden="true"></span>${isOnline(c) ? "Online" : c.lastSeen ? "Terakhir aktif " + ago(c.lastSeen) : "Offline"}`;

export async function listCompanions() {
  return (await getDocs(query(collection(db, "companions"), where("listed", "==", true), limit(200))).catch(() => ({ docs: [] }))).docs.map((d) => ({ id: d.id, ...d.data() }));
}
/** Jumlah dampingan aktif tidak bisa dihitung klien (privasi). Kuota ditampilkan dari isian admin dan status penuh dari pendamping. */
export async function pilih(ctx) {
  const mine = await getDoc(doc(db, "companionRequests", uid())).then((s) => (s.exists() ? s.data() : null)).catch(() => null);
  // Permintaan diterima: hubungkan pendamping ke profil (sekali), lalu buka chat.
  if (mine?.status === "diterima" && ctx.profile.companionId !== mine.companionId && (ctx.profile.companionLinkedReq || 0) < (mine.decidedAt || 1)) {
    const c = await getDoc(doc(db, "companions", mine.companionId)).then((s) => s.data()).catch(() => ({}));
    await saveProfile({ companionId: mine.companionId, companionName: c?.name || mine.companionName || "Pendamping", companionOrg: c?.org || "", companionHours: c?.hours || "", companionSince: Date.now(), companionLinkedReq: mine.decidedAt || Date.now() });
    Object.assign(ctx.profile, { companionId: mine.companionId, companionName: c?.name || mine.companionName, companionSince: Date.now() });
    import("../store.js").then((m) => m.setContext(ctx.profile)).catch(() => {});
    toast("Pendamping menerima permintaanmu. Kamu bisa mulai chat.");
  }
  const all = (await listCompanions()).filter((c) => c.id !== uid());
  const sums = Object.fromEntries(await Promise.all(all.map(async (c) => [c.id, summarize(await ratingsOf(c.id, 100))])));
  all.sort((a, b) => (isOnline(b) - isOnline(a)) || (sums[b.id].avg - sums[a.id].avg));
  const cities = [...new Set(all.map((c) => c.city).filter(Boolean))].sort();
  const pending = mine?.status === "baru" ? mine : null;
  return { html: page({ title: "Pilih pendamping", back: ctx.profile.companionId ? "#/chat" : "#/chat", body: `
    ${ctx.profile.companionId ? `<section class="card soft small" style="gap:4px"><b>Pendampingmu saat ini: ${esc(ctx.profile.companionName || "Pendamping")}</b><span>Memilih pendamping lain akan mengganti pendampingmu setelah ia menerima permintaanmu.</span><a class="btn sm gray" href="#/chat" style="align-self:flex-start">Buka chat</a></section>` : ""}
    ${pending ? `<section class="card warn" style="gap:6px"><b>Menunggu jawaban ${esc(pending.companionName || "pendamping")}</b><span class="small">Kamu akan mendapat notifikasi saat permintaan diterima. Biasanya dalam 1×24 jam.</span><button class="btn sm gray" data-act="cancel" style="align-self:flex-start">Batalkan permintaan</button></section>` : ""}
    ${mine?.status === "ditolak" ? `<section class="card soft small">Permintaan sebelumnya belum bisa diterima${mine.reply ? `: "${esc(mine.reply)}"` : ""}. Silakan pilih pendamping lain.</section>` : ""}
    <section class="card soft small" style="gap:4px"><span>Pendamping sebaya dan konselor di daftar ini sudah diverifikasi admin Temanii. Chat dengan pendamping terenkripsi ujung ke ujung. Pendamping hanya melihat data yang kamu izinkan di <a href="#/privasi">Privasi</a>.</span><span>Punya kode dari pendamping? <a href="#/chat">Masukkan kode</a>.</span></section>
    <div class="row" style="gap:8px;flex-wrap:wrap"><select class="in" id="fc" style="max-width:200px" aria-label="Kota"><option value="">Semua kota</option>${cities.map((c) => `<option>${esc(c)}</option>`).join("")}</select>
      <select class="in" id="ff" style="max-width:220px" aria-label="Fokus"><option value="">Semua fokus</option>${FOCUS.map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join("")}</select><label class="row small" style="gap:6px"><input type="checkbox" id="fo"> Hanya yang online</label></div>
    <div id="cl" class="stack" style="gap:10px">${all.map((c) => `<section class="card" data-city="${esc(c.city || "")}" data-focus="${esc((c.focus || []).join(" "))}" data-on="${isOnline(c) ? 1 : 0}" style="gap:6px">
      <div class="between" style="align-items:flex-start;gap:8px"><div class="stack" style="gap:2px"><b>${esc(c.name)}</b><span class="tiny muted">${esc([c.org, c.city].filter(Boolean).join(" · "))}</span></div><span class="tiny">${dot(c)}</span></div>
      ${badge(sums[c.id])}${(c.focus || []).length ? `<div class="row" style="flex-wrap:wrap;gap:4px">${c.focus.map((f) => `<span class="badge gray">${esc(FOC[f] || f)}</span>`).join("")}</div>` : ""}
      ${c.bio ? `<p class="small" style="margin:0">${esc(c.bio)}</p>` : ""}<span class="tiny muted">${esc([c.langs?.length ? "Bahasa: " + c.langs.join(", ") : "", c.hours ? "Jam: " + c.hours : ""].filter(Boolean).join(" · "))}</span>
      <div class="row" style="gap:6px;flex-wrap:wrap">${c.full ? `<span class="badge warn">Kuota penuh</span>` : ctx.profile.companionId === c.id ? `<span class="badge good">Pendampingmu</span>` : pending?.companionId === c.id ? `<span class="badge">Menunggu jawaban</span>` : `<button class="btn sm" data-act="ask" data-id="${esc(c.id)}" ${pending ? "disabled" : ""}>Minta didampingi</button>`}
        <button class="btn sm gray" data-act="rev" data-id="${esc(c.id)}">Ulasan</button></div></section>`).join("") || emptyState("Belum ada pendamping yang terdaftar di daftar. Gunakan kode dari pendamping atau coba lagi nanti.")}</div>` }),
    mount(r) {
      const filt = () => { const c = $("#fc", r).value, f = $("#ff", r).value, o = $("#fo", r).checked; r.querySelectorAll("#cl > section").forEach((s) => { s.hidden = (c && s.dataset.city !== c) || (f && !s.dataset.focus.split(" ").includes(f)) || (o && s.dataset.on !== "1"); }); };
      ["#fc", "#ff", "#fo"].forEach((s) => $(s, r).addEventListener("change", filt));
      onAct(r, {
        ask: async (el) => { const c = all.find((x) => x.id === el.dataset.id);
          const v = await modal(`<form class="stack"><h2>Minta didampingi ${esc(c.name)}</h2><p class="small muted">Pendamping melihat nama samaranmu (<b>${esc(ctx.profile.alias || ctx.profile.displayName || "")}</b>) dan catatan singkat ini. Data kesehatan hanya terbuka sesuai izin di Privasi setelah ia menerima.</p>
            <textarea class="in" name="note" rows="3" maxlength="300" placeholder="Opsional: apa yang ingin kamu bicarakan? Jangan tulis nomor HP."></textarea><div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button class="btn">Kirim permintaan</button></div></form>`);
          if (v == null || v === "") return;
          try { await setDoc(doc(db, "companionRequests", uid()), { uid: uid(), alias: String(ctx.profile.alias || ctx.profile.displayName || "Pengguna").slice(0, 40), companionId: c.id, companionName: String(c.name || "").slice(0, 60), note: String(v.note || "").trim().slice(0, 300), status: "baru", at: Date.now() });
            notifyPeer("creq", uid()); toast("Permintaan terkirim."); ctx.go(location.hash); } catch (e) { toast("Gagal mengirim: " + (e.code || e.message), 6000); } },
        cancel: async () => { await updateDoc(doc(db, "companionRequests", uid()), { status: "batal", decidedAt: Date.now() }); ctx.go(location.hash); },
        rev: async (el) => { const l = await ratingsOf(el.dataset.id, 50); await modal(`<div class="stack"><h2>Ulasan</h2>${reviewList(l, { max: 20 })}<button class="btn" data-val="ok">Tutup</button></div>`); }
      });
    } };
}

// ---------- pendaftaran pendamping / konselor ----------
const FIELDS = [["name", "Nama tampil (boleh nama panggilan)", true], ["realName", "Nama lengkap (hanya untuk admin)", true], ["org", "Organisasi / LSM / layanan", true], ["city", "Kota tempat bertugas", true],
  ["phone", "Nomor HP (hanya untuk admin)", true], ["role", "Peran (pendamping sebaya, konselor, manajer kasus…)", true], ["years", "Pengalaman (tahun)", false], ["training", "Pelatihan yang pernah diikuti", false], ["langs", "Bahasa yang dikuasai (pisahkan koma)", false], ["hours", "Jam bisa dihubungi", false]];
export async function daftar(ctx) {
  if (!ctx.user) return { html: page({ title: "Daftar sebagai pendamping", back: "#/sambutan", body: `
    <section class="card hero" style="gap:8px"><span class="label">PENDAMPING TEMANII</span><span class="big" style="font-size:20px">Dampingi teman dengan aman, terenkripsi, dan terverifikasi</span>
      <span class="note">Untuk pendamping sebaya, konselor, manajer kasus, dan petugas penjangkauan dari LSM atau layanan.</span></section>
    <section class="card small" style="gap:4px"><b>Yang perlu disiapkan</b><ul style="margin:0;padding-left:20px;line-height:1.6"><li>Surat tugas/rekomendasi organisasi</li><li>Sertifikat pelatihan pendampingan/konseling (bila ada)</li><li>KTP (dienkripsi, hanya dibuka admin)</li></ul></section>
    <a class="btn big" href="#/daftar" data-act="intent">Buat akun pendamping</a><a class="btn ghost" href="#/masuk" data-act="intent">Saya sudah punya akun Temanii</a>` }),
    mount(r) { onAct(r, { intent: (el) => { try { localStorage.setItem("t_intent", "pendamping"); } catch {} ctx.go(el.getAttribute("href")); } }); } };
  if (ctx.profile?.role === "pendamping") { ctx.go("#/staf"); return null; }
  const P = await import("../premium.js");
  const s0 = await getDoc(doc(db, "companionApps", uid())).catch(() => null); let a = s0?.exists() ? s0.data() : { status: "draft", docs: {}, focus: [] };
  const save = (d) => setDoc(doc(db, "companionApps", uid()), { ...d, updatedAt: Date.now() }, { merge: true });
  if (a.status === "review") return { html: page({ title: "Pendaftaran terkirim", body: `<div class="card soft"><p>Pendaftaranmu sedang ditinjau admin Temanii. Setelah disetujui, akun ini menjadi akun pendamping dan muncul di daftar pendamping.</p></div><button class="btn gray" data-act="edit">Ubah data</button>` }),
    mount(r) { onAct(r, { edit: async () => { await save({ status: "draft" }); ctx.go(location.hash); } }); } };
  if (a.status === "approved") return { html: page({ title: "Disetujui", body: `<div class="card soft"><p>Pendaftaran disetujui. Muat ulang untuk membuka dasbor pendamping.</p></div><button class="btn" onclick="location.reload()">Muat ulang</button>` }) };
  const DOCS = [["surat", "Surat tugas / rekomendasi organisasi", true], ["sertifikat", "Sertifikat pelatihan (opsional)", false], ["ktp", "KTP", true]];
  return { html: page({ title: "Daftar sebagai pendamping", back: ctx.profile?.birthDate ? "#/beranda" : "", body: `
    ${a.status === "rejected" ? `<div class="card warn"><b>Perlu diperbaiki</b><p class="small">${esc(a.note || "")}</p></div>` : ""}
    <form id="cf" class="stack" style="gap:12px"><section class="card" style="gap:10px"><b>Data diri</b>${FIELDS.map(([k, l, req]) => `<div class="fld"><label class="small" for="c_${k}"><b>${esc(l)}</b>${req ? ' <span style="color:var(--danger)">*</span>' : ""}</label><input class="in" id="c_${k}" name="${k}" value="${esc(a[k] || "")}" ${req ? "required" : ""}></div>`).join("")}
      <div class="fld"><label class="small" for="c_bio"><b>Perkenalan singkat untuk pengguna</b></label><textarea class="in" id="c_bio" name="bio" rows="3" maxlength="400">${esc(a.bio || "")}</textarea></div></section>
      <section class="card" style="gap:8px"><b>Fokus pendampingan</b><div class="chips">${chips("focus", FOCUS, a.focus || [], { multi: true })}</div></section>
      <section class="card" style="gap:8px"><b>Dokumen (dienkripsi, hanya pemilik & admin)</b>${DOCS.map(([k, l, req]) => `<div class="between small" style="flex-wrap:wrap;gap:6px"><span>${esc(l)}${req ? " *" : ""} ${a.docs?.[k] ? '<span class="badge good">terunggah</span>' : ""}</span><input type="file" accept="image/*,application/pdf" data-doc="${k}" aria-label="${esc(l)}"></div>`).join("")}</section>
      <label class="row small" style="gap:8px"><input type="checkbox" required> Saya bersedia menjaga kerahasiaan dampingan dan mematuhi kode etik pendampingan.</label>
      <div class="grid2"><button type="button" class="btn gray" data-act="draft">Simpan draf</button><button class="btn">Kirim ke admin</button></div></form>` }),
    mount(r) {
      const focus = new Set(a.focus || []);
      r.addEventListener("click", (e) => { const c = e.target.closest('[data-pick="focus"]'); if (!c) return; const v = c.dataset.val; focus.has(v) ? focus.delete(v) : focus.add(v); c.setAttribute("aria-pressed", String(focus.has(v))); });
      r.addEventListener("change", async (e) => { const inp = e.target.closest("[data-doc]"); if (!inp?.files?.[0]) return; toast("Mengenkripsi & mengunggah…", 6000);
        try { const d = await P.uploadPartnerDoc(inp.files[0], inp.dataset.doc); a.docs = { ...(a.docs || {}), [inp.dataset.doc]: d }; await save({ docs: a.docs, status: "draft" }); toast("Dokumen tersimpan."); } catch (err) { toast(err.message || "Gagal mengunggah.", 6000); } });
      const collect = () => { const f = Object.fromEntries(new FormData($("#cf", r))); return { ...Object.fromEntries([...FIELDS.map(([k]) => k), "bio"].map((k) => [k, String(f[k] || "").trim().slice(0, 400)])), focus: [...focus].slice(0, 11) }; };
      onAct(r, { draft: async () => { try { await save({ ...collect(), status: "draft", createdAt: a.createdAt || Date.now() }); toast("Draf tersimpan."); } catch (err) { toast("Gagal: " + (err.code || err.message)); } } });
      $("#cf", r).onsubmit = async (e) => { e.preventDefault();
        const miss = DOCS.filter(([k, , req]) => req && !a.docs?.[k]); if (miss.length) return toast("Unggah dulu: " + miss.map((m) => m[1]).join(", "), 5000);
        try { await save({ ...collect(), status: "review", submittedAt: Date.now(), createdAt: a.createdAt || Date.now() }); try { localStorage.removeItem("t_intent"); } catch {} toast("Pendaftaran terkirim."); ctx.go(location.hash); }
        catch (err) { toast("Gagal mengirim: " + (err.code || err.message), 6000); } };
    } };
}

// ---------- status online pendamping (detak tiap 2 menit saat aplikasi terbuka) ----------
let beat = 0;
export function startCompanionBeat() {
  stopCompanionBeat();
  const pulse = () => { if (document.hidden || !uid()) return; if (localStorage.getItem("t_comp_off") === "1") return; updateDoc(doc(db, "companions", uid()), { online: true, lastSeen: Date.now() }).catch(() => {}); };
  pulse(); beat = setInterval(pulse, 120e3); document.addEventListener("visibilitychange", pulse);
}
export function stopCompanionBeat() { clearInterval(beat); beat = 0; }
export async function setCompanionOnline(on) { localStorage.setItem("t_comp_off", on ? "0" : "1"); await updateDoc(doc(db, "companions", uid()), { online: !!on, lastSeen: Date.now() }); }

/** Saat aplikasi dibuka: bila pendamping sudah menerima permintaan, hubungkan ke profil. */
export async function linkAccepted(ctx) {
  if (!uid() || !ctx.profile?.birthDate) return;
  const s = await getDoc(doc(db, "companionRequests", uid())).catch(() => null); const q = s?.exists() ? s.data() : null;
  if (q?.status !== "diterima" || ctx.profile.companionId === q.companionId || (ctx.profile.companionLinkedReq || 0) >= (q.decidedAt || 0)) return;
  const c = await getDoc(doc(db, "companions", q.companionId)).then((x) => x.data()).catch(() => ({}));
  const d = { companionId: q.companionId, companionName: c?.name || q.companionName || "Pendamping", companionOrg: c?.org || "", companionHours: c?.hours || "", companionSince: Date.now(), companionLinkedReq: q.decidedAt || Date.now() };
  await saveProfile(d); Object.assign(ctx.profile, d); import("../store.js").then((m) => m.setContext(ctx.profile)).catch(() => {});
}
