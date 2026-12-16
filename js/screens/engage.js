// Retensi: check-in harian, Poin Sehat (insentif terverifikasi), perjalanan & pencapaian.
import { L } from "../lang.js";
import { getCheckin, setCheckin, listCheckins, listQuiz, raiseFlag, balance, listRewards, redeem, claimPoints, listItems, myInvite, inviteUses, getMed } from "../store.js";
import { page, esc, onAct, toast, icon, ico, face, modal, confirmBox } from "../ui.js";
import { checkinStreak, ymd, addDays, HARI3, fmtDate, fmtShort, daysBetween, parseYmd, adherence } from "../util.js";
import { POINT_ACTIONS } from "../defaults.js";
import { medState, allMeds, medName, doseHandlers } from "./parts.js";

export async function checkin(ctx) {
  const [ck, dates, quiz, all] = await Promise.all([getCheckin(), listCheckins(), listQuiz(), allMeds()]), due = all.filter((m) => m.slots.length);
  const ms = due.find((m) => m.slots.some((s) => !s.dose)) || due[0] || { slots: [] }, kind = ms.kind;
  const q = quiz[(new Date().getDate() + 3) % quiz.length]; let st = { ...ck };
  const medDone = () => due.length ? due.every((m) => m.slots.every((s) => s.dose)) : !!st.med;
  const render = () => { const done = [medDone(), st.mood != null, !!st.quiz]; const n = done.filter(Boolean).length;
    const { streak } = checkinStreak(n === 3 ? [...new Set([...dates, ymd()])] : dates);
    const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(new Date(), i - 6), k = ymd(d); return { l: HARI3[d.getDay()], on: dates.includes(k) || (k === ymd() && n === 3), today: k === ymd() }; });
    return page({ title: "Check-in hari ini", back: "#/beranda", actions: `<span class="badge">${n}/3</span>`, body: `
      <section class="card hero"><div class="between" style="flex-wrap:wrap;gap:8px"><div class="stack" style="gap:2px;min-width:0"><span class="label">STREAK PRIBADI</span><span class="big">${streak} hari berturut-turut</span></div><span class="badge" style="background:rgba(255,255,255,.14);color:#fff">1 jatah lewat/minggu</span></div>
        <div class="grid7">${week.map((w) => `<div class="stack" style="align-items:center;gap:4px"><span class="day" style="${w.on ? "background:var(--accent-dark);color:var(--p-ink)" : w.today ? "border:2px solid #fff" : "background:rgba(255,255,255,.15)"}">${w.on ? ico("check", 15) : ""}</span><span class="tiny" style="color:var(--on-dark)">${w.l}</span></div>`).join("")}</div>
        <p class="small">Lupa sehari? Jatah lewat menjaga streak-mu tetap utuh, satu kali tiap minggu.</p></section>
      <section class="card ${done[0] ? "sel" : ""}" style="flex-direction:row;align-items:center"><span class="badge" style="${done[0] ? "background:var(--p);color:#fff" : ""}">${done[0] ? ico("check", 15) : "1"}</span><span class="flex1"><b>Minum obat</b><br><span class="small muted">${ms.med ? esc(ms.name) + " · " + (ms.med.times || []).join(", ") : "Belum ada jadwal obat (boleh dilewati)"}</span></span>
        ${done[0] ? `<span class="small" style="color:var(--p);font-weight:700">Tercatat</span>` : ms.med ? `<button class="btn sm" data-act="dose-take" data-kind="${kind}" data-slot="${ms.slots.find((s) => !s.dose)?.i ?? 0}" data-time="${ms.slots.find((s) => !s.dose)?.time || "08:00"}">Sudah</button>` : `<button class="btn sm gray" data-act="skipmed">Lewati</button>`}</section>
      <section class="card ${done[1] ? "sel" : ""}"><div class="row"><span class="badge" style="${done[1] ? "background:var(--p);color:#fff" : ""}">${done[1] ? ico("check", 15) : "2"}</span><b>Perasaanmu hari ini</b></div>
        <div class="moods ${st.mood != null ? "chosen" : ""}" role="radiogroup">${L(["Berat", "Kurang", "Biasa", "Baik", "Senang"], ["Very low", "Low", "OK", "Good", "Happy"]).map((l, i) => `<button class="mood" aria-checked="${st.mood === i}" role="radio" data-act="mood" data-i="${i}"><span class="em" aria-hidden="true">${face(i)}</span>${l}</button>`).join("")}</div></section>
      <section class="card ${done[2] ? "sel" : ""}"><div class="row"><span class="badge" style="${done[2] ? "background:var(--p);color:#fff" : ""}">${done[2] ? ico("check", 15) : "3"}</span><b>Kartu hari ini: mitos atau fakta?</b></div>
        <span style="font-size:14px">“${esc(q.statement)}”</span>
        ${st.quiz ? `<span class="small" style="background:var(--p-tint);border-radius:10px;padding:8px 10px;color:var(--p-ink)"><b>${q.answer === "mitos" ? "Mitos." : "Fakta."}</b> ${esc(q.explain)}</span>` : `<div class="grid2"><button class="btn sm gray" data-act="quiz">Mitos</button><button class="btn sm gray" data-act="quiz">Fakta</button></div>`}</section>
      ${n === 3 ? `<a class="btn big" href="#/pencapaian">Selesai! Lihat perjalananmu</a>` : ""}` }); };
  const save = async (d) => { Object.assign(st, d); await setCheckin(d); };
  return { html: render(), mount(r) { onAct(r, {
    ...doseHandlers(async () => { await save({ med: true }); ctx.go("#/checkin"); }),
    skipmed: async () => { await save({ med: true }); r.innerHTML = render(); },
    mood: async (el) => { await save({ mood: Number(el.dataset.i) }); if (st.mood === 0) await raiseFlag("suasana_hati", "kuning", "Check-in: Berat"); r.innerHTML = render(); },
    quiz: async () => { await save({ quiz: true }); r.innerHTML = render(); }
  }); } };
}

export async function poin(ctx) {
  const [b, rewards] = await Promise.all([balance(), listRewards()]);
  const label = (a) => POINT_ACTIONS[a]?.label || a;
  return { html: page({ title: "Poin Sehat", back: "#/beranda", body: `
    <section class="card hero"><span class="label">SALDO POIN</span><span style="font-size:32px;font-weight:700">${b.balance}</span><p>Poin hanya dari kegiatan yang dikonfirmasi layanan, supaya adil untuk semua.</p></section>
    <section class="card"><b>Cara dapat poin</b>${Object.entries(POINT_ACTIONS).map(([k, v]) => `<div class="between small"><span>${v.label}</span><b style="color:var(--p)">+${v.points}</b></div>`).join("")}
      <button class="btn sm ghost" data-act="claim">Ajukan poin (dengan kode rujukan)</button><span class="tiny muted">Angka poin contoh; ditetapkan bersama mitra dan donor.</span></section>
    <section class="card"><b>Riwayat</b>${b.claims.slice(0, 8).map((c) => `<div class="between"><span class="stack" style="gap:1px"><span class="small" style="font-weight:600">${esc(label(c.action))}</span><span class="tiny" style="color:${c.status === "disetujui" ? "var(--good-ink)" : c.status === "ditolak" ? "var(--danger-ink)" : "var(--muted)"}">${c.status === "disetujui" ? "Dikonfirmasi" + (c.reviewerName ? " " + esc(c.reviewerName) : "") : c.status === "ditolak" ? "Ditolak" : "Menunggu verifikasi"} · ${fmtShort(ymd(new Date(c.at)))}</span></span><b class="small" style="color:var(--p)">${c.status === "disetujui" ? "+" + c.points : ""}</b></div>`).join("") || `<span class="small muted">Belum ada.</span>`}</section>
    <section class="card"><b>Tukar poin</b>${rewards.map((rw) => { const can = b.balance >= rw.cost; return `<div class="between"><span class="stack" style="gap:1px"><span class="small" style="font-weight:600">${esc(rw.name)}</span><span class="tiny muted">${rw.cost} poin</span></span><button class="btn sm ${can ? "" : "gray"}" data-act="redeem" data-id="${esc(rw.id)}" ${can ? "" : "disabled"}>Tukar</button></div>`; }).join("")}
      ${b.redemptions.length ? `<span class="tiny muted">Penukaran: ${b.redemptions.map((x) => `${esc(x.name)} (${esc(x.status)})`).join(", ")}</span>` : ""}</section>` }),
    mount(r) { onAct(r, {
      claim: async () => { const v = await modal(`<form class="stack"><h2>Ajukan poin</h2><div class="field"><label class="lbl">Kegiatan</label><select class="in" name="action">${Object.entries(POINT_ACTIONS).map(([k, x]) => `<option value="${k}">${x.label}</option>`).join("")}</select></div><div class="field"><label class="lbl">Kode rujukan / bukti dari layanan</label><input class="in" name="evidence" required maxlength="40"></div><button class="btn" data-val="__form">Kirim untuk diverifikasi</button></form>`);
        if (v) { await claimPoints(v.action, v.evidence); toast("Terkirim. Menunggu verifikasi pendamping."); ctx.go("#/poin"); } },
      redeem: async (el) => { const rw = rewards.find((x) => x.id === el.dataset.id); if (!(await confirmBox("Tukar poin?", `${esc(rw.name)} seharga ${rw.cost} poin. Admin akan memproses penukaran.`, "Tukar"))) return;
        await redeem(rw); toast("Penukaran diajukan."); ctx.go("#/poin"); }
    }); } };
}

export async function pencapaian(ctx) {
  const p = ctx.profile, meds0 = await allMeds(), kind = (meds0.find((m) => m.kind === (p.hivStatus === "positif" ? "arv" : "prep")) || meds0[0])?.kind || "prep";
  const [ms, labs, dates, inv, b] = await Promise.all([medState(kind), listItems("labs"), listCheckins(), myInvite(), balance()]);
  const uses = inv ? await inviteUses(inv.id).catch(() => []) : [];
  const days = p.createdAt ? daysBetween(new Date(p.createdAt), new Date()) : 0;
  const sinceStart = ms.med?.startDate ? daysBetween(parseYmd(ms.med.startDate), new Date()) : 0;
  const allTime = ms.med ? adherence(ms.doses, ms.med, Math.min(sinceStart, 60)) : null;
  const und = labs.filter((l) => l.type === "vl" && l.undetectable).sort((a, c) => (a.date > c.date ? 1 : -1))[0];
  const badges = [
    ["1", "Langkah pertama", dates.length > 0, "Check-in pertama"], ["30", "30 hari bersama", days >= 30, `${Math.max(0, 30 - days)} hari lagi`],
    ["6", "6 bulan bersama", days >= 182, `${Math.max(0, 182 - days)} hari lagi`],
    [ico("check"), p.hivStatus === "positif" ? "Tidak terdeteksi" : "Tes rutin", p.hivStatus === "positif" ? !!und : !!p.lastTestDate, p.hivStatus === "positif" ? "Dari hasil viral load" : "Dari laporan tes"],
    ["+", "Pengajak tes", uses.some((u) => u.tested), "Teman yang kamu ajak sudah tes"], ["1th", "1 tahun bersama", days >= 365, `${Math.max(0, 365 - days)} hari lagi`]
  ];
  let pick = 0;
  const tl = [[p.createdAt && ymd(new Date(p.createdAt)), "Bergabung dengan Temanii"], [ms.med?.startDate, `Mulai ${esc(medName(kind, ms.med))}`], [und?.date, "Viral load tidak terdeteksi"], [p.lastTestDate, "Tes HIV terakhir"]].filter(([d]) => d).sort((a, c) => (a[0] < c[0] ? 1 : -1));
  const render = () => page({ title: "Perjalananmu", back: "#/beranda", actions: `<span class="tiny muted">${icon.lock} Hanya kamu</span>`, body: `
    <section class="card hero" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
      <div><b style="font-size:24px">${days}</b><br><span class="tiny" style="color:var(--on-dark)">hari bersama</span></div>
      <div><b style="font-size:24px">${allTime?.pct ?? "–"}${allTime?.pct != null ? "%" : ""}</b><br><span class="tiny" style="color:var(--on-dark)">patuh 60 hari</span></div>
      <div><b style="font-size:24px">${badges.filter((x) => x[2]).length}</b><br><span class="tiny" style="color:var(--on-dark)">dari ${badges.length} lencana</span></div></section>
    <section class="card"><b>Lencana</b><div class="grid3">${badges.map(([m, n, got], i) => `<button class="opt" style="flex-direction:column;gap:6px;padding:10px 4px;justify-content:center;text-align:center" data-act="b" data-i="${i}" aria-pressed="${pick === i}"><span style="width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;font-weight:700;${got ? "background:var(--p);color:#fff" : "border:2px dashed #A8999A;color:var(--muted)"}">${m}</span><span class="tiny">${n}</span></button>`).join("")}</div>
      <span class="small" style="background:var(--p-soft);border-radius:10px;padding:8px 10px">${badges[pick][1]}: ${badges[pick][2] ? "tercapai." : badges[pick][3] + "."}</span></section>
    <section class="card"><b>Linimasa</b>${tl.map(([d, t]) => `<div class="between small"><span>${t}</span><span class="muted">${fmtDate(d)}</span></div>`).join("") || `<span class="small muted">Belum ada.</span>`}</section>
    <a class="card link" href="#/poin" style="flex-direction:row;align-items:center"><span class="flex1"><b>Poin Sehat: ${b.balance}</b></span>${icon.next}</a>` });
  return { html: render(), mount(r) { onAct(r, { b: (el) => { pick = Number(el.dataset.i); r.innerHTML = render(); } }); } };
}
