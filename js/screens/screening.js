// Skrining risiko (mengacu kriteria Juknis PrEP Kemenkes 2023), hasil, dan tes HIV (layanan atau mandiri).
import { toTop } from "../viewport.js";
import { stat, addItem, latestScreening, saveProfile, raiseFlag, request, addBooking, listServices, myBookings, myRequests } from "../store.js";
import { page, esc, onAct, chips, yn, toast, modal, icon } from "../ui.js";
import { ymd, addDays, fmtDate, fmtShort, code, HARI3 } from "../util.js";

const GROUPS = [["lsl", "Laki-laki seks dengan laki-laki"], ["transpuan", "Transpuan/waria"], ["ps", "Pekerja seks"], ["penasun", "Pengguna napza suntik"], ["pasangan", "Pasangan ODHIV"], ["none", "Tidak satu pun"], ["skip", "Tidak ingin menjawab"]];
const PARTNER = [["tidak", "Tidak, atau tidak tahu"], ["supresi", "Ya, viral load-nya tidak terdeteksi"], ["belum", "Ya, belum tersupresi, tidak rutin ARV, atau tidak tahu"]];
const LAST = [["3bln", "Kurang dari 3 bulan"], ["1thn", "3–12 bulan lalu"], ["lama", "Lebih dari 1 tahun"], ["belum", "Belum pernah"]];
const BEHAV = [["multi", "Punya lebih dari satu pasangan seks"], ["kondom", "Tidak selalu memakai kondom"], ["anal", "Seks anal tanpa kondom"], ["ims", "Didiagnosis IMS, atau ada luka, keputihan, atau nanah di kelamin"], ["suntik", "Memakai alat suntik bergantian"], ["transaksi", "Menerima atau memberi uang/barang untuk seks"]];

export function evaluate(a) {
  const reasons = [];
  const kp = (a.groups || []).filter((g) => !["none", "skip"].includes(g));
  if (a.partner === "belum") reasons.push("Pasangan hidup dengan HIV dan belum tersupresi");
  for (const [k, l] of BEHAV) if (a.b?.[k]) reasons.push(l);
  if (a.last === "belum") reasons.push("Belum pernah tes HIV");
  const behaviour = BEHAV.some(([k]) => a.b?.[k]);
  let level = "rendah";
  if (a.partner === "belum" || a.b?.ims || a.b?.suntik || (behaviour && (kp.length || a.b?.multi || a.b?.anal))) level = "tinggi";
  else if (behaviour || a.last === "belum" || a.last === "lama") level = "sedang";
  return { level, reasons, prepEligible: level === "tinggi", testNow: level !== "rendah" || a.last !== "3bln", pep: !!a.pep, keyPop: kp };
}

export function skrining(ctx) {
  const a = { groups: [], partner: "tidak", last: "belum", b: {}, pep: false }; let step = 1;
  const render = () => step === 1 ? page({ title: "Tentang kamu dan pasanganmu", sub: "Skrining risiko · bagian 1 dari 2", back: "#/beranda", body: `
      <div class="steps" style="grid-template-columns:1fr 1fr"><span class="on"></span><span></span></div>
      <div class="stack"><b class="small">Apakah kamu termasuk salah satu kelompok ini? <span class="muted" style="font-weight:400">Boleh lebih dari satu, opsional.</span></b>
        <div class="chips">${chips("groups", GROUPS, a.groups, { multi: true })}</div></div>
      <div class="stack"><b class="small">Apakah pasanganmu hidup dengan HIV?</b>${chips("partner", PARTNER, a.partner, { cls: "opt" })}</div>
      <div class="stack"><b class="small">Kapan terakhir kamu tes HIV?</b><div class="grid2">${chips("last", LAST, a.last, { cls: "opt" })}</div></div>
      <button class="btn big mt-auto" data-act="next">Lanjut</button>` })
    : page({ title: "Dalam 3 bulan terakhir…", sub: "Skrining risiko · bagian 2 dari 2", body: `
      <div class="between"><button class="btn sm gray" data-act="prev">${icon.back} Bagian 1</button></div>
      <div class="steps" style="grid-template-columns:1fr 1fr"><span class="on"></span><span class="on"></span></div>
      <p class="small muted">Jawab sejujurnya. Tidak ada jawaban benar atau salah, dan tidak ada yang menghakimimu.</p>
      <section class="card" style="padding:4px 14px;gap:0">${BEHAV.map(([k, l]) => `<div class="q-row"><span class="flex1 small" style="font-size:14px">${l}</span>${yn(k, a.b[k] ?? false)}</div>`).join("")}</section>
      <section class="card warn"><b class="small" style="font-size:14px">Dalam 3 hari (72 jam) terakhir, apakah kamu berhubungan seks tanpa kondom dengan orang yang status HIV-nya tidak diketahui atau belum diobati?</b>${yn("pep", a.pep)}</section>
      <button class="btn big mt-auto" data-act="done">Lihat hasil</button>` });
  return {
    html: render(),
    mount(r) {
      r.addEventListener("click", (e) => {
        const p = e.target.closest("[data-pick]");
        if (p) { const g = p.dataset.pick, v = p.dataset.val;
          if (g === "groups") { if (["none", "skip"].includes(v)) a.groups = [v]; else { a.groups = a.groups.filter((x) => !["none", "skip"].includes(x)); a.groups = a.groups.includes(v) ? a.groups.filter((x) => x !== v) : [...a.groups, v]; } }
          else a[g] = v; r.innerHTML = render(); }
        const y = e.target.closest("[data-yn]");
        if (y) { const k = y.dataset.yn, v = y.dataset.val === "1"; if (k === "pep") a.pep = v; else a.b[k] = v; r.innerHTML = render(); }
      });
      onAct(r, {
        next: () => { step = 2; r.innerHTML = render(); toTop(); },
        prev: () => { step = 1; r.innerHTML = render(); },
        done: async () => {
          const res = evaluate(a);
          await addItem("screenings", { type: "risiko", answers: a, ...res });
          if (a.pep) await raiseFlag("pep_72jam", "merah", "Paparan dalam 72 jam");
          if (res.keyPop.length) await saveProfile({ keyPop: res.keyPop });
          stat({ lastScreeningAt: Date.now(), riskLevel: res.level, keyPop: res.keyPop });
          ctx.go("#/hasil-skrining");
        }
      });
    }
  };
}

export async function hasil(ctx) {
  const s = await latestScreening("risiko");
  if (!s) { ctx.go("#/skrining"); return null; }
  const L = { tinggi: ["Risiko tinggi", "warn", "Kamu dianjurkan tes HIV, dan bisa mendapat PrEP"], sedang: ["Risiko sedang", "warn", "Kamu dianjurkan tes HIV"], rendah: ["Risiko rendah", "good", "Tetap jaga diri, dan tes jika ada risiko baru"] }[s.level];
  return {
    html: page({ title: "Hasil skrining", back: "#/beranda", body: `
      <section class="card hero"><span class="badge ${L[1]}" style="align-self:flex-start">${L[0]}</span><span class="big">${L[2]}</span><p>Ini bukan diagnosis. Hasil ini membantu memilih langkah yang paling melindungimu.</p></section>
      ${s.reasons.length ? `<section class="card"><b>Karena kamu menjawab:</b>${s.reasons.map((x) => `<span class="small">• ${esc(x)}</span>`).join("")}<span class="tiny muted">Mengacu kriteria Juknis PrEP Kemenkes 2023. Skor pelengkap tervalidasi: [belum diaktifkan, menunggu keputusan tim klinis].</span></section>` : ""}
      ${s.pep ? `<a class="card danger link" href="#/pep"><b>Terpapar dalam 72 jam terakhir?</b><span class="small">Segera ke layanan untuk PEP, makin cepat makin baik. Ketuk untuk panduan.</span></a>` : ""}
      <h2>Langkahmu berikutnya</h2>
      <a class="card link sel" href="#/tes" style="flex-direction:row;align-items:center"><span class="badge">1</span><span class="flex1"><b>Tes HIV sekarang</b><br><span class="small muted">Di layanan terdekat atau tes mandiri</span></span>${icon.next}</a>
      ${s.prepEligible ? `<a class="card link" href="#/prep" style="flex-direction:row;align-items:center"><span class="badge">2</span><span class="flex1"><b>Mulai PrEP jika hasil negatif</b><br><span class="small muted">Obat pencegah HIV dari layanan PrEP</span></span>${icon.next}</a>` : ""}
      <a class="card link" href="#/beranda" style="flex-direction:row;align-items:center"><span class="badge">${s.prepEligible ? 3 : 2}</span><span class="flex1"><b>Paket tetap negatif</b><br><span class="small muted">Kondom, pelicin, tes IMS, dan tes rutin tiap 3 bulan</span></span>${icon.next}</a>
      <a class="btn gray" href="#/skrining">Ulangi skrining</a>` })
  };
}

export async function tes(ctx) {
  const [services, books, kits] = await Promise.all([listServices(), myBookings(), myRequests("hivst")]);
  const st = { tab: 0, svc: services.find((s) => (s.tags || []).includes("tes"))?.id, slot: 0, delivery: "ambil", res: null };
  const slots = [1, 2, 3].flatMap((d) => { const day = addDays(new Date(), d); return [["pagi", "08.00–10.00"], ["siang", "10.00–12.00"]].map(([k, t]) => ({ label: `${HARI3[day.getDay()]} ${day.getDate()}`, time: t, date: ymd(day) })); });
  const openBook = books.find((b) => b.status !== "selesai" && b.purpose === "tes");
  const render = () => page({ title: "Tes HIV", back: "#/beranda", body: `
    <div class="seg" role="tablist"><button role="tab" data-act="tab" data-i="0" aria-selected="${st.tab === 0}">Di layanan</button><button role="tab" data-act="tab" data-i="1" aria-selected="${st.tab === 1}">Tes mandiri</button></div>
    ${st.tab === 0 ? (openBook ? `<section class="card good"><b>Janji tes: ${esc(openBook.serviceName)}</b><span class="small">${esc(openBook.slotLabel)}</span><span>Kode rujukan: <b style="letter-spacing:.08em">${esc(openBook.code)}</b></span><span class="tiny">Tunjukkan kode di loket. Petugas tidak perlu tahu alasanmu.</span></section>` : `
      <section class="card"><label class="lbl" for="svc">Pilih layanan</label>
        <select class="in" id="svc">${services.filter((s) => (s.tags || []).includes("tes")).map((s) => `<option value="${esc(s.id)}" ${s.id === st.svc ? "selected" : ""}>${esc(s.name)} · ${esc(s.city || "")}${s.friendly ? " · ramah komunitas" : ""}</option>`).join("")}</select>
        <span class="lbl">Pilih waktu datang</span>
        <div class="grid3">${slots.map((s, i) => `<button class="opt" style="flex-direction:column;gap:0;padding:8px" data-act="slot" data-i="${i}" aria-pressed="${st.slot === i}"><b>${s.label}</b><span class="tiny">${s.time}</span></button>`).join("")}</div>
        <button class="btn" data-act="book">Buat janji dan dapatkan kode rujukan</button></section>`) : `
      <section class="card"><b>Alat tes mandiri (HIVST)</b><p class="small muted">Tes sendiri di rumah. Hasil keluar dalam hitungan menit. Hasil reaktif harus dikonfirmasi di layanan.</p>
        ${kits.find((k) => k.status !== "selesai") ? `<div class="card soft"><b>Permintaanmu sedang diproses</b><span class="small">Pendamping akan menghubungimu lewat chat.</span></div>` : `
        ${chips("delivery", [["ambil", "Ambil di titik distribusi terdekat"], ["kirim", "Dikirim dalam kemasan polos"]], st.delivery, { cls: "opt" })}
        <button class="btn" data-act="kit">Minta alat tes</button>`}</section>`}
    <section class="card"><b>Sudah tes? Laporkan hasilnya</b>
      <div class="grid3">${chips("res", [["nonreaktif", "Nonreaktif"], ["reaktif", "Reaktif"], ["ragu", "Tidak jelas"]], st.res, { cls: "opt" })}</div>
      ${st.res ? `<p class="small" style="color:var(--p-ink)">${{ nonreaktif: "Hasilmu negatif. Ayo jaga tetap negatif dengan PrEP (jika cocok) dan tes ulang tiap 3 bulan.", reaktif: "Hasil reaktif perlu dikonfirmasi di layanan. Kamu tidak sendiri: pendamping akan menemanimu. Jika positif, Temanii membantu mulai pengobatan.", ragu: "Ulangi tes dengan alat baru atau datang ke layanan. Pendamping bisa membantu." }[st.res]}</p>
      <button class="btn ghost" data-act="report">Simpan hasil dan lanjut</button>` : ""}</section>` });
  return {
    html: render(),
    mount(r) {
      const re = () => { r.innerHTML = render(); };
      r.addEventListener("change", (e) => { if (e.target.id === "svc") st.svc = e.target.value; });
      r.addEventListener("click", (e) => { const p = e.target.closest("[data-pick]"); if (p) { st[p.dataset.pick] = p.dataset.val; re(); } });
      onAct(r, {
        tab: (el) => { st.tab = Number(el.dataset.i); re(); },
        slot: (el) => { st.slot = Number(el.dataset.i); re(); },
        book: async () => {
          const s = services.find((x) => x.id === st.svc); if (!s) return toast("Pilih layanan dulu.");
          const sl = slots[st.slot], c = "TMN-" + code(4);
          await addBooking({ purpose: "tes", serviceId: s.id, serviceName: s.name, date: sl.date, slotLabel: `${fmtDate(sl.date, true)} · ${sl.time}`, code: c });
          toast("Janji dibuat. Kode: " + c, 5000); ctx.go("#/tes");
        },
        kit: async () => { await request("hivst", { delivery: st.delivery }); toast("Permintaan terkirim ke pendamping."); ctx.go("#/tes"); },
        report: async () => {
          await addItem("screenings", { type: "tes", result: st.res, method: st.tab ? "mandiri" : "layanan", date: ymd() });
          stat({ lastTestDate: ymd(), lastTestResult: st.res, testMethod: st.tab ? "mandiri" : "layanan" });
          if (st.res === "nonreaktif") { await saveProfile({ lastTestDate: ymd(), hivStatus: ctx.profile.hivStatus === "positif" ? "positif" : "negatif" }); await ctx.refresh(); ctx.go("#/beranda"); }
          else if (st.res === "reaktif") { stat({ everReactive: true, reactiveAt: Date.now() }); await saveProfile({ hivStatus: "baru", reactiveAt: Date.now() }); await raiseFlag("hasil_reaktif", "merah", "Perlu konfirmasi dan pendampingan"); await ctx.refresh(); ctx.go("#/baru-tahu"); }
          else ctx.go("#/chat");
        }
      });
    }
  };
}
