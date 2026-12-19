# Catatan Keamanan, Privasi, dan Kepatuhan Temanii

Temanii menyimpan **data kesehatan terkait HIV**. Menurut UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP), data ini termasuk **data pribadi yang bersifat spesifik**. Kebocoran bisa berujung pada stigma, kehilangan pekerjaan, atau kekerasan terhadap pengguna. Baca dokumen ini sebelum aplikasi dipakai orang sungguhan.

> Dokumen ini adalah catatan teknis, **bukan nasihat hukum**. Konsultasikan dengan penasihat hukum atau DPO lembaga sebelum peluncuran.

## 1. Status: prototipe fungsional

- **Uji coba pertama hanya dengan data dummy.** Pakai nama samaran rekaan, tanggal lahir palsu, dan hasil lab rekaan. Gunakan proyek Firebase terpisah untuk uji coba (misalnya `temanii-uji`).
- Sebelum memakai data pasien nyata, lakukan:
  1. **Penilaian dampak pelindungan data (DPIA)** sesuai UU PDP Pasal 34, karena aplikasi ini memproses data spesifik dalam skala besar.
  2. Penunjukan **Pejabat Pelindungan Data (DPO)** di lembaga.
  3. Telaah **persetujuan (consent)** di layar daftar oleh penasihat hukum, termasuk dasar pemrosesan, jangka waktu penyimpanan, dan hak pengguna.
  4. Persetujuan etik jika kegiatan ini juga merupakan penelitian.
  5. Perjanjian kerja sama dengan Puskesmas/Dinkes yang mengatur pertukaran data.
  6. Telaah **pengiriman data ke luar negeri**. Data disimpan di region Jakarta, tetapi Google LLC adalah pemroses data asing, jadi periksa Pasal 56 UU PDP dan Data Processing Terms Google Cloud.

## 2. Apa yang sudah dilindungi

| Risiko | Perlindungan di Temanii |
|---|---|
| Orang lain membaca data pengguna | Aturan Firestore: hanya pemilik yang membaca datanya. Diuji otomatis di `tests/`. |
| Pendamping melihat terlalu banyak | Pendamping hanya melihat dampingan yang memasukkan kodenya, dan hanya jenis data yang diizinkan (kepatuhan, stok, lab, keluhan, skrining). Setiap akses dicatat dan bisa dilihat pengguna di **Privasi → Siapa yang mengakses**. |
| Admin menyalahgunakan akses | Admin **tidak bisa** membaca catatan kesehatan, chat, atau hasil skrining. Admin hanya melihat nama samaran, kota, dan peran. Laporan hanya agregat, dan angka 1–4 disamarkan menjadi "<5". |
| Seseorang mengangkat dirinya jadi admin/pendamping | Aturan melarang mengubah peran sendiri. Perubahan peran oleh admin dicatat di jejak akses. |
| Identitas asli terekspos | Login memakai nama samaran + PIN, tanpa email atau nomor HP. Nama asli opsional. Komunitas memakai nama samaran acak, dan nomor HP, email, tautan, serta akun media sosial disamarkan otomatis. |
| HP dipinjam atau dilihat orang lain | Kunci PIN lokal, kunci otomatis saat aplikasi ditinggal, tombol keluar cepat dan goyang HP, nama dan ikon netral "Catatan Harian", serta judul notifikasi netral. |
| Isi chat terbaca orang lain | Hanya pengguna dan pendamping yang ditunjuknya yang bisa membaca chat dan ringkasannya. Admin tidak bisa. Notifikasi peramban tidak menampilkan isi pesan atau nama. |
| Isi chat & grup dibaca server/admin | Enkripsi end-to-end (lihat bagian 2b). Aturan keamanan menolak pesan berisi teks polos. |
| Foto mengungkap lokasi | Foto digambar ulang sebelum dikirim, sehingga data EXIF (termasuk GPS) terbuang. Foto lalu dienkripsi. |
| Serangan XSS lewat unggahan | Semua teks pengguna di-escape sebelum ditampilkan. |
| Tebak PIN berulang | Firebase Authentication membatasi percobaan (`auth/too-many-requests`). |
| Data di perangkat | Cache Firestore offline disimpan di peramban (IndexedDB). **Tidak terenkripsi** di luar enkripsi bawaan perangkat. Sarankan pengguna mengaktifkan kunci layar HP. |
| Biaya tak terduga | Paket Spark tidak bisa ditagih. Fitur yang butuh Blaze (Cloud Functions, Storage) sengaja tidak dipakai. |

## 2b. Enkripsi end-to-end (chat pendamping & Komunitas)

**Cara kerja**
- Setiap akun membuat pasangan kunci **ECDH P-256** di perangkatnya. Hanya kunci publik yang disimpan di server (`keys/{uid}`).
- **Chat pendamping**: kunci percakapan diturunkan dengan ECDH + HKDF-SHA256. Isi pesan, keterangan foto, kutipan balasan, pratinjau pesan terakhir, dan foto dienkripsi **AES-GCM 256** sebelum dikirim. Server hanya menyimpan sandi.
- **Grup komunitas**: satu kunci acak AES-256 per grup. Kunci ini dibungkus (dienkripsi) secara terpisah untuk setiap anggota dan moderator, memakai kunci ECDH antara pemberi dan penerima.
- **Cadangan kunci privat**: dienkripsi dengan PIN (PBKDF2-SHA256, 600.000 putaran, salt acak 16 byte) di `users/{uid}/private/keybackup`. Hanya pemilik akun yang bisa membaca dokumen ini menurut aturan keamanan.
- **Saat keluar**: kunci di perangkat dihapus, lalu dipulihkan dari cadangan saat masuk lagi dengan PIN.

**Yang TIDAK bisa membaca isi pesan**: admin aplikasi, pemilik proyek Firebase, Google, dan siapa pun yang menyalin database.

**Keterbatasan E2EE yang harus dipahami**
1. **Cadangan dilindungi PIN 6 angka.** Orang yang menguasai database (misalnya pemilik proyek yang berniat jahat) bisa mencoba menebak semua 1 juta kemungkinan PIN secara luring. PBKDF2 membuat ini lambat (perkiraan hari hingga minggu dengan perangkat keras khusus), tetapi tidak mustahil. Untuk perlindungan lebih kuat:
   - pertimbangkan PIN yang lebih panjang;
   - atau gunakan frasa pemulihan (pilihan "cadangan + frasa pemulihan" yang kita bahas sebelumnya).
2. **Metadata tetap terlihat oleh server**: siapa mengirim ke siapa, kapan, jenis pesan (teks/foto), ukuran foto, status baca/mengetik, reaksi emoji, dan nama samaran di grup.
3. **Grup bersifat terbuka.** Setiap pengguna yang masuk bisa bergabung dan menerima kunci grup. E2EE melindungi dari server, bukan dari sesama anggota. Pengguna tetap harus diingatkan untuk tidak membagikan identitas.
4. **Kunci grup tidak dirotasi** saat anggota keluar atau dihapus. Anggota yang pernah bergabung bisa membaca pesan lama yang ia simpan.
5. **Lupa PIN = riwayat terenkripsi hilang.** Ini konsekuensi yang sama seperti WhatsApp tanpa cadangan.
6. **Moderasi**: moderator bisa membaca isi grup karena mereka anggota. Laporan hanya menyimpan penunjuk pesan, bukan isinya.

## 2c. Tanya AI (cloud, lewat Worker)

- **Alur**: aplikasi → Cloudflare Worker Temanii → Google Gemini (atau Claude/OpenAI bila diganti). Kunci API hanya ada sebagai rahasia di Worker.
- **Akses ke Worker**:
  - Worker memverifikasi token login Firebase (tanda tangan RS256, `aud`, `iss`, kedaluwarsa).
  - Hanya menerima permintaan dari alamat aplikasi (`ALLOWED_ORIGINS`).
  - Membatasi 40 pertanyaan per jam per pengguna.
- **Yang dikirim ke penyedia AI**:
  - Hanya isi pertanyaan, maksimal 10 giliran terakhir.
  - Nomor HP dan email disamarkan otomatis.
  - Nama, alias, status HIV, profil, dan catatan kesehatan **tidak** dikirim.
  - Pesan bernada krisis tidak diteruskan ke AI sama sekali.
- **Paket gratis Gemini: data dapat dipakai Google untuk meningkatkan produknya.** Pengguna diberi tahu dan harus menyetujuinya sekali sebelum memakai AI. Untuk peluncuran dengan data nyata:
  - pindah ke paket berbayar (data tidak dipakai melatih), atau ke Claude/OpenAI dengan perjanjian pemrosesan data;
  - masukkan alur ini dalam DPIA (transfer data ke luar negeri, UU PDP Pasal 56).
- Worker dan Temanii **tidak menyimpan** isi percakapan. Riwayat chat AI hanya ada di memori halaman dan hilang saat ditutup.
- **AI bisa keliru.** Prompt sistem melarang dosis, diagnosis, dan anjuran mengganti obat, dan jawaban diarahkan ke FAQ terverifikasi. Tim klinis tetap wajib menguji jawaban sebelum peluncuran.

## 2d. Konten publik & berbagi

- Hanya koleksi `content`, `highlights`, dan `pubmedia` yang terbaca tanpa login. Koleksi ini tidak boleh berisi data pengguna.
- Tautan yang dibagikan (`#/baca/<id>`) tidak memuat identitas pembagi.
- Penghitung `contentStats`:
  - Hanya bisa bertambah 1 per penulisan, sehingga tidak bisa dikurangi atau dilompati.
  - Angkanya bisa digelembungkan oleh orang iseng (mis. memuat ulang berkali-kali). Perlakukan sebagai indikasi, bukan statistik resmi.
- **Video YouTube** memakai `youtube-nocookie.com` dan baru dimuat setelah pengguna menekan putar. **Instagram/TikTok** hanya berupa tautan keluar, tanpa skrip sematan yang melacak pengguna.

## 2e. Chat: edit, hapus, teruskan

- **Edit**: aturan server hanya mengizinkan pengirim mengganti teks terenkripsi (`ct`, `iv`, `editedAt`) dalam 15 menit.
- **Hapus untuk semua**: isi dan media terenkripsi dihapus dari dokumen.
- **Hapus untuk saya** dan **bintang** disimpan di `users/{uid}/prefs/chat`. Hanya pemilik yang bisa membaca; admin dan pendamping tidak.
- **Teruskan** mendekripsi di perangkat lalu mengenkripsi ulang dengan kunci tujuan. Server tidak pernah melihat isinya.
- **Pesan suara dan PDF** dienkripsi AES-GCM sebelum diunggah, sama seperti foto.

## 2f. Layanan Premium

- **Pembayaran**:
  - Status `paid`, potongan (`fee`) dan bagian mitra (`net`) **hanya** ditulis Worker dengan akun layanan, setelah status pembayaran dicek langsung ke API Mayar.
  - Isi webhook Mayar (opsional) tidak dipercaya: webhook hanya memicu pengecekan ulang. Tanpa webhook, status dicek otomatis tiap 5 menit oleh Cron Trigger Worker.
  - Temanii tidak mengubah pengaturan akun Mayar. API key hanya dipakai untuk membuat link bayar dan membaca statusnya.
  - Penarikan dana dibuat Worker setelah menghitung saldo di server. Hanya admin yang bisa menandainya sudah ditransfer.
- **Akun layanan Firebase** (`FIREBASE_SA`) berkuasa penuh atas database. Simpan hanya sebagai Secret di Cloudflare, dan ganti segera bila bocor (Firebase → Service accounts).
- **Pesanan**: aturan server memastikan pesanan hanya dibuat ke nakes yang aktif, online (≤4 menit), dan dengan tarif yang sama persis dengan tarif yang disetujui admin.
- **Data yang dilihat nakes**: hanya nama samaran pasien dan layanan yang dipesan. Keluhan ditulis di chat konsultasi yang **terenkripsi end‑to‑end** (kunci khusus per pesanan). Admin tidak bisa membaca chat ini.
- **Data yang dilihat admin**: nama layanan dan nominal (untuk keuangan), tanpa isi konsultasi.
- **Mayar** hanya menerima nominal dan kode pesanan, tanpa nama layanan dan tanpa data kesehatan.
- **Dokumen mitra** (KTP, STR, SIP, NIB, dll.):
  - Dikompres lalu dienkripsi AES‑GCM. Kuncinya dibungkus (ECDH) untuk pemilik dan setiap admin yang terdaftar di `settings/admins`.
  - Server dan Google hanya menyimpan sandi.
  - Admin baru perlu membuka Admin → Mitra Premium sekali. Dokumen lama hanya bisa dibuka admin yang sudah terdaftar saat dokumen diunggah.
- **NIK dan nomor rekening mitra** ada di `partners/{uid}`, yang hanya bisa dibaca pemilik dan admin. Profil publik (`providers`) hanya memuat nama, profesi, kota, dan status verifikasi.
- **Ulasan** memakai nama samaran pasien. Hanya pasien yang pesanannya selesai yang bisa memberi ulasan, satu kali per pesanan, dan admin bisa menghapusnya.

## 2g. Versi 6: masukan, studi, statistik, lokasi, dan push

- **Saran & masukan langsung tampil** untuk semua pengguna yang masuk, tanpa persetujuan admin. Nomor HP, email, tautan, dan akun media sosial disamarkan otomatis, tetapi nama orang atau status HIV yang ditulis sendiri tidak terdeteksi. **Tunjuk orang yang memeriksa Laporan → Kepuasan → Dilaporkan setiap hari.** Admin bisa menyembunyikan, menanggapi, atau menghapus.
- **Masukan anonim dan data studi** tidak memuat uid. Pemiliknya dicatat di `owners/{id}`, yang tidak bisa dibaca admin lewat aplikasi. Pemilik proyek Firebase tetap bisa melihatnya di konsol, jadi secara hukum ini data *pseudonim*.
- **Unduhan per baris** (Laporan → Skrining/Kepuasan) bisa memuat kombinasi yang mengarah ke seseorang bila respondennya sedikit. Simpan terenkripsi, batasi siapa yang memegang, dan jangan menyebarkan bila respondennya kurang dari ±30. Titik GPS dibulatkan ke 0,01 derajat (±1 km); di daerah yang jarang penduduk, ini pun bisa mengungkap orang.
- **GPS di Cari layanan**: opsional dan didahului penjelasan. Posisi hanya ada di memori HP, tidak disimpan, dan tidak dikirim ke server Temanii. Tombol **Arah** membuka Google Maps atas pilihan pengguna.
- **Statistik penggunaan** (`usage`) hanya berisi penghitung. Tidak ada IP, ID perangkat, atau halaman yang dibuka.
- **Pengingat push** (`pushSubs`) menyimpan uid, alamat push, dan jam pengingat. Jam ini bisa memberi petunjuk bahwa seseorang minum obat rutin, jadi fiturnya dimatikan secara bawaan dan hanya pemilik serta Worker yang bisa membacanya. Push tidak berisi teks. Langganan dihapus saat pengguna keluar atau menghapus akun.
- **Instrumen buatan admin**: hasilnya masuk catatan pribadi pengguna. Tanda ke pendamping hanya dikirim bila pengguna berbagi data skrining.
- **Rekaman suara materi** disimpan di `pubmedia` yang terbaca publik. Dapatkan izin tertulis dari pembacanya.

## 2h. Versi 7: diagnosis, hasil ukur, dan rencana aksi

- `users/{uid}/conditions` (diagnosis & rencana) dan `users/{uid}/measures` (tensi, gula, berat) hanya bisa dibaca pemiliknya, dan pendamping yang ditunjuk **bila** pengguna menyalakan izin "Diagnosis dan rencana pengobatan" atau "Tensi, gula darah, dan berat badan". Keduanya mati secara bawaan. Admin tidak bisa membacanya.
- `users/{uid}/plans` (jawaban cek jantung, simulasi, rencana aksi) hanya untuk pemiliknya.
- Memilih pendamping sebagai PMO menyalakan izin kepatuhan, stok, dan diagnosis. Izin ini berlaku untuk **semua** obat dan rencana, bukan TB saja. Pengguna bisa mencabutnya di Privasi.
- Push tetap tanpa nama obat atau penyakit: server hanya menyimpan jam dan tanggal (maksimal 40 tanggal).
- Tanda merah otomatis ke pendamping kini juga dibuat untuk batuk darah, efek samping obat TB berat, dan tensi atau gula yang berbahaya.

## 2i. Versi 8: layanan, catatan pemeriksaan, rating, dan push

- **Push tanpa isi:** server mengirim push kosong. HP lalu mengambil teks netral dari Worker lewat id langganan rahasia. Google/Apple tidak melihat isi, dan layar kunci tidak menyebut obat atau penyakit. Pengumuman hanya menampilkan "Ada pengumuman baru" kecuali admin sengaja mengizinkan judulnya tampil.
- **Izin layanan:**
  - Staf fasyankes hanya membaca data pasien yang memberi izin lewat Kartu Pasien (`consents/{uid}_{fid}`), sebatas cakupan yang dicentang. Izin bisa dicabut atau diberi batas waktu.
  - Data HIV (ARV, PrEP/PEP, viral load, CD4) hanya ikut bila cakupan "hiv" dipilih secara terpisah.
  - Resepsionis hanya melihat identitas. Ringkasan klinis disimpan di subkoleksi `clinical` yang tertutup bagi resepsionis.
- **Kode kunjungan:** acak 8 karakter, berlaku 24 jam, hanya bisa dipakai satu layanan, dan pasien bisa menghapusnya.
- **Catatan pemeriksaan:** ditulis oleh staf klinis layanan yang diberi izin, hanya bisa diubah penulisnya dalam 24 jam sebelum pasien menyetujuinya, dan **tidak bisa dibaca admin**. Ini PHR, bukan RME resmi.
- **Rating:** satu rating per kunjungan selesai (`b_<booking>`) atau per periode dampingan. Ulasan publik memakai alias. Saran pribadi hanya terlihat oleh yang dinilai dan admin. Admin bisa menyembunyikan ulasan.
- **Pendamping:** chat tetap E2E. Pendamping hanya terhubung setelah menerima permintaan pengguna, dan kuota diatur admin.

## 3. Keterbatasan yang perlu diketahui

1. **PIN 6 angka itu lemah** jika basis kata sandi bocor, karena hanya ada 1 juta kemungkinan. Firebase meng-hash kata sandi dengan scrypt dan membatasi percobaan login, tetapi tetap:
   - batasi API key ke domain aplikasi (PANDUAN Langkah 8);
   - pertimbangkan **App Check** dengan reCAPTCHA Enterprise (ada kuota gratis) untuk menghalangi skrip otomatis.
2. **Tidak ada reset PIN mandiri**, karena tidak ada email asli. Pemulihan harus lewat pemilik proyek. Siapkan prosedur verifikasi identitas yang tidak membuka status HIV orang tersebut.
3. **Pemilik proyek Firebase bisa melihat semua data di konsol.** Batasi ke 1–2 orang, aktifkan verifikasi 2 langkah, dan catat siapa yang memegang akses.
4. **Pengingat bukan alat medis.** Alarm bermusik hanya berbunyi saat aplikasi terbuka. Push bisa tertunda atau gagal karena mode hemat baterai, sinyal, atau izin yang dicabut. Sarankan pengguna juga memakai pengingat kalender HP.
5. **Statistik laporan bersifat laporan mandiri** (self-report) dan verifikasi pendamping. Ini bukan pengganti SIHA atau rekam medis, jadi jangan dipakai untuk keputusan klinis.
6. **Saldo Poin Sehat dihitung di perangkat.** Admin harus memeriksa riwayat klaim sebelum menyetujui penukaran.
7. **Menghapus akun** menghapus profil, catatan kesehatan, chat, antrean, dan statistik. Yang tersisa:
   - unggahan komunitas, karena sudah anonim dan menjadi bagian percakapan;
   - jejak akses, karena diperlukan untuk akuntabilitas.
   Jelaskan hal ini dalam kebijakan privasi.
8. **Instrumen klinis:**
   - **SRQ-20**: ganti teks dengan versi resmi Kemenkes, dan minta tim klinis mengonfirmasi titik potong (default 6, di `APP.clinical.srqCutoff`).
   - **WHOQOL-HIV BREF** memerlukan izin WHO. Kuesioner kualitas hidup yang ada sekarang hanya sementara.
   - **Skrining risiko PrEP** mengikuti kriteria Juknis PrEP Kemenkes 2023. Minta tim klinis menelaahnya.
9. **Asisten AI** berjalan di perangkat dan bisa keliru (lihat bagian 2c). Sebelum model diunduh, asisten hanya menjawab dari FAQ yang ditulis admin.
10. **Placeholder** seperti `[nomor layanan krisis]` dan `[Puskesmas A]` wajib diganti sebelum uji coba dengan pengguna.

## 4. Daftar periksa sebelum peluncuran

- [ ] Uji coba dengan data dummy selesai, temuan diperbaiki
- [ ] DPIA selesai dan disetujui DPO
- [ ] Kebijakan privasi dan teks persetujuan ditelaah hukum
- [ ] Semua `npm test` di folder `tests/` lulus
- [ ] Jawaban AI diuji tim klinis dengan daftar pertanyaan umum
- [ ] Layanan Premium: kajian hukum (PSE, telemedisin, izin praktik, pajak) dan DPIA diperbarui sebelum menerima pembayaran sungguhan
- [ ] `FIREBASE_SA` dan `MAYAR_API_KEY` hanya tersimpan sebagai Secret Cloudflare; Cron Trigger `*/5 * * * *` terpasang
- [ ] Keputusan paket AI untuk data nyata (Gemini berbayar / Claude / OpenAI) dan masuk DPIA
- [ ] Semua sorotan & materi publik ditelaah tim klinis; tidak ada foto yang mengenali orang tanpa izin tertulis
- [ ] Pendamping memahami cara kerja kunci grup dan membuka aplikasi tiap hari
- [ ] API key dibatasi ke domain GitHub Pages
- [ ] Pemilik proyek maksimal 2 orang dengan verifikasi 2 langkah
- [ ] Nomor krisis, layanan, dan hadiah sudah nyata
- [ ] Konten edukasi, FAQ, SRQ-20, dan skrining ditelaah tim klinis
- [ ] Prosedur pemulihan akun dan penanganan insiden kebocoran (notifikasi 3×24 jam sesuai UU PDP Pasal 46) tertulis
- [ ] Pendamping dilatih: kerahasiaan, kode pendamping diberikan langsung, dan larangan memotret layar dasbor

## 5. Jika terjadi insiden

1. Segera cabut akses: ubah peran akun yang disalahgunakan menjadi `user`, atau nonaktifkan akunnya di **Authentication → Users → Disable account**.
2. Jika aturan keamanan diduga salah, pasang aturan darurat yang menolak semua akses (`allow read, write: if false;`), lalu perbaiki.
3. Catat apa yang terjadi, data siapa yang terdampak, dan kapan.
4. Beri tahu pengguna terdampak dan lembaga pengawas sesuai UU PDP Pasal 46, paling lambat 3×24 jam.
