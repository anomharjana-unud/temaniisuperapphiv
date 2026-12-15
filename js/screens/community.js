// Komunitas anonim yang dimoderasi: daftar ruang, unggahan, balasan, dukungan, dan laporan.
import { listRooms, listPosts, listReplies, getPost, addPost, reportPost, supportCount, toggleSupport, saveProfile } from "../store.js";
import { page, esc, nl2br, onAct, toast, icon, modal, $ } from "../ui.js";
import { ago, maskPersonal, randomCommunityName, initials } from "../util.js";

const rules = `<section class="card soft"><b style="color:var(--p-ink)">Aturan ruang aman</b><span class="small" style="color:var(--p-ink)">Tanpa nama asli, foto wajah, nomor HP, atau lokasi. Saling hormati. Dilarang menjual obat. Setiap ruang diawasi pendamping.</span></section>`;
const avatar = (n) => `<span style="width:36px;height:36px;border-radius:18px;background:var(--p-tint2);color:var(--p-dark);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;flex:none">${esc(initials(n))}</span>`;

export async function komunitas(ctx) {
  const rooms = await listRooms(); const p = ctx.profile;
  return { html: page({ title: "Komunitas", back: "#/dukungan", body: `
    <section class="card" style="flex-direction:row;align-items:center">${avatar(p.communityName)}<span class="flex1"><span class="tiny muted">Di komunitas kamu tampil sebagai</span><br><b>${esc(p.communityName || "-")}</b></span><button class="btn sm gray" data-act="rand">Acak lagi</button></section>
    ${rules}<h2>Ruang</h2>
    ${rooms.map((r) => `<a class="card link" href="#/ruang/${esc(r.id)}" style="flex-direction:row;align-items:center;padding:12px 14px"><span class="flex1"><b>${esc(r.name)}</b><br><span class="small muted">${esc(r.desc || "")}</span></span>${icon.next}</a>`).join("")}` }),
    mount(r) { onAct(r, { rand: async () => { await saveProfile({ communityName: randomCommunityName() }); await ctx.refresh(); ctx.go("#/komunitas"); } }); } };
}

export async function ruang(ctx, [roomId]) {
  const rooms = await listRooms(); const room = rooms.find((x) => x.id === roomId); if (!room) { ctx.go("#/komunitas"); return null; }
  const posts = await listPosts(roomId);
  return { html: page({ title: esc(room.name), sub: "Dimoderasi pendamping", back: "#/komunitas", body: `
    <form id="pf" class="card"><label class="lbl" for="t">Tulis sesuatu sebagai ${esc(ctx.profile.communityName)}</label><textarea class="in" id="t" maxlength="1000" placeholder="Ceritakan atau tanyakan…"></textarea><button class="btn sm">Kirim</button>
      <span class="tiny muted">Nomor HP, email, tautan, dan akun media sosial disamarkan otomatis.</span></form>
    ${posts.map((x) => `<a class="card link" href="#/post/${esc(x.id)}"><div class="row">${avatar(x.authorName)}<span class="flex1"><b class="small">${esc(x.authorName)}</b><br><span class="tiny muted">${ago(x.at)}</span></span></div><p style="font-size:14px">${nl2br(x.text.length > 220 ? x.text.slice(0, 220) + "…" : x.text)}</p><span class="tiny muted">Buka percakapan ›</span></a>`).join("") || `<p class="small muted">Belum ada unggahan. Jadilah yang pertama menyapa.</p>`}` }),
    mount(r) { $("#pf", r).onsubmit = async (e) => { e.preventDefault(); const t = $("#t", r).value.trim(); if (t.length < 3) return toast("Tulis minimal 3 huruf.");
      await addPost({ roomId, text: maskPersonal(t), authorName: ctx.profile.communityName }); toast("Terkirim."); ctx.go(`#/ruang/${roomId}`); }; } };
}

export async function post(ctx, [pid]) {
  const p = await getPost(pid); if (!p || p.hidden) { ctx.go("#/komunitas"); return null; }
  const [replies, n] = await Promise.all([listReplies(pid), supportCount(pid)]);
  return { html: page({ title: "Percakapan", back: `#/ruang/${p.roomId}`, body: `
    <article class="card"><div class="row">${avatar(p.authorName)}<span class="flex1"><b class="small">${esc(p.authorName)}</b><br><span class="tiny muted">${ago(p.at)}</span></span><button class="icon-btn plain" data-act="report" data-id="${esc(pid)}" aria-label="Laporkan">⋯</button></div>
      <p style="font-size:14px">${nl2br(p.text)}</p><div class="row"><button class="chip" data-act="support">Dukung · ${n}</button><span class="small muted">${replies.length} balasan</span></div></article>
    ${replies.map((x) => `<div class="card ${x.staff ? "soft" : ""}" style="margin-left:20px;padding:12px;gap:6px"><div class="between"><span class="small"><b>${esc(x.authorName)}</b> ${x.staff ? `<span class="badge">Pendamping terverifikasi</span>` : ""} <span class="tiny muted">· ${ago(x.at)}</span></span><button class="icon-btn plain" style="width:32px;height:32px" data-act="report" data-id="${esc(x.id)}" aria-label="Laporkan">⋯</button></div><span style="font-size:13.5px;line-height:1.5">${nl2br(x.text)}</span></div>`).join("")}` }) +
    `<form class="composer" id="rf"><label class="sr" for="m">Tulis balasan</label><input id="m" maxlength="1000" placeholder="Balas sebagai ${esc(ctx.profile.communityName)}…" autocomplete="off"><button class="icon-btn" style="background:var(--p);color:#fff;border:none" aria-label="Kirim">${icon.send}</button></form>`,
    mount(r) {
      $("#rf", r).onsubmit = async (e) => { e.preventDefault(); const t = $("#m", r).value.trim(); if (!t) return;
        await addPost({ roomId: p.roomId, parentId: pid, text: maskPersonal(t), authorName: ctx.isStaff ? (ctx.profile.displayName || "Pendamping") : ctx.profile.communityName, staff: ctx.isStaff }); ctx.go(`#/post/${pid}`); };
      onAct(r, {
        support: async () => { await toggleSupport(pid); ctx.go(`#/post/${pid}`); },
        report: async (el) => { const v = await modal(`<h2>Laporkan unggahan</h2><div class="stack">${[["identitas", "Membuka identitas orang"], ["jualan", "Menjual obat atau iklan"], ["kasar", "Kasar atau menghina"], ["bahaya", "Info kesehatan berbahaya"], ["lain", "Lainnya"]].map(([v, l]) => `<button class="opt" data-val="${v}">${l}</button>`).join("")}</div>`);
          if (v) { await reportPost(el.dataset.id, v); toast("Terima kasih. Moderator akan meninjau."); } }
      });
    } };
}
