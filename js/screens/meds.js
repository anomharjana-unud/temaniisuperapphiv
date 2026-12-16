// Semua obat (ARV, PrEP, dan obat lain): dosis hari ini, stok, jadwal, dan alarm.
import { L } from "../lang.js";
import { COND } from "../care.js";
import { getMed, saveMed, deleteMed, getCondition, addItem } from "../store.js";
import { page, esc, onAct, toast, modal, confirmBox, icon, ico, bar } from "../ui.js";
import { ymd, fmtDate, HARI3, HARI } from "../util.js";
import { APP } from "../config.js";
import { allMeds, medState, doseCard, yesterdayPrompt, doseHandlers, syncReminders, medName } from "./parts.js";
import { row } from "./care.js";

const daysText = (m) => (m.days?.length ? m.days.map((d) => HARI[d]).join(", ") : L("Setiap hari", "Every day"));
const t = (x) => x.replace(":", L(".", ":"));
export async function obatku(ctx, [kind, cond]) {
  if (kind === "baru") return form(ctx, null, cond || ""); if (kind) return detail(ctx, kind, cond);
  const list = await allMeds(), hiv = ["positif", "baru"].includes(ctx.profile.hivStatus);
  return { html: page({ title: L("Obat & stok", "Medicine & stock"), nav: "kesehatanku", body: `
    ${list.map((s) => yesterdayPrompt(s)).join("")}
    ${list.length ? `<h2 style="margin:0">${L("Hari ini", "Today")}</h2>${list.map((s, i) => doseCard(s, { hero: i === 0 && s.slots.some((x) => !x.dose) })).join("")}
    <h2>${L("Semua obatku", "All my medicines")}</h2>${list.map((s) => row(s.kind === "arv" ? "#/obat" : s.kind === "prep" ? "#/prep" : s.kind === "pep" ? "#/pep" : "#/obatku/" + s.kind, esc(s.name), `${(s.med.times || []).map(t).join(", ")} · ${daysText(s.med)}${s.stock != null ? ` · ${L("stok", "stock")} ${s.stock} ${L("hari", "days")}` : ""}`, "obat", s.stock != null && s.stock <= APP.clinical.stockWarnDays ? "warn" : "")).join("")}` : `<section class="card soft"><b>${L("Belum ada obat", "No medicine yet")}</b><p class="small">${L("Tambahkan sesuai label atau resep. Temanii mengingatkan jam minum dan stoknya.", "Add it from the label or prescription. Temanii reminds you of times and stock.")}</p></section>`}
    <a class="btn big" href="#/obatku/baru">${icon.plus} ${L("Tambah obat", "Add medicine")}</a>
    ${hiv && !list.some((s) => s.kind === "arv") ? row("#/obat", L("Atur jadwal ARV", "Set up HIV medicine"), "", "obat") : ""}
    ${row("#/pengingat", L("Bunyi alarm dan getaran", "Alarm sound and vibration"), L("Musik, getar, dan pengingat saat aplikasi tertutup", "Music, vibration, and reminders when the app is closed"), "pengingat")}
    <p class="tiny muted" style="text-align:center">${L("Temanii tidak menentukan dosis. Ikuti label atau resep.", "Temanii does not set doses. Follow the label or prescription.")}</p>` }), mount(r) { onAct(r, doseHandlers(() => ctx.go("#/obatku"))); } };
}
async function detail(ctx, kind, sub) {
  const s = await medState(kind); if (!s.med) { ctx.go("#/obatku"); return null; } if (sub === "ubah") return form(ctx, { id: kind, ...s.med }, s.med.cond || ""); const m = s.med;
  return { html: page({ title: esc(s.name), back: "#/obatku", body: `
    ${doseCard(s)}${yesterdayPrompt(s)}
    ${s.stock != null ? `<section class="card"><div class="between"><div class="stack" style="gap:2px"><span class="small muted">${L("Obat cukup untuk", "Enough for")}</span><b style="font-size:30px">${s.stock} ${L("hari", "days")}</b><span class="small muted">${L("Sisa", "Left")} ${m.stock}</span></div>${s.stock <= APP.clinical.stockWarnDays ? `<span class="badge ${s.stock <= APP.clinical.stockCriticalDays ? "danger" : "warn"}">${L("Segera ambil obat", "Refill soon")}</span>` : ""}</div>${bar(Math.min(100, (s.stock / 30) * 100))}<div class="grid2"><button class="btn sm" data-act="add">${L("Catat ambil obat", "Log a refill")}</button><button class="btn sm gray" data-act="count">${L("Hitung ulang", "Recount")}</button></div></section>` : `<button class="btn ghost" data-act="count">${L("Catat sisa obat", "Log what is left")}</button>`}
    <section class="card"><b>${L("Jadwal", "Schedule")}</b><span class="small">${(m.times || []).map(t).join(", ")} · ${daysText(m)} · ${m.pillsPerDose || 1} ${L("butir/takaran", "pill(s)/dose(s)")}</span>${m.note ? `<span class="small muted">${esc(m.note)}</span>` : ""}<span class="small muted">${L("Mulai", "Started")} ${fmtDate(m.startDate)}${m.endDate ? ` · ${L("selesai", "ends")} ${fmtDate(m.endDate)}` : ""}</span>
      <div class="grid2"><a class="btn sm gray" href="#/obatku/${kind}/ubah">${L("Ubah", "Edit")}</a><a class="btn sm gray" href="#/kepatuhan/${kind}">${L("Lihat kepatuhan", "See adherence")}</a></div></section>
    ${m.cond && COND[m.cond] ? row("#/rawat/" + m.cond, COND[m.cond].name, L("Buka rencana pengobatan", "Open treatment plan"), COND[m.cond].fi) : ""}
    <button class="btn ghost" data-act="stop">${L("Berhenti mengingatkan obat ini", "Stop reminders for this medicine")}</button>` }),
    mount(r) { const ask = (title, v = "") => modal(`<form class="stack"><h2>${title}</h2><input class="in" name="n" type="number" min="0" step="any" value="${v}" required><button class="btn" data-val="__form">${L("Simpan", "Save")}</button></form>`), done = () => { syncReminders(); ctx.go("#/obatku/" + kind); };
      onAct(r, { ...doseHandlers(done), add: async () => { const v = await ask(L("Jumlah yang diterima", "Amount received"), 30); if (!v) return; await saveMed(kind, { stock: (m.stock || 0) + Number(v.n || 0) }); await addItem("visits", { type: "ambil_obat", date: ymd(), pills: Number(v.n), kind }); done(); },
        count: async () => { const v = await ask(L("Sisa sekarang", "Left right now")); if (v) { await saveMed(kind, { stock: Number(v.n) }); done(); } },
        stop: async () => { if (!(await confirmBox(L("Hentikan pengingat?", "Stop reminders?"), L("Jangan berhenti minum obat tanpa bicara dengan petugas. Catatan dosis tetap tersimpan.", "Do not stop a medicine without talking to staff. Your dose records stay."), L("Hentikan", "Stop"), L("Batal", "Cancel")))) return; if (kind.startsWith("m_") && !s.doses.length) await deleteMed(kind); else await saveMed(kind, { active: false, endDate: ymd() }); syncReminders(); ctx.go("#/obatku"); } }); } };
}
async function form(ctx, m, cond) {
  const plan = cond && COND[cond] ? await getCondition(cond) : null, d = COND[cond], weekly = m?.days?.length > 0, days = new Set(m?.days || []), st = { wk: weekly };
  const end = m?.endDate || (cond === "tb" ? plan?.end : "") || "", times = m?.times || ["07:00"];
  const html = page({ title: m ? L("Ubah obat", "Edit medicine") : L("Tambah obat", "Add medicine"), back: m ? "#/obatku/" + m.id : cond ? "#/rawat/" + cond : "#/obatku", body: `
    <p class="small muted">${L("Salin dari label atau resep.", "Copy from the label or prescription.")}</p>
    <form id="f" class="stack" style="gap:14px">
      <div class="field"><label class="lbl" for="nm">${L("Nama obat", "Medicine name")}</label><input class="in" id="nm" name="name" required maxlength="60" value="${esc(m?.name || (d?.med ? d.med[0].toUpperCase() + d.med.slice(1) : ""))}"></div>
      <div class="grid3">${[0, 1, 2].map((i) => `<div class="field"><label class="lbl" for="t${i}">${L("Jam", "Time")} ${i + 1}</label><input class="in" id="t${i}" name="t${i}" type="time" ${i ? "" : "required"} value="${times[i] || ""}"></div>`).join("")}</div>
      <div class="field"><label class="lbl" for="fr">${L("Seberapa sering", "How often")}</label><select class="in" id="fr"><option value="">${L("Setiap hari", "Every day")}</option><option value="1" ${weekly ? "selected" : ""}>${L("Hari tertentu (misalnya seminggu sekali)", "Certain days (such as once a week)")}</option></select><div class="chips" id="dy" ${weekly ? "" : "hidden"}>${[1, 2, 3, 4, 5, 6, 0].map((x) => `<button type="button" class="chip" data-d="${x}" aria-pressed="${days.has(x)}">${HARI3[x]}</button>`).join("")}</div></div>
      <div class="grid2"><div class="field"><label class="lbl" for="pp">${L("Butir atau takaran sekali minum", "Pills or doses each time")}</label><input class="in" id="pp" name="ppd" type="number" min="0.5" step="0.5" value="${m?.pillsPerDose || 1}"></div><div class="field"><label class="lbl" for="sk">${L("Sisa sekarang", "Left right now")}</label><input class="in" id="sk" name="stock" type="number" min="0" step="any" value="${m?.stock ?? ""}" placeholder="${L("Opsional", "Optional")}"></div></div>
      <div class="grid2"><div class="field"><label class="lbl" for="sd">${L("Mulai", "Start")}</label><input class="in" id="sd" name="startDate" type="date" required value="${m?.startDate || plan?.start || ymd()}"></div><div class="field"><label class="lbl" for="ed">${L("Selesai (opsional)", "End (optional)")}</label><input class="in" id="ed" name="endDate" type="date" value="${end}"></div></div>
      <div class="field"><label class="lbl" for="nt">${L("Catatan (opsional)", "Note (optional)")}</label><input class="in" id="nt" name="note" maxlength="120" value="${esc(m?.note || "")}" placeholder="${L("Contoh: sebelum makan", "Example: before meals")}"></div>
      <p class="err" id="err" role="alert"></p><button class="btn big" type="submit">${L("Simpan dan aktifkan pengingat", "Save and turn on reminders")}</button></form>` });
  return { html, mount(r) { const f = r.querySelector("#f"), dy = r.querySelector("#dy"); r.querySelector("#fr").onchange = (e) => { st.wk = !!e.target.value; dy.hidden = !st.wk; };
    dy.onclick = (e) => { const b = e.target.closest("[data-d]"); if (!b) return; const x = +b.dataset.d; days.has(x) ? days.delete(x) : days.add(x); b.setAttribute("aria-pressed", days.has(x)); };
    f.onsubmit = async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)), err = r.querySelector("#err"); if (st.wk && !days.size) return (err.textContent = L("Pilih minimal satu hari.", "Choose at least one day.")); if (v.endDate && v.endDate < v.startDate) return (err.textContent = L("Tanggal selesai harus setelah tanggal mulai.", "The end date must be after the start date."));
      const id = m?.id || "m_" + Date.now().toString(36); await saveMed(id, { name: v.name.trim(), times: [...new Set([v.t0, v.t1, v.t2].filter(Boolean))].sort(), days: st.wk ? [...days].sort() : [], pillsPerDose: Number(v.ppd) || 1, stock: v.stock === "" ? null : Number(v.stock), startDate: v.startDate, endDate: v.endDate || "", note: v.note.trim(), cond: cond || m?.cond || "", active: true, ...(m ? {} : { track: ymd() }) });
      syncReminders(); toast(L("Tersimpan. Pengingat aktif.", "Saved. Reminders are on.")); ctx.go(cond ? "#/rawat/" + cond : "#/obatku"); }; } };
}
