// Dasbor pendamping (layar lebar): tanda risiko, dampingan, permintaan, verifikasi poin, kode pendamping, dan detail dampingan.
import { APP } from "../config.js";
import { endSession } from "../session.js";
import { auth, signOut } from "../firebase.js";
import { db, doc, collection, query, where, setDoc, updateDoc, addDoc, list, sortBy, getProfile, listMeds, listConditions, listDoses, listItems, addItem, sendMessage, watchMessages, logAccess, uid, listMyChats, markChatRead } from "../store.js";
import { esc, onAct, toast, modal, $, logoSvg } from "../ui.js";
import { adherence, missedInARow, stockDays, ago, fmtDate, fmtShort, ymd, fmtTime, dueOn } from "../util.js";
import { medName } from "./parts.js";
import { COND, agenda } from "../care.js";
import { bpClass, gluClass } from "../risk.js";
import { POINT_ACTIONS } from "../defaults.js";
import { forgetPin } from "../lock.js";
import { conversationPreview } from "../chatdata.js";
import { staffBackground } from "../bg.js";
import { chats as chatState, onChange, setViewing, unread as unreadTotal } from "../chatmeta.js";

export function staffFrame(ctx, active, inner, cls = "") {
  document.body.classList.remove("has-nav");
  const L = [["#/staf", "Hari ini", "hari"], ["#/staf/pesan", "Pesan", "pesan"], ["#/staf/semua", "Semua dampingan", "semua"], ["#/staf/permintaan", "Permintaan", "permintaan"], ["#/staf/poin", "Verifikasi Poin Sehat", "poin"], ["#/staf/kode", "Kode pendamping", "kode"], ["#/staf/profil", "Profil & status online", "profil"], ["#/staf/ulasan", "Ulasan saya", "ulasan"], ["#/pengumuman", "Pengumuman", "pengumuman"], ["#/komunitas", "Komunitas (moderasi)", "komunitas"]];
  const A = ctx.isAdmin ? [["#/admin", "Admin: moderasi", "a-moderasi"], ["#/admin/pengguna", "Admin: pengguna", "a-pengguna"], ["#/admin/mitra", "Admin: mitra Premium", "a-mitra"], ["#/admin/tarif", "Admin: layanan & tarif", "a-tarif"], ["#/admin/keuangan", "Admin: keuangan", "a-keuangan"], ["#/admin/pengumuman", "Admin: pengumuman & push", "a-pengumuman"], ["#/admin/fasyankes", "Admin: layanan kesehatan", "a-fasyankes"], ["#/admin/pendamping", "Admin: pendamping", "a-pendamping"], ["#/admin/ulasan", "Admin: ulasan", "a-ulasan"], ["#/admin/sorotan", "Admin: sorotan beranda", "a-sorotan"], ["#/admin/konten", "Admin: konten", "a-konten"], ["#/admin/layanan", "Admin: layanan", "a-layanan"], ["#/admin/hadiah", "Admin: hadiah", "a-hadiah"], ["#/admin/instrumen", "Admin: instrumen skrining", "a-instrumen"], ["#/admin/laporan", "Laporan", "a-laporan"]] : [];
  const cur = [...L, ...A].find(([, , k]) => k === active);
  return `<div class="staff ${cls}"><div class="sbar"><button class="icon-btn" data-act="drawer" aria-label="Buka menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><b>${cur ? cur[1] : APP.name}</b><button type="button" class="icon-btn help-btn" data-help aria-label="Bantuan">?</button></div><div class="scrim"></div>
    <aside><div class="row" style="padding:0 6px 16px">${logoSvg(34)}<span><b>${APP.name}</b><br><span class="tiny" style="color:var(--accent-dark)">${ctx.isAdmin ? "Admin" : "Dasbor pendamping"}</span></span></div>
    ${[...L, ...A].map(([h, l, k]) => `<a href="${h}" ${k === active ? 'aria-current="page"' : ""}>${l}</a>`).join("")}
    <a href="#/privasi">Akun dan PIN</a><a href="#" data-act="logout">Keluar</a>
    <span class="tiny" style="margin-top:auto;padding-top:24px;color:var(--accent-dark)">${esc(ctx.profile.displayName || "")}${ctx.profile.org ? " · " + esc(ctx.profile.org) : ""}</span></aside>${inner}</div>`;
}
export function staffShell(ctx, active, title, body, sub = "") {
  return staffFrame(ctx, active, `<div class="content"><div class="between" style="flex-wrap:wrap;align-items:flex-start"><div style="min-width:0"><span class="small muted">${fmtDate(ymd(), true)}</span><h1 style="margin:0;font-size:24px">${title}</h1>${sub ? `<span class="small muted">${sub}</span>` : ""}</div>
    <span class="small muted" style="background:#fff;border:1px solid var(--line);padding:8px 12px;border-radius:10px">${active.startsWith("a-") ? "Admin tidak membuka catatan kesehatan pengguna" : "Hanya data yang diizinkan dampingan yang tampil"}</span></div>${body}</div>`);
}
export const staffLogout = { logout: async () => { await endSession(); } };

const mine = async (col, extra = []) => list(query(collection(db, col), where("companionId", "==", uid()), ...extra));

async function myCode(ctx) {
  const r = await list(query(collection(db, "companionCodes"), where("uid", "==", uid())));
  if (r[0]) return r[0];
  const c = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const data = { uid: uid(), name: ctx.profile.displayName || "Pendamping", org: ctx.profile.org || "", hours: ctx.profile.hours || "08.00–17.00", at: Date.now() };
  await setDoc(doc(db, "companionCodes", c), data); return { id: c, ...data };
}

async function riskOf(u) {
  const share = u.share || {}, out = { u, tags: [], adh7: null, stock: null };
  const [meds, doses, conds] = await Promise.all([share.stock ? listMeds(u.id).catch(() => []) : [], share.adherence ? listDoses(14, u.id).catch(() => []) : [], share.conditions ? listConditions(u.id).catch(() => []) : []]);
  const on = meds.filter((m) => m.id !== "preplen" && m.active !== false && !(m.endDate && m.endDate < ymd())), tb = conds.find((c) => c.id === "tb" && c.active !== false); out.pmo = !!tb?.pmo;
  let exp = 0, got = 0;
  if (share.adherence) for (const m of on) {
    const d = doses.filter((x) => x.kind === m.id), a = adherence(d, m, 7), row = missedInARow(d, m), n = medName(m.id, m); exp += a.expected; got += a.taken;
    if (m.cond === "tb" ? row >= 1 : row >= APP.clinical.missedInARowFlag) out.tags.push([m.cond === "tb" || row > 2 ? "danger" : "warn", `${n}: ${row} hari terlewat`]);
    else if (a.pct != null && a.pct < APP.clinical.adherenceFlagPct) out.tags.push(["warn", `${n}: kepatuhan turun`]);
  }
  if (exp) out.adh7 = Math.round((got / exp) * 100);
  for (const m of on) { const k = stockDays(m); if (k == null) continue; if (out.stock == null || k < out.stock) out.stock = k; if (k <= APP.clinical.stockCriticalDays) out.tags.push(["danger", `Stok ${medName(m.id, m)} kritis`]);
    if (m.nextPickupDate && m.nextPickupDate < ymd() && (Date.now() - new Date(m.nextPickupDate)) / 864e5 > 2) out.tags.push(["danger", "Kunjungan terlewat"]); }
  const late = agenda(conds).filter((e) => e.late && (Date.now() - new Date(e.date)) / 864e5 > 2); if (late.length) out.tags.push(["warn", `${late[0].t} terlewat`]);
  if (out.pmo) out.tags.push(["", "PMO TB"]);
  if (!u.lastSeen || (Date.now() - u.lastSeen) / 864e5 > APP.clinical.inactiveFlagDays) out.tags.push(["warn", `Tidak aktif ${u.lastSeen ? Math.round((Date.now() - u.lastSeen) / 864e5) + " hari" : ""}`]);
  return out;
}

export async function dasbor(ctx, [tab = "hari"]) {
  const code = await myCode(ctx);
  const people = sortBy(await list(query(collection(db, "users"), where("companionId", "==", uid()))), "lastSeen");
  if (tab === "kode") return { wide: true, html: staffShell(ctx, "kode", "Kode pendamping", `
      <section class="card" style="max-width:520px"><span class="small muted">Berikan kode ini kepada dampingan saat bertemu langsung. Mereka memasukkannya di Profil atau Chat.</span>
        <b style="font-size:40px;letter-spacing:.12em;color:var(--p-dark)">${esc(code.id)}</b>
        <form id="cf" class="stack"><div class="grid2"><input class="in" name="name" value="${esc(code.name)}" placeholder="Nama tampil"><input class="in" name="org" value="${esc(code.org)}" placeholder="Organisasi"></div><input class="in" name="hours" value="${esc(code.hours)}" placeholder="Jam layanan, contoh 08.00–17.00"><button class="btn">Simpan</button></form></section>`),
      mount(r) { onAct(r, staffLogout); $("#cf", r).onsubmit = async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await updateDoc(doc(db, "companionCodes", code.id), f); toast("Tersimpan."); }; } };

  if (tab === "profil" || tab === "ulasan") return companionTab(ctx, tab);
  if (tab === "permintaan") {
    const [reqs, books0, creqs] = await Promise.all([mine("requests"), mine("bookings"), mine("companionRequests", [where("status", "==", "baru")]).catch(() => [])]);
    const books = books0.filter((b) => !b.facilityId); // janji ke layanan yang punya akun dikelola layanan itu
    const name = (id) => esc(people.find((p) => p.id === id)?.displayName || "?");
    const T = { hivst: "Alat tes mandiri", notif_pasangan: "Notifikasi pasangan", stok_tambahan: "Stok obat tambahan", pindah: "Surat pindah layanan", diskriminasi: "Laporan diskriminasi" };
    const open = sortBy([...reqs.map((x) => ({ ...x, col: "requests" })), ...books.map((x) => ({ ...x, col: "bookings", type: "janji_" + x.purpose }))].filter((x) => x.status !== "selesai"), "at");
    const creqHtml = creqs.length ? `<h2>Permintaan didampingi (dari daftar pendamping)</h2>${creqs.map((q) => `<section class="card" style="gap:6px"><div class="between"><b>${esc(q.alias)}</b><span class="tiny muted">${ago(q.at)}</span></div>${q.note ? `<p class="small" style="margin:0">${esc(q.note)}</p>` : ""}
      <div class="row" style="gap:6px"><button class="btn sm" data-act="creq" data-id="${esc(q.id)}" data-s="diterima">Terima</button><button class="btn sm gray" data-act="creq" data-id="${esc(q.id)}" data-s="ditolak">Tolak</button></div></section>`).join("")}` : "";
    return { wide: true, html: staffShell(ctx, "permintaan", "Permintaan dampingan", `${creqHtml}<h2>Permintaan layanan</h2><div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:16%">Dampingan</th><th scope="col" style="width:20%">Jenis</th><th scope="col" style="width:34%">Rincian</th><th scope="col" style="width:12%">Masuk</th><th scope="col" style="width:18%">Status</th></tr></thead><tbody>
        ${open.map((x) => `<tr><th scope="row"><a href="#/dampingan/${esc(x.uid)}">${name(x.uid)}</a></th><td>${esc(T[x.type] || (x.col === "bookings" ? "Janji layanan" : x.type))}</td><td class="small">${esc([x.contact && "Kontak: " + x.contact, x.mode && "Mode: " + x.mode, x.delivery && "Pengiriman: " + x.delivery, x.city && "Kota: " + x.city, x.service, x.from && `Pergi ${x.from}–${x.to}`, x.where, x.text, x.serviceName, x.slotLabel, x.code && "Kode " + x.code].filter(Boolean).join(" · "))}</td><td>${ago(x.at)}</td>
          <td><select class="in" style="min-height:36px" data-col="${x.col}" data-id="${esc(x.id)}">${["baru", "diproses", "selesai"].map((s) => `<option ${x.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("") || `<tr><td colspan="5">Tidak ada permintaan terbuka.</td></tr>`}</tbody></table></div>
        <p class="small muted">Pesan tanpa nama untuk pasangan dikirim dari nomor layanan oleh petugas, tanpa menyebut nama dampingan.</p>`),
      mount(r) { onAct(r, { ...staffLogout, creq: async (el) => { let reply = "";
          if (el.dataset.s === "ditolak") { const v = await modal(`<form class="stack"><h2>Tolak permintaan</h2><textarea class="in" name="t" rows="2" maxlength="300" placeholder="Opsional: alasan atau saran pendamping lain"></textarea><div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button class="btn">Tolak</button></div></form>`); if (v == null || v === "") return; reply = v.t || ""; }
          await updateDoc(doc(db, "companionRequests", el.dataset.id), { status: el.dataset.s, decidedAt: Date.now(), ...(reply ? { reply: reply.slice(0, 300) } : {}) });
          import("../reminders.js").then((m) => m.notifyPeer("creq", el.dataset.id)); toast(el.dataset.s === "diterima" ? "Diterima. Pengguna akan terhubung saat membuka aplikasinya." : "Permintaan ditolak."); ctx.go(location.hash); } });
        r.addEventListener("change", async (e) => { const s = e.target.closest("select[data-col]"); if (!s) return; await updateDoc(doc(db, s.dataset.col, s.dataset.id), { status: s.value, handledBy: uid(), handledAt: Date.now() }); toast("Status diperbarui."); }); } };
  }

  if (tab === "poin") {
    const claims = sortBy((await mine("claims")).filter((c) => c.status === "menunggu"), "at");
    const name = (id) => esc(people.find((p) => p.id === id)?.displayName || "?");
    return { wide: true, html: staffShell(ctx, "poin", "Verifikasi Poin Sehat", `<p class="small muted">Setujui hanya jika kegiatan sudah dikonfirmasi layanan (kode rujukan cocok dengan catatan layanan).</p>
      <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:20%">Dampingan</th><th scope="col" style="width:30%">Kegiatan</th><th scope="col" style="width:20%">Bukti</th><th scope="col" style="width:12%">Masuk</th><th scope="col" style="width:18%">Aksi</th></tr></thead><tbody>
      ${claims.map((c) => `<tr><th scope="row">${name(c.uid)}</th><td>${esc(POINT_ACTIONS[c.action]?.label || c.action)} (+${POINT_ACTIONS[c.action]?.points || 0})</td><td>${esc(c.evidence)}</td><td>${ago(c.at)}</td><td><div class="row"><button class="btn sm" data-act="ok" data-id="${esc(c.id)}" data-a="${esc(c.action)}">Setujui</button><button class="btn sm gray" data-act="no" data-id="${esc(c.id)}">Tolak</button></div></td></tr>`).join("") || `<tr><td colspan="5">Tidak ada klaim menunggu.</td></tr>`}</tbody></table></div>`),
      mount(r) { onAct(r, { ...staffLogout,
        ok: async (el) => { await updateDoc(doc(db, "claims", el.dataset.id), { status: "disetujui", points: POINT_ACTIONS[el.dataset.a]?.points || 0, reviewer: uid(), reviewerName: ctx.profile.displayName || "", reviewedAt: Date.now() }); ctx.go("#/staf/poin"); },
        no: async (el) => { await updateDoc(doc(db, "claims", el.dataset.id), { status: "ditolak", reviewer: uid(), reviewedAt: Date.now() }); ctx.go("#/staf/poin"); } }); } };
  }

  const [risks, flags, chatList] = await Promise.all([Promise.all(people.map(riskOf)), mine("flags", [where("resolved", "==", false)]), listMyChats()]);
  const chatBy = { ...Object.fromEntries(chatList.map((c) => [c.id, c])), ...chatState() };
  let unreadTotal = 0;
  for (const r of risks) {
    const c = chatBy[r.u.id]; r.chat = c; r.unread = c?.staffUnread || 0; unreadTotal += r.unread;
    const prio = c && (c.priorityAt || 0) > (c.staffReadAt || 0);
    if (prio) r.tags.unshift(["danger", "Minta bantuan lewat chat"]);
    else if (r.unread) r.tags.unshift(["warn", `${r.unread} pesan belum dibaca`]);
    r.prio = prio;
    r.pv = c ? await conversationPreview(r.u.id, c).catch(() => "") : "";
  }
  for (const f of flags) { const r = risks.find((x) => x.u.id === f.uid); if (r) r.tags.unshift([f.level === "merah" ? "danger" : "warn", f.type.replace(/_/g, " ")]); }
  const shown = tab === "semua" ? risks : risks.filter((r) => r.tags.some((t) => t[0]));
  const score = (r) => (r.prio ? 100 : 0) + r.tags.filter((t) => t[0] === "danger").length * 10 + (r.unread ? 5 : 0) + r.tags.length;
  shown.sort((a, b) => score(b) - score(a) || (b.chat?.lastAt || 0) - (a.chat?.lastAt || 0));
  const avg = risks.filter((r) => r.adh7 != null); const avgPct = avg.length ? Math.round(avg.reduce((s, r) => s + r.adh7, 0) / avg.length) : null;
  return { wide: true, html: staffShell(ctx, tab === "semua" ? "semua" : "hari", tab === "semua" ? "Semua dampingan" : `Selamat bertugas, ${esc(ctx.profile.displayName || "")}`, `
    <div class="kpis"><div class="kpi"><span class="small muted">Dampingan aktif</span><b>${people.length}</b><span class="tiny muted">Kode pendamping: ${esc(code.id)}</span></div>
      <div class="kpi" style="background:var(--danger-bg);border-color:var(--danger-line)"><span class="small" style="color:var(--danger-ink)">Perlu dihubungi</span><b style="color:var(--danger-ink)">${risks.filter((r) => r.tags.some((t) => t[0])).length}</b><span class="tiny" style="color:var(--danger-ink)">${flags.length} tanda dari aplikasi</span></div>
      <div class="kpi"><span class="small muted">Rata-rata kepatuhan 7 hari</span><b>${avgPct ?? "–"}${avgPct != null ? "%" : ""}</b><span class="tiny muted">dari ${avg.length} dampingan yang mengizinkan</span></div>
      <div class="kpi"${unreadTotal ? ' style="border-color:var(--p);background:var(--p-tint)"' : ""}><span class="small muted">Pesan belum dibaca</span><b style="color:var(--p-dark)">${unreadTotal}</b><span class="tiny muted">dari ${risks.filter((r) => r.unread).length} dampingan</span></div></div>
    ${"Notification" in window && Notification.permission === "default" ? `<section class="card soft" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap"><span class="small">Aktifkan notifikasi agar tahu ada pesan masuk saat tab ini tidak sedang dilihat. Isi pesan tidak ditampilkan.</span><button class="btn sm" data-act="notif">Aktifkan notifikasi</button></section>` : ""}
    <h2>${tab === "semua" ? "Daftar dampingan" : "Perlu dihubungi hari ini"}</h2>
    <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:15%">Dampingan</th><th scope="col" style="width:27%">Tanda</th><th scope="col" style="width:20%">Pesan terakhir</th><th scope="col" style="width:10%">Kepatuhan 7 hari</th><th scope="col" style="width:9%">Stok obat</th><th scope="col" style="width:10%">Aktif terakhir</th><th scope="col" style="width:9%">Aksi</th></tr></thead><tbody>
    ${shown.map((r) => `<tr class="${r.unread ? "unread-row" : ""}"><th scope="row">${esc(r.u.displayName || r.u.alias)}</th><td>${r.tags.map(([c, t]) => `<span class="badge ${c}" style="margin:2px">${esc(t)}</span>`).join("") || `<span class="small muted">Stabil</span>`}</td>
      <td class="small">${r.chat?.lastAt ? `<span style="${r.unread ? "font-weight:700" : ""}">${r.chat.lastFrom === "user" ? "" : "Kamu: "}${esc(r.pv || "")}</span><br><span class="tiny muted">${ago(r.chat.lastAt)}</span>` : `<span class="muted">-</span>`}</td><td>${r.adh7 != null ? r.adh7 + "%" : "–"}</td><td>${r.stock != null ? r.stock + " hari" : "–"}</td><td>${ago(r.u.lastSeen)}</td><td><div class="row" style="gap:6px;flex-wrap:wrap"><a class="btn sm" href="#/staf/pesan/${esc(r.u.id)}">${r.unread ? "Balas" : "Chat"}</a><a class="btn sm gray" href="#/dampingan/${esc(r.u.id)}">Data</a></div></td></tr>`).join("") || `<tr><td colspan="7">${tab === "semua" ? "Belum ada dampingan. Bagikan kode pendamping." : "Tidak ada yang perlu dihubungi. Semua stabil."}</td></tr>`}</tbody></table></div>`),
    mount(r) { staffBackground(ctx); onAct(r, { ...staffLogout, notif: async () => { const v = await Notification.requestPermission(); toast(v === "granted" ? "Notifikasi aktif." : "Notifikasi tidak diizinkan."); ctx.go(location.hash); } });
      // Muat ulang daftar saat ada pesan baru, agar dampingan yang menunggu balasan naik ke atas.
      let lastTotal = unreadTotal;
      ctx.cleanup.push(onChange((st) => { if (st.total !== lastTotal) { lastTotal = st.total; ctx.go(location.hash); } })); } };
}

export async function dampingan(ctx, [id]) {
  const u = await getProfile(id).catch(() => null); if (!u || u.companionId !== uid()) { toast("Hanya pendamping yang ditunjuk pengguna ini yang bisa membuka datanya."); ctx.go("#/staf"); return null; }
  logAccess(id, "membuka data dampingan", ctx.profile.displayName || "Pendamping").catch(() => {});
  const share = u.share || {}; const safe = (p) => p.catch(() => null);
  const [meds0, conds, meas, doses, labs, sym, scr, flags] = await Promise.all([share.stock ? safe(listMeds(id)) : null, share.conditions ? safe(listConditions(id)) : null, share.measures ? safe(listItems("measures", id)) : null, share.adherence ? safe(listDoses(30, id)) : null, share.lab ? safe(listItems("labs", id)) : null, share.symptoms ? safe(listItems("symptoms", id)) : null, share.screenings ? safe(listItems("screenings", id)) : null,
    list(query(collection(db, "flags"), where("companionId", "==", uid()), where("uid", "==", id), where("resolved", "==", false))).catch(() => [])]);
  const meds = (meds0 || []).filter((m) => m.id !== "preplen" && m.active !== false), arv = meds.find((m) => m.id === "arv") || meds[0] || null, adh = (m) => (doses ? adherence(doses.filter((d) => d.kind === m.id), m, 30) : null), a = arv ? adh(arv) : null, ag = agenda(conds || []);
  const today = (m) => (!doses || !dueOn(m, ymd()) ? "" : (m.times || []).every((_, i) => doses.some((d) => d.kind === m.id && d.date === ymd() && d.slot === i && d.status !== "terlewat")) ? "hari ini sudah" : "hari ini belum");
  const panel = (t, ok, body) => `<section class="card"><b>${t}</b>${ok ? body : `<span class="small muted">Tidak dibagikan oleh dampingan.</span>`}</section>`;
  return { wide: true, html: staffShell(ctx, "semua", esc(u.displayName || u.alias), `
    <div class="kpis"><div class="kpi"><span class="small muted">Status</span><b style="font-size:18px">${esc({ positif: "Dalam pengobatan", negatif: "Tetap negatif", tidak_tahu: "Belum tahu status", baru: "Baru tahu status" }[u.hivStatus] || "Pengguna umum")}</b><span class="tiny muted">${esc(u.city || "")}</span></div>
      <div class="kpi"><span class="small muted">Kepatuhan 30 hari</span><b>${a?.pct ?? "–"}${a?.pct != null ? "%" : ""}</b></div><div class="kpi"><span class="small muted">Stok obat</span><b>${arv ? stockDays(arv) + " hari" : "–"}</b></div><div class="kpi"><span class="small muted">Aktif terakhir</span><b style="font-size:18px">${ago(u.lastSeen)}</b></div></div>
    ${flags.length ? `<section class="card danger"><b>Tanda terbuka</b>${flags.map((f) => `<div class="between small"><span>${esc(f.type.replace(/_/g, " "))}${f.note ? " · " + esc(f.note) : ""} · ${ago(f.at)}</span><button class="btn sm gray" data-act="resolve" data-id="${esc(f.id)}">Tandai selesai</button></div>`).join("")}</section>` : ""}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:14px">
      ${panel("Obat dan kunjungan", !!share.stock, (meds.map((m) => { const x = adh(m); return `<div class="between small"><span><b>${esc(medName(m.id, m))}</b> · ${esc((m.times || []).join(", "))}<br><span class="muted">${[x?.pct != null ? `patuh ${x.pct}% (${x.missed} terlewat)` : "", today(m), stockDays(m) != null ? `stok ${stockDays(m)} hari` : ""].filter(Boolean).join(" · ")}</span></span></div>`; }).join("") || `<span class="small muted">Belum ada data obat.</span>`) + (arv?.nextPickup ? `<span class="small">Ambil obat berikutnya: ${esc(arv.nextPickup)}</span>` : "") + `<button class="btn sm gray" data-act="visit">Catat kunjungan</button>`)}
      ${panel("Diagnosis dan rencana", !!share.conditions, (conds || []).filter((c) => c.active !== false && COND[c.id]).map((c) => { const e = ag.find((x) => x.code === c.id); return `<div class="small"><b>${COND[c.id].name}</b>${c.pmo ? ` <span class="badge">Kamu PMO</span>` : ""}<br><span class="muted">${COND[c.id].stages?.find(([k]) => k === c.stage)?.[1] || ""}${e ? ` · ${e.t} ${fmtDate(e.date)}${e.late ? " (terlewat)" : ""}` : ""}</span></div>`; }).join("") || `<span class="small muted">Belum ada.</span>`)}
      ${panel("Tensi, gula, dan berat", !!share.measures, (meas || []).slice(0, 6).map((m) => { const w = m.t === "td" ? bpClass(m.s, m.d)[1] : m.t === "gula" ? gluClass(m.v, m.ctx)[1] : "good"; return `<div class="between small"><span>${{ td: `Tensi <b>${m.s}/${m.d}</b>`, gula: `Gula <b>${m.v}${m.ctx === "a1c" ? "% (HbA1c)" : " mg/dL"}</b>`, bb: `Berat <b>${m.kg} kg</b>`, lemak: `LDL <b>${m.ldl || "–"}</b> · total <b>${m.tc || "–"}</b>` }[m.t] || ""}${w === "critical" || w === "serious" ? ` <span class="badge ${w === "critical" ? "danger" : "warn"}">tinggi</span>` : ""}</span><span class="muted">${m.date ? fmtShort(m.date) : ""}</span></div>`; }).join("") || `<span class="small muted">Tidak ada.</span>`)}
      ${panel("Hasil lab", !!share.lab, (labs || []).slice(0, 6).map((l) => `<div class="between small"><span>${esc(l.type)} · ${fmtDate(l.date)}</span><b>${l.undetectable ? "Tidak terdeteksi" : esc(l.value)}</b></div>`).join("") + `<button class="btn sm gray" data-act="lab">Tambah hasil lab</button>`)}
      ${panel("Keluhan 30 hari", !!share.symptoms, (sym || []).slice(0, 6).map((s) => `<div class="between small"><span>${esc((s.items || []).join(", "))} · ${esc(s.level)}</span><span class="muted">${fmtShort(ymd(new Date(s.at)))}</span></div>`).join("") || `<span class="small muted">Tidak ada.</span>`)}
      ${panel("Skrining", !!share.screenings, (scr || []).slice(0, 6).map((s) => `<div class="between small"><span>${esc(s.type === "instrumen" ? s.title : s.type)}${s.band?.label ? " · " + esc(s.band.label) : ""}${s.score != null ? " · skor " + s.score : ""}${s.level ? " · " + esc(s.level) : ""}${s.positive ? " · perlu tindak lanjut" : ""}</span><span class="muted">${fmtShort(ymd(new Date(s.at)))}</span></div>`).join("") || `<span class="small muted">Tidak ada.</span>`)}
      <section class="card"><b>Beri Poin Sehat terverifikasi</b><select class="in" id="pa">${Object.entries(POINT_ACTIONS).map(([k, v]) => `<option value="${k}">${v.label} (+${v.points})</option>`).join("")}</select><input class="in" id="pe" placeholder="Kode rujukan / catatan layanan"><button class="btn sm" data-act="points">Berikan poin</button></section>
    </div>
    <a class="card link" href="#/staf/pesan/${esc(id)}" style="flex-direction:row;align-items:center"><span class="flex1"><b>Chat dengan ${esc(u.displayName || u.alias || "dampingan")}</b><br><span class="small muted">Terenkripsi end-to-end</span></span><span class="btn sm">Buka chat</span></a>`, `Dampingan sejak ${u.createdAt ? fmtDate(ymd(new Date(u.createdAt))) : "-"}`),
    mount(r) {
      onAct(r, { ...staffLogout,
        resolve: async (el) => { await updateDoc(doc(db, "flags", el.dataset.id), { resolved: true, resolvedBy: uid(), resolvedAt: Date.now() }); ctx.go(`#/dampingan/${id}`); },
        points: async () => { const a = $("#pa", r).value; await addDoc(collection(db, "claims"), { uid: id, companionId: uid(), action: a, evidence: $("#pe", r).value.slice(0, 40), status: "disetujui", points: POINT_ACTIONS[a].points, reviewer: uid(), reviewerName: ctx.profile.displayName || "", reviewedAt: Date.now(), at: Date.now() }); toast("Poin diberikan."); },
        lab: async () => { const v = await modal(`<form class="stack"><h2>Tambah hasil lab</h2><select class="in" name="type"><option value="vl">Viral load</option><option value="cd4">CD4</option><option value="hbsag">Hepatitis B</option><option value="hcv">Hepatitis C</option><option value="sifilis">Sifilis</option><option value="dahak">Dahak TB</option></select><input class="in" type="date" name="date" required><input class="in" name="value" placeholder="Hasil"><label class="row small"><input type="checkbox" name="und" value="1"> Tidak terdeteksi</label><button class="btn" data-val="__form">Simpan</button></form>`);
          if (v) { await addItem("labs", { type: v.type, date: v.date, value: v.value || "", undetectable: v.und === "1" }, id); toast("Tersimpan."); ctx.go(`#/dampingan/${id}`); } },
        visit: async () => { const v = await modal(`<form class="stack"><h2>Catat kunjungan</h2><select class="in" name="type"><option value="ambil_obat">Ambil obat</option><option value="konsultasi">Konsultasi</option><option value="lab">Cek lab</option></select><input class="in" type="date" name="date" required><input class="in" name="note" placeholder="Catatan singkat"><button class="btn" data-val="__form">Simpan</button></form>`);
          if (v) { await addItem("visits", v, id); toast("Tersimpan."); } }
      });
    } };
}

// ---------- profil di daftar pendamping & ulasan ----------
async function companionTab(ctx, tab) {
  const { getDoc } = await import("../firebase.js");
  const R = await import("../rating.js"), C = await import("./companions.js");
  const snap = await getDoc(doc(db, "companions", uid())).catch(() => null), c = snap?.exists() ? snap.data() : null;
  if (tab === "ulasan") {
    const [rts, notes] = await Promise.all([R.ratingsForTarget(uid()), R.notesForTarget(uid())]); const sum = R.summarize(rts.filter((x) => !x.hidden));
    return { wide: true, html: staffShell(ctx, "ulasan", "Ulasan saya", `<div class="kpis"><div class="kpi"><span class="small muted">Rata-rata</span><b>${sum.n ? sum.avg.toFixed(1) : "–"}</b><span>${R.stars(sum.avg)}</span><span class="tiny muted">${sum.n} penilaian dampingan</span></div><div class="kpi"><span class="small muted">Sering disebut</span><span class="small">${sum.tags.slice(0, 5).map(([t, n]) => `${esc(t)} (${n})`).join("<br>") || "-"}</span></div></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:14px;align-items:start"><section class="card"><b>Ulasan</b>${R.reviewList(rts, { max: 60, reply: true })}</section><section class="card"><b>Saran pribadi</b>${notes.map((n) => `<div class="card soft small">${esc(n.text)}<span class="tiny muted">${ago(n.at)}</span></div>`).join("") || `<p class="small muted">Belum ada saran.</p>`}</section></div>`),
      mount(r) { onAct(r, { ...staffLogout, reply: async (el) => { const v = await modal(`<form class="stack"><h2>Balas ulasan</h2><textarea class="in" name="t" rows="3" maxlength="500" required></textarea><div class="grid2"><button type="button" class="btn gray" data-val="">Batal</button><button class="btn">Kirim</button></div></form>`); if (!v?.t) return; await updateDoc(doc(db, "ratings", el.dataset.id), { reply: v.t.trim().slice(0, 500), replyAt: Date.now() }); ctx.go(location.hash); } }); } };
  }
  if (!c) return { wide: true, html: staffShell(ctx, "profil", "Profil di daftar pendamping", `<section class="card soft" style="max-width:620px"><p class="small">Akunmu belum terdaftar di daftar pendamping yang bisa dipilih pengguna. Dampingan tetap bisa terhubung lewat <a href="#/staf/kode">kode pendamping</a>. Untuk masuk daftar, minta admin mengaktifkannya di Admin → Pendamping.</p></section>`), mount(r) { onAct(r, staffLogout); } };
  const on = C.isOnline(c) && localStorage.getItem("t_comp_off") !== "1";
  return { wide: true, html: staffShell(ctx, "profil", "Profil & status online", `
    <section class="card" style="max-width:620px;flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px"><span><b>${on ? "Kamu tampil online" : "Kamu tampil offline"}</b><br><span class="small muted">Status online tampil di daftar pendamping saat aplikasi ini terbuka.</span></span><button class="btn ${on ? "gray" : ""}" data-act="online" data-on="${on ? 0 : 1}">${on ? "Tampil offline" : "Tampil online"}</button></section>
    <form id="pf" class="card stack" style="max-width:620px;gap:10px">
      <div class="fld"><label class="small" for="s_name"><b>Nama tampil</b></label><input class="in" id="s_name" name="name" value="${esc(c.name || "")}" required></div>
      <div class="grid2"><div class="fld"><label class="small" for="s_org"><b>Organisasi</b></label><input class="in" id="s_org" name="org" value="${esc(c.org || "")}"></div><div class="fld"><label class="small" for="s_city"><b>Kota</b></label><input class="in" id="s_city" name="city" value="${esc(c.city || "")}"></div></div>
      <div class="grid2"><div class="fld"><label class="small" for="s_langs"><b>Bahasa</b></label><input class="in" id="s_langs" name="langs" value="${esc((c.langs || []).join(", "))}"></div><div class="fld"><label class="small" for="s_hours"><b>Jam bisa dihubungi</b></label><input class="in" id="s_hours" name="hours" value="${esc(c.hours || "")}"></div></div>
      <div class="fld"><label class="small" for="s_bio"><b>Perkenalan</b></label><textarea class="in" id="s_bio" name="bio" rows="3" maxlength="400">${esc(c.bio || "")}</textarea></div>
      <div class="fld"><span class="small"><b>Fokus</b></span><div class="chips">${C.FOCUS.map(([k, l]) => `<label class="chip" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" name="focus" value="${k}" ${(c.focus || []).includes(k) ? "checked" : ""}>${esc(l)}</label>`).join("")}</div></div>
      <label class="row small" style="gap:8px"><input type="checkbox" name="listed" ${c.listed !== false ? "checked" : ""}> Tampilkan saya di daftar pendamping</label>
      <label class="row small" style="gap:8px"><input type="checkbox" name="full" ${c.full ? "checked" : ""}> Kuota penuh (tidak menerima permintaan baru)</label>
      <button class="btn">Simpan</button></form>`),
    mount(r) { onAct(r, { ...staffLogout, online: async (el) => { await C.setCompanionOnline(el.dataset.on === "1"); ctx.go(location.hash); } });
      $("#pf", r).onsubmit = async (e) => { e.preventDefault(); const fd = new FormData(e.target), f = Object.fromEntries(fd);
        await updateDoc(doc(db, "companions", uid()), { name: f.name.slice(0, 60), org: f.org.slice(0, 80), city: f.city.slice(0, 60), langs: f.langs.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 8), hours: f.hours.slice(0, 80), bio: f.bio.slice(0, 400), focus: fd.getAll("focus").slice(0, 11), listed: !!f.listed, full: !!f.full }); toast("Profil tersimpan."); }; } };
}
