// "Nilai Temanii": rating bintang, saran & masukan (tampil di aplikasi), dan kuesioner penilaian untuk studi.
import { toTop } from "../viewport.js";
import { db, doc, collection, query, where, limit, getDoc, setDoc, updateDoc, list, uid, getSetting } from "../store.js";
import { increment } from "../firebase.js";
import { page, esc, nl2br, icon, ico, toast, onAct, confirmBox, $ } from "../ui.js";
import { ago, maskPersonal } from "../util.js";
import { formView, cleanAnswers } from "../form.js";
import { EVAL, evalScores } from "../evalspec.js";
import { submitOwned, myOwned, withdraw, researchId, demo, dayStamp } from "../study.js";

const KIND = { saran: ["Saran", "tips"], masalah: ["Masalah", "alert"], pujian: ["Pujian", "heart"] };
const WORD = ["", "Sangat kurang", "Kurang", "Cukup", "Bagus", "Sangat bagus"];
const starsRow = (n, act = "star") => `<div class="stars-in big" role="radiogroup" aria-label="Rating aplikasi">${[1, 2, 3, 4, 5].map((i) => `<button type="button" role="radio" aria-checked="${n === i}" aria-label="${i} bintang, ${WORD[i]}" class="${n >= i ? "on" : ""}" data-act="${act}" data-n="${i}">${n >= i ? icon.starFull : icon.star}</button>`).join("")}</div>`;
const getRating = async () => { const s = await getDoc(doc(db, "appRatings", uid())); return s.exists() ? s.data() : null; };
export async function saveRating(n, old) { await setDoc(doc(db, "appRatings", uid()), { stars: n, at: Date.now(), first: old?.first || old?.at || Date.now() }); try { localStorage.setItem("t_rated", String(Date.now())); } catch {} }
const TABS = [["", "Rating"], ["saran", "Saran"], ["kuesioner", "Penilaian"]];
const tabs = (cur) => `<nav class="seg s3" aria-label="Nilai Temanii">${TABS.map(([k, l]) => `<a href="#/nilai${k ? "/" + k : ""}" aria-selected="${k === cur}" ${k === cur ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>`;

export async function nilai(ctx, [tab = ""]) {
  if (tab === "saran") return saran(ctx); if (tab === "kuesioner") return kuesioner(ctx);
  const [r, avg] = await Promise.all([getRating().catch(() => null), getSetting("appstats")]); let cur = r, n = r?.stars || 0;
  const body = () => `${tabs("")}<section class="card" style="align-items:center;text-align:center;gap:12px;padding:22px 16px"><b style="font-size:18px">${cur ? "Rating darimu" : "Seberapa suka kamu dengan Temanii?"}</b>${starsRow(n)}<span class="small muted" aria-live="polite" style="min-height:18px">${n ? WORD[n] : "Ketuk bintang untuk memberi nilai"}</span>
      ${n && n !== cur?.stars ? `<button class="btn" data-act="send">${cur ? "Perbarui rating" : "Kirim rating"}</button>` : ""}${cur && n === cur.stars ? `<span class="small">Terima kasih. Kamu bisa mengubahnya kapan saja.</span>` : ""}</section>
    ${avg.show && avg.n >= 5 ? `<section class="card" style="flex-direction:row;align-items:center;gap:14px"><b style="font-size:30px">${Number(avg.avg).toFixed(1).replace(".", ",")}</b><span class="flex1"><span class="stars-ro">${[1, 2, 3, 4, 5].map((i) => `<span class="${avg.avg >= i - .25 ? "on" : ""}">${icon.starFull}</span>`).join("")}</span><br><span class="small muted">Rata-rata dari ${avg.n} pengguna</span></span></section>` : ""}
    <a class="card link" href="#/nilai/saran" style="flex-direction:row;align-items:center"><span class="fi-s">${ico("tips", 22)}</span><span class="flex1"><b>Tulis saran atau masukan</b><br><span class="small muted">Boleh anonim, tampil untuk pengguna lain</span></span>${icon.next}</a>
    <a class="card link" href="#/nilai/kuesioner" style="flex-direction:row;align-items:center"><span class="fi-s">${ico("doc", 22)}</span><span class="flex1"><b>Beri penilaian lengkap</b><br><span class="small muted">Kuesioner 5–7 menit untuk studi pengembangan aplikasi</span></span>${icon.next}</a>`;
  return { html: page({ title: "Nilai Temanii", back: "#/menu", body: `<div id="nb" class="stack" style="gap:12px">${body()}</div>` }), mount(root) { const re = () => { $("#nb", root).innerHTML = body(); };
    onAct(root, { star: (el) => { n = Number(el.dataset.n); re(); $(`[data-n="${n}"]`, root)?.focus({ preventScroll: true }); }, send: async () => { try { await saveRating(n, cur); cur = { ...(cur || {}), stars: n }; re(); toast(n <= 3 ? "Terima kasih. Ceritakan apa yang perlu diperbaiki lewat Saran, ya." : "Terima kasih atas ratingnya."); } catch { toast("Rating belum tersimpan. Periksa koneksi."); } } }); } };
}

// ---------- saran & masukan ----------
async function saran(ctx) {
  const [items, mine] = await Promise.all([list(query(collection(db, "feedback"), where("hidden", "==", false), limit(60))), myOwned("feedback").catch(() => [])]);
  const my = new Map(mine.map((o) => [o.id, o])), name = ctx.profile.displayName || ""; let kind = "saran", anon = true, filter = "", text = ""; const flagged = new Set(JSON.parse(localStorage.getItem("t_fb_flag") || "[]"));
  const feed = () => items.filter((x) => !filter || x.kind === filter).sort((a, b) => b.at - a.at).map((x) => `<article class="card fb" style="gap:8px"><div class="between"><span class="row" style="gap:8px;min-width:0"><span class="av-s">${x.anon ? ico("people", 18) : esc((x.name || "?").slice(0, 1).toUpperCase())}</span><span style="min-width:0"><b class="small">${x.anon ? "Anonim" : esc(x.name)}</b>${my.has(x.id) ? ` <span class="badge gray">masukanmu</span>` : ""}<br><span class="tiny muted">${ago(x.at)}</span></span></span><span class="badge ${x.kind === "masalah" ? "warn" : x.kind === "pujian" ? "good" : ""}" style="flex:none">${ico(KIND[x.kind]?.[1] || "tips", 14)}&nbsp;${KIND[x.kind]?.[0] || ""}</span></div>
      <p style="font-size:14px;overflow-wrap:anywhere">${nl2br(x.text)}</p>${x.reply ? `<div class="fb-r"><b class="tiny">Tanggapan tim Temanii</b><br>${nl2br(x.reply)}</div>` : ""}
      <div class="row" style="justify-content:flex-end">${my.has(x.id) ? `<button class="lnk" data-act="del" data-id="${esc(x.id)}">Hapus</button>` : flagged.has(x.id) ? `<span class="tiny muted">Sudah dilaporkan</span>` : `<button class="lnk" data-act="flag" data-id="${esc(x.id)}">Laporkan</button>`}</div></article>`).join("") || `<p class="small muted" style="text-align:center">Belum ada masukan${filter ? " jenis ini" : ""}. Jadilah yang pertama.</p>`;
  const form = () => `<section class="card"><b>Tulis masukanmu</b><div class="chips" role="radiogroup" aria-label="Jenis masukan">${Object.entries(KIND).map(([k, [l, i]]) => `<button type="button" class="chip" role="radio" aria-checked="${kind === k}" aria-pressed="${kind === k}" data-act="kind" data-k="${k}">${ico(i, 16)} ${l}</button>`).join("")}</div>
      <label class="sr" for="fbt">Isi masukan</label><textarea class="in" id="fbt" rows="4" maxlength="1000" placeholder="Apa yang bisa kami perbaiki atau tambahkan?">${esc(text)}</textarea>
      <div class="stack" role="radiogroup" aria-label="Tampilkan sebagai" style="gap:6px"><span class="lbl small" style="font-weight:600">Tampilkan sebagai</span><div class="grid2">${[[true, "Anonim"], [false, name || "Nama samaran"]].map(([v, l]) => `<button type="button" class="opt" role="radio" aria-checked="${anon === v}" data-act="anon" data-v="${v ? 1 : 0}" ${!v && !name ? "disabled" : ""}><span class="mk">${anon === v ? "<i></i>" : ""}</span><span style="overflow-wrap:anywhere">${esc(l)}</span></button>`).join("")}</div></div>
      <div class="card warn" style="padding:10px 12px"><span class="small">Masukan <b>langsung tampil</b> untuk semua pengguna Temanii. Jangan menulis nama asli, nomor HP, status HIV, atau identitas orang lain.</span></div><button class="btn" data-act="post">Kirim</button>${anon ? `<span class="tiny muted" style="text-align:center">Tim Temanii juga tidak melihat siapa pengirimnya di panel admin.</span>` : ""}</section>`;
  return { html: page({ title: "Saran & masukan", back: "#/nilai", body: `${tabs("saran")}<div id="ff">${form()}</div><div class="between"><h2 style="margin:0">Dari pengguna</h2><select class="in" id="fl" style="width:auto;min-height:40px" aria-label="Saring masukan"><option value="">Semua</option>${Object.entries(KIND).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join("")}</select></div><div id="fd" class="stack" style="gap:10px">${feed()}</div>` }),
    mount(root) { const rf = () => { $("#ff", root).innerHTML = form(); }, rd = () => { $("#fd", root).innerHTML = feed(); }; let busy = false;
      root.addEventListener("input", (e) => { if (e.target.id === "fbt") text = e.target.value; }); $("#fl", root).onchange = (e) => { filter = e.target.value; rd(); };
      onAct(root, { kind: (el) => { kind = el.dataset.k; rf(); }, anon: (el) => { anon = el.dataset.v === "1"; rf(); },
        post: async (el) => { const t = maskPersonal(text.trim()); if (t.length < 3) return toast("Tulis masukanmu dulu."); if (busy) return; busy = true; el.disabled = true;
          const d = { kind, text: t, name: anon ? "" : name, anon, at: Date.now(), hidden: false, flags: 0 };
          try { const id = await submitOwned("feedback", d); items.push({ id, ...d }); my.set(id, { id, col: "feedback" }); text = ""; rf(); rd(); toast("Terima kasih. Masukanmu sudah tampil."); } catch (e) { console.warn(e); toast("Belum terkirim. Periksa koneksi, lalu coba lagi."); el.disabled = false; } busy = false; },
        del: async (el) => { if (!(await confirmBox("Hapus masukan ini?", "Masukan akan dihapus permanen.", "Hapus"))) return; await withdraw([{ id: el.dataset.id, col: "feedback" }]); items.splice(items.findIndex((x) => x.id === el.dataset.id), 1); rd(); },
        flag: async (el) => { if (!(await confirmBox("Laporkan masukan ini?", "Admin akan meninjau masukan yang kasar, membuka identitas, atau menyesatkan.", "Laporkan"))) return; await updateDoc(doc(db, "feedback", el.dataset.id), { flags: increment(1) }).catch(() => {}); flagged.add(el.dataset.id); localStorage.setItem("t_fb_flag", JSON.stringify([...flagged].slice(-200))); rd(); toast("Dilaporkan ke admin."); } }); } };
}

// ---------- kuesioner ----------
async function kuesioner(ctx) {
  const mine = (await myOwned("evaluations").catch(() => [])).sort((a, b) => b.at - a.at), last = mine[0], recent = last && Date.now() - last.at < 30 * 864e5;
  const intro = `${tabs("kuesioner")}<section class="card"><b style="font-size:17px">Bantu kami memahami pengalamanmu</b><p class="small">Kuesioner ini menilai kemudahan, manfaat, dan penerimaan Temanii. Ada 28 pertanyaan singkat dan 2 pertanyaan terbuka, sekitar 5–7 menit.</p>
      <ul class="small" style="margin:0;padding-left:18px;line-height:1.6"><li>Sukarela. Boleh berhenti kapan saja tanpa memengaruhi layananmu.</li><li>Tanpa nama dan akun. Yang ikut tersimpan hanya kelompok umur, gender, lama memakai aplikasi, dan kode acak.</li><li>Dipakai untuk evaluasi, pengembangan, laporan ke mitra atau donor, dan studi penggunaan aplikasi.</li><li>Kamu bisa menarik jawabanmu di halaman ini.</li></ul>
      ${recent ? `<div class="card good" style="padding:12px"><span class="small">Terima kasih, kamu sudah mengisi ${ago(last.at)}. Kuesioner bisa diisi lagi setelah 30 hari.</span></div>` : `<button type="button" class="check" role="checkbox" aria-checked="false" data-act="ok"><span class="box"></span><span style="font-size:14px;font-weight:600">Saya berusia 18 tahun ke atas, sudah membaca penjelasan ini, dan bersedia ikut.</span></button><button class="btn" data-act="go" disabled>Mulai</button>`}
      ${mine.length ? `<button class="btn ghost sm" data-act="wd">Tarik jawabanku (${mine.length})</button>` : ""}</section>
    <p class="tiny muted">Instrumen: mHealth App Usability Questionnaire (MAUQ), Zhou dkk. 2019, CC BY 4.0, terjemahan Temanii; ditambah butir penerimaan dan pertanyaan rekomendasi.</p>`;
  return { html: page({ title: "Beri penilaian", back: "#/nilai", body: `<div id="kz" class="stack" style="gap:12px">${intro}</div>` }), mount(root) { const z = $("#kz", root);
    onAct(root, { ok: (el) => { const on = el.getAttribute("aria-checked") !== "true"; el.setAttribute("aria-checked", on); el.querySelector(".box").innerHTML = on ? ico("check", 16) : ""; $("[data-act=go]", root).disabled = !on; },
      wd: async () => { if (!(await confirmBox("Tarik jawabanmu?", "Semua penilaian yang pernah kamu kirim akan dihapus dari data studi.", "Tarik"))) return; await withdraw(mine); toast("Jawabanmu sudah dihapus."); ctx.go("#/nilai/kuesioner"); },
      go: () => { const f = formView(EVAL, { done: "Kirim penilaian", onDone: async (s) => { const ans = cleanAnswers(s.vals); for (const k of ["suka", "ubah"]) if (ans[k]) ans[k] = maskPersonal(ans[k]);
        const { nps, mauq, ...subs } = evalScores(ans); void nps; await submitOwned("evaluations", { iid: EVAL.id, iver: EVAL.version, answers: ans, score: mauq, subs, rid: await researchId(), demo: demo(), at: dayStamp(), consent: true }); try { localStorage.setItem("t_eval", String(Date.now())); } catch {}
        z.innerHTML = `<section class="card good" style="align-items:center;text-align:center;padding:26px 18px">${ico("check", 40)}<b style="font-size:18px">Penilaianmu terkirim</b><span class="small">Terima kasih. Jawabanmu membantu Temanii jadi lebih baik untuk semua.</span><a class="btn" href="#/beranda">Ke beranda</a></section>`; toTop(); } }); z.innerHTML = f.html; f.mount(z); toTop(); } }); } };
}

/** Ajakan menilai di Beranda: muncul setelah 14 hari memakai aplikasi, paling sering tiap 90 hari. */
export function rateInvite(profile) {
  const g = (k) => Number(localStorage.getItem(k) || 0), now = Date.now(), D = 864e5; if (!profile?.createdAt || now - profile.createdAt < 14 * D || now - g("t_rate_later") < 30 * D || now - g("t_rated") < 90 * D) return "";
  return `<section class="card" id="rinv" style="gap:8px"><div class="between"><b>Bagaimana pengalamanmu dengan Temanii?</b><button type="button" class="icon-btn plain" data-act="rate-later" aria-label="Nanti saja">${icon.x}</button></div>${starsRow(0, "rate-now")}</section>`;
}
export const rateHandlers = (ctx) => ({ "rate-later": (el) => { localStorage.setItem("t_rate_later", String(Date.now())); el.closest("#rinv").remove(); }, "rate-now": async (el) => { const n = Number(el.dataset.n); try { await saveRating(n, await getRating()); ctx.go("#/nilai"); toast("Terima kasih atas ratingnya."); } catch { toast("Belum tersimpan. Periksa koneksi."); } } });
