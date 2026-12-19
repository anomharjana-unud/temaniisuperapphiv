# Panduan Memperbarui ke Temanii Versi 8 (langkah demi langkah)

Isi versi 8:
- logo PIN yang tidak lagi bertumpuk;
- push saat aplikasi tertutup untuk pengingat, chat, pesanan, antrean, catatan pemeriksaan, dan pengumuman;
- rating dan ulasan;
- peran **Layanan** (fasyankes): antrean, Kartu Pasien dengan QR, catatan pemeriksaan (PHR), dan izin akses data;
- daftar pendamping yang bisa dipilih.

Semua tetap berjalan di paket **gratis Firebase Spark** dan **Cloudflare Workers gratis**. Tidak ada migrasi data.

> Urutan penting: **(1) aturan Firestore → (2) Worker → (3) aplikasi web**. Bila aplikasi web terbit lebih dulu, fitur baru akan ditolak aturan lama ("Missing or insufficient permissions").

---

## Langkah 1 – Terbitkan aturan Firestore v8

Ada dua cara. Pilih salah satu.

**Cara A, lewat Console (tanpa instalasi):**
1. Buka https://console.firebase.google.com → proyek Temanii → **Firestore Database → Rules**.
2. Hapus semua isi editor. Salin seluruh isi `server/firestore.rules` dari repo ini, tempel, lalu klik **Publish**.
3. Pastikan baris pertama komentar menyebut **v8**.

**Cara B, lewat Firebase CLI:**
```bash
cd server
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project ID-PROYEK-ANDA
```

Query baru hanya memakai filter kesamaan (`==`), jadi **tidak perlu indeks tambahan**.

## Langkah 2 – Perbarui Worker `temanii-ai`

Worker sekarang juga bertugas:
- mengirim push untuk chat, pesanan, antrean, catatan pemeriksaan, dan permintaan pendamping (`/notify`);
- melayani kotak masuk notifikasi (`/push/inbox`);
- menyiarkan pengumuman terjadwal (cron tiap menit).

1. Salin `server/ai-worker/worker.js` ke folder Worker Anda dan **timpa** file lama.
2. Di `wrangler.toml` milik Anda, **jangan timpa nilai yang sudah terisi**. Cukup pastikan isinya seperti ini:
   ```toml
   VAPID_PUBLIC = "kunci-publik-Anda"
   VAPID_SUBJECT = "mailto:email-lembaga@contoh.org"
   PUSH_BATCH = "45"          # paket gratis: 45 · Workers Paid: 500
   [triggers]
   crons = ["*/5 * * * *", "* * * * *"]
   ```
3. Bila kunci VAPID belum ada:
   - Buka `server/tools/buat-kunci-vapid.html` di browser dan klik buat kunci.
   - Kunci publik diisi ke `VAPID_PUBLIC`. Kunci privat disimpan sebagai rahasia:
     ```bash
     npx wrangler secret put VAPID_PRIVATE
     ```
   - Pastikan rahasia `FIREBASE_SA` (JSON akun layanan Firebase) sudah ada. Push dan Premium memakainya.
     ```bash
     npx wrangler secret put FIREBASE_SA
     ```
4. Terbitkan Worker:
   ```bash
   npx wrangler deploy
   ```
5. Periksa Worker dengan membuka `https://temanii-ai.<akun>.workers.dev/health`. Di bagian `push`, harus terlihat:
   - `vapidPublic: "terisi"`, `vapidPrivate: "terisi"`, `serviceAccount: "terisi"`;
   - `version: "8 …"`;
   - `batch` sesuai paket.

   Di dasbor Cloudflare → Workers → temanii-ai → **Settings → Triggers**, harus tampak dua cron.

**Paket gratis vs berbayar.** Paket gratis membatasi tiap jalannya cron hanya ±50 permintaan keluar. Karena itu `PUSH_BATCH=45` mengirim maksimal 45 push per menit. Pengumuman ke 900 orang akan selesai dalam ±20 menit, dan antreannya otomatis berlanjut tiap menit. Setelah pindah ke Workers Paid, ubah ke `500` lalu jalankan `wrangler deploy` lagi.

## Langkah 3 – Terbitkan aplikasi web

Kode sudah di-push ke cabang `main`, jadi GitHub Pages menerbitkannya sendiri dalam 1–2 menit. Service worker naik ke `temanii-v8.0`, sehingga aplikasi yang sudah terpasang ikut diperbarui saat dibuka berikutnya.

Bila `js/config.js` di server Anda berbeda dari repo, pastikan isinya tetap. Versi 8 **tidak** mengubah `config.js`.

## Langkah 4 – Uji push di Android (OPPO Reno 2F, Chrome)

1. Buka temanii.com di Chrome. Tunggu ±10 detik, lalu tutup dan buka lagi agar versi 8 termuat.
2. Pasang aplikasi lewat **menu ⋮ → Tambahkan ke layar utama / Instal aplikasi**.
3. Masuk, lalu buka **Pengaturan → Notifikasi** (atau kartu "Aktifkan notifikasi" di Beranda) dan tekan **Aktifkan**. Izinkan notifikasi.
4. Setelan khusus OPPO/ColorOS. Tanpa ini, push sering tertunda saat aplikasi tertutup:
   - Setelan → Aplikasi → **Chrome** → Penggunaan baterai → **Izinkan aktivitas latar belakang**, dan matikan "Optimalkan".
   - Setelan → Aplikasi → Chrome → **Notifikasi**: semua diizinkan, termasuk di layar kunci.
   - Bila ada menu **Mulai otomatis / Auto launch**, nyalakan untuk Chrome.
5. Uji:
   - Buat pengingat obat 2–3 menit ke depan, tutup aplikasi sepenuhnya (geser dari daftar aplikasi terbaru), lalu tunggu.
   - Minta akun lain mengirim chat, lalu tunggu notifikasi "Ada pesan baru".
   - Kirim pengumuman uji dari akun admin (lihat Langkah 5).

**iPhone:** push hanya berjalan bila Temanii dipasang ke Layar Utama (Safari → Bagikan → Tambah ke Layar Utama) di iOS 16.4 ke atas, lalu notifikasi diaktifkan dari aplikasi yang dibuka lewat ikon itu.

**Isi notifikasi selalu netral.** Contohnya "Catatan Harian: ada pengingat", tanpa nama obat atau penyakit. Pesan push dari server **kosong**: HP mengambil teksnya sendiri dari Worker. Penyedia push (Google/Apple) tidak pernah melihat isinya.

## Langkah 5 – Alur admin

Masuk sebagai admin dan buka **Panel admin**. Ada empat menu baru:

| Menu | Yang dilakukan |
|---|---|
| **Pengumuman & push** | Tulis judul dan isi, bisa mengambil dari materi/sorotan. Pilih sasaran: peran, kota, topik. Kosong berarti semua. Centang **Kirim sebagai push** dan isi waktu kirim bila ingin terjadwal. Secara bawaan, layar kunci hanya menampilkan "Ada pengumuman baru". Centang "Tampilkan judul" hanya untuk pengumuman yang tidak sensitif. |
| **Layanan kesehatan** | Tinjau pendaftaran fasyankes dan dokumen legalitasnya (terenkripsi). Isi profil layanan, lalu **tautkan ke entri direktori** yang sudah ada bila ada, dan klik **Setujui**. Pendaftar otomatis menjadi *pengelola* layanan itu. |
| **Pendamping** | Setujui pendaftaran pendamping/konselor. Atur **kuota** dampingan dan apakah ia **tampil** di daftar "Pilih pendamping". |
| **Ulasan** | Lihat semua rating dan ulasan. Sembunyikan ulasan yang tidak pantas. |

**Alur layanan (fasyankes):**
1. Pengelola mendaftar lewat halaman awal → **Daftar sebagai layanan kesehatan**, atau dari menu Semua fitur.
2. Setelah disetujui, buka **Dasbor layanan → Staf**, lalu buat **undangan** untuk tiap staf dengan peran pengelola, dokter, perawat/bidan, analis lab, apoteker, konselor, atau resepsionis.
3. Kirim tautan `temanii.com/#/gabung-layanan/KODE` ke staf. Staf mendaftar atau masuk, lalu bergabung.
4. **Resepsionis** hanya melihat identitas dan antrean. **Peran klinis** melihat ringkasan kesehatan sesuai izin pasien dan menulis catatan pemeriksaan.

**Alur pasien:**
1. Pasien membuka **Kartu Pasien**, memilih data yang dibagikan, dan menunjukkan QR atau kode 8 karakter (mis. ABCD-1234). Data HIV **tidak** ikut kecuali dicentang khusus.
2. Petugas membuka **Cek-in** dan memindai QR dengan kamera atau mengetik kodenya. Setelah **Terima**, pasien tercatat di layanan itu.
3. Nakes mengisi **Catatan pemeriksaan**: keluhan, tanda vital, diagnosis, hasil lab, resep, dan jadwal kontrol.
4. Pasien mendapat notifikasi. Di **Catatan pemeriksaan**, pasien memilih resep, hasil lab, dan jadwal kontrol yang masuk ke Obatku dan pengingat.
5. Setelah kunjungan **selesai**, pasien diminta memberi rating bintang 1–5, tag, dan saran pribadi. Rating ini bisa dilewati dan hanya ditanyakan ulang sekali.
6. Pasien bisa **mengubah atau mencabut izin** kapan saja di **Pengaturan → Akses layanan**.

**Pilih pendamping:**
- Pengguna membuka **Pilih pendamping** dan menyaring menurut kota, fokus, atau yang sedang online, lalu mengirim permintaan.
- Pendamping menerima atau menolak di menu **Permintaan**. Bila diterima, chat E2E langsung tersambung.
- Cara lama dengan kode pendamping tetap berlaku.

Layanan yang **belum punya akun** tetap tampil di direktori seperti biasa. Pemesanan ke layanan itu masih masuk ke panel admin, seperti versi sebelumnya.

## Langkah 6 – Uji cepat setelah terbit

- [ ] `/health` Worker menunjukkan bagian push terisi semua.
- [ ] Akun pengguna: Beranda → Kartu Pasien menampilkan QR dan ID TMN-….
- [ ] Akun admin: kirim pengumuman ke "Pengguna" dengan push aktif. Notifikasi masuk ke HP yang tertutup dalam 1–2 menit.
- [ ] Akun pengelola layanan uji: Antrean → Cek-in → Rekam → pasien menerima notifikasi "Ada catatan pemeriksaan baru".
- [ ] Pasien menyetujui resep, lalu obat muncul di Obatku dan pengingatnya berbunyi.
- [ ] Layar PIN di HP: logo dan tulisan "Catatan Harian" tidak bertumpuk.

## Catatan privasi dan batasan

- Catatan pemeriksaan adalah **PHR (catatan kesehatan pribadi)**, **bukan RME resmi** menurut Permenkes 24/2022. Fasyankes tetap wajib mencatat di RME/SIMRS resminya. Temanii membantu pasien menyimpan salinan dan pengingat.
- Admin **tidak bisa** membaca catatan pemeriksaan, ringkasan kesehatan, atau chat. Ini dijaga aturan Firestore, bukan sekadar disembunyikan di tampilan.
- Staf layanan hanya bisa membaca data pasien yang **memberi izin ke layanannya**, sesuai cakupan yang dicentang, dan selama izin belum dicabut atau kedaluwarsa.
- Kode kunjungan berlaku 24 jam dan hanya bisa dipakai oleh satu layanan.
- Kuota push gratis: lihat Langkah 2. Pengingat obat dan alarm diprioritaskan di depan pengumuman.
