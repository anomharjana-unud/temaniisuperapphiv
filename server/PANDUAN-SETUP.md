# Panduan Setup Server Temanii (Firebase)

Panduan ini menyiapkan "server" Temanii di Firebase (paket gratis **Spark**). Server untuk aplikasi ini hanya terdiri dari tiga bagian: **Firestore** sebagai basis data, **Authentication** untuk login, dan **aturan keamanan**. Aplikasinya sendiri di-hosting di GitHub Pages (lihat README.md di zip aplikasi).

Perkiraan waktu: 30–45 menit.

## Isi paket

| File | Fungsi |
|---|---|
| `firestore.rules` | Aturan keamanan: siapa boleh membaca atau menulis data apa. **Bagian terpenting.** |
| `firestore.indexes.json` | Indeks kueri (opsional di jalur konsol, dipakai jika deploy lewat CLI) |
| `firebase.json`, `.firebaserc.example` | Konfigurasi Firebase CLI |
| `seed/seed-data.json` | Konten awal: edukasi, kuis, FAQ asisten, ruang komunitas, layanan contoh, hadiah, kuesioner |
| `seed/seed.html` | Alat impor konten awal lewat peramban (opsional; panel Admin juga punya tombol impor) |
| `tests/` | Uji otomatis aturan keamanan dengan emulator Firebase |
| `ai-worker/` | Cloudflare Worker: Tanya AI (`PANDUAN-AI.md`) dan pembayaran Layanan Premium lewat Mayar (`PANDUAN-PREMIUM.md`) |
| `ai-worker/PANDUAN-PUSH.md` | Pengingat saat aplikasi tertutup (versi 6) |
| `tools/buat-kunci-vapid.html` | Pembuat kunci untuk pengingat push |
| `template/templat-direktori-layanan.xlsx` | Templat unggah massal layanan (juga bisa diunduh dari panel admin) |
| `PANDUAN-STUDI.md` | Kuesioner MAUQ, instrumen skrining, XLSForm, dan cara membaca Laporan |
| `PANDUAN-KLINIS.md` | Ambang, algoritme, dan angka simulasi untuk ditelaah tim klinis (versi 7) |
| `KEAMANAN.md` | Catatan keamanan, privasi, dan kepatuhan. **Wajib dibaca sebelum memakai data nyata.** |

---

## Memperbarui dari versi 6 ke versi 7

Kerjakan **berurutan**. Data lama tidak berubah, tidak perlu indeks baru, dan **Worker tidak perlu diperbarui**.

1. **Cadangkan** `firestore.rules` yang sedang terpasang (Firestore → Rules → salin).
2. **Pasang `firestore.rules` versi 7** (Firestore → Rules → tempel → Publish). Lakukan sebelum langkah 3. Tanpa aturan baru, pendamping tidak bisa melihat rencana TB atau tensi, dan sebagian pengingat push tertolak.
3. **Push isi `temanii-app.zip`** ke GitHub. **Jangan menimpa `js/config.js` Anda.** Tidak ada pengaturan baru yang wajib.
4. **Telaah klinis**: minta tim klinis membaca `PANDUAN-KLINIS.md`. Semua modul langsung aktif bagi pengguna.
5. **Pendamping TB**: pengguna memilih sendiri "Pendampingku menjadi PMO" di rencana TB. Sampaikan ini ke para pendamping.
6. **Konten Inggris (opsional)**: di Admin → Konten dan Sorotan, buka "Versi Inggris". Di pembuat instrumen, pakai tab **Inggris** atau kolom `label::English (en)` pada XLSForm. Konten bawaan Temanii sudah punya versi Inggris.
7. **Direktori layanan**: pastikan ada layanan bertanda `tb`, `ims`, dan `igd`, karena hasil skrining mengarah ke sana.
8. **Uji aturan** di komputer: `cd tests && npm install && npm test` (butuh Java). Seharusnya 31 uji lolos.

Yang dilihat pengguna lama: beranda dan data HIV tetap sama, ditambah ajakan "Baru: jaga kesehatan lainnya juga". Pengguna baru memilih topik kesehatan lebih dulu, dan pertanyaan status HIV hanya muncul bila topik HIV dipilih.

## Memperbarui dari versi 5 ke versi 6

Kerjakan **berurutan**. Data lama tidak berubah dan tidak perlu indeks baru.

1. **Cadangkan dulu** `firestore.rules` yang sedang terpasang (salin dari Firestore → Rules) dan `worker.js` lama, supaya bisa kembali bila ada masalah.
2. **Pasang `firestore.rules` versi 6** (Firestore → Rules → tempel → Publish). Lakukan ini sebelum langkah 3. Tanpa aturan baru, rating, masukan, skrining baru, dan statistik akan ditolak.
3. **Push isi `temanii-app.zip`** ke GitHub. **Jangan menimpa `js/config.js` Anda.** Berkas lama tetap bisa dipakai tanpa perubahan.
4. **Perbarui Worker**: tempel `ai-worker/worker.js` → Deploy. Tanya AI dan pembayaran tetap berjalan seperti biasa.
5. **Nyalakan pengingat push**: ikuti `ai-worker/PANDUAN-PUSH.md` (kunci VAPID dan jadwal `* * * * *`). Bila dilewati, semua fitur lain tetap jalan, dan alarm hanya berbunyi saat aplikasi terbuka.
6. **Di panel admin:**
   - **Layanan**: buka halamannya sekali agar direktori diterbitkan. Lalu unggah Excel dan lengkapi koordinat.
   - **Konten**: konten yang sudah ada di server tidak berubah sendiri. Tambahkan materi dan FAQ PrEP LEN (contohnya ada di `seed/seed-data.json`, kunci `prep-len` dan `f3b`), dan periksa **Status PrEP LEN**.
   - **Instrumen skrining**: tambahkan contoh, coba pratinjaunya, lalu buat instrumen Anda.
7. **Uji aturan** di komputer: `cd tests && npm install && npm test` (butuh Java).

Pengguna akan melihat "Versi baru Temanii sudah siap". Alarm bermusik aktif secara bawaan dan bisa diubah di Pengingat & alarm.

## Memperbarui dari versi 4 ke versi 5

1. **Pasang `firestore.rules` terbaru** (Firestore → Rules → Publish). Aturan baru menambah koleksi Layanan Premium: `catalog`, `partners`, `partnerDocs`, `providers`, `orders`, `reviews`, `payouts`, `settings`.
2. **Push isi `temanii-app.zip`** ke GitHub. **Jangan menimpa `js/config.js` Anda**: lewati berkas itu saat mengunggah.
3. **Perbarui Worker**: tempel `ai-worker/worker.js` baru → Deploy. Tanya AI tetap berjalan seperti sebelumnya.
4. Untuk membuka **Layanan Premium**, ikuti `ai-worker/PANDUAN-PREMIUM.md`: akun layanan Firebase, API key dan webhook Mayar, lalu persiapan admin.
5. Uji aturan keamanan di komputer Anda: `cd tests && npm install && npm test` (butuh Java untuk emulator).

Tampilan & aksesibilitas, tur, dan perbaikan tata letak langsung aktif setelah langkah 2. Aplikasi yang sudah terpasang akan menampilkan "Versi baru Temanii sudah siap".

## Memperbarui dari versi 3 ke versi 4

1. **Pasang aturan keamanan baru** (Firestore → Rules → tempel `firestore.rules` → Publish). Aturan ini membuka **baca publik** hanya untuk koleksi `content`, `highlights`, dan `pubmedia` (materi yang memang boleh dibagikan), serta penghitung `contentStats` yang hanya bisa bertambah 1. Tanpa langkah ini, edit pesan, pesan suara/PDF, sematan grup, carousel, dan tautan berbagi akan ditolak.
2. **Pasang Tanya AI**: ikuti `ai-worker/PANDUAN-AI.md` (±15 menit), lalu isi `APP.ai.endpoint` di `js/config.js`. Bagian `ai` lama (model offline) diganti seluruhnya. Salin saja `firebaseConfig` Anda ke `config.js` yang baru.
3. **Push isi `temanii-app.zip` versi baru** ke GitHub. Folder `js/vendor/wllama` tidak dipakai lagi dan boleh dihapus dari repo.
4. **Admin → Sorotan beranda → Impor contoh bawaan**, lalu ganti dengan konten yang sudah ditelaah tim klinis.
5. Opsional: lengkapi materi di **Admin → Konten → Edukasi** dengan sampul, video, dan sumber.

Tidak perlu indeks baru. Data lama tetap terbaca.

## Memperbarui dari versi sebelumnya (v2 → v3)

Jika Firebase Anda sudah berjalan, cukup lakukan langkah berikut. **Urutannya penting.**

1. **Pasang aturan keamanan baru.** Firestore → Rules → tempel seluruh isi `firestore.rules` → Publish. Tanpa langkah ini chat terenkripsi, foto, dan grup komunitas akan ditolak (`permission-denied`).
2. **Push isi `temanii-app.zip` versi baru** ke repo GitHub. `js/config.js` lama Anda bisa dipakai lagi; cukup salin bagian `firebaseConfig`. Bagian `ai` adalah tambahan baru.
3. **Pendamping dan admin keluar, lalu masuk lagi** dengan nama dan PIN, lalu membuka Dasbor. Saat itu aplikasi:
   - membuat kunci enkripsi mereka;
   - mendaftarkan mereka sebagai moderator di setiap grup komunitas;
   - membuat kunci grup.
   Lakukan ini **sebelum** pengguna mulai memakai Komunitas.
4. **Pengguna lama** akan diminta PIN sekali saat membuka chat, untuk membuat kunci enkripsinya.
5. **Data lama:**
   - Pesan chat versi lama tetap tampil (belum terenkripsi). Pesan baru otomatis terenkripsi.
   - Unggahan forum Komunitas lama (koleksi `posts`) tidak dipindahkan ke grup baru dan tidak bisa dibaca lagi. Hapus koleksi `posts` di Firebase Console bila sudah tidak diperlukan.

> Indeks baru tidak diperlukan. Kueri `orderBy("at")` memakai indeks satu kolom otomatis.

## Langkah 1. Buat proyek Firebase

1. Buka https://console.firebase.google.com dengan akun Google milik lembaga, jangan akun pribadi.
2. Klik **Create a project** / **Tambahkan proyek**. Beri nama, misalnya `temanii-uji`.
3. Google Analytics: **matikan**. Aplikasi ini tidak memakai analitik, dan mematikannya mengurangi data yang keluar.
4. Pastikan paket tetap **Spark (gratis)**. Jangan upgrade ke Blaze, karena aplikasi ini tidak membutuhkannya.

## Langkah 2. Aktifkan Firestore di Jakarta

1. Menu **Build → Firestore Database → Create database**.
2. Pilih edisi **Standard**.
3. **Location: `asia-southeast2 (Jakarta)`**. Lokasi tidak bisa diubah setelah dibuat. Jakarta dipilih agar data tetap di Indonesia (lihat KEAMANAN.md).
4. Mode awal: **Start in production mode**. Aturan yang benar dipasang di Langkah 4.

## Langkah 3. Aktifkan login

1. Menu **Build → Authentication → Get started**.
2. Tab **Sign-in method → Email/Password → Enable**. Biarkan *Email link* mati. Simpan.
3. Tab **Settings**:
   - **User actions**: aktifkan *Email enumeration protection*.
   - **Password policy**: panjang minimum 6, tanpa syarat huruf atau simbol, karena PIN berisi 6 angka.

> Pengguna tidak memasukkan email. Aplikasi mengubah nama samaran menjadi alamat internal `namasamaran@temanii.invalid`, dan PIN dipakai sebagai kata sandi. Domain `.invalid` memang khusus untuk alamat yang tidak bisa menerima email. Jika pendaftaran gagal dengan pesan `auth/invalid-email`, ganti `authEmailDomain` di `js/config.js` (misalnya menjadi `pengguna.temanii.id`, domain yang tidak menerima email), lalu samakan isian domain di `seed.html`.

## Langkah 4. Pasang aturan keamanan

**Cara A, lewat konsol (paling mudah):**
1. **Firestore Database → tab Rules**.
2. Hapus semua isi editor, tempel seluruh isi `firestore.rules`, lalu klik **Publish**.

**Cara B, lewat Firebase CLI (disarankan untuk tim teknis):**
```bash
npm install -g firebase-tools
firebase login
cp .firebaserc.example .firebaserc     # ganti GANTI-PROJECT-ID dengan ID proyek
firebase deploy --only firestore       # memasang aturan dan indeks sekaligus
```

> Jika suatu layar menampilkan error `failed-precondition` dengan tautan pembuatan indeks, klik tautan itu saat masuk sebagai pemilik proyek. Firebase akan membuat indeksnya, biasanya dalam beberapa menit.

## Langkah 5. Daftarkan aplikasi web dan salin konfigurasi

1. **Project settings (ikon roda gigi) → General → Your apps → ikon `</>` (Web)**.
2. Beri nama `temanii-web`. **Jangan** centang Firebase Hosting, karena hosting memakai GitHub Pages.
3. Salin objek `firebaseConfig` yang ditampilkan.
4. Tempel nilainya ke `js/config.js` di repo aplikasi (`apiKey`, `authDomain`, `projectId`, `appId`, `messagingSenderId`).

> `apiKey` Firebase **bukan rahasia**. Ia hanya pengenal proyek, dan keamanan data dijaga oleh aturan di Langkah 4. Walau begitu, batasi kunci ini di Langkah 8.

## Langkah 6. Buat akun admin pertama

1. Publikasikan aplikasi ke GitHub Pages (README.md aplikasi), lalu buka aplikasinya.
2. Daftar seperti pengguna biasa dengan nama samaran khusus admin, misalnya `admin.lsm` (catat baik-baik), dan PIN 6 angka yang kuat (bukan 123456 atau tanggal lahir).
3. Selesaikan profil.
4. Di Firebase Console: **Firestore Database → Data → koleksi `users`**. Cari dokumen yang field `alias`-nya sama dengan nama samaran admin.
5. Ubah field **`role`** dari `user` menjadi **`admin`** (tipe string). Simpan.
6. Muat ulang aplikasi. Akun itu sekarang membuka **Panel Admin**.

> Ini satu-satunya kali peran diubah lewat konsol. Setelah ada admin, peran diatur di **Admin → Pengguna**. Aturan keamanan melarang siapa pun mengubah perannya sendiri.

## Langkah 7. Isi konten awal

Pilih salah satu cara:

- **Dari aplikasi (termudah):** Admin → **Konten**, **Layanan**, dan **Hadiah**. Di setiap bagian yang masih kosong ada tombol **Impor contoh bawaan**.
- **Dengan `seed/seed.html`:** jalankan server lokal di folder `seed`, misalnya `python3 -m http.server 8000`. Buka `http://localhost:8000/seed.html`, tempel `firebaseConfig`, masukkan nama samaran dan PIN admin, lalu klik **Cek saja** dan kemudian **Impor sekarang**.

**Wajib sebelum uji coba dengan pengguna:**
- Ganti semua layanan contoh bertanda `[ ]` dengan layanan nyata yang sudah dikonfirmasi, beserta jam buka, nomor, dan koordinat.
- Isi nama hadiah dan nominal yang sebenarnya, atau nonaktifkan hadiah jika dana insentif belum ada.
- Minta tim klinis menelaah semua konten edukasi, FAQ asisten, dan kuis.
- Isi `crisisNumber` di `js/config.js` dengan nomor layanan krisis yang aktif.

## Langkah 8. Pengamanan tambahan (disarankan)

1. **Batasi API key ke domain aplikasi:** buka https://console.cloud.google.com, pilih proyek yang sama, lalu **APIs & Services → Credentials**. Pilih kunci *Browser key (auto created by Firebase)* → **Application restrictions: Websites**. Tambahkan:
   - `https://NAMA-AKUN.github.io/*`
   - `http://localhost/*` (untuk pengujian)
   Simpan.
2. **Authorized domains:** Authentication → Settings → Authorized domains. Tambahkan `NAMA-AKUN.github.io`. Login nama samaran + PIN tidak memerlukannya, tetapi ini berguna jika kelak memakai metode login lain.
3. **Peringatan anggaran:** paket Spark tidak bisa ditagih, jadi tidak ada risiko biaya tak terduga. Pantau pemakaian di **Usage and billing**: kuota gratis 50.000 baca dan 20.000 tulis per hari.
4. **Pemilik proyek:** batasi peran Owner/Editor di **Project settings → Users and permissions** hanya untuk 1–2 orang dan aktifkan verifikasi 2 langkah di akun Google mereka. Pemilik proyek bisa melihat semua data di konsol.

## Langkah 9. Tambahkan pendamping

1. Petugas mendaftar di aplikasi seperti pengguna biasa. Sebaiknya nama samarannya diawali kode lembaga, misalnya `lsm.rina`.
2. Admin memverifikasi identitas petugas di luar aplikasi (tatap muka atau surat tugas), lalu di **Admin → Pengguna** mengubah perannya menjadi **Pendamping**.
3. Petugas masuk ulang. Ia membuka **Dasbor pendamping → Kode pendamping**, mengisi nama tampil, lembaga, dan jam layanan, lalu memberikan kode 6 angka itu kepada dampingan **secara langsung**.
4. Dampingan memasukkan kode di **Profil** atau **Chat**, dan memilih jenis data yang dibagikan di **Privasi**.

## Langkah 9b. Komunitas & enkripsi

- Grup komunitas diambil dari koleksi `rooms` (Admin → Konten → Ruang komunitas). Tanpa data, aplikasi memakai 4 grup bawaan.
- Kunci grup dibuat oleh pendamping/admin pertama yang membuka Dasbor. Anggota baru menerima kunci otomatis dari anggota atau moderator yang sedang online. Biasanya hanya beberapa detik, tetapi pastikan setidaknya satu pendamping membuka aplikasi setiap hari.
- Jika pengguna lupa PIN dan akunnya dibuat ulang, riwayat chat terenkripsi lamanya **tidak bisa dipulihkan**. Ini konsekuensi enkripsi end-to-end.

## Langkah 9c. Tanya AI

Ikuti `ai-worker/PANDUAN-AI.md`. Singkatnya:
1. Buat kunci Gemini API gratis di aistudio.google.com.
2. Pasang Worker `ai-worker/worker.js` di Cloudflare (gratis), lalu isi rahasia `GEMINI_API_KEY`, `FIREBASE_PROJECT_ID`, dan `ALLOWED_ORIGINS`.
3. Isi alamat Worker di `js/config.js` → `APP.ai.endpoint`.

## Langkah 9d. Sorotan beranda & materi yang dibagikan

- Admin → **Sorotan beranda** mengatur kartu carousel. Admin → **Konten → Edukasi** mengatur materi.
- Gambar yang diunggah dikompres di peramban admin, lalu disimpan di koleksi `pubmedia`. Tombol **Bersihkan gambar** menghapus gambar yang tidak dipakai materi mana pun.
- Koleksi `content`, `highlights`, dan `pubmedia` **bisa dibaca publik**. Jangan pernah menaruh data pengguna, nama pasien, atau foto yang memperlihatkan wajah orang tanpa izin tertulis di sana.

## Langkah 9e. Direktori layanan lewat Excel

1. Admin → **Layanan → Unduh templat kosong**. Isi satu baris per layanan; petunjuknya ada di lembar kedua.
2. **Unggah Excel**, tinjau hasil pemeriksaan (baru, diperbarui, perlu diperbaiki), lalu **Simpan**. Baris yang bermasalah tidak disimpan.
3. Untuk mengubah banyak data sekaligus: **Unduh direktori saat ini**, ubah, lalu unggah lagi. Baris dicocokkan lewat ID, atau lewat nama + kota.
4. Direktori diterbitkan sebagai paket `servicePacks`, sehingga ratusan layanan cukup 1–3 baca per pembukaan. Bila Anda mengubah koleksi `services` langsung di konsol Firebase, buka halaman Layanan di panel admin sekali agar terbit ulang.

## Langkah 10. Uji aturan keamanan (untuk tim teknis)

Butuh Node.js 18+ dan Java 11+.
```bash
cd tests
npm install
npx firebase setup:emulators:firestore
npm test
```
Semua uji harus **lulus**. Uji ini memeriksa, antara lain:
- pengguna tidak bisa menjadikan dirinya admin;
- pendamping tidak bisa membuka data yang tidak dibagikan atau data milik dampingan orang lain;
- admin tidak bisa membaca catatan kesehatan;
- unggahan yang disembunyikan tidak terbaca;
- pengguna tidak bisa menyetujui poinnya sendiri;
- pesan chat wajib terenkripsi (teks polos ditolak);
- cadangan kunci privat tidak bisa dibaca pendamping maupun admin;
- masukan anonim dan data studi tidak memuat uid, dan hanya pemiliknya yang bisa menariknya;
- penghitung statistik hanya bisa bertambah 1, dan langganan push hanya ke penyedia resmi;
- hanya anggota grup yang bisa membaca pesan grup, dan kunci grup terbungkus hanya untuk penerimanya.

Jalankan ulang uji ini setiap kali `firestore.rules` diubah.

---

## Pemecahan masalah

| Gejala | Penyebab dan solusi |
|---|---|
| Layar "Belum dikonfigurasi" | `js/config.js` masih berisi `GANTI...`. Isi sesuai Langkah 5. |
| `permission-denied` di semua layar | Aturan belum dipasang (Langkah 4), atau profil belum dibuat. Keluar lalu masuk lagi. |
| `failed-precondition` + tautan | Indeks belum ada. Klik tautannya (Langkah 4). |
| `auth/invalid-email` saat daftar | Ganti `authEmailDomain` (catatan di Langkah 3). |
| `auth/too-many-requests` | Firebase memblokir sementara karena PIN salah berkali-kali. Tunggu beberapa menit. |
| Admin tidak melihat panel admin | Field `role` harus persis `admin` (huruf kecil, tipe string). Muat ulang aplikasi. |
| Pendamping tidak melihat dampingan | Dampingan belum memasukkan kode pendamping, atau belum mengizinkan jenis data di Privasi. |
| "Menunggu kunci grup…" lama sekali | Belum ada anggota/moderator pemegang kunci yang online. Minta pendamping membuka Dasbor. |
| "Menunggu … mengaktifkan enkripsi" di chat | Lawan bicara belum masuk ke aplikasi versi baru. Minta ia keluar lalu masuk lagi dengan PIN. |
| AI gagal diunduh | Periksa koneksi ke huggingface.co dan ruang penyimpanan. Unduhan bisa dilanjutkan dengan mengetuk Unduh lagi. |
| Pengguna lupa PIN | Belum ada reset mandiri, karena tidak ada email asli. Pemilik proyek bisa menghapus akun di **Authentication → Users** dan pengguna mendaftar ulang, atau mengatur ulang kata sandi lewat Admin SDK. Jelaskan hal ini kepada pengguna saat pendaftaran. |
