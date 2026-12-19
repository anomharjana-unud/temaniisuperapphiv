// Sambutan, masuk, daftar (nama + PIN + persetujuan), profil awal, dan percabangan status HIV.
import { APP } from "../config.js";
import { unlockKeys } from "../crypto.js";
import { endSession } from "../session.js";
import { auth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from "../firebase.js";
import { saveProfile, companionByCode } from "../store.js";
import { page, esc, onAct, toast, chips, checkbox, $, icon } from "../ui.js";
import { aliasToEmail, randomCommunityName, age, ymd } from "../util.js";
import { rememberPin } from "../lock.js";
import { langSwitch } from "../lang.js";

const authErr = (e) => ({
  "auth/invalid-credential": "Nama atau PIN salah.", "auth/wrong-password": "Nama atau PIN salah.", "auth/user-not-found": "Nama atau PIN salah.",
  "auth/email-already-in-use": "Nama ini sudah dipakai. Coba nama lain.", "auth/too-many-requests": "Terlalu banyak percobaan. Tunggu beberapa menit.",
  "auth/network-request-failed": "Tidak ada koneksi internet."
}[e.code] || "Terjadi kendala. Coba lagi.");

export function sambutan() {
  localStorage.setItem("t_seen", "1");
  return {
    html: `<div style="position:relative;flex:1 0 auto;display:flex;flex-direction:column;justify-content:flex-end;background:var(--p-dark)">
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff;padding:clamp(20px,5vh,40px)">
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><circle cx="25" cy="32" r="16" fill="none" stroke="#F5B8C1" stroke-width="5"/><circle cx="39" cy="32" r="16" fill="none" stroke="#fff" stroke-width="5"/></svg>
        <span style="font-size:28px;font-weight:700">${APP.name}</span>
      </div>
      <button type="button" class="icon-btn help-btn" data-help aria-label="Bantuan, tur, dan aksesibilitas" style="position:absolute;top:calc(14px + var(--sat));right:14px;background:rgba(255,255,255,.14);color:#fff;border-color:transparent">?</button>
      <section role="dialog" aria-labelledby="sj" style="background:#fff;border-radius:28px 28px 0 0;padding:24px 22px calc(28px + var(--sab));display:flex;flex-direction:column;gap:16px">
        ${langSwitch()}
        <h1 id="sj" style="margin:0;font-size:22px">Hai, selamat datang di ${APP.name}</h1>
        <p class="muted">${APP.name} menemanimu menjaga kesehatan: skrining, pengobatan yang teratur, dan dukungan untuk HIV, TB, IMS, hepatitis B, jantung, gula darah, dan lainnya.</p>
        <div class="card soft" style="flex-direction:row;gap:12px">
          <span style="color:var(--p-dark)">${icon.lock}</span>
          <div class="stack" style="gap:4px"><b style="color:var(--p-ink)">Kerahasiaanmu dijamin</b>
          <span class="small" style="color:var(--p-ink)">Kamu boleh memakai nama asli atau nama samaran. Datamu disimpan terlindungi dan tidak dibagikan ke siapa pun tanpa izinmu.</span></div>
        </div>
        <a class="btn big" href="#/daftar">Oke, lanjut</a>
        <a class="btn ghost" href="#/masuk">Saya sudah punya akun</a>
        <a class="small" href="#/mitra-daftar" style="text-align:center;font-weight:600;padding:8px">Tenaga kesehatan, klinik, atau komunitas? Daftar sebagai mitra</a>
        <a class="small" href="#/fasyankes-daftar" style="text-align:center;font-weight:600;padding:4px 8px">Puskesmas, klinik, rumah sakit, atau lab? Daftarkan layanan</a>
        <a class="small" href="#/pendamping-daftar" style="text-align:center;font-weight:600;padding:4px 8px">Pendamping sebaya atau konselor? Daftar sebagai pendamping</a>
      </section></div>`
  };
}

export function masuk(ctx) {
  return {
    html: page({ title: "Masuk", back: "#/sambutan", body: `
      <form id="f" class="stack" style="gap:14px" autocomplete="off">
        <div class="field"><label class="lbl" for="alias">Nama masuk</label><input class="in" id="alias" name="alias" required autocapitalize="none" autocomplete="username"></div>
        <div class="field"><label class="lbl" for="pin">PIN (${APP.pinLength} angka)</label><input class="in" id="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="${APP.pinLength}" required autocomplete="current-password"></div>
        <p class="err" id="err" role="alert"></p>
        <button class="btn big" type="submit">Masuk</button>
      </form>
      <p class="small muted">Lupa PIN? Hubungi pendamping atau admin layanan untuk mengatur ulang akunmu.</p>
      <a class="btn ghost" href="#/daftar">Buat akun baru</a>${langSwitch("mid")}` }),
    mount(r) {
      $("#f", r).onsubmit = async (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        const email = aliasToEmail(f.alias); if (!email) return ($("#err", r).textContent = "Nama minimal 3 huruf/angka.");
        try { const cred = await signInWithEmailAndPassword(auth, email, f.pin); await rememberPin(f.pin); await unlockKeys(cred.user.uid, f.pin).catch((e) => console.warn("keys", e)); }
        catch (err) { $("#err", r).textContent = authErr(err); }
      };
    }
  };
}

export function daftar(ctx) {
  const st = { mode: "samaran", c0: false, c1: false, c2: true };
  const render = () => page({ title: "Kamu ingin dipanggil siapa?", back: "#/sambutan", body: `
    <div class="steps" style="grid-template-columns:repeat(3,1fr)" role="img" aria-label="Langkah 1 dari 3"><span class="on"></span><span></span><span></span></div>
    <p class="small muted">Pilih sendiri. Nama samaran sama amannya dan bisa dipakai untuk semua layanan.</p>
    <div class="grid2">${chips("mode", [["asli", "Nama asli"], ["samaran", "Nama samaran"]], st.mode, { cls: "opt" })}</div>
    <form id="f" class="stack" style="gap:12px" autocomplete="off">
      <div class="field"><label class="lbl" for="dn">${st.mode === "asli" ? "Nama asli" : "Nama samaran"} (yang tampil di aplikasi)</label><input class="in" id="dn" name="displayName" required maxlength="40" value="${esc(st.displayName || "")}"></div>
      <div class="field"><label class="lbl" for="alias">Nama masuk (huruf/angka, tanpa spasi)</label><input class="in" id="alias" name="alias" required autocapitalize="none" maxlength="24" value="${esc(st.alias || "")}"><span class="tiny muted">Dipakai untuk masuk. Jangan memakai nomor HP atau nama lengkap.</span></div>
      <div class="grid2">
        <div class="field"><label class="lbl" for="pin">PIN ${APP.pinLength} angka</label><input class="in" id="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{${APP.pinLength}}" maxlength="${APP.pinLength}" required autocomplete="new-password"></div>
        <div class="field"><label class="lbl" for="pin2">Ulangi PIN</label><input class="in" id="pin2" name="pin2" type="password" inputmode="numeric" maxlength="${APP.pinLength}" required autocomplete="new-password"></div>
      </div>
      <div class="card"><b>Kerahasiaan dan persetujuan</b>
        ${checkbox("c0", "Data saya disimpan terlindungi dan tidak dibagikan ke siapa pun, termasuk keluarga atau tempat kerja, tanpa izin saya.", st.c0)}
        ${checkbox("c1", "Saya setuju Temanii mengolah data kesehatan saya untuk layanan ini, sesuai UU Pelindungan Data Pribadi.", st.c1)}
        ${checkbox("c2", "Boleh dihubungi pendamping lewat chat Temanii (opsional).", st.c2)}
      </div>
      <p class="err" id="err" role="alert"></p>
      <button class="btn big" type="submit">Setuju dan lanjut</button>
    </form>` });
  return {
    html: render(),
    mount(r) {
      const keep = () => { const f = $("#f", r); if (f) { st.displayName = f.displayName.value; st.alias = f.alias.value; st.pin = f.pin.value; st.pin2 = f.pin2.value; } };
      const redraw = () => { keep(); r.innerHTML = render(); const f = $("#f", r); f.pin.value = st.pin || ""; f.pin2.value = st.pin2 || ""; bind(); };
      const bind = () => {
        r.querySelectorAll('[data-pick="mode"]').forEach((b) => b.onclick = () => { st.mode = b.dataset.val; redraw(); });
        r.querySelectorAll("[data-check]").forEach((b) => b.onclick = () => { st[b.dataset.check] = !st[b.dataset.check]; redraw(); });
        $("#f", r).onsubmit = async (e) => {
          e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const err = $("#err", r);
          const email = aliasToEmail(f.alias);
          if (!email) return (err.textContent = "Nama masuk minimal 3 huruf/angka.");
          if (!new RegExp(`^\\d{${APP.pinLength}}$`).test(f.pin)) return (err.textContent = `PIN harus ${APP.pinLength} angka.`);
          if (f.pin !== f.pin2) return (err.textContent = "PIN tidak sama.");
          if (/^(\d)\1+$/.test(f.pin) || "0123456789".includes(f.pin)) return (err.textContent = "PIN terlalu mudah ditebak. Pilih PIN lain.");
          if (!st.c0 || !st.c1) return (err.textContent = "Dua persetujuan pertama wajib dicentang untuk melanjutkan.");
          err.textContent = "Membuat akun…";
          try {
            const cred = await createUserWithEmailAndPassword(auth, email, f.pin);
            await rememberPin(f.pin);
            unlockKeys(cred.user.uid, f.pin).catch((e) => console.warn("keys", e));
            await saveProfile({
              role: "user", alias: f.alias.toLowerCase(), displayName: f.displayName.trim(), nameMode: st.mode,
              consent: { privacy: true, data: true, contact: st.c2, at: Date.now() },
              share: { adherence: st.c2, stock: st.c2, lab: false, symptoms: st.c2, screenings: false },
              communityName: randomCommunityName(), createdAt: Date.now(), lastSeen: Date.now()
            }, cred.user.uid);
            await ctx.refresh(); ctx.go({ mitra: "#/mitra-daftar", layanan: "#/fasyankes-daftar", pendamping: "#/pendamping-daftar", gabung: "#/gabung-layanan" }[localStorage.getItem("t_intent")] || "#/profil");
          } catch (e2) { err.textContent = authErr(e2); }
        };
      };
      bind();
    }
  };
}

export function profil(ctx) {
  const p = ctx.profile || {};
  const st = { sex: p.sex || "", gender: p.gender || "" };
  const render = () => page({ title: `Sedikit tentang kamu${p.displayName ? ", " + esc(p.displayName) : ""}`, body: `
    <div class="steps" style="grid-template-columns:repeat(3,1fr)"><span class="on"></span><span class="on"></span><span></span></div>
    <p class="small muted">Dipakai agar skrining dan saran ${APP.name} pas untukmu.</p>
    <form id="f" class="stack" style="gap:14px">
      <div class="field"><label class="lbl" for="bd">Tanggal lahir</label><input class="in" id="bd" name="birthDate" type="date" required max="${ymd()}" value="${esc(st.birthDate || p.birthDate || "")}"><span class="tiny muted">${APP.name} untuk usia ${APP.minAge} tahun ke atas.</span></div>
      <div class="field"><span class="lbl">Jenis kelamin saat lahir</span><div class="grid2">${chips("sex", [["L", "Laki-laki"], ["P", "Perempuan"]], st.sex, { cls: "opt" })}</div></div>
      <div class="field"><span class="lbl">Identitas gender <span class="muted">(opsional)</span></span><div class="chips">${chips("gender", [["laki", "Laki-laki"], ["perempuan", "Perempuan"], ["transpuan", "Transpuan/waria"], ["transpria", "Transpria"], ["lainnya", "Lainnya"], ["tidak", "Tidak ingin menjawab"]], st.gender)}</div></div>
      <div class="field"><label class="lbl" for="city">Kabupaten/kota <span class="muted">(untuk mencari layanan terdekat)</span></label><input class="in" id="city" name="city" placeholder="Contoh: Kota Makassar" value="${esc(st.city || p.city || "")}"></div>
      <div class="field"><label class="lbl" for="cc">Kode pendamping <span class="muted">(opsional, dari pendamping)</span></label><input class="in" id="cc" name="companionCode" inputmode="numeric" maxlength="8" value="${esc(st.companionCode || "")}"></div>
      <p class="err" id="err" role="alert"></p>
      <button class="btn big" type="submit">Lanjut</button>
    </form>` });
  return {
    html: render(),
    mount(r) {
      const keep = () => { const f = $("#f", r); if (f) Object.assign(st, Object.fromEntries(new FormData(f))); };
      const bind = () => {
        r.querySelectorAll("[data-pick]").forEach((b) => b.onclick = () => { keep(); st[b.dataset.pick] = b.dataset.val; r.innerHTML = render(); bind(); });
        $("#f", r).onsubmit = async (e) => {
          e.preventDefault(); keep(); const err = $("#err", r);
          if (!st.sex) return (err.textContent = "Pilih jenis kelamin saat lahir.");
          const a = age(st.birthDate);
          if (a == null || a < APP.minAge) {
            err.innerHTML = `Maaf, ${APP.name} saat ini hanya untuk usia ${APP.minAge} tahun ke atas. Kamu tetap bisa mendapat layanan di puskesmas atau layanan ramah remaja terdekat.`;
            return;
          }
          const data = { birthDate: st.birthDate, sex: st.sex, gender: st.gender || "", city: (st.city || "").trim() };
          if (st.companionCode) {
            const c = await companionByCode(st.companionCode).catch(() => null);
            if (!c) return (err.textContent = "Kode pendamping tidak ditemukan.");
            Object.assign(data, { companionId: c.uid, companionName: c.name || "Pendamping", companionOrg: c.org || "", companionHours: c.hours || "", companionSince: Date.now() });
          }
          try { await saveProfile(data); const inv = localStorage.getItem("t_invite"); if (inv) { const { useInvite } = await import("../store.js"); await useInvite(inv).catch(() => {}); localStorage.removeItem("t_invite"); } await ctx.refresh(); ctx.go("#/topik"); } catch (e2) { err.textContent = "Gagal menyimpan. Periksa koneksi."; console.error(e2); }
        };
      };
      bind();
    }
  };
}

export function status(ctx) {
  let pick = ctx.profile?.hivStatus === "positif" ? 0 : 2;
  const data = [
    { t: "Ya, saya positif HIV", s: "Sudah atau akan menjalani pengobatan ARV", n: "menu pengobatan, pengingat minum obat, dan pemantauan viral load.", v: "positif", go: "#/obat" },
    { t: "Ya, hasil tes terakhir negatif", s: "Kami tanyakan kapan terakhir tes di langkah berikut", n: "skrining risiko singkat (sekitar 3 menit) untuk menentukan saran tes dan pencegahan.", v: "negatif", go: "#/skrining" },
    { t: "Belum pernah tes atau tidak yakin", s: "Tidak apa-apa, banyak yang juga begitu", n: "skrining risiko singkat (sekitar 3 menit) untuk menentukan saran tes dan pencegahan.", v: "tidak_tahu", go: "#/skrining" }
  ];
  const render = () => page({ title: "Apakah kamu sudah tahu status HIV-mu saat ini?", body: `
    <div class="steps" style="grid-template-columns:repeat(3,1fr)"><span class="on"></span><span class="on"></span><span class="on"></span></div>
    <p class="small muted">Apa pun jawabannya, ${APP.name} ada untukmu. Jawaban ini rahasia.</p>
    ${data.map((d, i) => `<button class="opt" data-act="pick" data-i="${i}" aria-pressed="${pick === i}" style="align-items:flex-start"><span class="stack" style="gap:3px"><b>${d.t}</b><span class="small muted" style="font-weight:400">${d.s}</span></span></button>`).join("")}
    <div class="card soft"><p class="small" style="color:var(--p-ink)"><b>Berikutnya:</b> ${data[pick].n}</p></div>
    <button class="btn big mt-auto" data-act="next">Lanjut</button>
    <button class="btn gray" data-act="skip">Lewati dulu, lihat-lihat</button>` });
  return {
    html: render(),
    mount(r) {
      onAct(r, {
        pick: (el) => { pick = Number(el.dataset.i); r.innerHTML = render(); },
        next: async () => { const d = data[pick]; await saveProfile({ hivStatus: d.v, statusAt: Date.now() }); await ctx.refresh(); ctx.go(d.go); },
        skip: async () => { await saveProfile({ hivStatus: "tidak_tahu", statusAt: Date.now() }); await ctx.refresh(); ctx.go("#/edukasi"); }
      });
    }
  };
}

export async function logout(ctx) { await endSession(); toast("Kamu sudah keluar."); }
