# Temanii – aplikasi web (GitHub Pages)

Temanii adalah aplikasi pendamping pencegahan dan pengobatan HIV/IMS. Bentuknya Progressive Web App (PWA): HTML, CSS, dan JavaScript murni, tanpa proses build. Data disimpan di **Firebase** (Firestore region Jakarta + Authentication). Server disiapkan dengan paket terpisah, `temanii-firebase-server.zip`, mengikuti `PANDUAN-SETUP.md`.

> Status: **prototipe fungsional**. Uji dulu dengan data dummy. Baca `KEAMANAN.md` di paket server sebelum memakai data nyata.

## Cara publikasi

1. Siapkan server Firebase terlebih dahulu (PANDUAN-SETUP.md, Langkah 1–5).
2. Isi **`js/config.js`** → `firebaseConfig` dengan nilai dari Firebase Console. Atur juga `APP.crisisNumber` dan, bila perlu, ambang klinis di `APP.clinical`.
   > **Memperbarui dari versi sebelumnya?** Jangan menimpa `js/config.js` Anda. Ikuti "Memperbarui dari versi 5 ke versi 6" di PANDUAN-SETUP.md.
3. Buat repo baru di GitHub, misalnya `temanii`. Unggah **seluruh isi folder ini** ke cabang `main`, termasuk file tersembunyi `.nojekyll`:
   ```bash
   git init && git add . && git commit -m "Temanii"
   git branch -M main
   git remote add origin https://github.com/NAMA-AKUN/temanii.git
   git push -u origin main
   ```
4. Di GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch → `main` / `(root)`** → Save.
5. Tunggu 1–2 menit, lalu buka `https://NAMA-AKUN.github.io/temanii/`.
6. Lanjutkan PANDUAN-SETUP.md Langkah 6 (akun admin pertama) dan seterusnya.

> Repo **boleh publik**. Kode ini tidak menyimpan rahasia, dan `apiKey` Firebase hanyalah pengenal proyek. Yang melindungi data adalah aturan Firestore. Meski begitu, repo **privat** dengan GitHub Pages memerlukan paket GitHub berbayar, jadi publik adalah pilihan yang wajar.

## Mencoba di komputer sendiri

Modul ES tidak bisa dibuka langsung dengan `file://`. Jalankan server lokal:
```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

## Peran dan menu

| Peran | Masuk ke | Bisa |
|---|---|---|
| **Pengguna** | Beranda adaptif | Skrining, tes, PrEP/PEP, pengingat obat, catatan lab, chat pendamping, komunitas, edukasi, check-in, Poin Sehat, privasi |
| **Pendamping** | `#/staf` | Daftar dampingan yang perlu dihubungi, detail dampingan (hanya data yang diizinkan), chat, permintaan, verifikasi poin, kode pendamping, membalas di komunitas |
| **Admin** | `#/admin` | Moderasi komunitas, pengguna dan peran, konten (edukasi, kuis, FAQ, ruang, kuesioner), layanan (termasuk unggah Excel), hadiah dan penukaran, instrumen skrining, laporan (Ringkasan, Indikator program, Penggunaan, Kepuasan, Skrining). Admin **tidak** membuka catatan kesehatan. |

## Struktur

```
index.html              kerangka aplikasi
manifest.webmanifest    PWA (nama netral "Catatan Harian")
sw.js                   service worker: cache offline + klik notifikasi
css/app.css             sistem desain (merah hangat)
icons/                  ikon netral
js/config.js            ← ISI INI: konfigurasi Firebase & pengaturan klinis
js/firebase.js          inisialisasi Firebase (SDK 10, CDN gstatic)
js/app.js               router (#/rute/parameter) dan kontrol akses peran
js/store.js             semua akses data Firestore
js/defaults.js          konten cadangan jika server kosong, SRQ-20, Poin Sehat
js/ui.js, util.js       komponen tampilan dan fungsi bantu
js/lock.js              kunci PIN lokal, kunci otomatis, keluar cepat
js/reminders.js         jadwal pengingat, notifikasi, dan langganan push
js/alarm.js             musik alarm (disintesis di perangkat), getaran, layar alarm
js/voice.js, a11y.js    rekaman suara materi, pemilihan suara HP, perapian teks
js/form.js, expr.js     mesin formulir, skor, dan logika gaya XLSForm
js/evalspec.js          kuesioner MAUQ + penerimaan + NPS
js/study.js, usage.js   data studi tanpa identitas, penghitung pemakaian
js/directory.js         direktori layanan: kategori, Excel, jarak
js/xlsx.js, xlsform.js  baca/tulis Excel tanpa pustaka luar, impor/ekspor XLSForm
js/crypto.js            enkripsi end-to-end (kunci, cadangan PIN, kunci grup)
js/chatdata.js          data chat terenkripsi (pesan, foto, reaksi, status baca)
js/wachat.js            komponen chat ala WhatsApp
js/ai.js                Tanya AI lewat Worker
js/install.js           pilihan pasang aplikasi (PWA)
js/features.js          ikon flat & daftar fitur
js/screens/*.js         layar-layar (pengguna, pendamping, admin)
```

## Mengubah tampilan atau teks

- Warna dan gaya: `css/app.css` (variabel di `:root`).
- Teks layar: `js/screens/*.js`.
- Konten edukasi, FAQ, kuis, layanan, dan hadiah **tidak perlu diubah di kode**. Kelola dari **Panel Admin**.
- Setiap kali file diubah, naikkan `CACHE` di `sw.js` (misalnya `temanii-v2`) agar pengguna mendapat versi terbaru.

## Versi 8

Panduan pemasangan lengkap: **`server/PANDUAN-V8.md`**. Urutannya: aturan Firestore → Worker → web.

- **Logo layar PIN** tidak lagi bertumpuk dengan tulisan "Catatan Harian" di layar HP kecil.
- **Push saat aplikasi tertutup** untuk pengingat obat/alarm, chat, pesanan, antrean, catatan pemeriksaan, permintaan pendamping, dan pengumuman. Payload push kosong dan teks notifikasi netral. Atur di `#/notifikasi`.
- **Rating & ulasan ala ojek daring** untuk layanan, nakes, mitra, dan pendamping. Ditanyakan setelah transaksi selesai, berisi tag, ulasan publik dengan alias, dan saran pribadi untuk perbaikan mutu.
- **Peran Layanan (fasyankes):**
  - pendaftaran dengan persetujuan admin, dan staf multi-peran lewat undangan;
  - dasbor antrean, cek-in lewat QR atau kode dari **Kartu Pasien** (ID pasien tetap TMN-…);
  - izin data per layanan yang bisa dicabut; data HIV terpisah dan mati secara bawaan.
- **Catatan pemeriksaan (PHR):** nakes menulis keluhan, tanda vital, diagnosis, lab, resep, dan jadwal kontrol. Pasien memilih mana yang masuk ke Obatku dan pengingat.
- **Pengumuman & push dari admin:** sasaran per peran, kota, atau topik, dan bisa dijadwalkan.
- **Pilih pendamping:** daftar pendamping yang disetujui admin, lengkap dengan status online dan kuota. Pendaftaran pendamping mengikuti skema mitra. Cara lama dengan kode tetap ada.

## Versi 7.1

- **Bingkai layar** (`js/viewport.js`): halaman tidak digulir; hanya `#app` yang digulir, setinggi layar yang terlihat. Pakai `toTop()`/`pageY()`, bukan `window.scrollTo`. Di CSS pakai `var(--vvh)` (tinggi), `var(--sat)`/`var(--sab)` (jarak aman), dan `var(--toph)` (tinggi kepala), bukan `100vh` atau `env()`.
- **Asisten Temanii** menggantikan nama "Teman". Nama model AI tidak ditampilkan.

## Fitur versi 7

- **Topik kesehatan** (`#/topik`): pengguna memilih yang ingin dijaga. HIV menjadi salah satu pilihan.
- **TB, sifilis, hepatitis B, IMS**: skrining (`#/tb`, `#/ims`, `#/sifilis`, `#/hepatitis`) dan rencana pengobatan (`#/rawat`) berisi jadwal, obat, tanda bahaya, dan PMO.
- **PTM**: cek jantung & gula (`#/cek-jantung`), hasil ukur (`#/ukur`), asma & PPOK (`#/paru`), deteksi dini kanker (`#/kanker`).
- **Dua masa depan** (`#/masa-depan`) dan **rencana aksi** (`#/rencana`).
- **Semua obat** (`#/obatku`): harian atau hari tertentu, stok, dan alarm.
- **Dua bahasa**: pilihan di sambutan, halaman masuk, dan Tampilan & aksesibilitas. Panel admin, pendamping, dan mitra tetap berbahasa Indonesia.

| Berkas | Isi |
|---|---|
| `js/care.js` | Algoritme skrining dan rencana pengobatan (teks dua bahasa) |
| `js/risk.js` | Model risiko, klasifikasi, dan sumber angka |
| `js/lang.js`, `js/translate.js`, `js/en.js` | Bahasa: teks baru memakai `L("id", "en")`; layar lama diterjemahkan lewat kamus `en.js` |
| `js/screens/care.js`, `meds.js`, `ptm.js`, `future.js` | Layar baru |

Mengubah teks Indonesia di layar lama? Ubah juga kuncinya di `js/en.js`. Bila tidak cocok, teks itu tampil dalam bahasa Indonesia.

## Fitur versi 6

- **Nilai Temanii** (`#/nilai`): rating 5 bintang, saran & masukan (anonim atau nama samaran, langsung tampil), dan kuesioner MAUQ + penerimaan + NPS. Ajakan menilai muncul di Beranda setelah 14 hari.
- **Laporan** (dahulu Laporan Dinkes) dengan 5 tab. Bisa dicetak/PDF dan diunduh ke Excel.
- **Statistik**: kunjungan, pengguna aktif harian/mingguan/bulanan, pemasangan PWA per jenis perangkat.
- **Instrumen skrining buatan admin**: 22 jenis isian, logika tampil, perhitungan, skor, kategori hasil, impor/ekspor XLSForm. Lihat `PANDUAN-STUDI.md` di paket server.
- **Direktori layanan**: unggah massal lewat Excel, dan urutan terdekat dengan GPS (opsional, posisi tidak disimpan).
- **Suara pembaca**: memilih suara Indonesia paling alami di HP, membaca singkatan dengan benar, jeda antarkalimat. Admin bisa merekam atau mengunggah suara manusia per materi.
- **Ikon flat** menggantikan emoji di menu, tips, dan tombol. Emoji hanya dipakai untuk pilihan dan riwayat perasaan, serta di isi pesan chat.
- **Pengingat & alarm** (`#/pengingat`): alarm dengan 4 pilihan musik dan getaran, atau notifikasi saja; push saat aplikasi tertutup lewat Worker.
- **PrEP LEN**: informasi, status ketersediaan yang dikelola admin, catatan suntikan, jadwal 26 minggu ± 2 minggu, pengingat, dan kategori di direktori.

## Fitur versi 3

### Pembuka & pemasangan
- **Animasi pembuka**: logo Temanii tampil sekitar 2 detik setiap aplikasi dibuka. Ketuk layar untuk melewati. Pengguna yang memilih "kurangi gerakan" di perangkatnya mendapat versi singkat.
- **Pasang aplikasi atau lanjut di browser**: pilihan ini muncul saat aplikasi pertama kali dibuka.
  - Chrome, Edge, Samsung Internet dan Opera (Android & laptop): pasang dengan sekali ketuk.
  - iPhone/iPad: Apple tidak mengizinkan pemasangan otomatis, jadi ditampilkan langkah bergambar ("Bagikan → Tambah ke Layar Utama").
  - Tawaran bisa dibuka lagi di **Semua → Pasang aplikasi**.
  - Nama di layar utama tetap **"Catatan Harian"** demi kerahasiaan.

### Tampilan responsif
- **HP kecil (320 px) sampai laptop.** Di layar ≥ 900 px menu bawah berganti menjadi menu samping.
- **Dasbor pendamping/admin**: di HP memakai laci menu (☰), dan tabel berubah menjadi kartu.
- **Ikon flat beranimasi** di Kesehatanku, Semua Menu, Beranda dan Dukungan.
- **Pilihan perasaan** memakai emoji 😢 😟 😐 🙂 😄.

### Chat pendamping & Komunitas ala WhatsApp, terenkripsi end-to-end
- **Tampilan pesan**: gelembung chat, pemisah tanggal, penanda "N pesan belum dibaca", tombol ke pesan terbaru.
- **Status pesan**: ✓ terkirim, ✓✓ diterima, ✓✓ biru dibaca, serta "sedang mengetik…".
- **Isi pesan**: emoji (panel dengan riwayat), foto, keterangan foto, dan format *tebal* _miring_ ~coret~.
  - Foto dikompres dan data lokasinya dibuang sebelum dikirim.
  - Di grup, foto dari orang lain tampil buram sampai diketuk.
- **Tindakan pada pesan**: balas dengan kutipan (geser ke kanan atau tekan lama), reaksi emoji, salin, hapus untuk semua.
  - Di grup ada juga laporkan pesan dan info pesan (siapa yang sudah membaca).
- **Kotak masuk pendamping** (`#/staf/pesan`): dua panel di laptop, satu panel di HP.
- **Grup komunitas**: moderator (pendamping/admin) bisa menghapus pesan yang melanggar, dan admin meninjau laporan di **Admin → Moderasi**.
- **Enkripsi**:
  - WebCrypto ECDH P-256 + AES-GCM 256.
  - Kunci privat hanya ada di perangkat, dengan cadangan yang dienkripsi PIN (PBKDF2 600.000 putaran).
  - Di grup, kunci dibagikan otomatis ke anggota baru oleh anggota atau moderator yang sedang online.
  - Detail ada di `KEAMANAN.md` paket server.

## Fitur versi 5

### Panduan & bantuan di setiap halaman
- Tombol **?** di kanan atas setiap halaman (juga di chat, dasbor pendamping/admin, dan halaman tamu) membuka:
  - tips halaman itu;
  - **tur terpandu** yang menyorot bagian penting langkah demi langkah;
  - **Bacakan halaman** (suara, bahasa Indonesia);
  - pengaturan cepat ukuran tulisan dan kontras.
- Tur tampil otomatis **sekali** saat halaman dibuka pertama kali. Tur bisa dimatikan atau ditampilkan ulang di Tampilan & aksesibilitas.
- Tombol bantuan sengaja diletakkan di kepala halaman, bukan melayang. Tombol melayang menutupi isi dan menu bawah di HP kecil.

### Tampilan & aksesibilitas (`#/tampilan`)
- **Ukuran tulisan**: 100%, 115%, 130%, 150%. Seluruh tampilan ikut menyesuaikan tanpa menggulir ke samping.
- **Kontras tinggi** dan **kurangi gerakan**. Keduanya otomatis mengikuti pengaturan HP sampai diubah.
- **Huruf mudah dibaca**, **teks tebal**, **tombol lebih besar**, **garis bawah tautan**.
- **Baca layar** dengan kecepatan suara yang bisa diatur.
- Fokus keyboard terlihat jelas. Sakelar dan kotak centang punya area sentuh minimal 44 px.

### Tata letak rapi di semua ukuran
- Kata tidak lagi terpotong di tengah. Kata bertanda hubung (mis. "berturut‑turut") dan rentang jam tetap utuh.
- Tombol terakhir tidak lagi tertutup menu bawah di iPhone, karena area indikator home sudah diperhitungkan.
- Kolom isian ≥16 px agar Safari tidak memperbesar halaman sendiri.
- Diperiksa otomatis di lebar 320, 375, 390, 430, 768, dan 1280 px, termasuk tinggi layar Safari saat bilah alat tampil, serta pada tulisan 150%.

### Layanan Premium (telekonsultasi berbayar)
- **Pasien** (`#/premium`):
  - Pilih layanan (chat atau tatap muka), lihat nakes **online** beserta profil, verifikasi, rating, dan ulasan, lalu **Pesan**. Bisa juga **Konsultasi cepat**, yang memilihkan nakes online terbaik.
  - Nakes punya 3 menit untuk menerima. Bila tidak menerima atau menolak, pesanan **otomatis dialihkan** ke nakes online lain dengan layanan yang sama.
  - Setelah diterima, pasien **bayar lewat Mayar** (QRIS, VA, e‑wallet). Lalu **chat konsultasi terenkripsi end‑to‑end** terbuka.
  - Setelah selesai, pasien memberi **rating & ulasan**.
- **Mitra** (`#/mitra-daftar`, `#/mitra`):
  - Mendaftar sebagai **praktik mandiri** (dokter, dokter gigi, psikolog, perawat, bidan, apoteker, ahli gizi, fisioterapis, konselor) atau **institusi** (klinik, RS, puskesmas, lab, apotek, komunitas, LSM/yayasan). Isiannya sesuai jenis: STR/SIP/SIPP/SIPA, NIB, izin fasyankes, NPWP, akta, penanggung jawab.
  - Dokumen **dienkripsi** untuk admin. Mitra juga mengisi usulan layanan dan tarif, serta rekening.
  - Dasbor berisi: Online/Offline, pesanan masuk (berbunyi), layanan, profil, dan keuangan (saldo, transaksi, tarik saldo).
- **Admin**:
  - **Mitra Premium**: verifikasi, buka dokumen, setujui dengan tarif akhir, minta perbaikan, atau nonaktifkan.
  - **Layanan & tarif**: katalog dan tarif standar, tinjau usulan layanan mitra.
  - **Keuangan**: ringkasan, pengaturan potongan, minimal penarikan, dan biaya transfer; penarikan menunggu transfer; refund; unduh CSV.
- Bagi hasil **5%** dari tarif yang disetujui. Penarikan minimal **Rp100.000**, dan biaya transfer ditanggung mitra (semua bisa diatur admin).
- Status "lunas" hanya ditulis Worker setelah memeriksa Mayar. Cara pasangnya ada di `ai-worker/PANDUAN-PREMIUM.md`.

## Fitur versi 4

### Tanya AI cloud (Gemini gratis, bisa ganti Claude/OpenAI)
- Pertanyaan dikirim lewat **Cloudflare Worker** Temanii (folder `ai-worker` di paket server). Kunci API ada di Worker, tidak di aplikasi.
- Jawaban mengalir kata demi kata (cepat terasa), dirender dengan poin dan huruf tebal.
- **Pengaman**:
  - Nama, status HIV, dan data kesehatan tidak pernah dikirim.
  - Nomor HP dan email disamarkan sebelum dikirim.
  - Pesan krisis dijawab dengan teks tetap tanpa melewati AI.
  - Rujukan dari FAQ terverifikasi ikut dikirim agar jawaban akurat.
- Pengguna menyetujui pemberitahuan privasi sekali sebelum memakai AI.
- Tanpa internet, bila kuota penuh, atau bila `APP.ai.endpoint` masih kosong, Asisten Temanii menjawab dari FAQ.
- Cara pasang: `ai-worker/PANDUAN-AI.md`. Model offline (wllama) sudah dihapus.

### Chat ala WhatsApp, lengkap
- **Tekan lama** pesan (atau klik kanan / panah ⌄ di komputer) untuk masuk mode pilih. Ketuk pesan lain untuk memilih beberapa sekaligus.
- **Aksi**: Balas, Bintangi, Sematkan, Salin, Teruskan, Hapus, serta menu ⋮ (Info, Edit, Laporkan, Pilih semua). Geser pesan ke kanan juga untuk membalas.
- **Hapus untuk saya** (kapan saja) dan **Hapus untuk semua orang** (pesan sendiri, maks. 48 jam). Moderator bisa menghapus pesan siapa pun di grup.
- **Edit** pesan teks sendiri dalam 15 menit (tanda "diedit").
- **Teruskan** ke chat pendamping atau grup lain (maks. 5 tujuan). Isinya dienkripsi ulang dengan kunci tujuan.
- **Pesan suara**: tahan atau ketuk mikrofon, maks. 2 menit, putar 1×/1,5×/2×.
- **Dokumen PDF** maks. ±700 KB, dan **foto** dengan keterangan.
- **Pesan berbintang**, **sematkan** (maks. 3; di grup hanya moderator), **cari** isi chat, **bersihkan chat**.
- Semua tetap **terenkripsi end-to-end**. Bintang dan "hapus untuk saya" tersimpan privat di akunmu.

### Carousel "Info & tips terbaru" di Beranda
- Dikelola admin di **Admin → Sorotan beranda**.
- Isi tiap kartu: judul, ringkasan, gambar unggahan (dikompres otomatis), video YouTube, tautan Instagram/TikTok/Facebook/X, tombol ajakan, dan sumber.
- Bisa diatur tanggal mulai dan berhenti tayang. Kartu berputar otomatis tiap 6 detik dan bisa digeser.

### Materi edukasi yang lebih hidup + bisa dibagikan
- Admin → Konten → Edukasi kini punya kolom gambar sampul, galeri, video, isi berformat (subjudul, daftar, tebal, tautan), tautan terkait, dan sumber asli.
- **Video YouTube** diputar di aplikasi dalam mode privasi (`youtube-nocookie`). YouTube baru dihubungi setelah pengguna menekan putar.
- **Instagram/TikTok** tampil sebagai kartu yang membuka aplikasinya, tanpa memuat skrip pelacak.
- **Bagikan** memakai menu berbagi HP atau salin tautan. Tautannya `…/#/baca/<id>`, dan siapa pun bisa membuka materi lengkapnya tanpa mendaftar, dengan ajakan bergabung.
- Setiap materi dan sorotan menampilkan **jumlah dibaca** (sekali per perangkat per hari) dan **jumlah dibagikan**. Admin melihat angkanya di tabel konten.

### Riwayat perasaan (Dukungan)
- Persentase tiap perasaan untuk **7 hari, 30 hari, 3 bulan, dan 1 tahun**.
- Perbandingan "hari berat & kurang" dengan periode sebelumnya.
- Kalender warna harian untuk 7 dan 30 hari; grafik rata-rata mingguan untuk 3 bulan dan setahun.

### Riwayat skrining (`#/riwayat`, dari Kesehatanku atau Semua fitur)
- Semua skrining tercatat dan tampil di satu tempat: risiko HIV, tes HIV, IMS, TB, SRQ-20, kualitas hidup, keluhan, dan viral load.
- Untuk setiap jenis: hasil terakhir, riwayat titik berwarna (dengan ikon), dan grafik tren (SRQ-20 dengan garis batas, kualitas hidup dengan zona "baik").
- **Jadwal berikutnya**, dengan tanda **terlambat** bila lewat jadwal.
- **Motivasi**: cincin "skrining terkini", jumlah skrining 12 bulan, dan rangkaian bulan berturut-turut.
- Cek IMS kini punya tombol **Simpan ke riwayat skrining**.

## Merilis versi baru (agar aplikasi terpasang ikut diperbarui)

1. Ubah file yang perlu, lalu **naikkan nama cache di `sw.js`**, misalnya `temanii-v7.1` → `temanii-v7.2`. Langkah ini yang memicu pembaruan di HP.
2. Commit dan push. GitHub Pages butuh hingga ±10 menit untuk menyebarkan file baru.
3. Di HP pengguna, aplikasi memeriksa versi baru setiap kali dibuka atau kembali aktif, dan setiap 30 menit. Bila ada, muncul bilah **"Versi baru Temanii sudah siap · Muat ulang"**. Jika diabaikan, versi baru tetap terpakai saat aplikasi dibuka berikutnya.
4. Nama, ikon, dan warna di `manifest.webmanifest` diperbarui oleh sistem HP sendiri. Di Android bisa butuh hingga sehari; di iPhone baru berubah setelah aplikasi dipasang ulang.

## Batasan yang disengaja (paket gratis Spark)

- **Notifikasi chat hanya saat aplikasi/peramban terbuka.** Push ke HP yang aplikasinya tertutup butuh Cloud Functions (Blaze).
- **Pengingat saat aplikasi tertutup** dikirim Worker (`PANDUAN-PUSH.md`). Bunyinya memakai nada notifikasi HP; musik alarm hanya diputar saat aplikasi terbuka.
- **Foto chat disimpan terenkripsi di Firestore**, bukan di Firebase Storage yang butuh Blaze. Ukurannya maksimal ±560 KB setelah kompresi, dan setiap foto memakai ±0,7 MB kuota (1 GiB gratis).
- **Gambar konten publik** disimpan sebagai dokumen Firestore (`pubmedia`, maks. ±650 KB per gambar), bukan Storage. Video tidak diunggah: pakai tautan YouTube.
- **Pesan suara dan PDF** disimpan terenkripsi di Firestore (maks. ±700 KB per berkas).
- **AI** memakai paket gratis Gemini. Kuotanya terbatas per menit dan per hari; bila penuh, Asisten Temanii menjawab dari FAQ.
