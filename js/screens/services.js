// Navigator layanan: direktori (dikelola admin), filter kebutuhan, peta, telepon, buat janji.
import { listServices, addBooking } from "../store.js";
import { page, esc, onAct, chips, toast, modal } from "../ui.js";
import { code, ymd, addDays, fmtDate } from "../util.js";
import { APP } from "../config.js";

const F = [["tes", "Tes HIV"], ["prep", "PrEP"], ["pep", "PEP"], ["arv", "ARV"], ["ims", "IMS"], ["tb", "TB"], ["kia", "Kehamilan"], ["psikolog", "Psikolog"], ["hukum", "Bantuan hukum"], ["lass", "Alat suntik steril"], ["ptrm", "Metadon"], ["kondom", "Kondom"], ["igd", "IGD 24 jam"]];

export async function layanan(ctx, [filter]) {
  const all = await listServices(); let f = F.some(([k]) => k === filter) ? filter : "", q = "";
  const city = (ctx.profile.city || "").toLowerCase();
  const view = () => all.filter((s) => (!f || (s.tags || []).includes(f) || (f === "igd" && /igd|24 jam/i.test(s.hours || ""))) && (!q || `${s.name} ${s.city} ${s.address}`.toLowerCase().includes(q)))
    .sort((a, b) => (String(b.city).toLowerCase() === city) - (String(a.city).toLowerCase() === city) || (b.friendly ? 1 : 0) - (a.friendly ? 1 : 0));
  const render = () => page({ title: "Cari layanan", nav: "layanan", body: `
    <label class="sr" for="cari">Cari layanan</label><input class="in" id="cari" placeholder="Cari nama atau kota${ctx.profile.city ? " (" + esc(ctx.profile.city) + ")" : ""}" value="${esc(q)}">
    <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px">${chips("f", [["", "Semua"], ...F], f)}</div>
    ${view().map((s) => `<section class="card"><div class="between"><b>${esc(s.name)}</b><span class="tiny muted">${esc(s.type || "")}</span></div>
      <div class="chips">${s.friendly ? `<span class="badge good">Ramah komunitas</span>` : ""}${(s.tags || []).slice(0, 5).map((t) => `<span class="badge gray">${esc(F.find((x) => x[0] === t)?.[1] || t)}</span>`).join("")}</div>
      <span class="small muted">${esc(s.address || "")}${s.city ? ", " + esc(s.city) : ""} · ${esc(s.hours || "")}</span>
      <div class="grid3"><button class="btn sm" data-act="book" data-id="${esc(s.id)}">Buat janji</button>
        <a class="btn sm gray" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name} ${s.address || ""} ${s.city || ""}`)}">Arah</a>
        ${s.phone ? `<a class="btn sm gray" href="tel:${esc(s.phone)}">Telepon</a>` : `<span></span>`}</div></section>`).join("") || `<p class="small muted">Tidak ada layanan yang cocok. Admin dapat menambah data layanan.</p>`}
    <a class="card soft link" href="#/chat"><b style="color:var(--p-ink)">Tanya tenaga kesehatan</b><span class="small" style="color:var(--p-ink)">Teruskan pertanyaanmu lewat pendamping</span></a>
    <p class="tiny muted" style="text-align:center">Darurat medis: ${APP.emergencyNumber}</p>` });
  return { html: render(), mount(r) {
    r.addEventListener("click", (e) => { const b = e.target.closest('[data-pick="f"]'); if (b) { f = b.dataset.val; r.innerHTML = render(); } });
    r.addEventListener("input", (e) => { if (e.target.id === "cari") { q = e.target.value.toLowerCase(); const pos = e.target.selectionStart; r.innerHTML = render(); const i = r.querySelector("#cari"); i.focus(); i.setSelectionRange(pos, pos); } });
    onAct(r, { book: async (el) => { const s = all.find((x) => x.id === el.dataset.id);
      const v = await modal(`<form class="stack"><h2>Buat janji di ${esc(s.name)}</h2><div class="field"><label class="lbl">Keperluan</label><select class="in" name="purpose">${F.filter(([k]) => (s.tags || []).includes(k)).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}<option value="lain">Lainnya</option></select></div>
        <div class="field"><label class="lbl">Tanggal</label><input class="in" type="date" name="date" min="${ymd(addDays(new Date(), 1))}" required></div><div class="field"><label class="lbl">Waktu</label><select class="in" name="time"><option>Pagi</option><option>Siang</option><option>Sore</option></select></div><button class="btn" data-val="__form">Buat janji</button></form>`);
      if (!v) return; const c = "TMN-" + code(4); await addBooking({ purpose: v.purpose === "tes" ? "tes" : v.purpose, serviceId: s.id, serviceName: s.name, date: v.date, slotLabel: `${fmtDate(v.date, true)} · ${v.time}`, code: c });
      await modal(`<h2>Janji dibuat</h2><p>Kode rujukan: <b style="letter-spacing:.08em">${c}</b></p><p class="small muted">Tunjukkan kode di loket. Petugas tidak perlu tahu alasanmu.</p><button class="btn" data-val="ok">Oke</button>`); } });
  } };
}
