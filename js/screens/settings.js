// Privasi & keamanan: izin data untuk pendamping, kunci, keluar cepat, ganti PIN, unduh/hapus data, riwayat akses.
import { APP } from "../config.js";
import { rebackup, deleteServerKeys, forgetLocalKeys } from "../crypto.js";
import { endSession } from "../session.js";
import { soundSetting } from "../chatmeta.js";
import { auth, signOut, updatePassword, deleteUser, EmailAuthProvider, reauthenticateWithCredential } from "../firebase.js";
import { saveProfile, deleteAllMyData, exportMyData, myAccessLogs } from "../store.js";
import { page, esc, onAct, toast, modal, confirmBox, icon } from "../ui.js";
import { settings, rememberPin, forgetPin } from "../lock.js";
import { askPermission } from "../reminders.js";
import { download, ago, fmtDate, ymd } from "../util.js";
import { getA11y, setA11y, applyA11y, canSpeak, speak } from "../a11y.js";
import { a11yControls, bindA11yControls } from "../help.js";

const SHARE = [["adherence", "Kepatuhan minum obat"], ["stock", "Stok, jadwal obat, dan kunjungan"], ["lab", "Hasil lab"], ["symptoms", "Keluhan dan efek samping"], ["screenings", "Hasil skrining (TB, SRQ-20, dll.)"]];
const sw = (key, label, on) => `<div class="between" style="min-height:48px"><span class="small" style="font-size:14px">${label}</span><button role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-act="sw" data-k="${key}" style="width:48px;height:28px;border-radius:14px;border:none;padding:3px;display:flex;justify-content:${on ? "flex-end" : "flex-start"};background:${on ? "var(--p)" : "var(--line2)"}"><span style="width:22px;height:22px;border-radius:11px;background:#fff"></span></button></div>`;

async function reauth(pin) { const u = auth.currentUser; await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, pin)); }

export function privasi(ctx) {
  const p = ctx.profile; const share = { ...(p.share || {}) };
  const render = () => page({ title: "Privasi dan keamanan", back: ctx.isStaff ? "#/menu" : "#/beranda", body: `
    <section class="stack" style="gap:6px"><span class="tiny muted" style="font-weight:700;letter-spacing:.03em">NOTIFIKASI TERLIHAT SEPERTI INI</span>
      <div class="card" style="flex-direction:row;align-items:center;padding:12px"><span style="width:36px;height:36px;border-radius:10px;background:var(--p-tint);display:flex;align-items:center;justify-content:center;color:var(--p)">${icon.book}</span><span class="flex1"><b class="small">${esc(APP.disguiseName)}</b><br><span class="small muted">Waktunya catatan harian</span></span></div>
      <button class="btn sm gray" data-act="notif">Izinkan notifikasi</button></section>
    <section class="card" style="gap:0"><b style="padding-bottom:4px">Kunci dan keamanan</b>
      ${sw("shake", "Goyang ponsel untuk keluar cepat", settings.shake)}
      ${sw("sound", "Bunyi saat ada pesan baru", soundSetting.on)}
      <div class="between" style="min-height:48px"><label class="small" style="font-size:14px" for="la">Kunci otomatis setelah</label><select id="la" class="in" style="width:auto;min-height:40px"><option value="60000">1 menit</option><option value="300000">5 menit</option><option value="900000">15 menit</option></select></div>
      <button class="btn sm gray" data-act="pin">Ganti PIN</button></section>
    <a class="card link" href="#/tampilan" style="flex-direction:row;align-items:center;padding:14px"><span class="flex1"><b>Tampilan & aksesibilitas</b><br><span class="small muted">Ukuran tulisan, kontras, suara, tur</span></span>${icon.next}</a>
    <section class="card" style="gap:0"><b>Yang bisa dilihat pendampingmu</b><span class="tiny muted" style="padding-bottom:4px">${p.companionId ? `Terhubung dengan ${esc(p.companionName || "pendamping")}. Bisa diubah atau dicabut kapan saja.` : "Belum terhubung dengan pendamping."}</span>
      ${SHARE.map(([k, l]) => sw("share:" + k, l, share[k])).join("")}
      ${p.companionId ? `<button class="btn sm gray" data-act="unlink" style="margin-top:8px">Putuskan dari pendamping</button>` : ""}</section>
    <div class="grid2"><a class="btn sm gray" href="#/akses">Siapa melihat dataku</a><button class="btn sm gray" data-act="export">Unduh dataku</button></div>
    <section class="card soft"><span class="small" style="color:var(--p-ink)">Tips: pasang aplikasi ini di layar utama lewat menu browser (“Tambahkan ke layar utama”). Namanya akan tampil sebagai “${esc(APP.disguiseName)}”.</span></section>
    <button class="btn ghost" data-act="logout">Keluar dari akun</button>
    <button class="btn danger" data-act="delete">Hapus akun dan semua data</button>` });
  return { html: render(), mount(r) {
    const la = r.querySelector("#la"); la.value = String(settings.lockAfter);
    r.addEventListener("change", (e) => { if (e.target.id === "la") { settings.lockAfter = Number(e.target.value); toast("Tersimpan."); } });
    onAct(r, {
      notif: async () => { const v = await askPermission(); toast(v === "granted" ? "Notifikasi diizinkan." : "Notifikasi tidak diizinkan di browser ini."); },
      sw: async (el) => { const k = el.dataset.k;
        if (k === "shake") settings.shake = !settings.shake;
        else if (k === "sound") soundSetting.on = !soundSetting.on;
        else { const key = k.split(":")[1]; share[key] = !share[key]; await saveProfile({ share }); await ctx.refresh(); }
        r.innerHTML = render(); r.querySelector("#la").value = String(settings.lockAfter); },
      unlink: async () => { if (!(await confirmBox("Putuskan pendamping?", "Pendamping tidak lagi bisa melihat datamu atau mengirim pesan.", "Putuskan"))) return;
        await saveProfile({ companionId: null, companionName: "", companionOrg: "", companionHours: "" }); await ctx.refresh(); ctx.go("#/privasi"); },
      pin: async () => { const v = await modal(`<form class="stack"><h2>Ganti PIN</h2><input class="in" name="old" type="password" inputmode="numeric" placeholder="PIN lama" required><input class="in" name="n1" type="password" inputmode="numeric" maxlength="${APP.pinLength}" placeholder="PIN baru (${APP.pinLength} angka)" required><input class="in" name="n2" type="password" inputmode="numeric" maxlength="${APP.pinLength}" placeholder="Ulangi PIN baru" required><button class="btn" data-val="__form">Simpan</button></form>`);
        if (!v) return; if (!new RegExp(`^\\d{${APP.pinLength}}$`).test(v.n1) || v.n1 !== v.n2) return toast("PIN baru tidak valid atau tidak sama.");
        try { await reauth(v.old); await updatePassword(auth.currentUser, v.n1); await rememberPin(v.n1); await rebackup(auth.currentUser.uid, v.n1).catch(() => {}); toast("PIN diganti."); } catch { toast("PIN lama salah."); } },
      export: async () => { download(`data-saya-${ymd()}.json`, JSON.stringify(await exportMyData(), null, 2), "application/json"); },
      logout: async () => { await endSession(); },
      delete: async () => { const v = await modal(`<form class="stack"><h2>Hapus akun permanen?</h2><p class="small muted">Semua catatan, chat, dan riwayatmu dihapus dan tidak bisa dikembalikan.</p><input class="in" name="pin" type="password" inputmode="numeric" placeholder="Masukkan PIN untuk konfirmasi" required><button class="btn danger" data-val="__form">Hapus permanen</button></form>`);
        if (!v) return; try { await reauth(v.pin); toast("Menghapus…", 8000); const me = auth.currentUser.uid; await deleteAllMyData(); await deleteServerKeys(me); await forgetLocalKeys(me); await deleteUser(auth.currentUser); forgetPin(); localStorage.clear(); location.hash = "#/sambutan"; location.reload(); } catch (e) { console.error(e); toast("Gagal menghapus. Periksa PIN dan koneksi."); } }
    });
  } };
}

export async function akses(ctx) {
  const logs = await myAccessLogs().catch(() => []);
  return { html: page({ title: "Siapa melihat dataku", back: "#/privasi", body: `
    <p class="small muted">Setiap kali pendamping atau admin membuka datamu, aksesnya tercatat di sini.</p>
    <section class="card">${logs.map((l) => `<div class="between small"><span>${esc(l.viewerName || "Pendamping/admin")} · ${esc(l.what || "")}</span><span class="muted">${ago(l.at)}</span></div>`).join("") || `<span class="small muted">Belum ada akses tercatat.</span>`}</section>` }) };
}

/** Tampilan & aksesibilitas: semua pengaturan disimpan di perangkat ini. */
export function tampilan(ctx) {
  const row = (k, label, hint, on) => `<div class="between hs-row"><span><b>${label}</b><br><span class="tiny muted">${hint}</span></span><button type="button" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" class="sw ${on ? "on" : ""}" data-hs="${k}"><span></span></button></div>`;
  const render = () => { const v = getA11y(), h = document.documentElement; return page({ title: "Tampilan & aksesibilitas", sub: "Berlaku di perangkat ini", back: ctx.user ? (ctx.isStaff ? "#/staf" : "#/menu") : "#/sambutan", body: `
    <section class="card" style="gap:12px"><div class="hs-a11y">${a11yControls(v)}</div>
      ${row("readable", "Huruf mudah dibaca", "Huruf lebih jelas dengan jarak antarhuruf lebih lega", v.readable)}
      ${row("bold", "Teks tebal", "Semua tulisan lebih tebal", v.bold)}
      ${row("big", "Tombol lebih besar", "Tombol dan jarak lebih lebar, mudah disentuh", v.big)}
      ${row("underline", "Garis bawah tautan", "Tautan mudah dibedakan dari teks biasa", h.classList.contains("a-underline"))}</section>
    <section class="card" style="gap:10px"><b>Panduan & suara</b>
      ${row("tours", "Tur otomatis", "Tampilkan panduan singkat saat membuka halaman pertama kali", v.tours)}
      <button type="button" class="btn sm gray" data-act="resettour">Tampilkan lagi semua tur</button>
      ${canSpeak() ? `<label class="small" for="rate"><b>Kecepatan suara</b> (Bacakan halaman)</label>
        <input id="rate" type="range" min="0.6" max="1.6" step="0.1" value="${v.rate}" aria-valuetext="${v.rate}×" style="width:100%">
        <button type="button" class="btn sm gray" data-act="try">🔊 Coba suara</button>` : `<span class="small muted">Peramban ini belum mendukung fitur baca layar.</span>`}</section>
    <section class="card soft" style="gap:6px"><b>Tips</b><span class="small">Tombol <b>?</b> di kanan atas setiap halaman membuka bantuan, tur, dan pengaturan cepat ini. Ikon kontras dan gerakan otomatis mengikuti pengaturan HP bila belum kamu ubah.</span></section>
    <button type="button" class="btn ghost" data-act="reset">Kembalikan ke pengaturan awal</button>` }); };
  return { html: render(), mount(r) {
    bindA11yControls(r.querySelector(".hs-a11y"));
    r.addEventListener("click", (e) => { const s = e.target.closest(".hs-row [data-hs]"); if (!s || s.closest(".hs-a11y")) return;
      const on = s.getAttribute("aria-checked") !== "true"; setA11y({ [s.dataset.hs]: on }); s.setAttribute("aria-checked", String(on)); s.classList.toggle("on", on); });
    r.querySelector("#rate")?.addEventListener("change", (e) => setA11y({ rate: +e.target.value }));
    onAct(r, {
      try: () => speak("Halo, ini suara Temanii. Teman sehatmu, setiap hari."),
      resettour: () => { try { localStorage.removeItem("t_tours"); } catch {} setA11y({ tours: true }); toast("Tur akan tampil lagi di setiap halaman."); },
      reset: () => { try { localStorage.removeItem("t_a11y"); } catch {} applyA11y(); toast("Pengaturan dikembalikan."); ctx.go("#/tampilan"); }
    });
  } };
}
