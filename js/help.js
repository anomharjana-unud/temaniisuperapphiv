// Bantuan per halaman: tombol "?" di kepala halaman membuka tips, tur terpandu, baca layar, dan aksesibilitas cepat.
// Tur singkat juga tampil otomatis saat sebuah halaman dibuka pertama kali (bisa dimatikan).
import { viewBox } from "./viewport.js";
import { esc, icon, ico } from "./ui.js";
import { L } from "./lang.js";
import { getA11y, setA11y, SCALES, speak, stopSpeak, isSpeaking, canSpeak, pageText } from "./a11y.js";

export const helpBtn = (cls = "") => `<button type="button" class="icon-btn help-btn ${cls}" data-help aria-label="Bantuan, tur, dan aksesibilitas"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.3 9.4a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.3-2.7 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.2" fill="currentColor"/></svg></button>`;

const NAV = { sel: ".bnav, .rail", title: "Menu utama", text: "Pindah cepat ke Beranda, Kesehatanku, Dukungan, Chat, dan Semua fitur dari sini." };
const HELP = { sel: ".help-btn", title: "Butuh bantuan?", text: "Tekan tombol ini kapan saja untuk melihat tips halaman, mengulang tur, membacakan layar, atau memperbesar tulisan." };
const BACK = { sel: ".top .icon-btn.plain", title: "Kembali", text: "Tekan panah ini untuk kembali ke halaman sebelumnya." };

/** Tips & langkah tur per halaman. steps: {sel, title, text}; sel boleh berisi beberapa pilihan dipisah koma. */
export const GUIDES = {
  sambutan: { title: "Selamat datang", tips: ["Kamu bisa memakai nama samaran. Tidak perlu nama asli.", "Buat PIN 6 angka yang mudah kamu ingat tapi sulit ditebak orang lain.", "Tenaga kesehatan, klinik, atau komunitas bisa mendaftar sebagai mitra dari halaman ini."] },
  masuk: { title: "Masuk", tips: ["Masukkan nama pengguna dan PIN 6 angka yang kamu buat saat mendaftar.", "Lupa PIN? Hubungi pendampingmu untuk dibantu."] },
  beranda: { title: "Beranda", tips: ["Kartu paling atas berisi hal terpenting hari ini, misalnya pengingat minum obat.", "Geser kartu \"Info & tips terbaru\" untuk membaca kabar kesehatan dari tim Temanii.", "Ketuk ikon fitur untuk membuka layanan yang paling sering dipakai."],
    steps: [{ title: "Selamat datang di Temanii", text: "Tur singkat ini menunjukkan bagian-bagian penting. Kamu bisa melewatinya kapan saja." },
      { sel: "main .card.hero, main .card", title: "Hal penting hari ini", text: "Pengingat obat, jadwal, atau langkah berikutnya untukmu tampil di sini." },
      { sel: ".hl", title: "Info & tips terbaru", text: "Geser untuk melihat kabar dan tips kesehatan. Ketuk kartu untuk membaca lengkap." },
      { sel: "main .fgrid, main .grid4", title: "Fitur cepat", text: "Ketuk ikon untuk membuka fitur. Semua fitur lain ada di menu \"Semua\"." }, NAV, HELP] },
  kesehatanku: { title: "Kesehatanku", tips: ["Semua catatan kesehatanmu dikelompokkan di sini: obat, skrining, hasil lab, dan keluhan.", "Buka \"Riwayat & grafik skrining\" untuk melihat perkembanganmu dan jadwal skrining berikutnya."],
    steps: [{ sel: "a[href='#/riwayat']", title: "Riwayat & grafik", text: "Lihat hasil skrining dari waktu ke waktu dan kapan perlu skrining lagi." }, { sel: "main .fgrid", title: "Fitur kesehatan", text: "Ketuk ikon untuk mencatat obat, hasil lab, atau melakukan skrining." }, HELP] },
  menu: { title: "Semua fitur", tips: ["Ketik di kotak cari untuk menemukan fitur dengan cepat.", "Fitur dikelompokkan menurut kebutuhan: tes & skrining, pengobatan, dukungan, dan lainnya."],
    steps: [{ sel: ".searchbox", title: "Cari fitur", text: "Ketik nama fitur, misalnya \"PrEP\" atau \"TB\"." }, { sel: "main .fgrid", title: "Daftar fitur", text: "Ketuk ikon untuk membukanya." }, HELP] },
  dukungan: { title: "Dukungan", tips: ["Pilih emoji yang paling sesuai perasaanmu hari ini. Cukup sekali sehari.", "Lihat \"Riwayat perasaanmu\" untuk persentase perasaan 7 hari, 30 hari, sampai setahun.", "Merasa berat? Chat pendamping atau hubungi nomor bantuan yang tersedia."],
    steps: [{ sel: ".moods", title: "Bagaimana perasaanmu?", text: "Ketuk satu emoji setiap hari. Catatan ini hanya untukmu." }, { sel: "#mh", title: "Riwayat perasaan", text: "Pilih periode untuk melihat persentase tiap perasaan dan perubahannya." }, HELP] },
  chat: { title: "Chat pendamping", tips: ["Tekan lama sebuah pesan untuk membalas, menyalin, membintangi, meneruskan, atau menghapus.", "Hapus untuk semua orang bisa dilakukan sampai 48 jam; edit pesan sampai 15 menit.", "Ketuk ikon klip untuk mengirim foto atau PDF. Tahan ikon mikrofon untuk pesan suara.", "Semua pesan terenkripsi end-to-end."],
    steps: [{ sel: ".wa-foot", title: "Tulis pesan", text: "Ketik pesan, lampirkan foto/PDF, atau rekam pesan suara." }, { sel: ".wa-body", title: "Tekan lama pesan", text: "Tekan lama pesan untuk membalas, menghapus, membintangi, atau meneruskan." }, { sel: ".wa-h [data-w=menu], .wa-h", title: "Menu chat", text: "Cari pesan, lihat pesan berbintang, atau bersihkan chat." }] },
  komunitas: { title: "Komunitas", tips: ["Pilih ruang yang sesuai minatmu. Kamu memakai nama komunitas, bukan nama asli.", "Jaga sesama: jangan membagikan identitas atau foto orang lain.", "Pesan yang melanggar aturan bisa dilaporkan dengan menekan lama pesannya."] },
  ruang: { title: "Ruang komunitas", tips: ["Tekan lama pesan untuk membalas, memberi reaksi, atau melaporkan.", "Pesan tersemat dari moderator tampil di bagian atas.", "Ketuk nama ruang di atas untuk melihat anggota dan aturan."] },
  asisten: { title: "Tanya AI", tips: ["Tanyakan apa saja seputar HIV, IMS, obat, dan pencegahan.", "Jangan menulis nama, alamat, atau nomor HP; nomor HP dan email disamarkan otomatis.", "AI bisa keliru. Untuk keputusan pengobatan, tanyakan ke tenaga kesehatan."],
    steps: [{ sel: ".ai-in, .ai-foot, main form", title: "Tulis pertanyaanmu", text: "Ketik pertanyaan lalu kirim. Jawaban muncul kata demi kata." }, HELP] },
  topik: { title: L("Topik kesehatan", "Health topics"), tips: [L("Pilih topik yang ingin kamu pantau. Beranda menampilkan langkah berikutnya untuk tiap topik.", "Choose the topics you want to follow. Home shows the next step for each one."), L("Semua fitur tetap bisa dibuka dari menu Semua, apa pun pilihanmu.", "Every feature stays available from the All menu, whatever you choose.")] },
  obatku: { title: L("Obat & stok", "Medicine & stock"), tips: [L("Tambahkan obat sesuai label: nama, jam, jumlah, dan sisa.", "Add medicine from the label: name, times, amount, and what is left."), L("Obat seminggu sekali? Pilih “Hari tertentu”.", "Once-a-week medicine? Choose “Certain days”."), L("Pengingat terlihat netral, tanpa nama obat.", "Reminders look neutral, with no medicine name.")] },
  rawat: { title: L("Rencana pengobatan", "Treatment plans"), tips: [L("Ketuk “Sudah” setiap selesai kontrol, suntik, atau tes.", "Tap “Done” after each check-up, injection, or test."), L("Baca kotak merah: itu tanda untuk segera ke layanan.", "Read the red box: those are signs to get care right away."), L("Rencana mengikuti diagnosis dan resep dari petugas.", "The plan follows the diagnosis and prescription from staff.")] },
  tb: { title: L("Skrining TB", "TB screening"), tips: [L("Jawab sesuai keadaanmu sekarang. Hasilnya langsung muncul.", "Answer for how you are now. The result appears right away."), L("Sudah punya hasil TCM? Ketuk “Sudah punya hasil dari petugas” setelah skrining.", "Already have a test result? Tap “I have a result from staff” after screening.")] },
  "cek-jantung": { title: L("Cek jantung & gula", "Heart & sugar check"), tips: [L("Siapkan berat, tinggi, lingkar perut, dan tensi bila ada.", "Have your weight, height, waist, and blood pressure ready if you can."), L("Data yang belum tahu boleh dikosongkan.", "Leave blank anything you do not know.")] },
  "masa-depan": { title: L("Dua masa depan", "Two futures"), tips: [L("Geser satu kebiasaan dan lihat umur jantung serta jumlah titik yang berubah.", "Slide one habit and watch the heart age and dots change."), L("Geser “Lihat pada usia” untuk melompat ke masa depan.", "Slide “Look ahead to age” to jump forward in time."), L("Angkanya berasal dari penelitian pada banyak orang, bukan ramalan pribadi.", "The numbers come from studies of many people, not a personal prediction.")],
    steps: [{ sel: "#fut", title: L("Dua jalur", "Two paths"), text: L("Kiri bila kebiasaan tetap, kanan bila rencanamu dijalankan.", "Left if nothing changes, right if you follow your plan.") }, { sel: ".sl", title: L("Geser kebiasaan", "Slide a habit"), text: L("Label hijau menunjukkan pengaruh kebiasaan itu sendiri.", "The green label shows what that habit does on its own.") }, HELP] },
  rencana: { title: L("Rencana aksi", "Action plan"), tips: [L("Centang kebiasaan yang kamu lakukan hari ini.", "Tick the habits you did today."), L("Kebiasaan mulai terbentuk setelah sekitar 2 bulan, dan tiap orang berbeda.", "Habits start to form after about 2 months, and everyone is different.")] },
  ukur: { title: L("Hasil ukurku", "My measurements"), tips: [L("Catat tensi, gula, berat, atau lemak darah, lalu lihat grafiknya.", "Log pressure, sugar, weight, or lipids, then see the chart."), L("Angka yang berbahaya langsung disertai langkah yang harus dilakukan.", "Dangerous numbers come with what to do right away.")] },
  obat: { title: "Obat & stok", tips: ["Atur jam minum obat agar pengingat muncul tepat waktu.", "Perbarui jumlah stok setiap mengambil obat supaya kamu diingatkan sebelum habis."] },
  kepatuhan: { title: "Kepatuhan", tips: ["Grafik ini menunjukkan berapa persen dosis yang kamu minum tepat waktu.", "Terlewat? Tidak apa-apa. Lanjutkan di jadwal berikutnya dan jangan menggandakan dosis."] },
  catatan: { title: "Hasil lab", tips: ["Catat hasil viral load dan CD4 setiap kali kamu menerimanya.", "Viral load tidak terdeteksi berarti pengobatanmu berhasil dan HIV tidak menular lewat hubungan seksual."] },
  skrining: { title: "Cek risiko", tips: ["Jawab dengan jujur. Jawabanmu rahasia dan tidak dibagikan tanpa izin.", "Hasilnya otomatis tersimpan di Riwayat skrining."] },
  tes: { title: "Tes HIV", tips: ["Pilih cara tes yang nyaman: di layanan kesehatan atau tes mandiri.", "Catat hasil tesmu agar jadwal tes berikutnya diingatkan."] },
  prep: { title: "PrEP", tips: ["PrEP adalah obat pencegah HIV bagi orang yang HIV-negatif.", "Ada tiga pilihan: pil harian, pil 2-1-1, dan suntik 6 bulanan (LEN) yang masih tahap uji coba.", "Tes HIV ulang setiap 3 bulan selama memakai pil PrEP, dan sebelum setiap suntikan LEN."] },
  pep: { title: "PEP", tips: ["PEP harus dimulai maksimal 72 jam setelah terpapar. Makin cepat makin baik.", "Datangi IGD atau puskesmas terdekat sekarang juga."] },
  ims: { title: "Cek IMS", tips: ["Centang gejala yang kamu alami, lalu simpan ke riwayat skrining.", "Gejala IMS bisa hilang sendiri tapi infeksinya tetap ada. Periksakan diri."] },
  layanan: { title: "Layanan terdekat", tips: ["Izinkan lokasi (GPS) bila ingin layanan diurutkan dari yang terdekat. Ini opsional, dan lokasimu tidak disimpan.", "Ketik nama kota atau layanan di kotak cari.", "Geser deretan pilihan untuk menyaring jenis layanan, misalnya ARV atau tes HIV.", "Ketuk layanan untuk melihat alamat, jam buka, dan nomor telepon."],
    steps: [{ sel: ".searchbox, main input", title: "Cari layanan", text: "Ketik kota atau nama layanan." }, { sel: "main .chips", title: "Saring layanan", text: "Geser ke samping untuk melihat semua pilihan." }, HELP] },
  edukasi: { title: "Edukasi", tips: ["Pilih kategori untuk menyaring materi.", "Buka materi untuk membaca, menonton video, dan membagikannya.", "Tautan yang kamu bagikan bisa dibuka teman tanpa perlu mendaftar."],
    steps: [{ sel: "main .chips", title: "Kategori", text: "Pilih topik yang ingin kamu pelajari." }, { sel: ".ed-item", title: "Materi", text: "Ketuk untuk membaca. Jumlah dibaca dan dibagikan tampil di bawahnya." }, HELP] },
  baca: { title: "Membaca materi", tips: ["Ketuk video untuk memutarnya.", "Tekan \"Bagikan\" untuk mengirim tautan materi ini lewat WhatsApp atau media sosial."],
    steps: [{ sel: ".rd-share", title: "Bagikan materi", text: "Kirim tautan ke teman. Mereka bisa membacanya tanpa mendaftar." }, HELP] },
  info: { title: "Info & tips", tips: ["Tekan \"Bagikan\" untuk mengirim info ini ke teman."] },
  riwayat: { title: "Riwayat skrining", tips: ["Cincin di atas menunjukkan berapa skrining yang sudah terkini.", "Ketuk titik berwarna untuk melihat hasil dan tanggalnya.", "Skrining yang terlambat ditandai merah. Tekan \"Isi lagi\" untuk melakukannya sekarang."],
    steps: [{ sel: ".hist-hero", title: "Skrining terkini", text: "Ringkasan berapa skrining yang sudah sesuai jadwal." }, { sel: ".hc", title: "Tiap jenis skrining", text: "Hasil terakhir, grafik perkembangan, dan jadwal berikutnya." }, HELP] },
  checkin: { title: "Check-in harian", tips: ["Selesaikan check-in setiap hari untuk mengumpulkan poin dan menjaga rangkaian harianmu."] },
  poin: { title: "Poin & hadiah", tips: ["Poin didapat dari check-in, minum obat tepat waktu, dan skrining rutin.", "Tukarkan poin dengan hadiah yang tersedia."] },
  privasi: { title: "Privasi & keamanan", tips: ["Atur data apa saja yang boleh dilihat pendampingmu.", "Aktifkan \"Goyang ponsel untuk keluar cepat\" bila perlu.", "Kamu bisa mengunduh atau menghapus semua datamu."] },
  tampilan: { title: "Tampilan & aksesibilitas", tips: ["Perbesar tulisan bila sulit membaca.", "Kontras tinggi membuat tulisan lebih tegas.", "Kurangi gerakan menghentikan animasi.", "Bacakan halaman membaca isi layar dengan suara."] },
  premium: { title: "Layanan Premium", tips: ["Pilih layanan, lalu tekan \"Cari nakes online\" untuk konsultasi cepat, atau pilih sendiri nakes dari daftar.", "Hanya nakes yang sedang online yang bisa dipesan.", "Bila nakes tidak merespons, pesananmu otomatis dialihkan ke nakes lain yang online.", "Pembayaran baru dilakukan setelah nakes menerima pesananmu."],
    steps: [{ sel: ".pr-svc", title: "Pilih layanan", text: "Konsultasi chat atau kunjungan tatap muka." }, { sel: ".pr-list", title: "Daftar nakes", text: "Lihat profil, rating, dan tarif. Titik hijau berarti sedang online." }, HELP] },
  nakes: { title: "Profil nakes", tips: ["Periksa profesi, nomor STR/SIP yang sudah diverifikasi, dan ulasan pasien.", "Pilih layanan lalu tekan \"Pesan\". Pembayaran baru diminta setelah nakes menerima."] },
  pesanan: { title: "Pesananmu", tips: ["Status pesanan diperbarui otomatis.", "Setelah nakes menerima, tekan \"Bayar\" untuk membayar lewat Mayar (QRIS, VA, e-wallet).", "Setelah membayar, chat konsultasi terbuka. Isinya terenkripsi dan hanya untukmu dan nakes.", "Beri rating setelah konsultasi selesai."] },
  mitra: { title: "Dasbor mitra", tips: ["Nyalakan \"Online\" agar bisa menerima pesanan. Biarkan aplikasi tetap terbuka selama online.", "Terima pesanan dalam 3 menit; bila tidak, pesanan dialihkan ke mitra lain.", "Saldo bisa ditarik minimal Rp100.000. Biaya transfer ditanggung mitra."],
    steps: [{ sel: ".mt-online", title: "Status online", text: "Nyalakan saat siap menerima pasien." }, { sel: ".mt-tabs", title: "Menu mitra", text: "Pesanan, layanan, profil, dan keuangan." }, HELP] },
  "mitra-daftar": { title: "Daftar mitra", tips: ["Siapkan foto dokumen: KTP, STR, SIP (praktik mandiri) atau NIB dan izin operasional (institusi).", "Dokumen dienkripsi dan hanya bisa dibuka admin untuk verifikasi.", "Usulkan layanan dan tarif; admin akan meninjau sebelum tampil ke pasien."] },
  nilai: { title: "Nilai Temanii", tips: ["Rating bintang bisa diubah kapan saja.", "Saran boleh anonim. Masukan langsung tampil untuk pengguna lain, jadi jangan menulis identitas.", "Penilaian lengkap adalah kuesioner untuk studi. Sukarela, tanpa nama, dan bisa ditarik kembali."] },
  instrumen: { title: "Skrining lainnya", tips: ["Pilih sendiri apakah jawabanmu boleh dipakai untuk studi tanpa identitas.", "Pertanyaan bertanda * wajib dijawab.", "Hasilnya tersimpan di Riwayat skrining dan bukan diagnosis."] },
  pengingat: { title: "Pengingat & alarm", tips: ["Pilih Alarm untuk musik dan getaran, atau Notifikasi saja bila ingin lebih tenang.", "Nyalakan \"Kirim pengingat ke HP ini\" agar diingatkan walau aplikasi tertutup.", "Ketuk Coba sekarang untuk mendengar hasilnya."] },
  staf: { title: "Dasbor pendamping", tips: ["Kartu di atas menunjukkan dampingan yang butuh perhatian.", "Buka Pesan untuk membalas chat dampingan."] },
  pesan: { title: "Pesan dampingan", tips: ["Pilih dampingan di sebelah kiri untuk membuka chat.", "Tekan lama pesan untuk membalas atau menghapus."] },
  admin: { title: "Panel admin", tips: ["Gunakan menu di samping untuk mengelola pengguna, konten, mitra, tarif layanan, dan keuangan.", "Instrumen skrining: buat kuesioner sendiri atau impor XLSForm dari KoboToolbox.", "Laporan: ringkasan untuk donor, penggunaan, kepuasan, dan hasil skrining.", "Admin tidak bisa membaca isi chat maupun catatan kesehatan pengguna."] }
};

export function routeKey() {
  const h = location.hash.replace(/^#\/?/, "").split("?")[0]; const [a, b] = h.split("/");
  if (a === "staf" && b === "pesan") return "pesan";
  if (a === "admin" || a === "staf") return a;
  return a || "beranda";
}
const guideFor = (k = routeKey()) => GUIDES[k] || { title: document.querySelector("#app h1")?.innerText || "Halaman ini", tips: ["Tekan tombol kembali di kiri atas untuk kembali.", "Butuh bantuan? Chat pendampingmu atau buka Tanya AI."] };

// ---------- tur terpandu ----------
const seenKey = "t_tours";
const seen = () => { try { return JSON.parse(localStorage.getItem(seenKey) || "{}"); } catch { return {}; } };
const markSeen = (k) => { try { localStorage.setItem(seenKey, JSON.stringify({ ...seen(), [k]: 1 })); } catch {} };
const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
const pick = (sel) => { if (!sel) return null; for (const s of sel.split(",")) { const el = [...document.querySelectorAll(s.trim())].find(visible); if (el) return el; } return null; };
const zoomOf = () => parseFloat(getComputedStyle(document.documentElement).zoom) || 1;

let tourEl = null;
export function closeTour() { tourEl?.remove(); tourEl = null; document.removeEventListener("keydown", onKey); }
function onKey(e) { if (!tourEl) return; if (e.key === "Escape") closeTour(); else if (e.key === "ArrowRight") tourEl.querySelector("[data-t=next]")?.click(); else if (e.key === "ArrowLeft") tourEl.querySelector("[data-t=prev]")?.click(); }

/** Jalankan tur untuk halaman key. Langkah yang elemennya tidak ada dilewati. */
export function startTour(k = routeKey()) {
  const g = guideFor(k);
  let steps = (g.steps || []).filter((s) => !s.sel || pick(s.sel));
  if (!steps.length) steps = [{ title: g.title, text: g.tips.map((t) => "• " + t).join("\n") }, HELP].filter((s) => !s.sel || pick(s.sel));
  closeTour(); markSeen(k);
  tourEl = document.createElement("div"); tourEl.className = "tour"; tourEl.setAttribute("role", "dialog"); tourEl.setAttribute("aria-modal", "true"); tourEl.setAttribute("aria-labelledby", "tour-t");
  document.body.appendChild(tourEl); document.addEventListener("keydown", onKey);
  let i = 0;
  const draw = () => {
    const s = steps[i], el = pick(s.sel), z = zoomOf();
    if (el) el.scrollIntoView({ block: "center", behavior: "instant" });
    const r = el?.getBoundingClientRect();
    tourEl.innerHTML = `${r ? `<div class="tour-hole" style="left:${r.left / z - 6}px;top:${r.top / z - 6}px;width:${r.width / z + 12}px;height:${r.height / z + 12}px"></div>` : `<div class="tour-dim"></div>`}
      <div class="tour-card" tabindex="-1"><div class="between"><span class="tour-n">${i + 1} dari ${steps.length}</span><button type="button" class="tour-x" data-t="skip" aria-label="Tutup tur">${icon.x}</button></div>
      <h3 id="tour-t">${esc(s.title)}</h3><p>${esc(s.text).replace(/\n/g, "<br>")}</p>
      <div class="tour-btns">${i ? `<button type="button" class="btn sm gray" data-t="prev">Kembali</button>` : `<button type="button" class="btn sm gray" data-t="skip">Lewati</button>`}
      <button type="button" class="btn sm" data-t="next">${i === steps.length - 1 ? "Selesai" : "Lanjut"}</button></div>
      ${i === steps.length - 1 ? `<label class="tour-off"><input type="checkbox" data-t="off"> Jangan tampilkan tur otomatis lagi</label>` : ""}</div>`;
    const card = tourEl.querySelector(".tour-card"), vb = viewBox(), vw = vb.w, vh = vb.top + vb.h, cw = Math.min(360, vw - 24);
    card.style.width = cw + "px";
    const ch = card.offsetHeight;
    let left = r ? Math.min(Math.max(12, r.left / z + r.width / z / 2 - cw / 2), vw - cw - 12) : (vw - cw) / 2;
    let top = !r ? (vh - ch) / 2 : r.bottom / z + 14 + ch < vh ? r.bottom / z + 14 : r.top / z - ch - 14 >= 8 ? r.top / z - ch - 14 : vh - ch - 12;
    card.style.left = left + "px"; card.style.top = Math.max(vb.top + 8, top) + "px";
    card.focus({ preventScroll: true });
  };
  tourEl.addEventListener("click", (e) => {
    const t = e.target.closest("[data-t]")?.dataset.t;
    if (t === "next") { if (tourEl.querySelector("[data-t=off]")?.checked) setA11y({ tours: false }); if (++i >= steps.length) closeTour(); else draw(); }
    else if (t === "prev") { i = Math.max(0, i - 1); draw(); }
    else if (t === "skip") closeTour();
  });
  const re = () => tourEl && draw(); addEventListener("resize", re, { once: true });
  draw();
}
/** Dipanggil router setelah halaman tampil: tur otomatis hanya sekali per halaman. */
export function maybeAutoTour() {
  const k = routeKey();
  if (!getA11y().tours || seen()[k] || !GUIDES[k]?.steps || document.querySelector(".modal-bg,.install-bg,.tour,#splash:not(.gone)")) return;
  setTimeout(() => { if (routeKey() === k && !document.querySelector(".modal-bg,.install-bg,.tour")) startTour(k); }, 900);
}

// ---------- lembar bantuan ----------
const sw = (k, label, on, hint = "") => `<div class="between hs-row"><span><b>${label}</b>${hint ? `<br><span class="tiny muted">${hint}</span>` : ""}</span><button type="button" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" class="sw ${on ? "on" : ""}" data-hs="${k}"><span></span></button></div>`;
export function a11yControls(v = getA11y()) {
  const h = document.documentElement;
  return `<div class="hs-sec"><b>Ukuran tulisan</b><div class="seg-ctl" role="radiogroup" aria-label="Ukuran tulisan">${SCALES.map(([s, l], i) => `<button type="button" role="radio" aria-checked="${v.scale === s}" data-scale="${s}" aria-label="${l}"><span style="font-size:${13 + i * 3}px">A</span><small>${l}</small></button>`).join("")}</div></div>
    ${sw("contrast", "Kontras tinggi", h.classList.contains("a-contrast"), "Tulisan dan garis lebih tegas")}
    ${sw("still", "Kurangi gerakan", h.classList.contains("a-still"), "Matikan animasi")}`;
}
export function bindA11yControls(root, after) {
  root.addEventListener("click", (e) => {
    const sc = e.target.closest("[data-scale]"); const s = e.target.closest("[data-hs]");
    if (sc) { setA11y({ scale: +sc.dataset.scale }); root.querySelectorAll("[data-scale]").forEach((b) => b.setAttribute("aria-checked", String(b === sc))); after?.(); }
    if (s) { const on = s.getAttribute("aria-checked") !== "true"; setA11y({ [s.dataset.hs]: on }); s.setAttribute("aria-checked", String(on)); s.classList.toggle("on", on); after?.(); }
  });
}
export function openHelp() {
  closeTour(); document.querySelector(".help-sheet")?.remove();
  const k = routeKey(), g = guideFor(k);
  const bg = document.createElement("div"); bg.className = "modal-bg help-sheet";
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="hs-t"><div class="between"><h2 id="hs-t" style="margin:0">Bantuan: ${esc(g.title)}</h2><button type="button" class="icon-btn" data-h="x" aria-label="Tutup">${icon.x}</button></div>
    <ul class="hs-tips">${g.tips.map((t) => `<li><span class="ht-i">${ico("tips", 16)}</span><span>${esc(t)}</span></li>`).join("")}</ul>
    <div class="grid2"><button type="button" class="btn" data-h="tour">${ico("tour")} Tur halaman ini</button>${canSpeak() ? `<button type="button" class="btn gray" data-h="speak">${isSpeaking() ? ico("stop") + " Hentikan suara" : ico("speaker") + " Bacakan halaman"}</button>` : ""}</div>
    <div class="hs-a11y">${a11yControls()}</div>
    <a class="btn ghost" href="#/tampilan" data-h="all">Semua pengaturan tampilan & aksesibilitas</a></div>`;
  const close = () => bg.remove();
  bg.addEventListener("click", (e) => {
    if (e.target === bg) return close();
    const h = e.target.closest("[data-h]")?.dataset.h;
    if (h === "x" || h === "all") close();
    if (h === "tour") { close(); setTimeout(() => startTour(k), 60); }
    if (h === "speak") { const b = e.target.closest("[data-h]"); if (isSpeaking()) { stopSpeak(); b.innerHTML = ico("speaker") + " Bacakan halaman"; } else { close(); speak(pageText()); } }
  });
  bg.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  bindA11yControls(bg.querySelector(".hs-a11y"));
  document.body.appendChild(bg); bg.querySelector(".modal").focus?.();
}
let bound = false;
export function bindHelp() {
  if (bound) return; bound = true;
  document.addEventListener("click", (e) => { if (e.target.closest("[data-help]")) { e.preventDefault(); openHelp(); } });
}
