# Temanii – aplikasi web (GitHub Pages)

Temanii adalah aplikasi pendamping pencegahan dan pengobatan HIV/IMS. Bentuknya Progressive Web App (PWA): HTML, CSS, dan JavaScript murni, tanpa proses build. Data disimpan di **Firebase** (Firestore region Jakarta + Authentication). Server disiapkan dengan paket terpisah, `temanii-firebase-server.zip`, mengikuti `PANDUAN-SETUP.md`.

> Status: **prototipe fungsional**. Uji dulu dengan data dummy. Baca `KEAMANAN.md` di paket server sebelum memakai data nyata.

## Cara publikasi

1. Siapkan server Firebase terlebih dahulu (PANDUAN-SETUP.md, Langkah 1–5).
2. Isi **`js/config.js`** → `firebaseConfig` dengan nilai dari Firebase Console. Atur juga `APP.crisisNumber` dan, bila perlu, ambang klinis di `APP.clinical`.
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
| **Admin** | `#/admin` | Moderasi komunitas, pengguna dan peran, konten (edukasi, kuis, FAQ, ruang, kuesioner), layanan, hadiah dan penukaran, laporan agregat + CSV. Admin **tidak** membuka catatan kesehatan. |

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
js/reminders.js         pengingat obat di perangkat
js/crypto.js            enkripsi end-to-end (kunci, cadangan PIN, kunci grup)
js/chatdata.js          data chat terenkripsi (pesan, foto, reaksi, status baca)
js/wachat.js            komponen chat ala WhatsApp
js/ai.js                mesin AI di perangkat (wllama)
js/install.js           pilihan pasang aplikasi (PWA)
js/features.js          ikon flat & daftar fitur
js/vendor/wllama/       pustaka wllama + berkas WebAssembly (±28 MB)
js/screens/*.js         layar-layar (pengguna, pendamping, admin)
```

## Mengubah tampilan atau teks

- Warna dan gaya: `css/app.css` (variabel di `:root`).
- Teks layar: `js/screens/*.js`.
- Konten edukasi, FAQ, kuis, layanan, dan hadiah **tidak perlu diubah di kode**. Kelola dari **Panel Admin**.
- Setiap kali file diubah, naikkan `CACHE` di `sw.js` (misalnya `temanii-v2`) agar pengguna mendapat versi terbaru.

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

### Tanya AI yang berjalan di perangkat (offline)
- **Mesin**: [wllama](https://github.com/ngxson/wllama) v4 (llama.cpp untuk browser, MIT), sudah disertakan di `js/vendor/wllama/`.
  - Memakai WebGPU bila ada, dan otomatis beralih ke CPU bila tidak.
- **Model**: dua pilihan, diunduh sekali dari Hugging Face lalu disimpan di perangkat. Setelah itu AI bisa dipakai tanpa internet.
  - **Teman Ringan**: Qwen3.5-0.8B (Apache 2.0), ±533 MB.
  - **Teman Pintar**: Qwen3.5-2B, ±1,28 GB.
- **Jawaban**: muncul bertahap dengan efek mengetik, dan jawaban panjang tampil utuh. Bila batas panjang tercapai, muncul tombol **Lanjutkan jawaban**.
- **Pengaman**:
  - Pesan krisis selalu dijawab dengan teks tetap berisi nomor krisis, tanpa melewati AI.
  - Pertanyaan tentang dosis atau keluhan diberi tautan ke pendamping dan layanan.
- **Sebelum model diunduh**: Teman menjawab dari FAQ terverifikasi, dengan efek mengetik yang sama.
- **Pengaturan** (URL model, panjang jawaban, suhu) ada di `js/config.js` → `APP.ai`. Untuk menyalin model ke hosting sendiri, ganti `url`.

## Batasan yang disengaja (paket gratis Spark)

- **Notifikasi chat hanya saat aplikasi/peramban terbuka.** Push ke HP yang aplikasinya tertutup butuh Cloud Functions (Blaze).
- **Pengingat obat:** notifikasi peramban saat aplikasi aktif, ditambah file kalender `.ics` yang bisa diunduh. Push dari server tidak dipakai karena butuh Cloud Functions (Blaze).
- **Foto chat disimpan terenkripsi di Firestore**, bukan di Firebase Storage yang butuh Blaze. Ukurannya maksimal ±560 KB setelah kompresi, dan setiap foto memakai ±0,7 MB kuota (1 GiB gratis).
- **AI** berjalan di perangkat. Di HP murah tanpa WebGPU jawabannya lebih lambat (beberapa kata per detik). Model 2B butuh RAM ≥ 6 GB.
