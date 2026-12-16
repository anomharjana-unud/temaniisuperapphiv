// Pengobatan: obat & stok, kepatuhan, catatan lab, baru tahu status, mulai ARV, kembali berobat, mudik & pindah layanan.
import { APP } from "../config.js";
import { stat, saveMed, getMed, addItem, listItems, deleteItem, saveProfile, raiseFlag, request, addBooking, listServices, myRequests, myBookings } from "../store.js";
import { page, esc, onAct, chips, toast, icon, ico, modal, confirmBox, bar } from "../ui.js";
import { syncReminders } from "../reminders.js";
import { ymd, addDays, parseYmd, daysBetween, fmtDate, fmtShort, monthName, icsDaily, download, adherence, stockDays, code } from "../util.js";
import { medState, allMeds, doseCard, doseHandlers, yesterdayPrompt, stockCard } from "./parts.js";
import { isHiv } from "../care.js";
import { dueOn, trackedFrom } from "../util.js";

export function dosisHarian(ctx) { ctx.go("#/obat"); return null; }

export async function obat(ctx) {
  const s = await medState("arv");
  const books = (await myBookings()).filter((b) => b.purpose === "ambil_obat" && b.status !== "selesai");
  if (!s.med) {
    return {
      html: page({ title: "Atur pengobatan ARV", back: "#/beranda", body: `
        <p class="small muted">Isi sesuai yang diberikan petugas. Bisa diubah kapan saja.</p>
        <form id="f" class="stack" style="gap:12px">
          <div class="field"><label class="lbl" for="reg">Nama regimen (opsional)</label><input class="in" id="reg" name="regimen" placeholder="Sesuai label obat"></div>
          <div class="grid2"><div class="field"><label class="lbl" for="t1">Jam minum</label><input class="in" id="t1" name="t1" type="time" value="08:00" required></div>
          <div class="field"><label class="lbl" for="t2">Jam kedua (jika 2x sehari)</label><input class="in" id="t2" name="t2" type="time"></div></div>
          <div class="grid2"><div class="field"><label class="lbl" for="ppd">Butir per minum</label><input class="in" id="ppd" name="ppd" type="number" min="1" value="1"></div>
          <div class="field"><label class="lbl" for="stk">Sisa butir sekarang</label><input class="in" id="stk" name="stock" type="number" min="0" value="30"></div></div>
          <div class="grid2"><div class="field"><label class="lbl" for="sd">Mulai ARV sejak</label><input class="in" id="sd" name="startDate" type="date" value="${ymd()}" max="${ymd()}"></div>
          <div class="field"><label class="lbl" for="np">Ambil obat berikutnya</label><input class="in" id="np" name="nextPickup" type="date"></div></div>
          <button class="btn big" type="submit">Simpan dan aktifkan pengingat</button></form>` }),
      mount(r) { r.querySelector("#f").onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        await saveMed("arv", { regimen: f.regimen, times: [f.t1, f.t2].filter(Boolean).sort(), pillsPerDose: Number(f.ppd) || 1, stock: Number(f.stock) || 0, startDate: f.startDate || ymd(), nextPickup: f.nextPickup ? fmtDate(f.nextPickup, true) : "", nextPickupDate: f.nextPickup || "", active: true, track: ymd() });
        stat({ arvStart: f.startDate || ymd(), hivStatus: "positif" });
        if (ctx.profile.hivStatus !== "positif") { await saveProfile({ hivStatus: "positif" }); await ctx.refresh(); }
        syncReminders(); toast("Tersimpan. Atur bunyi pengingatmu di sini."); ctx.go("#/pengingat"); }; }
    };
  }
  const d = s.stock, pct = Math.min(100, (d / 30) * 100);
  const services = (await listServices()).filter((x) => (x.tags || []).includes("arv"));
  return {
    html: page({ title: "Obat", nav: "kesehatanku", body: `
      ${doseCard(s, { hero: false })}${yesterdayPrompt(s)}
      <section class="card"><div class="between"><div class="stack" style="gap:2px"><span class="small muted">Obat cukup untuk</span><b style="font-size:30px">${d} hari</b><span class="small muted">Sisa ${s.med.stock} butir · ${(s.med.times || []).length * (s.med.pillsPerDose || 1)} butir sehari</span></div>
        ${d <= APP.clinical.stockWarnDays ? `<span class="badge ${d <= APP.clinical.stockCriticalDays ? "danger" : "warn"}">Segera ambil obat</span>` : ""}</div>${bar(pct)}
        <div class="grid2"><button class="btn sm" data-act="pickup">Catat ambil obat</button><button class="btn sm gray" data-act="recount">Hitung ulang</button></div></section>
      <section class="card"><b>Jadwal berikutnya</b>
        <div class="list-row"><span class="badge">${s.med.nextPickupDate ? fmtShort(s.med.nextPickupDate) : "?"}</span><span class="flex1"><span class="t">Ambil obat</span><br><span class="s">${s.med.nextPickup ? esc(s.med.nextPickup) : "Belum diatur"}</span></span><button class="btn sm gray" data-act="set-pickup">Ubah</button></div>
        ${books.map((b) => `<div class="list-row"><span class="badge gray">Janji</span><span class="flex1 small">${esc(b.serviceName)} · ${esc(b.slotLabel)} · kode ${esc(b.code)}</span></div>`).join("")}
        <a class="list-row" href="#/catatan"><span class="badge gray">Lab</span><span class="flex1 small">Cek viral load: lihat jadwal di catatan kesehatan</span>${icon.next}</a></section>
      <section class="card"><b>Pengaturan minum obat</b><span class="small muted">Jam: ${(s.med.times || []).join(", ")} · ${s.med.pillsPerDose || 1} butir · regimen ${esc(s.med.regimen || "-")}</span>
        <div class="grid2"><button class="btn sm gray" data-act="edit">Ubah jadwal</button><a class="btn sm gray" href="#/pengingat">${ico("bell")} Atur alarm</a></div>
        <button class="lnk" data-act="ics" style="align-self:flex-start">Tambahkan juga ke kalender HP</button></section>
      <section class="card"><div class="between"><b>Layanan PDP terdekat</b><span class="tiny muted">Bisa tanpa internet</span></div>
        ${services.slice(0, 3).map((x) => `<div class="list-row"><span class="flex1"><span class="t">${esc(x.name)}</span><br><span class="s">${esc(x.hours || "")}</span></span><a class="small" style="font-weight:700" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.name + " " + (x.address || "") + " " + (x.city || ""))}">Peta ›</a></div>`).join("") || `<span class="small muted">Belum ada data layanan.</span>`}
        <a class="small" href="#/layanan/arv">Lihat semua layanan</a></section>` }),
    mount(r) { onAct(r, {
      ...doseHandlers(() => ctx.go("#/obat")),
      pickup: async () => { const v = await modal(`<form class="stack"><h2>Catat ambil obat</h2><div class="field"><label class="lbl" for="n">Jumlah butir diterima</label><input class="in" id="n" name="n" type="number" min="1" value="30" required></div><div class="field"><label class="lbl" for="nx">Jadwal ambil berikutnya</label><input class="in" id="nx" name="nx" type="date"></div><button class="btn" data-val="__form">Simpan</button></form>`);
        if (!v) return; await saveMed("arv", { stock: (s.med.stock || 0) + Number(v.n || 0), ...(v.nx ? { nextPickupDate: v.nx, nextPickup: fmtDate(v.nx, true) } : {}) }); await addItem("visits", { type: "ambil_obat", date: ymd(), pills: Number(v.n) }); syncReminders(); toast("Stok diperbarui."); ctx.go("#/obat"); },
      recount: async () => { const v = await modal(`<form class="stack"><h2>Hitung ulang pil</h2><div class="field"><label class="lbl" for="n">Sisa butir sebenarnya</label><input class="in" id="n" name="n" type="number" min="0" required></div><button class="btn" data-val="__form">Simpan</button></form>`);
        if (v) { await saveMed("arv", { stock: Number(v.n) }); ctx.go("#/obat"); } },
      "set-pickup": async () => { const v = await modal(`<form class="stack"><h2>Jadwal ambil obat</h2><input class="in" name="nx" type="date" required><button class="btn" data-val="__form">Simpan</button></form>`);
        if (v?.nx) { await saveMed("arv", { nextPickupDate: v.nx, nextPickup: fmtDate(v.nx, true) }); syncReminders(); ctx.go("#/obat"); } },
      edit: async () => { const t = s.med.times || ["08:00"]; const v = await modal(`<form class="stack"><h2>Ubah jadwal</h2><div class="grid2"><input class="in" name="t1" type="time" value="${t[0] || "08:00"}" required><input class="in" name="t2" type="time" value="${t[1] || ""}"></div><div class="field"><label class="lbl">Butir per minum</label><input class="in" name="ppd" type="number" min="1" value="${s.med.pillsPerDose || 1}"></div><button class="btn" data-val="__form">Simpan</button></form>`);
        if (v) { await saveMed("arv", { times: [v.t1, v.t2].filter(Boolean).sort(), pillsPerDose: Number(v.ppd) || 1 }); syncReminders(); ctx.go("#/obat"); } },
      ics: () => download("catatan.ics", icsDaily(s.med.times || ["08:00"]), "text/calendar")
    }); }
  };
}

export async function kepatuhan(ctx, [kind] = []) {
  const list = await allMeds(), def = ctx.profile.hivStatus === "positif" ? "arv" : "prep";
  const s = list.find((x) => x.kind === (kind || def)) || (kind ? null : list[0]);
  if (!s) { ctx.go(isHiv(ctx.profile) ? "#/obat" : "#/obatku"); return null; }
  const a30 = s.adh30, now = new Date(); let month = now.getMonth(), year = now.getFullYear();
  const missed = s.doses.filter((d) => d.status === "terlewat").slice(-5).reverse();
  const cal = () => { const first = new Date(year, month, 1), lead = (first.getDay() + 6) % 7, days = new Date(year, month + 1, 0).getDate(); const cells = Array(lead).fill(`<span class="day d-none"></span>`);
    for (let d = 1; d <= days; d++) { const key = ymd(new Date(year, month, d)), list = a30.byDate[key] || s.doses.filter((x) => x.date === key);
      let c = "d-future"; if (key < trackedFrom(s.med) || !dueOn(s.med, key)) c = "d-none"; else if (key === ymd()) c = list.length ? "d-ok" : "d-today"; else if (key < ymd()) c = !list.length || list.some((x) => x.status === "terlewat") ? "d-miss" : list.some((x) => x.status !== "tepat") ? "d-late" : "d-ok";
      cells.push(`<span class="day ${c}">${d}</span>`); } return cells.join(""); };
  const render = () => page({ title: "Kepatuhan minum obat", back: "#/kesehatanku", body: `
    ${list.length > 1 ? `<div class="chips">${list.map((x) => `<a class="chip" href="#/kepatuhan/${x.kind}" aria-pressed="${x.kind === s.kind}">${esc(x.name)}</a>`).join("")}</div>` : ""}
    <div class="grid3"><div class="card hero" style="padding:12px;gap:2px"><b style="font-size:24px">${a30.pct ?? "–"}%</b><span class="tiny" style="color:var(--on-dark)">30 hari terakhir</span></div>
      <div class="card" style="padding:12px;gap:2px"><b style="font-size:24px;color:var(--danger-ink)">${a30.missed}</b><span class="tiny muted">dosis terlewat</span></div>
      <div class="card" style="padding:12px;gap:2px"><b style="font-size:24px;color:var(--warn-ink2)">${a30.late}</b><span class="tiny muted">terlambat</span></div></div>
    <section class="card cal"><div class="between"><button class="icon-btn" data-act="m" data-d="-1" aria-label="Bulan sebelumnya">${icon.back}</button><b>${monthName(month)} ${year}</b><button class="icon-btn" data-act="m" data-d="1" aria-label="Bulan berikutnya">${icon.next}</button></div>
      <div class="grid7 tiny muted" style="text-align:center">${["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((x) => `<span>${x}</span>`).join("")}</div>
      <div class="grid7">${cal()}</div>
      <div class="chips tiny muted"><span class="row" style="gap:4px"><span class="dot" style="background:var(--p-tint2)"></span>Tepat waktu</span><span class="row" style="gap:4px"><span class="dot" style="background:#F8DFB5"></span>Terlambat</span><span class="row" style="gap:4px"><span class="dot" style="background:#F9D3C4"></span>Terlewat</span></div></section>
    ${missed.length ? `<section class="card"><b>Dosis terlewat</b>${missed.map((m) => `<div class="between small"><span>${fmtDate(m.date, true)}</span><span class="muted">${{ lupa: "Lupa", habis: "Obat habis", efek: "Efek samping", takut: "Takut ketahuan", lain: "Lainnya" }[m.reason] || "-"}</span></div>`).join("")}</section>` : ""}
    <a class="card link" href="${s.kind === "arv" ? "#/obat" : s.kind === "prep" ? "#/prep" : "#/obatku/" + s.kind}" style="flex-direction:row;align-items:center"><span class="flex1"><b>Jadwal: ${(s.med.times || []).join(", ")} · ${s.med.pillsPerDose || 1} butir</b><br><span class="small muted">Pengingat ulang 30 menit dan 2 jam</span></span><span class="btn sm ghost">Ubah</span></a>` });
  return { html: render(), mount(r) { onAct(r, { m: (el) => { month += Number(el.dataset.d); if (month < 0) { month = 11; year--; } if (month > 11) { month = 0; year++; } r.innerHTML = render(); } }); } };
}

export async function catatan(ctx) {
  const labs = await listItems("labs");
  const vls = labs.filter((l) => l.type === "vl").sort((a, b) => (a.date > b.date ? 1 : -1));
  const last = vls[vls.length - 1], cd4 = labs.find((l) => l.type === "cd4"), med = await getMed("arv");
  const chart = () => { if (vls.length < 2) return `<p class="tiny muted">Grafik muncul setelah ada 2 hasil viral load.</p>`;
    const W = 320, H = 110, max = Math.max(...vls.map((v) => (v.undetectable ? 1 : Math.log10(Math.max(1, Number(v.value) || 1))))), x = (i) => 16 + (i * (W - 32)) / (vls.length - 1), y = (v) => H - 20 - ((v.undetectable ? 0 : Math.log10(Math.max(1, Number(v.value) || 1))) / Math.max(1, max)) * (H - 40);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Grafik viral load"><polyline fill="none" stroke="var(--ink)" stroke-width="2" points="${vls.map((v, i) => `${x(i)},${y(v)}`).join(" ")}"/>${vls.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${v.undetectable ? "var(--good)" : "var(--danger)"}"/><text x="${x(i)}" y="${H - 2}" font-size="10" text-anchor="middle" fill="var(--muted)">${fmtShort(v.date)}</text>`).join("")}</svg>`; };
  return {
    html: page({ title: "Catatan kesehatan", nav: "kesehatanku", actions: `<button class="icon-btn" data-act="add" aria-label="Tambah hasil lab" style="background:var(--p);color:#fff;border:none">${icon.plus}</button>`, body: `
      <section class="card"><div class="between"><span class="small muted">Viral load terakhir${last ? " · " + fmtDate(last.date) : ""}</span>${last ? `<span class="badge ${last.undetectable ? "good" : "warn"}">${last.undetectable ? "Tersupresi" : "Belum tersupresi"}</span>` : ""}</div>
        <b style="font-size:24px">${last ? (last.undetectable ? "Tidak terdeteksi" : esc(last.value) + " kopi/mL") : "Belum ada hasil"}</b>
        <p class="small muted">${last ? (last.undetectable ? "Virus terkendali. Teruskan minum obat setiap hari supaya tetap begini." : "Bicarakan hasil ini dengan petugas dan pendampingmu. Kepatuhan minum obat sangat menentukan.") : "Tambahkan hasil lab dari layanan dengan tombol +."}</p>${chart()}</section>
      <div class="grid2"><div class="card" style="padding:12px;gap:2px"><span class="tiny muted">CD4 terakhir</span><b style="font-size:18px">${cd4 ? esc(cd4.value) : "–"}</b><span class="tiny muted">${cd4 ? fmtDate(cd4.date) : ""}</span></div>
        <div class="card" style="padding:12px;gap:2px"><span class="tiny muted">Regimen saat ini</span><b style="font-size:16px">${esc(med?.regimen || "–")}</b><span class="tiny muted">${med?.startDate ? "Sejak " + fmtDate(med.startDate) : ""}</span></div></div>
      <section class="card"><b>Riwayat hasil lab</b>${labs.length ? labs.map((l) => `<div class="between small"><span>${{ vl: "Viral load", cd4: "CD4", hbsag: "Hepatitis B", hcv: "Hepatitis C", sifilis: "Sifilis", dahak: "Dahak TB", hbvdna: "HBV DNA", alt: "ALT (fungsi hati)", lain: "Lainnya" }[l.type] || l.type} · ${fmtDate(l.date)}${l.by !== ctx.user.uid ? ` <span class="badge gray">dicatat pendamping</span>` : ""}</span><span><b>${l.undetectable ? "Tidak terdeteksi" : esc(l.value)}</b> <button class="btn sm gray" style="min-height:32px" data-act="del" data-id="${l.id}" aria-label="Hapus">×</button></span></div>`).join("") : `<span class="small muted">Belum ada.</span>`}</section>
      <section class="card soft"><span class="small" style="color:var(--p-ink)">Foto dokumen tidak disimpan di versi gratis ini (butuh Firebase Storage berbayar). Simpan dokumen aslimu di tempat aman.</span></section>
      <button class="btn ghost" data-act="print">${icon.book} Ringkasan untuk dokter (cetak/PDF)</button>` }),
    mount(r) { onAct(r, {
      add: async () => { const v = await modal(`<form class="stack"><h2>Tambah hasil lab</h2>
          <div class="field"><label class="lbl">Jenis</label><select class="in" name="type"><option value="vl">Viral load</option><option value="cd4">CD4</option><option value="hbsag">Hepatitis B</option><option value="hcv">Hepatitis C</option><option value="sifilis">Sifilis</option><option value="dahak">Dahak TB</option><option value="hbvdna">HBV DNA</option><option value="alt">ALT (fungsi hati)</option><option value="lain">Lainnya</option></select></div>
          <div class="field"><label class="lbl">Tanggal</label><input class="in" name="date" type="date" max="${ymd()}" value="${ymd()}" required></div>
          <div class="field"><label class="lbl">Hasil (angka atau teks)</label><input class="in" name="value" placeholder="Contoh: 40 atau reaktif"></div>
          <label class="row small"><input type="checkbox" name="und" value="1"> Tidak terdeteksi</label>
          <button class="btn" data-val="__form">Simpan</button></form>`);
        if (!v) return; await addItem("labs", { type: v.type, date: v.date, value: v.value || "", undetectable: v.und === "1" }); if (v.type === "vl") stat({ vlDate: v.date, vlSuppressed: v.und === "1" }); ctx.go("#/catatan"); },
      del: async (el) => { if (await confirmBox("Hapus hasil ini?", "Data akan dihapus permanen.", "Hapus")) { await deleteItem("labs", el.dataset.id); ctx.go("#/catatan"); } },
      print: () => window.print()
    }); }
  };
}

export async function baruTahu(ctx) {
  const p = ctx.profile, ob = p.arvOnboarding || {};
  const med = await getMed("arv");
  const steps = [
    ["Konfirmasi hasil tes", ob.confirmed ? `Selesai ${fmtDate(ob.confirmed)}` : "Datang ke layanan untuk tes konfirmasi", ob.confirmed ? "done" : "now"],
    ["Kunjungan pertama dan mulai ARV", ob.visitDate ? `${fmtDate(ob.visitDate, true)}${p.companionId ? " · ditemani pendamping" : ""}` : "Siapkan kunjungan pertama", med ? "done" : ob.confirmed ? "now" : "next"],
    ["Dua minggu pertama", "Catat keluhan setiap hari; pendamping memantau", med && daysBetween(parseYmd(med.startDate), new Date()) > 14 ? "done" : med ? "now" : "next"],
    ["Cek viral load pertama", "Jadwal dari petugas, muncul di Catatan kesehatan", "next"]
  ];
  return {
    html: page({ title: "Langkah awalmu", back: "#/beranda", body: `
      <section class="card hero"><span class="big">Kamu tidak sendiri${p.displayName ? ", " + esc(p.displayName) : ""}.</span><p>Kaget, takut, atau marah itu wajar. Dengan ARV rutin, kamu tetap bisa hidup panjang, bekerja, dan berkeluarga.</p>
        <div class="grid2"><a class="btn light sm" href="#/chat">Bicara dengan pendamping</a><a class="btn outline-light sm" href="#/dukungan">Tenangkan diri</a></div></section>
      <section class="card" style="gap:0"><b style="padding-bottom:10px">4 langkah menuju pengobatan</b>${steps.map(([t, s, st], i) => `<div class="row" style="align-items:stretch"><div style="display:flex;flex-direction:column;align-items:center;width:28px;flex:none"><span class="badge ${st === "done" ? "" : "gray"}" style="width:28px;height:28px;justify-content:center;padding:0;${st === "done" ? "background:var(--p);color:#fff" : st === "now" ? "border:2px solid var(--p)" : ""}">${st === "done" ? ico("check", 16) : i + 1}</span>${i < 3 ? `<span style="width:2px;flex:1;background:${st === "done" ? "var(--p)" : "var(--line)"};min-height:12px"></span>` : ""}</div><div class="stack" style="gap:2px;padding-bottom:14px"><b style="font-size:14.5px;color:${st === "next" ? "var(--ink2)" : "var(--ink)"}">${t}</b><span class="small muted">${s}</span></div></div>`).join("")}</section>
      ${!ob.confirmed ? `<button class="btn ghost" data-act="confirmed">Hasil sudah dikonfirmasi positif</button><button class="btn gray" data-act="negative">Hasil konfirmasi ternyata negatif</button>` : ""}
      <a class="btn big" href="${med ? "#/beranda" : "#/mulai-arv"}">${med ? "Ke beranda" : "Siapkan kunjungan pertama"}</a>
      <p class="tiny muted" style="text-align:center">ARV bisa dimulai secepatnya, bahkan di hari yang sama, jika kamu siap.</p>` }),
    mount(r) { onAct(r, {
      confirmed: async () => { await saveProfile({ arvOnboarding: { ...ob, confirmed: ymd() } }); await ctx.refresh(); ctx.go("#/baru-tahu"); },
      negative: async () => { await saveProfile({ hivStatus: "negatif", lastTestDate: ymd() }); await ctx.refresh(); toast("Syukurlah. Ayo jaga tetap negatif."); ctx.go("#/beranda"); }
    }); }
  };
}

export async function mulaiArv(ctx) {
  const ob = { checks: {}, ...(ctx.profile.arvOnboarding || {}) }; let time = ob.time || "08:00";
  const services = (await listServices()).filter((x) => (x.tags || []).includes("arv"));
  const items = [["id", "Bawa kartu identitas atau kartu berobat", "Tanya pendamping jika tidak punya"], ["q", "Tulis pertanyaan untuk dokter", "Contoh: efek samping, makan, olahraga"], ["rem", "Atur pengingat minum obat", "Aktif setelah obat diterima"], ["trust", "Pilih satu orang tepercaya (opsional)", "Untuk menemani, tidak harus keluarga"]];
  const render = () => page({ title: "Kunjungan pertama", back: "#/baru-tahu", body: `
    <section class="card sel"><div class="field"><label class="lbl" for="vd">Tanggal kunjungan</label><input class="in" id="vd" type="date" min="${ymd()}" value="${esc(ob.visitDate || "")}"></div>
      <div class="field"><label class="lbl" for="vs">Layanan</label><select class="in" id="vs">${services.map((s) => `<option value="${esc(s.id)}" ${ob.serviceId === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>
      <button class="btn sm" data-act="book">Simpan kunjungan dan kabari pendamping</button></section>
    <section class="card"><b>Yang terjadi saat kunjungan</b><p class="small muted">Konseling, pemeriksaan dan tes lab dasar, lalu kamu menerima obat ARV pertama.</p></section>
    <section class="card"><div class="between"><b>Persiapan</b><span class="badge">${items.filter(([k]) => ob.checks[k]).length}/4</span></div>
      ${items.map(([k, t, s]) => `<button class="check" role="checkbox" data-act="chk" data-k="${k}" aria-checked="${!!ob.checks[k]}"><span class="box">${ob.checks[k] ? ico("check", 16) : ""}</span><span class="stack" style="gap:1px"><span style="font-size:14px;font-weight:600">${t}</span><span class="tiny muted">${s}</span></span></button>`).join("")}</section>
    <section class="card"><b>Jam minum obat yang paling cocok</b><div class="grid4">${["07:00", "08:00", "20:00", "21:00"].map((t) => `<button class="opt" style="justify-content:center" data-act="time" data-t="${t}" aria-pressed="${time === t}">${t.replace(":", ".")}</button>`).join("")}</div><span class="tiny muted">Pilih jam yang selalu sama, misalnya setelah sarapan.</span></section>
    <a class="btn big" href="#/obat" data-act="started">Saya sudah menerima ARV</a>` });
  const save = () => saveProfile({ arvOnboarding: ob });
  return { html: render(), mount(r) { onAct(r, {
    chk: async (el) => { ob.checks[el.dataset.k] = !ob.checks[el.dataset.k]; r.innerHTML = render(); save(); },
    time: (el) => { time = ob.time = el.dataset.t; r.innerHTML = render(); save(); },
    book: async () => { ob.visitDate = r.querySelector("#vd").value; ob.serviceId = r.querySelector("#vs").value; if (!ob.visitDate) return toast("Pilih tanggal kunjungan.");
      const s = services.find((x) => x.id === ob.serviceId); await addBooking({ purpose: "mulai_arv", serviceId: ob.serviceId, serviceName: s?.name || "", date: ob.visitDate, slotLabel: fmtDate(ob.visitDate, true), code: "TMN-" + code(4) });
      await save(); await ctx.refresh(); toast("Kunjungan tersimpan. Pendamping dikabari."); r.innerHTML = render(); },
    started: async () => { await save(); await saveProfile({ hivStatus: "positif" }); await ctx.refresh(); ctx.go("#/obat"); }
  }); } };
}

export async function kembali(ctx) {
  const data = [["habis", "Obat habis", "Kami bantu cari layanan terdekat yang bisa memberi obat hari ini."], ["efek", "Efek samping", "Ceritakan keluhannya ke petugas. Sering ada pilihan obat lain yang lebih cocok."], ["takut", "Takut ketahuan", "Kami bisa bantu pilih layanan yang jauh dari rumah atau kantor."], ["pindah", "Pindah tempat", "Kami siapkan surat pindah layanan agar riwayatmu ikut pindah."], ["sibuk", "Sibuk kerja", "Pilih layanan dengan jam sore atau tanyakan stok obat untuk beberapa bulan."], ["lelah", "Lelah atau sedih", "Itu berat. Mau bicara dengan konselor dulu? Kamu tidak harus menghadapinya sendiri."]];
  let pick = null, sent = false;
  const render = () => page({ title: "Kembali berobat", back: "#/beranda", body: `
    <section class="card hero"><span class="big">Selamat datang kembali${ctx.profile.displayName ? ", " + esc(ctx.profile.displayName) : ""}.</span><p>Kami senang kamu di sini. Berhenti sementara itu sering terjadi, dan tidak pernah terlambat untuk mulai lagi.</p></section>
    <section class="card"><b>Boleh tahu apa yang terjadi? <span class="muted" style="font-weight:400">(opsional)</span></b><div class="chips">${chips("r", data.map(([v, l]) => [v, l]), pick)}</div>
      ${pick ? `<p class="small" style="background:var(--p-tint);border-radius:12px;padding:10px 12px;color:var(--p-ink)">${data.find((d) => d[0] === pick)[2]}</p>` : ""}</section>
    <section class="card"><b>Langkah kembali</b>
      <div class="row small"><span class="badge" style="${sent ? "background:var(--p);color:#fff" : ""}">${sent ? ico("check", 16) : "1"}</span>Pendamping dikabari dan akan menghubungimu</div>
      <div class="row small"><span class="badge gray">2</span>Datang ke layanan, tanpa perlu antre ulang dari awal</div>
      <div class="row small"><span class="badge gray">3</span>Mulai lagi ARV sesuai arahan petugas</div></section>
    ${sent ? `<a class="btn big" href="${pick === "pindah" ? "#/pindah" : pick === "lelah" ? "#/dukungan" : "#/layanan/arv"}">Lanjut</a>` : `<button class="btn big" data-act="send">Kabari pendamping</button>`}
    <p class="tiny muted" style="text-align:center">Tanya petugas sebelum memakai sisa obat lama, terutama jika berhenti cukup lama.</p>` });
  return { html: render(), mount(r) {
    r.addEventListener("click", (e) => { const b = e.target.closest("[data-pick]"); if (b) { pick = b.dataset.val; r.innerHTML = render(); } });
    onAct(r, { send: async () => { await raiseFlag("kembali_berobat", "kuning", pick || ""); sent = true; toast("Pendamping sudah dikabari."); r.innerHTML = render(); } });
  } };
}

export async function pindah(ctx) {
  const med = await getMed("arv"); const reqs = await myRequests("pindah"); const services = await listServices();
  let tab = 0, from = ymd(addDays(new Date(), 5)), to = ymd(addDays(new Date(), 19));
  const render = () => { const need = daysBetween(parseYmd(from), parseYmd(to)) + 1 + 3, have = stockDays(med) ?? 0, short = need - have;
    return page({ title: "Mudik dan pindah layanan", back: "#/kesehatanku", body: `
    <div class="seg" role="tablist"><button role="tab" data-act="tab" data-i="0" aria-selected="${tab === 0}">Bepergian</button><button role="tab" data-act="tab" data-i="1" aria-selected="${tab === 1}">Pindah layanan</button></div>
    ${tab === 0 ? `<section class="card"><b>Rencana perjalanan</b><div class="grid2"><div class="field"><label class="lbl" for="f">Berangkat</label><input class="in" id="f" type="date" value="${from}"></div><div class="field"><label class="lbl" for="t">Pulang</label><input class="in" id="t" type="date" value="${to}"></div></div></section>
      ${!med ? `<section class="card soft"><span class="small">Atur obat ARV dulu agar Temanii bisa menghitung stok.</span><a class="btn sm" href="#/obat">Atur obat</a></section>` : short > 0 ? `<section class="card warn"><b>Obatmu kurang ${short} hari</b><span class="small">Stok ${have} hari, sedangkan perjalanan ${need - 3} hari plus cadangan 3 hari.</span><button class="btn sm" data-act="stok">Minta stok tambahan sebelum berangkat</button></section>` : `<section class="card good"><b>Stok obat cukup</b><span class="small">Stok ${have} hari untuk perjalanan ${need - 3} hari plus cadangan.</span></section>`}
      <a class="card link" href="#/layanan/arv" style="flex-direction:row;align-items:center"><span class="flex1"><b>Layanan PDP di kota tujuan</b><br><span class="small muted">Untuk keadaan darurat selama bepergian</span></span>${icon.next}</a>`
    : `<section class="card"><div class="field"><label class="lbl" for="kota">Pindah ke kota mana?</label><input class="in" id="kota" placeholder="Contoh: Kota Kendari"></div>
        <div class="field"><label class="lbl" for="lay">Layanan baru (jika sudah tahu)</label><select class="in" id="lay"><option value="">Belum tahu, bantu carikan</option>${services.filter((s) => (s.tags || []).includes("arv")).map((s) => `<option>${esc(s.name)}</option>`).join("")}</select></div>
        <label class="row small"><input type="checkbox" id="izin" checked> Izinkan ringkasan riwayat pengobatanku dikirim ke layanan baru</label>
        <button class="btn" data-act="move">Minta surat pindah</button></section>
      ${reqs.length ? `<section class="card"><b>Status pindah</b>${reqs.map((q) => `<div class="between small"><span>${esc(q.city || "")} · ${fmtShort(ymd(new Date(q.at)))}</span><span class="badge ${q.status === "selesai" ? "good" : "gray"}">${esc(q.status)}</span></div>`).join("")}</section>` : ""}`}` }); };
  return { html: render(), mount(r) {
    r.addEventListener("change", (e) => { if (e.target.id === "f") from = e.target.value; if (e.target.id === "t") to = e.target.value; if (["f", "t"].includes(e.target.id)) r.innerHTML = render(); });
    onAct(r, {
      tab: (el) => { tab = Number(el.dataset.i); r.innerHTML = render(); },
      stok: async () => { await request("stok_tambahan", { from, to }); toast("Permintaan dikirim ke pendamping."); },
      move: async () => { const city = r.querySelector("#kota").value.trim(); if (!city) return toast("Isi kota tujuan."); await request("pindah", { city, service: r.querySelector("#lay").value, consentShare: r.querySelector("#izin").checked }); toast("Permintaan surat pindah terkirim."); ctx.go("#/pindah"); }
    });
  } };
}
