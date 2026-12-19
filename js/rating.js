// Penilaian layanan kesehatan, tenaga kesehatan, dan pendamping (bintang + tag + ulasan + saran pribadi).
// Ulasan tampil dengan nama samaran; saran pribadi hanya dibaca layanan/pendamping yang dinilai dan admin.
// Setelah kunjungan selesai, pengguna ditanya sekali (bisa dilewati, ditanya sekali lagi lalu berhenti).
import { db, auth, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, limit } from "./firebase.js";
import { esc, modal, toast } from "./ui.js";

const uid = () => auth.currentUser?.uid;
export const TAGS = {
  fac: { good: ["Petugas ramah", "Tidak menghakimi", "Privasi terjaga", "Antrean cepat", "Penjelasan jelas", "Tempat bersih", "Obat tersedia"],
    bad: ["Antrean lama", "Kurang ramah", "Merasa dihakimi", "Privasi kurang", "Penjelasan kurang", "Obat kosong", "Biaya tidak jelas"] },
  comp: { good: ["Cepat membalas", "Mendengarkan", "Tidak menghakimi", "Membantu ke layanan", "Menjaga rahasia", "Informasi jelas"],
    bad: ["Lama membalas", "Kurang memahami", "Informasi kurang", "Sulit dihubungi"] },
  prov: { good: ["Penjelasan jelas", "Ramah", "Tepat waktu", "Tidak menghakimi", "Solusi membantu"], bad: ["Terlambat", "Terburu-buru", "Penjelasan kurang"] }
};
export const STAR_WORD = ["", "Sangat kurang", "Kurang", "Cukup", "Baik", "Sangat baik"];

export async function ratingsOf(targetId, max = 200) {
  try { return (await getDocs(query(collection(db, "ratings"), where("targetId", "==", targetId), where("hidden", "==", false), limit(max)))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at); } catch { return []; }
}
/** Semua penilaian (termasuk yang disembunyikan) untuk target yang membuka dasbornya sendiri. */
export async function ratingsForTarget(targetId) {
  try { return (await getDocs(query(collection(db, "ratings"), where("targetId", "==", targetId), limit(300)))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at); } catch { return []; }
}
export async function notesForTarget(targetId) {
  try { return (await getDocs(query(collection(db, "ratingNotes"), where("targetId", "==", targetId), limit(200)))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.at - a.at); } catch { return []; }
}
export function summarize(list) {
  const n = list.length, avg = n ? list.reduce((s, r) => s + r.stars, 0) / n : 0, tags = {};
  for (const r of list) for (const t of r.tags || []) tags[t] = (tags[t] || 0) + 1;
  return { n, avg: Math.round(avg * 10) / 10, tags: Object.entries(tags).sort((a, b) => b[1] - a[1]) };
}
export const stars = (v, s = 15) => { const full = Math.round(v); return `<span class="stars" aria-label="${v} dari 5 bintang" style="color:#E0A400;font-size:${s}px;letter-spacing:1px">${"★".repeat(full)}<span style="color:#d9d4d6">${"★".repeat(5 - full)}</span></span>`; };
export const badge = (sum) => (sum.n ? `<span class="small">${stars(sum.avg, 13)} <b>${sum.avg.toFixed(1)}</b> <span class="muted">(${sum.n})</span></span>` : `<span class="tiny muted">Belum ada penilaian</span>`);
export function reviewList(list, { max = 20, reply = false } = {}) {
  if (!list.length) return `<p class="small muted">Belum ada ulasan.</p>`;
  return list.slice(0, max).map((r) => `<div class="card soft" style="gap:4px"><div class="between"><b class="small">${esc(r.alias || "Pengguna")}</b>${stars(r.stars, 13)}</div>
    ${(r.tags || []).length ? `<div class="row" style="flex-wrap:wrap;gap:4px">${r.tags.map((t) => `<span class="badge">${esc(t)}</span>`).join("")}</div>` : ""}
    ${r.text ? `<p class="small" style="margin:0">${esc(r.text)}</p>` : ""}${r.staffName ? `<span class="tiny muted">Dilayani ${esc(r.staffName)}${r.staffStars ? " · " + "★".repeat(r.staffStars) : ""}</span>` : ""}
    ${r.reply ? `<div class="small" style="border-left:3px solid var(--p);padding-left:8px"><b>Balasan:</b> ${esc(r.reply)}</div>` : ""}
    ${reply && !r.reply ? `<button class="btn sm gray" data-act="reply" data-id="${esc(r.id)}" style="align-self:flex-start">Balas</button>` : ""}${r.hidden ? `<span class="badge warn">Disembunyikan admin</span>` : ""}</div>`).join("");
}

/** Lembar penilaian ala aplikasi ojek daring. o: { id, targetType, targetId, targetName, staffUid, staffName, title, alias } */
export async function rateSheet(o) {
  const T = TAGS[o.targetType] || TAGS.fac;
  let st = 0, sst = 0; const picked = new Set();
  const html = `<form class="stack rate-sheet" style="gap:12px"><h2 style="margin:0">${esc(o.title || "Bagaimana pengalamanmu?")}</h2>
    <p class="small muted" style="margin:0">${esc(o.targetName || "")}. Penilaian tampil dengan nama samaran <b>${esc(o.alias)}</b>, membantu layanan memperbaiki diri dan membantu teman lain memilih.</p>
    <div class="row" role="radiogroup" aria-label="Bintang" style="justify-content:center;gap:6px">${[1, 2, 3, 4, 5].map((i) => `<button type="button" class="star-btn" data-star="${i}" role="radio" aria-checked="false" aria-label="${i} bintang" style="font-size:38px;background:none;border:0;color:#d9d4d6;cursor:pointer;min-width:44px">★</button>`).join("")}</div>
    <p class="small" id="sw" style="text-align:center;margin:0;min-height:20px"></p>
    <div id="tg" class="row" style="flex-wrap:wrap;gap:6px;justify-content:center"></div>
    ${o.staffName ? `<div class="stack" style="gap:4px"><span class="small"><b>Nilai untuk ${esc(o.staffName)}</b> (opsional)</span><div class="row" style="gap:4px">${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-sstar="${i}" aria-label="${i} bintang untuk tenaga kesehatan" style="font-size:26px;background:none;border:0;color:#d9d4d6;cursor:pointer">★</button>`).join("")}</div></div>` : ""}
    <label class="small" for="rt_text"><b>Ulasan publik</b> (opsional)</label><textarea class="in" id="rt_text" name="text" rows="2" maxlength="500" placeholder="Ceritakan singkat. Jangan tulis nama lengkap atau nomor HP."></textarea>
    <label class="small" for="rt_note"><b>Saran pribadi untuk ${o.targetType === "comp" ? "pendamping" : "layanan"}</b> (tidak ditampilkan publik)</label><textarea class="in" id="rt_note" name="note" rows="2" maxlength="1000" placeholder="Masukan untuk perbaikan"></textarea>
    <div class="grid2"><button type="button" class="btn gray" data-val="skip">Nanti saja</button><button type="button" class="btn" data-go>Kirim penilaian</button></div></form>`;
  const p = modal(html);
  const root = document.querySelector(".modal .rate-sheet");
  const paint = () => {
    root.querySelectorAll("[data-star]").forEach((b) => { const on = +b.dataset.star <= st; b.style.color = on ? "#E0A400" : "#d9d4d6"; b.setAttribute("aria-checked", String(+b.dataset.star === st)); });
    root.querySelectorAll("[data-sstar]").forEach((b) => { b.style.color = +b.dataset.sstar <= sst ? "#E0A400" : "#d9d4d6"; });
    root.querySelector("#sw").textContent = STAR_WORD[st] || "Ketuk bintang";
    const list = st ? (st >= 4 ? T.good : st <= 2 ? T.bad : [...T.good.slice(0, 3), ...T.bad.slice(0, 3)]) : [];
    root.querySelector("#tg").innerHTML = list.map((t) => `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="${picked.has(t)}">${esc(t)}</button>`).join("");
  };
  paint();
  root.addEventListener("click", async (e) => {
    const s = e.target.closest("[data-star]"); if (s) { st = +s.dataset.star; picked.clear(); paint(); return; }
    const ss = e.target.closest("[data-sstar]"); if (ss) { sst = +ss.dataset.sstar; paint(); return; }
    const t = e.target.closest("[data-tag]"); if (t) { const v = t.dataset.tag; picked.has(v) ? picked.delete(v) : picked.add(v); paint(); return; }
    if (e.target.closest("[data-go]")) {
      if (!st) return toast("Pilih jumlah bintang dulu.");
      const f = Object.fromEntries(new FormData(root)); const btn = e.target.closest("[data-go]"); btn.disabled = true;
      try {
        await setDoc(doc(db, "ratings", o.id), { targetType: o.targetType, targetId: o.targetId, targetName: String(o.targetName || "").slice(0, 80), ...(o.staffUid ? { staffUid: o.staffUid, staffName: String(o.staffName || "").slice(0, 60), staffStars: sst || null } : {}),
          stars: st, tags: [...picked].slice(0, 8), text: String(f.text || "").trim().slice(0, 500), alias: String(o.alias || "Pengguna").slice(0, 40), at: Date.now(), hidden: false });
        if (String(f.note || "").trim()) await setDoc(doc(db, "ratingNotes", o.id), { targetType: o.targetType, targetId: o.targetId, text: String(f.note).trim().slice(0, 1000), at: Date.now() });
        await o.after?.();
        document.querySelector(".modal-bg")?.click(); toast("Terima kasih atas penilaianmu.");
      } catch (err) { console.warn(err); btn.disabled = false; toast("Penilaian belum terkirim. Coba lagi."); }
    }
  });
  const v = await p; return v === "skip" ? "skip" : "done";
}

const skipKey = (id) => "t_rate_skip_" + id;
const ym = () => new Date().toISOString().slice(0, 7);
/** Cari satu hal yang perlu dinilai: kunjungan layanan yang selesai, atau pendamping (sebulan sekali, setelah 14 hari didampingi). */
export async function nextToRate(ctx) {
  const u = uid(); if (!u || !ctx.profile) return null;
  const skips = (id) => Number(localStorage.getItem(skipKey(id)) || 0);
  try {
    const bs = (await getDocs(query(collection(db, "bookings"), where("uid", "==", u), where("status", "==", "selesai"), limit(30)))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const b = bs.filter((x) => x.facilityId && !x.rated && skips("b_" + x.id) < 2 && Date.now() - (x.handledAt || x.at) < 30 * 864e5).sort((a, b2) => (b2.handledAt || 0) - (a.handledAt || 0))[0];
    if (b) return { id: "b_" + b.id, targetType: "fac", targetId: b.facilityId, targetName: b.serviceName, staffUid: b.staffUid || null, staffName: b.staffName || "", title: "Bagaimana kunjunganmu?", booking: b.id };
  } catch {}
  const c = ctx.profile.companionId;
  if (c && ctx.profile.companionSince && Date.now() - ctx.profile.companionSince > 14 * 864e5 && localStorage.getItem("t_rate_c") !== ym() && skips("c_" + ym()) < 2) {
    const id = `c_${c}_${u}`; const s = await getDoc(doc(db, "ratings", id)).catch(() => null);
    if (!s?.exists() || (s.data().at || 0) < Date.now() - 30 * 864e5) return { id, targetType: "comp", targetId: c, targetName: ctx.profile.companionName || "Pendamping", title: "Bagaimana pendampinganmu bulan ini?", month: true };
  }
  return null;
}
export async function maybeAskRating(ctx) {
  if (document.querySelector(".modal-bg")) return;
  const t = await nextToRate(ctx); if (!t || document.querySelector(".modal-bg")) return;
  const alias = ctx.profile.alias || ctx.profile.displayName || "Pengguna";
  const r = await rateSheet({ ...t, alias, after: async () => { if (t.booking) await updateDoc(doc(db, "bookings", t.booking), { rated: true }).catch(() => {}); if (t.month) localStorage.setItem("t_rate_c", ym()); } });
  if (r === "skip") { const k = skipKey(t.month ? "c_" + ym() : t.id); localStorage.setItem(k, String(Number(localStorage.getItem(k) || 0) + 1)); }
}
