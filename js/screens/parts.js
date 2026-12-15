// Bagian layar yang dipakai di beberapa tempat: kartu dosis, kartu stok, dan prompt dosis kemarin.
import { getMed, listDoses, setDose, removeDose, changeStock, raiseFlag, setCheckin } from "../store.js";
import { esc, chips, toast, modal, icon } from "../ui.js";
import { ymd, addDays, doseStatus, fmtTime, stockDays, missedInARow, adherence } from "../util.js";
import { scheduleToday } from "../reminders.js";
import { APP } from "../config.js";

export const KIND_LABEL = { arv: "ARV", prep: "PrEP", pep: "PEP" };

export async function medState(kind) {
  const [med, doses] = await Promise.all([getMed(kind), listDoses(60)]);
  const mine = doses.filter((d) => d.kind === kind);
  const today = ymd(), yest = ymd(addDays(new Date(), -1));
  const times = med?.times?.length ? med.times : ["08:00"];
  const slots = times.map((t, i) => ({ i, time: t, dose: mine.find((d) => d.date === today && d.slot === i) }));
  const ySlots = times.map((t, i) => ({ i, time: t, dose: mine.find((d) => d.date === yest && d.slot === i) }));
  const started = med?.startDate && med.startDate <= yest;
  const pendingYesterday = med && started && med.active !== false ? ySlots.filter((s) => !s.dose) : [];
  return { kind, med, doses: mine, slots, pendingYesterday, adh7: adherence(mine, med, 7), adh30: adherence(mine, med, 30), stock: stockDays(med), missedRow: missedInARow(mine, med) };
}

export function syncReminders(states) {
  const sched = [];
  for (const s of states) if (s?.med && s.med.active !== false) for (const sl of s.slots) sched.push({ time: sl.time, done: !!sl.dose, text: "Waktunya catatan harian" });
  scheduleToday(sched);
}

export function doseCard(s, { hero = true } = {}) {
  if (!s.med) return "";
  const next = s.slots.find((x) => !x.dose);
  const last = [...s.slots].reverse().find((x) => x.dose);
  const label = `${KIND_LABEL[s.kind]} ${next ? "· " + next.time.replace(":", ".") : ""}`;
  const pills = s.med.pillsPerDose || 1;
  return `<section class="card ${hero ? "hero" : ""}" aria-live="polite">
    <div class="between"><span class="label">DOSIS ${esc(label)}</span><span class="badge" style="${hero ? "background:rgba(255,255,255,.14);color:#fff" : ""}">${pills} butir</span></div>
    ${next ? `<div class="stack" style="gap:2px"><span class="big">Belum diminum</span><span class="note">Pengingat ulang 30 menit dan 2 jam kemudian</span></div>
      <button class="btn big ${hero ? "light" : ""}" data-act="dose-take" data-kind="${s.kind}" data-slot="${next.i}" data-time="${next.time}">Sudah minum</button>`
    : `<div class="stack" style="gap:2px"><span class="big">Sudah diminum</span><span class="note">Dicatat pukul ${fmtTime(last.dose.takenAt)} · ${last.dose.status === "tepat" ? "tepat waktu" : last.dose.status}</span></div>
      <button class="btn ${hero ? "outline-light" : "ghost"}" data-act="dose-undo" data-kind="${s.kind}" data-slot="${last.i}">Batalkan</button>`}
  </section>`;
}

export function yesterdayPrompt(s) {
  if (!s.pendingYesterday.length) return "";
  const sl = s.pendingYesterday[0];
  return `<section class="card warn"><b>Kemarin, dosis ${KIND_LABEL[s.kind]} pukul ${sl.time.replace(":", ".")} belum tercatat</b>
    <div class="grid2"><button class="btn sm" data-act="dose-late" data-kind="${s.kind}" data-slot="${sl.i}">Sudah minum</button><button class="btn sm gray" data-act="dose-missed" data-kind="${s.kind}" data-slot="${sl.i}">Terlewat</button></div></section>`;
}

export function stockCard(s) {
  if (!s.med || s.stock == null) return "";
  const d = s.stock, level = d <= APP.clinical.stockCriticalDays ? "danger" : d <= APP.clinical.stockWarnDays ? "warn" : "good";
  return `<a class="card link" href="#/obat" style="flex-direction:row;align-items:center;gap:14px">
    <div style="width:52px;height:52px;border-radius:14px;background:${level === "good" ? "var(--p-tint)" : level === "warn" ? "#FDF1DC" : "var(--danger-bg)"};display:flex;flex-direction:column;align-items:center;justify-content:center;flex:none">
      <b style="font-size:20px;line-height:1;color:${level === "danger" ? "var(--danger-ink)" : level === "warn" ? "var(--warn-ink2)" : "var(--p-dark)"}">${d}</b><span class="tiny">hari</span></div>
    <div class="flex1"><div class="t" style="font-weight:700">Obat cukup untuk ${d} hari</div><div class="small muted">${s.med.nextPickup ? "Ambil obat " + esc(s.med.nextPickup) : "Atur jadwal ambil obat"}</div></div>${icon.next}</a>`;
}

/** Pasang handler tombol dosis. after() dipanggil setelah data berubah. */
export function doseHandlers(after) {
  const take = async (el, status) => {
    const kind = el.dataset.kind, slot = Number(el.dataset.slot), date = status === "susulan" ? ymd(addDays(new Date(), -1)) : ymd();
    const now = Date.now();
    const st = status || doseStatus(now, date, el.dataset.time);
    const med = await getMed(kind);
    await setDose(date, kind, slot, { status: st, takenAt: now });
    await changeStock(kind, -(med?.pillsPerDose || 1));
    if (date === ymd()) await setCheckin({ med: true }).catch(() => {});
    toast(st === "tepat" ? "Tercatat. Terima kasih sudah menjaga dirimu." : "Tercatat.");
    after?.();
  };
  return {
    "dose-take": (el) => take(el),
    "dose-late": (el) => take(el, "susulan"),
    "dose-undo": async (el) => {
      const kind = el.dataset.kind, slot = Number(el.dataset.slot), med = await getMed(kind);
      await removeDose(ymd(), kind, slot); await changeStock(kind, med?.pillsPerDose || 1); toast("Dibatalkan."); after?.();
    },
    "dose-missed": async (el) => {
      const kind = el.dataset.kind, slot = Number(el.dataset.slot);
      const reason = await modal(`<h2>Apa alasannya?</h2><p class="small muted">Membantu pendamping memberi dukungan yang tepat.</p>
        <div class="stack">${[["lupa", "Lupa"], ["habis", "Obat habis"], ["efek", "Efek samping"], ["takut", "Takut ketahuan"], ["lain", "Lainnya"]].map(([v, l]) => `<button class="opt" data-val="${v}">${l}</button>`).join("")}</div>`);
      if (!reason) return;
      await setDose(ymd(addDays(new Date(), -1)), kind, slot, { status: "terlewat", reason, takenAt: null });
      if (reason === "habis") { await raiseFlag("obat_habis", "merah"); location.hash = "#/layanan/arv"; return; }
      if (reason === "efek") { location.hash = "#/efek"; return; }
      toast("Tercatat. Besok kita coba lagi, ya."); after?.();
    }
  };
}
