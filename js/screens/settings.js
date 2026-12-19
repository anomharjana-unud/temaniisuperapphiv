// Privasi & keamanan: izin data untuk pendamping, kunci, keluar cepat, ganti PIN, unduh/hapus data, riwayat akses.
import { APP } from "../config.js";
import { rebackup, deleteServerKeys, forgetLocalKeys } from "../crypto.js";
import { endSession } from "../session.js";
import { soundSetting } from "../chatmeta.js";
import { auth, signOut, updatePassword, deleteUser, EmailAuthProvider, reauthenticateWithCredential } from "../firebase.js";
import { saveProfile, deleteAllMyData, exportMyData, myAccessLogs } from "../store.js";
import { page, esc, onAct, toast, modal, confirmBox, icon, ico } from "../ui.js";
import { settings, rememberPin, forgetPin } from "../lock.js";
import { myOwned, withdraw } from "../study.js";
import { download, ago, fmtDate, ymd } from "../util.js";
import { getA11y, setA11y, applyA11y, canSpeak, speak, stopSpeak, idVoices, voiceLabel, voiceHelp, whenVoices } from "../a11y.js";
import { a11yControls, bindA11yControls } from "../help.js";
import { langSwitch, L } from "../lang.js";

const SHARE = [["adherence", "Kepatuhan minum obat"], ["stock", "Stok, jadwal obat, dan kunjungan"], ["lab", "Hasil lab"], ["symptoms", "Keluhan dan efek samping"], ["screenings", "Hasil skrining (TB, SRQ-20, dll.)"], ["conditions", "Diagnosis dan rencana pengobatan"], ["measures", "Tensi, gula darah, dan berat badan"], ["records", "Catatan pemeriksaan dari layanan kesehatan"]];
const sw = (key, label, on) => `<div class="between" style="min-height:48px"><span class="small" style="font-size:14px">${label}</span><button role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-act="sw" data-k="${key}" style="width:48px;height:28px;border-radius:14px;border:none;padding:3px;display:flex;justify-content:${on ? "flex-end" : "flex-start"};background:${on ? "var(--p)" : "var(--line2)"}"><span style="width:22px;height:22px;border-radius:11px;background:#fff"></span></button></div>`;

async function reauth(pin) { const u = auth.currentUser; await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, pin)); }

export function privasi(ctx) {
  const p = ctx.profile; const share = { ...(p.share || {}) };
  const render = () => page({ title: "Privasi dan keamanan", back: ctx.isStaff ? "#/menu" : "#/beranda", body: `
    <section class="stack" style="gap:6px"><span class="tiny muted" style="font-weight:700;letter-spacing:.03em">NOTIFIKASI TERLIHAT SEPERTI INI</span>
      <div class="card" style="flex-direction:row;align-items:center;padding:12px"><span style="width:36px;height:36px;border-radius:10px;background:var(--p-tint);display:flex;align-items:center;justify-content:center;color:var(--p)">${icon.book}</span><span class="flex1"><b class="small">${esc(APP.disguiseName)}</b><br><span class="small muted">Waktunya catatan harian</span></span></div>
      <a class="card link" href="#/pengingat" style="flex-direction:row;align-items:center;padding:14px"><span class="fi-s">${ico("bell", 22)}</span><span class="flex1"><b>Pengingat & alarm</b><br><span class="small muted">Musik, getaran, dan pengingat saat aplikasi tertutup</span></span>${icon.next}</a></section>
    <section class="card" style="gap:0"><b style="padding-bottom:4px">Kunci dan keamanan</b>
      ${sw("shake", "Goyang ponsel untuk keluar cepat", settings.shake)}
      ${sw("sound", "Bunyi saat ada pesan baru", soundSetting.on)}
      <div class="between" style="min-height:48px"><label class="small" style="font-size:14px" for="la">Kunci otomatis setelah</label><select id="la" class="in" style="width:auto;min-height:40px"><option value="60000">1 menit</option><option value="300000">5 menit</option><option value="900000">15 menit</option></select></div>
      <button class="btn sm gray" data-act="pin">Ganti PIN</button></section>
    <a class="card link" href="#/tampilan" style="flex-direction:row;align-items:center;padding:14px"><span class="flex1"><b>Tampilan & aksesibilitas</b><br><span class="small muted">Bahasa, ukuran tulisan, kontras, suara, tur</span></span>${icon.next}</a>
    <section class="card" style="gap:0"><b>Yang bisa dilihat pendampingmu</b><span class="tiny muted" style="padding-bottom:4px">${p.companionId ? `Terhubung dengan ${esc(p.companionName || "pendamping")}. Bisa diubah atau dicabut kapan saja.` : "Belum terhubung dengan pendamping."}</span>
      ${SHARE.map(([k, l]) => sw("share:" + k, l, share[k])).join("")}
      ${p.companionId ? `<button class="btn sm gray" data-act="unlink" style="margin-top:8px">Putuskan dari pendamping</button>` : ""}</section>
    <div class="grid2"><a class="btn sm gray" href="#/akses">Siapa melihat dataku</a><button class="btn sm gray" data-act="export">Unduh dataku</button></div>
    <div class="grid2"><a class="btn sm gray" href="#/akses-layanan">Izin akses layanan kesehatan</a><a class="btn sm gray" href="#/notifikasi">Notifikasi</a></div>
    <section class="card"><b>Data untuk studi dan statistik</b><span class="small muted">Penilaian dan jawaban skrining yang kamu izinkan dikirim tanpa nama dan akun. Temanii juga menghitung jumlah kunjungan dan pemasangan tanpa mencatat siapa, alamat IP, atau halaman yang dibuka.</span><button class="btn sm gray" data-act="study">Tarik data studiku</button></section>
    <section class="card soft"><span class="small" style="color:var(--p-ink)">Tips: pasang aplikasi ini di layar utama lewat menu browser (“Tambahkan ke layar utama”). Namanya akan tampil sebagai “${esc(APP.disguiseName)}”.</span></section>
    <button class="btn ghost" data-act="logout">Keluar dari akun</button>
    <button class="btn danger" data-act="delete">Hapus akun dan semua data</button>` });
  return { html: render(), mount(r) {
    const la = r.querySelector("#la"); la.value = String(settings.lockAfter);
    r.addEventListener("change", (e) => { if (e.target.id === "la") { settings.lockAfter = Number(e.target.value); toast("Tersimpan."); } });
    onAct(r, {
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
      study: async () => { const o = (await myOwned().catch(() => [])).filter((x) => x.col !== "feedback"); if (!o.length) return toast("Tidak ada data studi atas akunmu."); if (!(await confirmBox(`Tarik ${o.length} isian?`, "Penilaian dan jawaban skrining yang pernah kamu kirim untuk studi akan dihapus. Catatan skrining pribadimu tetap ada.", "Tarik"))) return; await withdraw(o); toast("Data studimu sudah dihapus."); },
      export: async () => { download(`data-saya-${ymd()}.json`, JSON.stringify(await exportMyData(), null, 2), "application/json"); },
      logout: async () => { await endSession(); },
      delete: async () => { const v = await modal(`<form class="stack"><h2>Hapus akun permanen?</h2><p class="small muted">Semua catatan, chat, dan riwayatmu dihapus dan tidak bisa dikembalikan.</p><input class="in" name="pin" type="password" inputmode="numeric" placeholder="Masukkan PIN untuk konfirmasi" required><button class="btn danger" data-val="__form">Hapus permanen</button></form>`);
        if (!v) return; try { await reauth(v.pin); toast("Menghapus…", 8000); const me = auth.currentUser.uid; await deleteAllMyData(); await deleteServerKeys(me); await forgetLocalKeys(me); await deleteUser(auth.currentUser); forgetPin(); const keep = ["t_inst", "t_dev", "t_v_day", "t_v_at"].map((k) => [k, localStorage.getItem(k)]); localStorage.clear(); keep.forEach(([k, v]) => v && localStorage.setItem(k, v)); // agar statistik pemasangan tidak dobel
          location.hash = "#/sambutan"; location.reload(); } catch (e) { console.error(e); toast("Gagal menghapus. Periksa PIN dan koneksi."); } }
    });
  } };
}

export async function akses(ctx) {
  const logs = await myAccessLogs().catch(() => []);
  return { html: page({ title: "Siapa melihat dataku", back: "#/privasi", body: `
    <p class="small muted">Setiap kali pendamping atau admin membuka datamu, aksesnya tercatat di sini.</p>
    <section class="card">${logs.map((l) => `<div class="between small"><span>${esc(l.viewerName || "Pendamping/admin")} · ${esc(l.what || "")}</span><span class="muted">${ago(l.at)}</span></div>`).join("") || `<span class="small muted">Belum ada akses tercatat.</span>`}</section>` }) };
}

const SAMPLE = L("Hai, senang bertemu denganmu lagi. Hari ini, sudah sempat istirahat? Pelan-pelan saja. Kalau ada yang ingin kamu tanyakan, aku siap membacakannya untukmu.", "Hi, good to see you again. Have you had a chance to rest today? Take it slowly. Whenever you want, I can read this page to you.");
function voiceUi(v) {
  const vs = idVoices(), cur = vs.find((x) => x.v.voiceURI === v.voice) || vs[0];
  return `${vs.length ? `<label class="small">Pilih suara<select class="in" id="vc">${vs.map((x) => `<option value="${esc(x.v.voiceURI)}" ${x === cur ? "selected" : ""}>${esc(voiceLabel(x))}</option>`).join("")}</select></label>${cur.q < 35 ? `<span class="small muted">Suara di HP ini masih sederhana. ${voiceHelp()}</span>` : ""}` : `<div class="card warn" style="padding:10px 12px"><span class="small"><b>${L("Suara Bahasa Indonesia belum ada di perangkat ini.", "This device has no English voice yet.")}</b> ${voiceHelp()}</span></div>`}
    <div class="grid2"><label class="small" for="rate">Kecepatan <b id="ro">${String(v.rate).replace(".", ",")}×</b><input id="rate" type="range" min="0.6" max="1.4" step="0.05" value="${v.rate}" style="width:100%"></label><label class="small" for="pitch">Nada<input id="pitch" type="range" min="0.8" max="1.2" step="0.05" value="${v.pitch}" aria-label="Nada suara" style="width:100%"></label></div>
    <button type="button" class="btn sm" data-act="try" ${vs.length ? "" : "disabled"}>${ico("play")} Coba suara</button><span class="tiny muted">Materi edukasi yang punya rekaman tim Temanii diputar dengan suara manusia.</span>`;
}

/** Tampilan & aksesibilitas: semua pengaturan disimpan di perangkat ini. */
export function tampilan(ctx) {
  const row = (k, label, hint, on) => `<div class="between hs-row"><span><b>${label}</b><br><span class="tiny muted">${hint}</span></span><button type="button" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" class="sw ${on ? "on" : ""}" data-hs="${k}"><span></span></button></div>`;
  const render = () => { const v = getA11y(), h = document.documentElement; return page({ title: "Tampilan & aksesibilitas", sub: "Berlaku di perangkat ini", back: ctx.user ? (ctx.isStaff ? "#/staf" : "#/menu") : "#/sambutan", body: `
    <section class="card"><b>Bahasa / Language</b>${langSwitch()}</section>
    <section class="card" style="gap:12px"><div class="hs-a11y">${a11yControls(v)}</div>
      ${row("readable", "Huruf mudah dibaca", "Huruf lebih jelas dengan jarak antarhuruf lebih lega", v.readable)}
      ${row("bold", "Teks tebal", "Semua tulisan lebih tebal", v.bold)}
      ${row("big", "Tombol lebih besar", "Tombol dan jarak lebih lebar, mudah disentuh", v.big)}
      ${row("underline", "Garis bawah tautan", "Tautan mudah dibedakan dari teks biasa", h.classList.contains("a-underline"))}</section>
    <section class="card" style="gap:10px"><b>Panduan</b>
      ${row("tours", "Tur otomatis", "Tampilkan panduan singkat saat membuka halaman pertama kali", v.tours)}
      <button type="button" class="btn sm gray" data-act="resettour">Tampilkan lagi semua tur</button>
      </section>
    <section class="card" style="gap:10px"><div class="row"><span class="fi-s">${ico("speaker", 22)}</span><b>Suara pembaca</b></div>${canSpeak() ? voiceUi(v) : `<span class="small muted">Peramban ini belum mendukung fitur baca layar.</span>`}</section>
    <section class="card soft" style="flex-direction:row;gap:12px;align-items:flex-start"><span class="fi-s">${ico("tips", 22)}</span><span class="small flex1"><b>Tips</b><br>Tombol <b>?</b> di kanan atas setiap halaman membuka bantuan, tur, dan pengaturan cepat ini. Ikon kontras dan gerakan otomatis mengikuti pengaturan HP bila belum kamu ubah.</span></section>
    <button type="button" class="btn ghost" data-act="reset">Kembalikan ke pengaturan awal</button>` }); };
  return { html: render(), mount(r) {
    bindA11yControls(r.querySelector(".hs-a11y"));
    r.addEventListener("click", (e) => { const s = e.target.closest(".hs-row [data-hs]"); if (!s || s.closest(".hs-a11y")) return;
      const on = s.getAttribute("aria-checked") !== "true"; setA11y({ [s.dataset.hs]: on }); s.setAttribute("aria-checked", String(on)); s.classList.toggle("on", on); });
    const go = () => { stopSpeak(); r.innerHTML = render(); bindA11yControls(r.querySelector(".hs-a11y")); };
    if (canSpeak() && !idVoices().length) whenVoices().then(() => idVoices().length && r.isConnected && go());
    r.addEventListener("input", (e) => { if (e.target.id === "rate") r.querySelector("#ro").textContent = `${e.target.value.replace(".", ",")}×`; });
    r.addEventListener("change", (e) => { const t = e.target; if (t.id === "rate") setA11y({ rate: +t.value }); if (t.id === "pitch") setA11y({ pitch: +t.value }); if (t.id === "vc") { setA11y({ voice: t.value }); speak(SAMPLE); } });
    ctx.cleanup.push(stopSpeak);
    onAct(r, {
      try: () => speak(SAMPLE),
      resettour: () => { try { localStorage.removeItem("t_tours"); } catch {} setA11y({ tours: true }); toast("Tur akan tampil lagi di setiap halaman."); },
      reset: () => { try { localStorage.removeItem("t_a11y"); } catch {} applyA11y(); toast("Pengaturan dikembalikan."); ctx.go("#/tampilan"); }
    });
  } };
}
