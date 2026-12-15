// Dasbor pendamping (layar lebar): tanda risiko, dampingan, permintaan, verifikasi poin, kode pendamping, dan detail dampingan.
import { APP } from "../config.js";
import { auth, signOut } from "../firebase.js";
import { db, doc, collection, query, where, setDoc, updateDoc, addDoc, list, sortBy, getProfile, getMed, listDoses, listItems, addItem, sendMessage, watchMessages, logAccess, uid, listMyChats, markChatRead } from "../store.js";
import { esc, onAct, toast, modal, $ } from "../ui.js";
import { adherence, missedInARow, stockDays, ago, fmtDate, fmtShort, ymd, fmtTime } from "../util.js";
import { POINT_ACTIONS } from "../defaults.js";
import { forgetPin } from "../lock.js";
import { chats as chatState, onChange, setViewing } from "../chatmeta.js";

export function staffShell(ctx, active, title, body, sub = "") {
  document.body.classList.remove("has-nav");
  const L = [["#/staf", "Hari ini", "hari"], ["#/staf/semua", "Semua dampingan", "semua"], ["#/staf/permintaan", "Permintaan", "permintaan"], ["#/staf/poin", "Verifikasi Poin Sehat", "poin"], ["#/staf/kode", "Kode pendamping", "kode"]];
  const A = ctx.isAdmin ? [["#/admin", "Admin: moderasi", "a-moderasi"], ["#/admin/pengguna", "Admin: pengguna", "a-pengguna"], ["#/admin/konten", "Admin: konten", "a-konten"], ["#/admin/layanan", "Admin: layanan", "a-layanan"], ["#/admin/hadiah", "Admin: hadiah", "a-hadiah"], ["#/admin/laporan", "Laporan Dinkes", "a-laporan"]] : [];
  return `<div class="staff"><aside><div class="row" style="padding-bottom:16px"><div class="logo-mark" style="transform:scale(.6);margin:-10px"></div><span><b>${APP.name}</b><br><span class="tiny" style="color:var(--accent-dark)">${ctx.isAdmin ? "Admin" : "Dasbor pendamping"}</span></span></div>
    ${[...L, ...A].map(([h, l, k]) => `<a href="${h}" ${k === active ? 'aria-current="page"' : ""}>${l}</a>`).join("")}
    <a href="#/privasi">Akun dan PIN</a><a href="#" data-act="logout">Keluar</a>
    <span class="tiny" style="margin-top:auto;padding-top:24px;color:var(--accent-dark)">${esc(ctx.profile.displayName || "")}${ctx.profile.org ? " · " + esc(ctx.profile.org) : ""}</span></aside>
    <div class="content"><div class="between" style="flex-wrap:wrap"><div><span class="small muted">${fmtDate(ymd(), true)}</span><h1 style="margin:0;font-size:24px">${title}</h1>${sub ? `<span class="small muted">${sub}</span>` : ""}</div>
    <span class="small muted" style="background:#fff;border:1px solid var(--line);padding:8px 12px;border-radius:10px">${active.startsWith("a-") ? "Admin tidak membuka catatan kesehatan pengguna" : "Hanya data yang diizinkan dampingan yang tampil"}</span></div>${body}</div></div>`;
}
export const staffLogout = { logout: async () => { forgetPin(); await signOut(auth); } };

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
  const [arv, doses] = await Promise.all([share.stock ? getMed("arv", u.id).catch(() => null) : null, share.adherence ? listDoses(14, u.id).catch(() => []) : []]);
  if (share.adherence && arv) {
    const d = doses.filter((x) => x.kind === "arv"); const a = adherence(d, arv, 7); out.adh7 = a.pct;
    const row = missedInARow(d, arv); if (row >= APP.clinical.missedInARowFlag) out.tags.push(["danger", `${row} dosis terlewat`]);
    if (a.pct != null && a.pct < APP.clinical.adherenceFlagPct) out.tags.push(["warn", "Kepatuhan turun"]);
  }
  if (arv) { out.stock = stockDays(arv); if (out.stock != null && out.stock <= APP.clinical.stockCriticalDays) out.tags.push(["danger", "Stok kritis"]);
    if (arv.nextPickupDate && arv.nextPickupDate < ymd() && (Date.now() - new Date(arv.nextPickupDate)) / 864e5 > 2) out.tags.push(["danger", "Kunjungan terlewat"]); }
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

  if (tab === "permintaan") {
    const [reqs, books] = await Promise.all([mine("requests"), mine("bookings")]);
    const name = (id) => esc(people.find((p) => p.id === id)?.displayName || "?");
    const T = { hivst: "Alat tes mandiri", notif_pasangan: "Notifikasi pasangan", stok_tambahan: "Stok obat tambahan", pindah: "Surat pindah layanan", diskriminasi: "Laporan diskriminasi" };
    const open = sortBy([...reqs.map((x) => ({ ...x, col: "requests" })), ...books.map((x) => ({ ...x, col: "bookings", type: "janji_" + x.purpose }))].filter((x) => x.status !== "selesai"), "at");
    return { wide: true, html: staffShell(ctx, "permintaan", "Permintaan dampingan", `<div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:16%">Dampingan</th><th scope="col" style="width:20%">Jenis</th><th scope="col" style="width:34%">Rincian</th><th scope="col" style="width:12%">Masuk</th><th scope="col" style="width:18%">Status</th></tr></thead><tbody>
        ${open.map((x) => `<tr><th scope="row"><a href="#/dampingan/${esc(x.uid)}">${name(x.uid)}</a></th><td>${esc(T[x.type] || (x.col === "bookings" ? "Janji layanan" : x.type))}</td><td class="small">${esc([x.contact && "Kontak: " + x.contact, x.mode && "Mode: " + x.mode, x.delivery && "Pengiriman: " + x.delivery, x.city && "Kota: " + x.city, x.service, x.from && `Pergi ${x.from}–${x.to}`, x.where, x.text, x.serviceName, x.slotLabel, x.code && "Kode " + x.code].filter(Boolean).join(" · "))}</td><td>${ago(x.at)}</td>
          <td><select class="in" style="min-height:36px" data-col="${x.col}" data-id="${esc(x.id)}">${["baru", "diproses", "selesai"].map((s) => `<option ${x.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td></tr>`).join("") || `<tr><td colspan="5">Tidak ada permintaan terbuka.</td></tr>`}</tbody></table></div>
        <p class="small muted">Pesan tanpa nama untuk pasangan dikirim dari nomor layanan oleh petugas, tanpa menyebut nama dampingan.</p>`),
      mount(r) { onAct(r, staffLogout); r.addEventListener("change", async (e) => { const s = e.target.closest("select[data-col]"); if (!s) return; await updateDoc(doc(db, s.dataset.col, s.dataset.id), { status: s.value, handledBy: uid(), handledAt: Date.now() }); toast("Status diperbarui."); }); } };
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
  }
  for (const f of flags) { const r = risks.find((x) => x.u.id === f.uid); if (r) r.tags.unshift([f.level === "merah" ? "danger" : "warn", f.type.replace(/_/g, " ")]); }
  const shown = tab === "semua" ? risks : risks.filter((r) => r.tags.length);
  const score = (r) => (r.prio ? 100 : 0) + r.tags.filter((t) => t[0] === "danger").length * 10 + (r.unread ? 5 : 0) + r.tags.length;
  shown.sort((a, b) => score(b) - score(a) || (b.chat?.lastAt || 0) - (a.chat?.lastAt || 0));
  const avg = risks.filter((r) => r.adh7 != null); const avgPct = avg.length ? Math.round(avg.reduce((s, r) => s + r.adh7, 0) / avg.length) : null;
  return { wide: true, html: staffShell(ctx, tab === "semua" ? "semua" : "hari", tab === "semua" ? "Semua dampingan" : `Selamat bertugas, ${esc(ctx.profile.displayName || "")}`, `
    <div class="kpis"><div class="kpi"><span class="small muted">Dampingan aktif</span><b>${people.length}</b><span class="tiny muted">Kode pendamping: ${esc(code.id)}</span></div>
      <div class="kpi" style="background:var(--danger-bg);border-color:var(--danger-line)"><span class="small" style="color:var(--danger-ink)">Perlu dihubungi</span><b style="color:var(--danger-ink)">${risks.filter((r) => r.tags.length).length}</b><span class="tiny" style="color:var(--danger-ink)">${flags.length} tanda dari aplikasi</span></div>
      <div class="kpi"><span class="small muted">Rata-rata kepatuhan 7 hari</span><b>${avgPct ?? "–"}${avgPct != null ? "%" : ""}</b><span class="tiny muted">dari ${avg.length} dampingan yang mengizinkan</span></div>
      <div class="kpi"${unreadTotal ? ' style="border-color:var(--p);background:var(--p-tint)"' : ""}><span class="small muted">Pesan belum dibaca</span><b style="color:var(--p-dark)">${unreadTotal}</b><span class="tiny muted">dari ${risks.filter((r) => r.unread).length} dampingan</span></div></div>
    ${"Notification" in window && Notification.permission === "default" ? `<section class="card soft" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap"><span class="small">Aktifkan notifikasi agar tahu ada pesan masuk saat tab ini tidak sedang dilihat. Isi pesan tidak ditampilkan.</span><button class="btn sm" data-act="notif">Aktifkan notifikasi</button></section>` : ""}
    <h2>${tab === "semua" ? "Daftar dampingan" : "Perlu dihubungi hari ini"}</h2>
    <div class="tbl-wrap"><table class="t"><thead><tr><th scope="col" style="width:15%">Dampingan</th><th scope="col" style="width:27%">Tanda</th><th scope="col" style="width:20%">Pesan terakhir</th><th scope="col" style="width:10%">Kepatuhan 7 hari</th><th scope="col" style="width:9%">Stok obat</th><th scope="col" style="width:10%">Aktif terakhir</th><th scope="col" style="width:9%">Aksi</th></tr></thead><tbody>
    ${shown.map((r) => `<tr class="${r.unread ? "unread-row" : ""}"><th scope="row">${esc(r.u.displayName || r.u.alias)}</th><td>${r.tags.map(([c, t]) => `<span class="badge ${c}" style="margin:2px">${esc(t)}</span>`).join("") || `<span class="small muted">Stabil</span>`}</td>
      <td class="small">${r.chat?.lastAt ? `<span style="${r.unread ? "font-weight:700" : ""}">${r.chat.lastFrom === "user" ? "" : "Kamu: "}${esc(r.chat.lastPreview || "")}</span><br><span class="tiny muted">${ago(r.chat.lastAt)}</span>` : `<span class="muted">-</span>`}</td><td>${r.adh7 != null ? r.adh7 + "%" : "–"}</td><td>${r.stock != null ? r.stock + " hari" : "–"}</td><td>${ago(r.u.lastSeen)}</td><td><a class="btn sm" href="#/dampingan/${esc(r.u.id)}">${r.unread ? "Balas" : "Buka"}</a></td></tr>`).join("") || `<tr><td colspan="7">${tab === "semua" ? "Belum ada dampingan. Bagikan kode pendamping." : "Tidak ada yang perlu dihubungi. Semua stabil."}</td></tr>`}</tbody></table></div>`),
    mount(r) { onAct(r, { ...staffLogout, notif: async () => { const v = await Notification.requestPermission(); toast(v === "granted" ? "Notifikasi aktif." : "Notifikasi tidak diizinkan."); ctx.go(location.hash); } });
      // Muat ulang daftar saat ada pesan baru, agar dampingan yang menunggu balasan naik ke atas.
      let lastTotal = unreadTotal;
      ctx.cleanup.push(onChange((st) => { if (st.total !== lastTotal) { lastTotal = st.total; ctx.go(location.hash); } })); } };
}

export async function dampingan(ctx, [id]) {
  const u = await getProfile(id).catch(() => null); if (!u || u.companionId !== uid()) { toast("Hanya pendamping yang ditunjuk pengguna ini yang bisa membuka datanya."); ctx.go("#/staf"); return null; }
  logAccess(id, "membuka data dampingan", ctx.profile.displayName || "Pendamping").catch(() => {});
  const share = u.share || {}; const safe = (p) => p.catch(() => null);
  const [arv, doses, labs, sym, scr, flags] = await Promise.all([share.stock ? safe(getMed("arv", id)) : null, share.adherence ? safe(listDoses(30, id)) : null, share.lab ? safe(listItems("labs", id)) : null, share.symptoms ? safe(listItems("symptoms", id)) : null, share.screenings ? safe(listItems("screenings", id)) : null,
    list(query(collection(db, "flags"), where("companionId", "==", uid()), where("uid", "==", id), where("resolved", "==", false))).catch(() => [])]);
  const a = arv && doses ? adherence(doses.filter((d) => d.kind === "arv"), arv, 30) : null;
  const panel = (t, ok, body) => `<section class="card"><b>${t}</b>${ok ? body : `<span class="small muted">Tidak dibagikan oleh dampingan.</span>`}</section>`;
  return { wide: true, html: staffShell(ctx, "semua", esc(u.displayName || u.alias), `
    <div class="kpis"><div class="kpi"><span class="small muted">Status</span><b style="font-size:18px">${esc({ positif: "Dalam pengobatan", negatif: "Tetap negatif", tidak_tahu: "Belum tahu status", baru: "Baru tahu status" }[u.hivStatus] || "-")}</b><span class="tiny muted">${esc(u.city || "")}</span></div>
      <div class="kpi"><span class="small muted">Kepatuhan 30 hari</span><b>${a?.pct ?? "–"}${a?.pct != null ? "%" : ""}</b></div><div class="kpi"><span class="small muted">Stok obat</span><b>${arv ? stockDays(arv) + " hari" : "–"}</b></div><div class="kpi"><span class="small muted">Aktif terakhir</span><b style="font-size:18px">${ago(u.lastSeen)}</b></div></div>
    ${flags.length ? `<section class="card danger"><b>Tanda terbuka</b>${flags.map((f) => `<div class="between small"><span>${esc(f.type.replace(/_/g, " "))}${f.note ? " · " + esc(f.note) : ""} · ${ago(f.at)}</span><button class="btn sm gray" data-act="resolve" data-id="${esc(f.id)}">Tandai selesai</button></div>`).join("")}</section>` : ""}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px">
      ${panel("Obat dan kunjungan", !!share.stock, arv ? `<span class="small">Jam ${esc((arv.times || []).join(", "))} · ${arv.pillsPerDose || 1} butir · regimen ${esc(arv.regimen || "-")}</span><span class="small">Ambil obat berikutnya: ${esc(arv.nextPickup || "belum diatur")}</span><button class="btn sm gray" data-act="visit">Catat kunjungan</button>` : `<span class="small muted">Belum ada data obat.</span>`)}
      ${panel("Hasil lab", !!share.lab, (labs || []).slice(0, 6).map((l) => `<div class="between small"><span>${esc(l.type)} · ${fmtDate(l.date)}</span><b>${l.undetectable ? "Tidak terdeteksi" : esc(l.value)}</b></div>`).join("") + `<button class="btn sm gray" data-act="lab">Tambah hasil lab</button>`)}
      ${panel("Keluhan 30 hari", !!share.symptoms, (sym || []).slice(0, 6).map((s) => `<div class="between small"><span>${esc((s.items || []).join(", "))} · ${esc(s.level)}</span><span class="muted">${fmtShort(ymd(new Date(s.at)))}</span></div>`).join("") || `<span class="small muted">Tidak ada.</span>`)}
      ${panel("Skrining", !!share.screenings, (scr || []).slice(0, 6).map((s) => `<div class="between small"><span>${esc(s.type)}${s.score != null ? " · skor " + s.score : ""}${s.level ? " · " + esc(s.level) : ""}${s.positive ? " · perlu tindak lanjut" : ""}</span><span class="muted">${fmtShort(ymd(new Date(s.at)))}</span></div>`).join("") || `<span class="small muted">Tidak ada.</span>`)}
      <section class="card"><b>Beri Poin Sehat terverifikasi</b><select class="in" id="pa">${Object.entries(POINT_ACTIONS).map(([k, v]) => `<option value="${k}">${v.label} (+${v.points})</option>`).join("")}</select><input class="in" id="pe" placeholder="Kode rujukan / catatan layanan"><button class="btn sm" data-act="points">Berikan poin</button></section>
    </div>
    <section class="card"><b>Chat</b><div class="msgs" id="msgs" style="max-height:420px;overflow:auto"></div>
      <form id="sf" class="row"><label class="sr" for="m">Pesan</label><input class="in" id="m" maxlength="2000" placeholder="Tulis pesan…"><button class="btn">Kirim</button></form></section>`, `Dampingan sejak ${u.createdAt ? fmtDate(ymd(new Date(u.createdAt))) : "-"}`),
    mount(r) {
      const box = $("#msgs", r); let last = [];
      setViewing(id);
      const read = () => { const c = chatState()[id]; if (!document.hidden && c && (c.staffUnread > 0 || (c.priorityAt || 0) > (c.staffReadAt || 0))) markChatRead(id, "staff"); };
      const draw = () => { const c = chatState()[id], end = last[last.length - 1];
        box.innerHTML = (last.map((m) => `<div class="msg ${m.from === "user" ? "them" : "me"} ${m.priority ? "warn" : ""}">${m.priority ? "<b>Butuh bantuan sekarang</b>\n" : ""}${esc(m.text)}<span class="meta">${fmtShort(ymd(new Date(m.at)))} ${fmtTime(m.at)}</span></div>`).join("") || `<p class="small muted">Belum ada pesan.</p>`)
          + (end && end.from !== "user" && c?.userReadAt >= end.at ? `<span class="tiny muted" style="align-self:flex-end">Dibaca</span>` : "");
        box.scrollTop = box.scrollHeight; };
      ctx.cleanup.push(watchMessages(id, (ms) => { last = ms; draw(); read(); }));
      ctx.cleanup.push(onChange(() => { draw(); read(); }));
      const vis = () => read(); document.addEventListener("visibilitychange", vis); ctx.cleanup.push(() => document.removeEventListener("visibilitychange", vis));
      $("#sf", r).onsubmit = async (e) => { e.preventDefault(); const i = $("#m", r); if (!i.value.trim()) return; await sendMessage(id, i.value, "pendamping"); i.value = ""; };
      onAct(r, { ...staffLogout,
        resolve: async (el) => { await updateDoc(doc(db, "flags", el.dataset.id), { resolved: true, resolvedBy: uid(), resolvedAt: Date.now() }); ctx.go(`#/dampingan/${id}`); },
        points: async () => { const a = $("#pa", r).value; await addDoc(collection(db, "claims"), { uid: id, companionId: uid(), action: a, evidence: $("#pe", r).value.slice(0, 40), status: "disetujui", points: POINT_ACTIONS[a].points, reviewer: uid(), reviewerName: ctx.profile.displayName || "", reviewedAt: Date.now(), at: Date.now() }); toast("Poin diberikan."); },
        lab: async () => { const v = await modal(`<form class="stack"><h2>Tambah hasil lab</h2><select class="in" name="type"><option value="vl">Viral load</option><option value="cd4">CD4</option><option value="hbsag">Hepatitis B</option><option value="hcv">Hepatitis C</option><option value="sifilis">Sifilis</option></select><input class="in" type="date" name="date" required><input class="in" name="value" placeholder="Hasil"><label class="row small"><input type="checkbox" name="und" value="1"> Tidak terdeteksi</label><button class="btn" data-val="__form">Simpan</button></form>`);
          if (v) { await addItem("labs", { type: v.type, date: v.date, value: v.value || "", undetectable: v.und === "1" }, id); toast("Tersimpan."); ctx.go(`#/dampingan/${id}`); } },
        visit: async () => { const v = await modal(`<form class="stack"><h2>Catat kunjungan</h2><select class="in" name="type"><option value="ambil_obat">Ambil obat</option><option value="konsultasi">Konsultasi</option><option value="lab">Cek lab</option></select><input class="in" type="date" name="date" required><input class="in" name="note" placeholder="Catatan singkat"><button class="btn" data-val="__form">Simpan</button></form>`);
          if (v) { await addItem("visits", v, id); toast("Tersimpan."); } }
      });
    } };
}
