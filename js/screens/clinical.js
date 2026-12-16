// Layanan klinis tambahan: keluhan & efek samping, kehamilan (PPIA), napza lebih aman.
import { APP } from "../config.js";
import { addItem, listItems, raiseFlag, saveProfile } from "../store.js";
import { page, esc, onAct, chips, toast, icon } from "../ui.js";
import { ymd, fmtShort, daysBetween, parseYmd } from "../util.js";

const SYM = [["mual", "Mual"], ["pusing", "Pusing"], ["tidur", "Sulit tidur"], ["diare", "Diare"], ["lemas", "Lemas"], ["ruam", "Ruam kulit"], ["kuning", "Mata atau kulit kuning"], ["sesak", "Sesak napas"]];
const DANGER = ["kuning", "sesak"];

export async function efek(ctx) {
  const hist = (await listItems("symptoms")).filter((s) => daysBetween(new Date(s.at), new Date()) <= 7);
  const sel = new Set(); let level = "ringan";
  const urgent = () => [...sel].some((x) => DANGER.includes(x)) || level === "berat";
  const render = () => page({ title: "Keluhan dan efek samping", back: "#/kesehatanku", body: `
    <section class="card"><b>Apa yang kamu rasakan hari ini?</b><div class="chips">${chips("s", SYM, [...sel], { multi: true, danger: DANGER })}</div>
      <span class="lbl">Seberapa berat?</span><div class="grid3">${chips("l", [["ringan", "Ringan"], ["sedang", "Sedang"], ["berat", "Berat"]], level, { cls: "opt" })}</div></section>
    ${sel.size ? `<section class="card ${urgent() ? "danger" : "soft"}"><b>${urgent() ? "Segera periksa ke layanan atau IGD" : "Pendamping akan menanyakan kabarmu"}</b>
      <p class="small">${urgent() ? "Keluhan ini perlu dinilai petugas hari ini. Setelah disimpan, pendampingmu mendapat tanda prioritas." : "Banyak keluhan membaik dalam beberapa minggu. Jika tidak membaik atau makin berat, petugas bisa menyesuaikan obat."}</p></section>` : ""}
    <section class="card"><b>Catatan 7 hari terakhir</b>${hist.length ? hist.map((h) => `<div class="between small"><span>${(h.items || []).map((k) => SYM.find((s) => s[0] === k)?.[1] || k).join(", ")} · ${esc(h.level)}</span><span class="muted">${fmtShort(ymd(new Date(h.at)))}</span></div>`).join("") : `<span class="small muted">Belum ada catatan.</span>`}
      <span class="tiny muted">Ringkasan ini dilihat pendampingmu sesuai izin di menu Privasi.</span></section>
    <button class="btn big" data-act="save" ${sel.size ? "" : "disabled"}>Simpan catatan</button>
    ${urgent() ? `<a class="btn danger" href="#/layanan/igd">Cari layanan terdekat</a>` : ""}
    <p class="tiny muted" style="text-align:center">Jangan berhenti minum obat sendiri. Bicarakan dulu dengan petugas.</p>` });
  return { html: render(), mount(r) {
    r.addEventListener("click", (e) => { const b = e.target.closest("[data-pick]"); if (!b) return; if (b.dataset.pick === "s") { const k = b.dataset.val; sel.has(k) ? sel.delete(k) : sel.add(k); } else level = b.dataset.val; r.innerHTML = render(); });
    onAct(r, { save: async () => { const u = urgent(); await addItem("symptoms", { items: [...sel], level, urgent: u }); if (u) await raiseFlag("keluhan_berat", "merah", [...sel].join(", ")); toast(u ? "Tersimpan. Pendamping diberi tanda prioritas." : "Tersimpan."); ctx.go("#/efek"); } });
  } };
}

export async function hamil(ctx) {
  const pg = ctx.profile.pregnancy || {};
  const weeks = pg.lmp ? Math.max(0, Math.floor(daysBetween(parseYmd(pg.lmp), new Date()) / 7)) : pg.weeks;
  const list = [["Selama hamil", [["tes", "Tes HIV, sifilis, dan hepatitis B"], ["arv", "ARV setiap hari"], ["anc", "Periksa kehamilan rutin"], ["vl", "Cek viral load sesuai jadwal petugas"]]],
    ["Persalinan", [["tempat", "Pilih tempat bersalin yang siap melayani"], ["bawa", "Bawa obat dan ringkasan riwayat"]]],
    ["Setelah bayi lahir", [["obatbayi", "Bayi mendapat obat pencegahan"], ["eid", "Tes HIV dini untuk bayi sesuai jadwal"]]]];
  const chk = pg.checks || {};
  const render = () => page({ title: "Kehamilan sehat", back: "#/kesehatanku", body: pg.active ? `
    <section class="card hero"><span class="label">MINGGU KE-${weeks ?? "?"} DARI 40</span><div class="bar"><i style="width:${Math.min(100, ((weeks || 0) / 40) * 100)}%"></i></div>
      <p>${ctx.profile.hivStatus === "positif" ? "Dengan ARV rutin dan viral load tidak terdeteksi, risiko bayi tertular sangat kecil." : "Tes HIV, sifilis, dan hepatitis B saat hamil melindungi kamu dan bayimu."}</p></section>
    <section class="card" style="gap:6px">${list.map(([t, items]) => `<b style="padding-top:6px">${t}</b>${items.map(([k, l]) => `<button class="check" role="checkbox" data-act="c" data-k="${k}" aria-checked="${!!chk[k]}"><span class="box">${chk[k] ? "✓" : ""}</span><span style="font-size:13.5px">${l}</span></button>`).join("")}`).join("")}</section>
    <div class="grid2"><a class="card link" href="#/ajak-tes" style="padding:12px;gap:2px"><b>Pasangan sudah tes?</b><span class="tiny muted">Ajak tes dengan aman</span></a><a class="card link" href="#/chat" style="padding:12px;gap:2px"><b>Tanya soal menyusui</b><span class="tiny muted">Bicarakan dengan petugas</span></a></div>
    <a class="btn ghost" href="#/layanan/kia">Cari layanan kehamilan</a>
    <button class="btn gray" data-act="end">Kehamilan selesai / tidak hamil</button>` : `
    <section class="card"><b>Sedang hamil?</b><p class="small muted">Temanii akan menyesuaikan beranda dengan daftar pemeriksaan kehamilan.</p>
      <div class="field"><label class="lbl" for="lmp">Hari pertama haid terakhir (jika tahu)</label><input class="in" id="lmp" type="date" max="${ymd()}"></div>
      <div class="field"><label class="lbl" for="wk">Atau usia kehamilan (minggu)</label><input class="in" id="wk" type="number" min="1" max="42"></div>
      <button class="btn" data-act="start">Aktifkan pendampingan kehamilan</button></section>` });
  return { html: render(), mount(r) { onAct(r, {
    c: async (el) => { chk[el.dataset.k] = !chk[el.dataset.k]; await saveProfile({ pregnancy: { ...pg, checks: chk } }); r.innerHTML = render(); },
    start: async () => { const lmp = r.querySelector("#lmp").value, wk = Number(r.querySelector("#wk").value) || null; if (!lmp && !wk) return toast("Isi salah satu.");
      await saveProfile({ pregnancy: { active: true, lmp: lmp || "", weeks: wk, checks: {}, at: Date.now() } }); await ctx.refresh(); ctx.go("#/hamil"); },
    end: async () => { await saveProfile({ pregnancy: { active: false, endedAt: Date.now() } }); await ctx.refresh(); ctx.go("#/beranda"); }
  }); } };
}

export function napza(ctx) {
  return { html: page({ title: "Napza lebih aman", back: "#/kesehatanku", body: `
    <p class="small muted">Tanpa menghakimi. Di sini kamu menemukan layanan dan cara mengurangi risiko, apa pun pilihanmu saat ini.</p>
    <a class="card link" href="#/layanan/lass" style="flex-direction:row;align-items:center"><span class="flex1"><b>Alat suntik steril (LASS)</b><br><span class="small muted">Titik layanan terdekat dan jam buka</span></span>${icon.next}</a>
    <a class="card link" href="#/layanan/ptrm" style="flex-direction:row;align-items:center"><span class="flex1"><b>Terapi rumatan metadon (PTRM)</b><br><span class="small muted">Apa itu, siapa yang bisa, dan di mana</span></span>${icon.next}</a>
    <section class="card"><b>Pakai napza saat seks? Lebih aman dengan:</b>
      <span class="small">• Jangan sendirian; beri tahu satu teman tepercaya</span><span class="small">• Hindari mencampur beberapa zat atau dengan alkohol</span>
      <span class="small">• Tetap pakai kondom dan pelicin, dan minum PrEP</span><span class="small">• Minum air dan beri jeda istirahat</span></section>
    <section class="card danger"><b>Tanda bahaya overdosis</b><p class="small">Tidak sadar, napas sangat lambat, atau bibir membiru: telepon ${APP.emergencyNumber}, baringkan miring, dan jangan tinggalkan dia sendirian.</p><a class="btn danger sm" href="tel:${APP.emergencyNumber}">Telepon ${APP.emergencyNumber}</a></section>
    <a class="btn ghost" href="#/chat">Bicara dengan konselor adiksi</a>` }) };
}
