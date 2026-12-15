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
js/screens/*.js         layar-layar (pengguna, pendamping, admin)
```

## Mengubah tampilan atau teks

- Warna dan gaya: `css/app.css` (variabel di `:root`).
- Teks layar: `js/screens/*.js`.
- Konten edukasi, FAQ, kuis, layanan, dan hadiah **tidak perlu diubah di kode**. Kelola dari **Panel Admin**.
- Setiap kali file diubah, naikkan `CACHE` di `sw.js` (misalnya `temanii-v2`) agar pengguna mendapat versi terbaru.

## Chat pendamping

- Pesan tersimpan di `chats/{uid}/messages` dan tampil langsung (real time) di kedua sisi.
- Ringkasan di `chats/{uid}` menyimpan jumlah pesan belum dibaca untuk tiap sisi, pesan terakhir (maks. 80 karakter), waktu dibaca, dan tanda prioritas.
- **Pengguna:** angka belum dibaca muncul di tab Dukungan dan di setiap tautan Chat. Ada tanda "Dibaca pendamping".
- **Pendamping:** angka belum dibaca muncul di menu "Hari ini". Kolom "Pesan terakhir" dan tombol "Balas" ada di dasbor. Pesan "Butuh bantuan" otomatis naik ke urutan teratas, dan ada tanda "Dibaca".
- Selama aplikasi terbuka, pesan masuk memunculkan bunyi singkat dan pemberitahuan di layar. Saat tab tidak sedang dilihat, muncul notifikasi peramban dengan judul netral "Catatan Harian" tanpa isi pesan, jika diizinkan.
- Bunyi bisa dimatikan di Privasi → "Bunyi saat ada pesan baru".

## Batasan yang disengaja (paket gratis Spark)

- **Notifikasi chat hanya saat aplikasi/peramban terbuka.** Push ke HP yang aplikasinya tertutup butuh Cloud Functions (Blaze).
- **Pengingat obat:** notifikasi peramban saat aplikasi aktif, ditambah file kalender `.ics` yang bisa diunduh. Push dari server tidak dipakai karena butuh Cloud Functions (Blaze).
- **Unggah foto dokumen tidak tersedia**, karena Firebase Storage pada proyek baru butuh Blaze.
- **Asisten** mencocokkan kata kunci dengan FAQ, bukan AI generatif.
