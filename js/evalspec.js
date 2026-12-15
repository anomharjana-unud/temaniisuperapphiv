// Kuesioner "Beri penilaian": MAUQ (versi aplikasi interaktif untuk pasien, 21 butir) + penerimaan (6 butir) + NPS.
// MAUQ: Zhou L, Bao J, Setiawan IMA, Saptono A, Parmanto B. JMIR Mhealth Uhealth 2019;7(4):e11500 (CC BY 4.0).
// Terjemahan Indonesia di bawah ini disusun untuk Temanii dan BELUM divalidasi psikometrik. Lakukan uji keterbacaan,
// terjemahan balik, dan uji validitas/reliabilitas sebelum hasilnya dipublikasikan.
// Skor: 1 = sangat tidak setuju … 7 = sangat setuju (makin tinggi makin baik). Naskah asli 2019 memakai arah sebaliknya.
const L7 = ["Sangat tidak setuju", "Tidak setuju", "Agak tidak setuju", "Netral", "Agak setuju", "Setuju", "Sangat setuju"].map((l, i) => ({ v: String(i + 1), l, s: i + 1 }));
const NA = { v: "na", l: "Tidak berlaku untukku", s: "", na: true };
export const SUBS = { mudah: "Kemudahan & kepuasan", sistem: "Penataan informasi sistem", manfaat: "Kebermanfaatan", terima: "Penerimaan" };
const Q = (name, sub, label) => ({ name, type: "likert", sub, label, required: true, options: [...L7, NA] });
export const EVAL = {
  id: "mauq-v1", version: 1, title: "Penilaian aplikasi Temanii", scoring: { mode: "none" },
  items: [
    { name: "s1", type: "section", label: "Kemudahan & kepuasan", hint: "Seberapa setuju kamu dengan pernyataan berikut? 1 = sangat tidak setuju, 7 = sangat setuju." },
    Q("m01", "mudah", "Aplikasi ini mudah digunakan."), Q("m02", "mudah", "Saya mudah mempelajari cara memakai aplikasi ini."), Q("m03", "mudah", "Saya menyukai tampilan aplikasi ini."),
    Q("m04", "mudah", "Informasi di aplikasi ini tertata rapi, sehingga saya mudah menemukan yang saya butuhkan."), Q("m05", "mudah", "Saya merasa nyaman memakai aplikasi ini saat berada di sekitar orang lain."),
    Q("m06", "mudah", "Waktu yang diperlukan untuk memakai aplikasi ini terasa pas bagi saya."), Q("m07", "mudah", "Saya akan memakai aplikasi ini lagi."), Q("m08", "mudah", "Secara keseluruhan, saya puas dengan aplikasi ini."),
    { name: "s2", type: "section", label: "Penataan informasi sistem" },
    Q("m09", "sistem", "Setiap kali saya melakukan kesalahan di aplikasi, saya bisa memperbaikinya dengan mudah dan cepat."), Q("m10", "sistem", "Aplikasi kesehatan ini merupakan cara yang dapat saya terima untuk memperoleh layanan kesehatan."),
    Q("m11", "sistem", "Aplikasi memberi tanggapan dan informasi yang cukup tentang perkembangan tindakan yang saya lakukan."), Q("m12", "sistem", "Cara berpindah antarhalaman di aplikasi ini konsisten."),
    Q("m13", "sistem", "Tampilan aplikasi memungkinkan saya memakai semua fungsinya, seperti mengisi data, menanggapi pengingat, dan melihat informasi."), Q("m14", "sistem", "Aplikasi ini memiliki semua fungsi dan kemampuan yang saya harapkan."),
    { name: "s3", type: "section", label: "Kebermanfaatan" },
    Q("m15", "manfaat", "Aplikasi ini bermanfaat bagi kesehatan dan kesejahteraan saya."), Q("m16", "manfaat", "Aplikasi ini memperbaiki akses saya ke layanan kesehatan."), Q("m17", "manfaat", "Aplikasi ini membantu saya mengelola kesehatan secara efektif."),
    Q("m18", "manfaat", "Aplikasi ini memudahkan saya berkomunikasi dengan tenaga kesehatan atau pendamping."), Q("m19", "manfaat", "Dengan aplikasi ini, saya punya jauh lebih banyak kesempatan untuk berinteraksi dengan tenaga kesehatan atau pendamping."),
    Q("m20", "manfaat", "Saya yakin informasi yang saya kirim lewat aplikasi akan diterima oleh tenaga kesehatan atau pendamping."), Q("m21", "manfaat", "Saya merasa nyaman berkomunikasi dengan tenaga kesehatan atau pendamping lewat aplikasi ini."),
    { name: "s4", type: "section", label: "Penerimaan", hint: "Bagian ini disusun untuk Temanii, mengacu pada konsep penerimaan teknologi (TAM/UTAUT)." },
    Q("t1", "terima", "Saya berniat terus memakai aplikasi ini dalam 3 bulan ke depan."), Q("t2", "terima", "Memakai aplikasi ini menjadi bagian dari kebiasaan saya menjaga kesehatan."), Q("t3", "terima", "Saya percaya data pribadi saya aman di aplikasi ini."),
    Q("t4", "terima", "Saya tidak khawatir orang lain mengetahui status kesehatan saya karena memakai aplikasi ini."), Q("t5", "terima", "Bahasa dan isi aplikasi ini menghargai saya dan tidak menghakimi."), Q("t6", "terima", "Saya punya perangkat dan koneksi yang cukup untuk memakai aplikasi ini."),
    { name: "nps", type: "nps", label: "Seberapa besar kemungkinan kamu menyarankan Temanii kepada teman atau orang yang membutuhkan?", required: true },
    { name: "suka", type: "long", label: "Apa yang paling membantu dari Temanii?", hint: "Boleh dikosongkan. Jangan menulis nama atau nomor HP." }, { name: "ubah", type: "long", label: "Apa yang paling perlu diperbaiki?", hint: "Boleh dikosongkan." }
  ]
};
export const MAUQ = EVAL.items.filter((i) => /^m\d/.test(i.name)).map((i) => i.name);
const num = (v) => { const n = Number(v); return v == null || v === "na" || v === "" || Number.isNaN(n) ? null : n; };
export const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
export const sd = (a) => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
/** Rata-rata subskala per responden; butir "Tidak berlaku" tidak dihitung. */
export function evalScores(ans) {
  const by = (f) => mean(EVAL.items.filter(f).map((i) => num(ans[i.name])).filter((x) => x != null)), r = (x) => (x == null ? null : Math.round(x * 100) / 100);
  return { mudah: r(by((i) => i.sub === "mudah")), sistem: r(by((i) => i.sub === "sistem")), manfaat: r(by((i) => i.sub === "manfaat")), terima: r(by((i) => i.sub === "terima")), mauq: r(by((i) => MAUQ.includes(i.name))), nps: num(ans.nps) };
}
/** Alfa Cronbach dari responden yang mengisi semua butir (tanpa "Tidak berlaku"). */
export function cronbach(rows, names) {
  const full = rows.map((a) => names.map((n) => num(a[n]))).filter((r) => r.every((x) => x != null)), k = names.length; if (full.length < 10 || k < 2) return { a: null, n: full.length };
  const vi = names.reduce((s, _, j) => s + sd(full.map((r) => r[j])) ** 2, 0), vt = sd(full.map((r) => r.reduce((x, y) => x + y, 0))) ** 2; return { a: vt ? (k / (k - 1)) * (1 - vi / vt) : null, n: full.length };
}
export const npsOf = (vals) => { const n = vals.length; if (!n) return null; return Math.round(((vals.filter((v) => v >= 9).length - vals.filter((v) => v <= 6).length) / n) * 100); };
