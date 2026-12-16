// Pengisian instrumen skrining buatan admin: daftar, persetujuan, formulir, dan hasil.
import { toTop } from "../viewport.js";
import { localize } from "../lang.js";
import { db, doc, getDoc, listInstruments, forAudience, addItem, listItems, raiseFlag, CTX } from "../store.js";
import { page, esc, nl2br, icon, ico, onAct, toast, $ } from "../ui.js";
import { formView, cleanAnswers, answerText, isAnswer, compute } from "../form.js";
import { submitOwned, researchId, demo, dayStamp, bump } from "../study.js";
import { fmtDate, ymd, addDays, maskPersonal } from "../util.js";
import { APP } from "../config.js";

const BAND = { good: "good", warning: "warn", serious: "danger", critical: "danger", info: "soft" };
const crisis = () => `<section class="card danger" role="alert"><b>Terima kasih sudah jujur. Kamu tidak sendiri.</b><p class="small">Jika kamu merasa tidak aman atau butuh bantuan segera, hubungi ${esc(APP.crisisNumber)} atau ${APP.emergencyNumber}.</p><a class="btn danger sm" href="#/chat">Bicara dengan pendamping</a><a class="btn ghost sm" href="tel:${APP.emergencyNumber}">Telepon ${APP.emergencyNumber}</a></section>`;
export const countQ = (x) => x.items.filter((i) => isAnswer(i.type) && i.type !== "calc").length;
const minutes = (x) => Math.max(1, Math.round((countQ(x) * 12) / 60));
export const dueOf = (x, last) => (x.every && last ? addDays(new Date(last.at), Number(x.every)) : null);

export async function instrumen(ctx, [id, sub]) {
  const preview = ctx.isAdmin && sub === "pratinjau";
  if (!id) {
    const [all, done] = await Promise.all([listInstruments(), listItems("screenings", undefined, 500)]), xs = all.filter((x) => forAudience(x, ctx.profile));
    return { html: page({ title: "Skrining lainnya", sub: "Instrumen tambahan dari tim Temanii", back: "#/kesehatanku", body: xs.map((x) => { const l = done.find((d) => d.iid === x.id), due = dueOf(x, l); return `<a class="card link" href="#/instrumen/${esc(x.id)}" style="flex-direction:row;align-items:center"><span class="fi-s">${ico("doc", 22)}</span><span class="flex1"><b>${esc(x.title)}</b><br><span class="small muted">${countQ(x)} pertanyaan · ±${minutes(x)} menit${l ? ` · terakhir ${fmtDate(ymd(new Date(l.at)))}` : ""}</span>${due && due < new Date() ? `<br><span class="badge warn">Waktunya isi lagi</span>` : ""}</span>${icon.next}</a>`; }).join("") || `<div class="card soft"><p class="small muted">Belum ada skrining tambahan untukmu saat ini.</p></div>` }) };
  }
  const s = await getDoc(doc(db, "instruments", id)).catch(() => null), x = s?.exists() ? localize({ id, ...s.data() }) : null, back = preview ? `#/admin/instrumen/${encodeURIComponent(id)}` : "#/instrumen";
  if (!x || (!x.active && !preview)) return { html: page({ title: "Skrining tidak tersedia", back: "#/instrumen", body: `<div class="card soft"><p>Skrining ini sudah tidak aktif atau telah dihapus.</p></div>` }) };
  const past = preview ? [] : (await listItems("screenings", undefined, 500)).filter((d) => d.iid === id);
  if (sub === "hasil" && past[0]) return { html: page({ title: esc(x.title), sub: "Hasil " + fmtDate(ymd(new Date(past[0].at))), back: "#/instrumen", body: resultHtml(x, past[0]) }) };
  let study = null;
  const intro = () => `${preview ? `<div class="card warn"><span class="small"><b>Pratinjau.</b> Jawaban tidak disimpan.</span></div>` : ""}<section class="card"><b style="font-size:18px">${esc(x.title)}</b>${x.desc ? `<p class="small">${nl2br(x.desc)}</p>` : ""}<span class="small muted">${countQ(x)} pertanyaan · sekitar ${minutes(x)} menit · hasilnya bukan diagnosis</span>${past[0] ? `<a class="small" href="#/instrumen/${esc(id)}/hasil">Lihat hasil terakhir (${fmtDate(ymd(new Date(past[0].at)))})</a>` : ""}</section>
    <section class="card"><b>Bolehkah jawabanmu dipakai untuk laporan dan studi?</b><p class="small muted">${x.consent ? nl2br(x.consent) : "Jawaban dikirim tanpa nama dan akun. Yang ikut hanya kelompok umur, gender, lama memakai aplikasi, dan kode acak. Kamu tetap bisa mengisi bila memilih tidak."}</p><div class="stack" role="radiogroup" aria-label="Izin studi">${[[true, "Ya, boleh tanpa identitas"], [false, "Tidak, simpan untukku saja"]].map(([v, l]) => `<button type="button" class="opt" role="radio" aria-checked="${study === v}" data-act="st" data-v="${v ? 1 : 0}"><span class="mk">${study === v ? "<i></i>" : ""}</span>${l}</button>`).join("")}</div></section>
    <button class="btn big" data-act="go" ${study == null ? "disabled" : ""}>Mulai</button>${x.source ? `<p class="tiny muted" style="text-align:center">Sumber: ${esc(x.source)}</p>` : ""}`;
  return { html: page({ title: "Skrining", back, body: `<div id="iz" class="stack" style="gap:12px">${intro()}</div>` }), mount(root) { const z = $("#iz", root);
    onAct(root, { st: (el) => { study = el.dataset.v === "1"; z.innerHTML = intro(); }, go: () => { const f = formView(x, { done: "Lihat hasil", crisis: crisis(), onDone: async (r) => {
      const answers = cleanAnswers(r.vals), band = r.band ? { label: r.band.label || "", tone: r.band.tone || "info", advice: r.band.advice || "", link: r.band.link || "" } : null, rec = { type: "instrumen", iid: id, title: x.title, iver: x.version || 1, answers, score: r.score, max: r.max, band, subs: r.subs };
      if (preview) { z.innerHTML = resultHtml(x, { ...rec, at: Date.now() }) + `<a class="btn gray" href="${back}">Kembali ke editor</a>`; return toTop(); }
      await addItem("screenings", rec);
      const risky = r.alerts.length > 0, bad = risky || ["serious", "critical"].includes(band?.tone); bump(["instrumentStats", id], ["done", ...(study ? ["shared"] : []), ...(bad ? ["flag"] : [])]);
      if (bad && CTX.companionId && CTX.profile?.share?.screenings) raiseFlag("instrumen", risky || band?.tone === "critical" ? "merah" : "kuning", x.title.slice(0, 120)).catch(() => {});
      if (study) { const a = { ...answers }; for (const it of x.items) if (["text", "long"].includes(it.type) && a[it.name]) a[it.name] = maskPersonal(a[it.name]);
        await submitOwned("responses", { iid: id, iver: x.version || 1, answers: a, score: r.score, max: r.max, band: band?.label || "", subs: r.subs, rid: await researchId(), demo: demo(), at: dayStamp(), consent: true }).catch((e) => { console.warn(e); toast("Hasilmu tersimpan, tetapi salinan untuk studi belum terkirim."); }); }
      ctx.go(`#/instrumen/${encodeURIComponent(id)}/hasil`); } }); z.innerHTML = f.html; f.mount(z); toTop(); } }); } };
}
function resultHtml(x, r) {
  const same = r.iver === (x.version || 1), { vis } = compute(x, r.answers || {}), items = x.items.filter((i) => isAnswer(i.type) && r.answers?.[i.name] != null && (same ? vis.has(i.name) : true) && (i.type !== "calc" || i.show)), b = r.band, link = /^(#\/|https:\/\/)/.test(b?.link || "") ? b.link : "", due = dueOf(x, r);
  const danger = b?.tone === "critical" || x.items.some((i) => (i.options || []).some((o) => o.alert && [].concat(r.answers?.[i.name] ?? []).includes(o.v)));
  return `${danger ? crisis() : ""}<section class="card ${b ? BAND[b.tone] || "soft" : "good"}" style="gap:6px"><span class="small">${esc(x.title)}</span>${b ? `<b style="font-size:20px">${esc(b.label)}</b>` : `<b style="font-size:18px">Jawabanmu tersimpan</b>`}${r.score != null && x.scoring?.show !== false ? `<span class="small">Skor ${esc(String(r.score).replace(".", ","))}${r.max ? ` dari ${esc(r.max)}` : ""}</span>` : ""}${b?.advice ? `<p style="font-size:14px">${nl2br(b.advice)}</p>` : ""}${link ? `<a class="btn sm" href="${esc(link)}" ${link.startsWith("#") ? "" : 'target="_blank" rel="noopener noreferrer"'}>Langkah berikutnya</a>` : ""}</section>
    ${x.thanks ? `<p class="small">${nl2br(x.thanks)}</p>` : ""}<p class="tiny muted">Hasil ini bukan diagnosis. Bicarakan dengan tenaga kesehatan bila ada yang mengkhawatirkan.</p>
    <details class="card"><summary><b>Lihat jawabanku</b></summary><div class="stack" style="padding-top:8px">${items.map((i) => `<div class="small"><span class="muted">${esc(i.label || i.name)}</span><br><b style="overflow-wrap:anywhere">${esc(answerText(i, r.answers[i.name]))}</b></div>`).join("")}</div></details>
    ${due ? `<section class="card soft"><div class="between small"><span>Isi lagi</span><b>${fmtDate(ymd(due))}</b></div></section>` : ""}<div class="grid2"><a class="btn ghost" href="#/riwayat">Riwayat skrining</a><a class="btn" href="#/kesehatanku">Selesai</a></div>`;
}
