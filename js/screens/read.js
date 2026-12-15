// Pembaca materi edukasi & sorotan beranda. Bisa dibuka tanpa masuk (tautan yang dibagikan),
// dengan penghitung dibaca/dibagikan dan ajakan bergabung untuk pengunjung baru.
import { listContent, listHighlights } from "../store.js";
import { page, esc, onAct, toast, icon, logoSvg } from "../ui.js";
import { md } from "../md.js";
import { imgTag, hydrateImages, videoBlock, mountVideos, linkCard, parseLinks, countRead, countShare, getStats, fmtCount, publicLink, shareLink } from "../media.js";
import { listenBtn, toggleListen, stopListen } from "../voice.js";

const TONES = { rose: "c-rose", coral: "c-coral", plum: "c-plum", sage: "c-sage", amber: "c-amber", slate: "c-slate" };
export const toneOf = (x) => TONES[x.tone] || ["c-rose", "c-plum", "c-sage", "c-coral", "c-amber", "c-slate"][[...String(x.id || "")].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
const I = {
  eye: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  share: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="6" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="19" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" stroke="currentColor" stroke-width="2"/></svg>`,
  link: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
};

/** Halaman satu materi (#/baca/:id) atau sorotan (#/info/:id). */
async function reader(ctx, kind, id) {
  const isHl = kind === "info";
  const all = isHl ? await listHighlights() : await listContent();
  const x = all.find((c) => c.id === id);
  const guest = !ctx.user;
  const back = guest ? "" : isHl ? "#/beranda" : "#/edukasi";
  if (!x) return { html: page({ title: "Materi tidak ditemukan", back, body: `<div class="card soft"><p>Materi ini mungkin sudah diperbarui atau dihapus.</p></div>${guest ? joinCta() : `<a class="btn" href="#/edukasi">Lihat materi lain</a>`}` }) };
  const key = isHl ? "s-" + x.id : x.id;
  const path = (isHl ? "info/" : "baca/") + encodeURIComponent(x.id);
  const links = parseLinks(x.links);
  if (x.link) links.unshift({ label: x.linkLabel || "", url: x.link });
  const gallery = (x.gallery || []).filter(Boolean);
  const related = isHl ? [] : all.filter((c) => c.id !== x.id && c.cat === x.cat).slice(0, 3);
  const body = `<article class="rd ${toneOf(x)}">
    ${x.cover || x.image ? `<div class="rd-cover">${imgTag(x.cover || x.image, "")}</div>` : `<div class="rd-band"><span>${esc(x.cat || "Info")}</span></div>`}
    <div class="rd-meta"><span class="chip-cat">${esc(x.cat || (isHl ? "Info" : "Edukasi"))}</span>${x.meta ? `<span>${esc(x.meta)}</span>` : ""}
      <span class="rd-stat" data-stats><span>${I.eye}<b data-reads>–</b> dibaca</span><span>${I.share}<b data-shares>–</b> dibagikan</span></span></div>
    <h1 class="rd-title">${esc(x.title)}</h1>
    ${x.summary ? `<p class="rd-lead">${esc(x.summary)}</p>` : ""}
    ${x.body || x.audio ? listenBtn(x) : ""}
    ${x.video ? videoBlock(x.video, x.videoPoster || "") : ""}
    ${x.body ? `<div class="rd-body ai-md">${md(x.body)}</div>` : ""}
    ${gallery.length ? `<div class="rd-gal">${gallery.map((g, i) => `<button type="button" class="rd-g" data-act="zoom" data-i="${i}">${imgTag(g, "Gambar " + (i + 1))}</button>`).join("")}</div>` : ""}
    ${links.length ? `<div class="stack" style="gap:8px"><b class="small muted">Tautan terkait</b>${links.map((l) => linkCard(l.url, l.label)).join("")}</div>` : ""}
    ${x.cta && x.ctaLink ? `<a class="btn" href="${esc(/^#\//.test(x.ctaLink) ? (guest ? "#/sambutan" : x.ctaLink) : x.ctaLink)}" ${/^https?:/.test(x.ctaLink) ? 'target="_blank" rel="noopener noreferrer"' : ""}>${esc(x.cta)}</a>` : ""}
    ${isHl && x.contentId ? `<a class="btn ghost" href="#/baca/${esc(x.contentId)}">Baca materi lengkap</a>` : ""}
    ${x.source || x.sourceUrl ? `<p class="rd-src">Sumber: ${x.sourceUrl ? `<a href="${esc(x.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(x.source || x.sourceUrl)} ↗</a>` : esc(x.source)}</p>` : ""}
    <div class="rd-share"><button class="btn" data-act="share">${I.share} Bagikan</button><button class="btn gray" data-act="copy">${I.link} Salin tautan</button></div>
    <p class="tiny muted" style="text-align:center">Siapa pun yang membuka tautan ini bisa membaca materinya tanpa mendaftar. Tidak ada data pribadimu yang ikut terkirim.</p>
  </article>
  ${related.length ? `<h2>Materi terkait</h2>${related.map((c) => `<a class="card link" href="#/baca/${esc(c.id)}" style="flex-direction:row;align-items:center;padding:12px 14px"><span class="flex1"><b>${esc(c.title)}</b><br><span class="small muted">${esc(c.meta || c.cat || "")}</span></span>${icon.next}</a>`).join("")}` : ""}
  ${guest ? joinCta() : ""}`;
  const actions = guest ? `<a class="btn sm ghost" href="#/masuk">Masuk</a>` : "";
  return {
    html: guest ? guestFrame(body) : page({ title: isHl ? "Info & tips" : "Edukasi", back, actions, body }),
    async mount(r) {
      hydrateImages(r); mountVideos(r);
      const st = { reads: 0, shares: 0, ...(await getStats(key)) };
      const show = () => { r.querySelector("[data-reads]").textContent = fmtCount(st.reads); r.querySelector("[data-shares]").textContent = fmtCount(st.shares); };
      show();
      countRead(key).then(() => getStats(key)).then((s) => { Object.assign(st, s); show(); });
      const url = publicLink(path); ctx.cleanup.push(stopListen);
      onAct(r, { listen: (el) => toggleListen(el, x, [x.title + ".", x.summary, [...r.querySelectorAll(".rd-body p,.rd-body li,.rd-body .h")].map((e) => e.textContent).join("\n")].filter(Boolean).join("\n")),
        share: async () => {
          const ok = await shareLink({ title: x.title, text: x.summary || "", url });
          if (ok) { st.shares++; show(); countShare(key); if (ok === "copied") toast("Tautan disalin. Tempel di chat atau media sosial."); }
        },
        copy: async () => { try { await navigator.clipboard.writeText(url); st.shares++; show(); countShare(key); toast("Tautan disalin."); } catch { toast(url, 6000); } },
        zoom: (el) => lightbox(gallery, +el.dataset.i)
      });
    }
  };
}
function guestFrame(body) {
  document.body.classList.remove("has-nav");
  return `<div class="guest"><header class="guest-h"><a href="#/sambutan" class="guest-brand">${logoSvg(28)}<b>Temanii</b></a><span class="row" style="gap:6px"><button type="button" class="icon-btn help-btn" data-help aria-label="Bantuan & aksesibilitas">?</button><a class="btn sm ghost" href="#/masuk">Masuk</a></span></header><main>${body}</main></div>`;
}
const joinCta = () => `<section class="card hero" style="gap:8px"><span class="label">TEMANII</span><span class="big">Teman sehatmu, setiap hari</span>
  <span class="note">Info HIV & IMS yang akurat, pengingat obat, skrining, dan pendamping. Cukup pakai nama samaran, rahasiamu terjaga.</span>
  <a class="btn light" href="#/sambutan">Gabung gratis</a></section>`;

function lightbox(list, i) {
  const el = document.createElement("div"); el.className = "lb"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Gambar");
  const draw = () => { el.innerHTML = `<button class="lb-x" aria-label="Tutup">${icon.x}</button>${list.length > 1 ? `<button class="lb-p" aria-label="Sebelumnya">‹</button><button class="lb-n" aria-label="Berikutnya">›</button><span class="lb-c">${i + 1}/${list.length}</span>` : ""}<img alt="" data-ref="${esc(list[i])}">`; hydrateImages(el); };
  el.addEventListener("click", (e) => {
    if (e.target.closest(".lb-p")) { i = (i - 1 + list.length) % list.length; draw(); }
    else if (e.target.closest(".lb-n")) { i = (i + 1) % list.length; draw(); }
    else if (e.target.closest(".lb-x") || e.target === el) el.remove();
  });
  draw(); document.body.appendChild(el);
}

export const baca = (ctx, [id]) => reader(ctx, "baca", id);
export const info = (ctx, [id]) => reader(ctx, "info", id);
