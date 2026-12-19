# Panduan Pengingat Push (saat aplikasi tertutup)

Pengingat dikirim oleh Worker `temanii-ai` yang sudah Anda pakai. Tetap gratis, tanpa Firebase Blaze. Perkiraan waktu: 10 menit.

```
HP pengguna ──(jam pengingat saja)──▶ Firestore pushSubs ◀──(tiap menit)── Worker ──(push kosong)──▶ Google/Apple/Mozilla ──▶ HP
```

Push dikirim **tanpa isi**. Tulisan netral "Waktunya catatan harian" dibuat oleh aplikasi di HP, jadi Google atau Apple tidak menerima teks apa pun.

## Syarat

- Worker sudah berjalan (`PANDUAN-AI.md`).
- Rahasia **`FIREBASE_SA`** sudah terisi. Bila Layanan Premium sudah jalan, ini sudah ada. Bila belum, ikuti bagian akun layanan di `PANDUAN-PREMIUM.md`.

## Langkah

1. **Buat kunci.** Buka `tools/buat-kunci-vapid.html` di peramban (klik dua kali) → **Buat kunci**. Alternatif dengan Node.js: `npx web-push generate-vapid-keys`.
2. **Isi di Cloudflare** → Worker `temanii-ai` → **Settings → Variables and Secrets**:

   | Nama | Jenis | Isi |
   |---|---|---|
   | `VAPID_PUBLIC` | Text | kunci publik dari langkah 1 |
   | `VAPID_PRIVATE` | **Secret** | kunci privat dari langkah 1 |
   | `VAPID_SUBJECT` | Text | `mailto:email-lembaga@contoh.org` (email sungguhan; Apple menolak alamat yang tidak sah) |

3. **Tempel `worker.js` versi 6** → Deploy.
4. **Tambahkan jadwal kedua**: Settings → **Triggers → Cron Triggers → Add** → `* * * * *`. Biarkan jadwal lama `*/5 * * * *` (cek pembayaran). Keduanya wajib ada dan tulisannya harus persis seperti itu.
5. **Periksa**: buka `https://…workers.dev/health`. Bagian `push` harus `terisi` di tiga baris pertama.
6. **Coba di HP**: Temanii → Pengingat & alarm → nyalakan *Kirim pengingat ke HP ini* → *Kirim push percobaan*.

Lewat terminal: isi `VAPID_PUBLIC` dan `VAPID_SUBJECT` di `wrangler.toml`, jalankan `npx wrangler secret put VAPID_PRIVATE`, lalu `npx wrangler deploy`. Kedua jadwal sudah ada di berkas itu. `wrangler deploy` menimpa variabel di dasbor dengan isi `wrangler.toml`, jadi pastikan semua nilainya sudah benar.

## Batasan

- **Bunyi.** Saat aplikasi tertutup, HP memakai nada notifikasinya sendiri. Musik alarm hanya bisa diputar saat aplikasi terbuka. Ini batas semua aplikasi web.
- **iPhone**: perlu iOS 16.4 ke atas dan aplikasi terpasang di layar utama. Pola getaran tidak bisa diatur.
- **Android**: mode hemat baterai di sebagian merek bisa menunda notifikasi.
- **Kapasitas**: sampai 40 pengingat per menit (batas paket gratis Workers). Bila 200 orang memilih jam yang sama, yang terakhir menerima sekitar 5 menit kemudian. Pengingat yang tertunda lebih dari 20 menit dilewati. Untuk menaikkan batas, pakai paket berbayar Workers lalu ubah `PUSH_BATCH` di `worker.js`.
- **Kuota Firestore**: pemeriksaan tiap menit memakai sekitar 1.440 baca per hari dari 50.000 kuota gratis, ditambah 1 baca dan 1 tulis per pengingat.

## Pemecahan masalah

| Gejala | Penyebab |
|---|---|
| "Server pengingat belum aktif" | `VAPID_PUBLIC`, `VAPID_PRIVATE`, atau `FIREBASE_SA` kosong, atau alamat aplikasi belum ada di `ALLOWED_ORIGINS`. |
| Push percobaan masuk, pengingat terjadwal tidak | Cron `* * * * *` belum ditambahkan. |
| "Layanan push menolak (kode 403)" | Kunci VAPID diganti setelah pengguna mendaftar. Matikan lalu nyalakan lagi pengingatnya. |
| Tidak berbunyi | HP dalam mode senyap, atau notifikasi peramban disetel "diam" di pengaturan HP. |
