# Panduan Layanan Premium (telekonsultasi berbayar + Mayar)

Layanan Premium mempertemukan pasien dengan tenaga kesehatan (nakes) dan institusi mitra yang sudah diverifikasi admin. Alurnya mirip aplikasi telemedisin dan ojek online:

```
Pasien pilih layanan & nakes ONLINE ─▶ nakes dapat bunyi + notifikasi ─▶ terima dalam 3 menit?
   │                                                            ├─ ya ─▶ pasien bayar (link Mayar) ─▶ chat terenkripsi / kunjungan ─▶ selesai ─▶ rating
   │                                                            └─ tidak/tolak ─▶ otomatis dialihkan ke nakes ONLINE lain (layanan sama)
   └─ atau "Konsultasi cepat": sistem memilih nakes online terbaik
```

Bagi hasil: Temanii memotong **5%** (bisa diubah admin) dari tarif yang disetujui. Saldo mitra dicairkan minimal **Rp100.000**, dan biaya transfer ditanggung mitra.

**Pembayaran tidak bisa dipalsukan dari aplikasi.** Hanya Worker yang menandai pesanan "lunas". Worker melakukannya setelah memeriksa status pembayaran **langsung ke API Mayar**, memakai akun layanan Firebase. Aturan Firestore menolak klien yang mencoba menulis status `paid`, nominal potongan, atau data penarikan.

---

## Langkah 1. Pasang aturan Firestore terbaru

Firebase Console → Firestore → **Rules** → tempel isi `firestore.rules` → **Publish**.

## Langkah 2. Akun layanan Firebase untuk Worker

1. Firebase Console → ⚙ **Project settings** → **Service accounts** → **Generate new private key** → unduh berkas JSON.
2. Cloudflare → Workers & Pages → **temanii-ai** → Settings → **Variables and Secrets** → **Add** → jenis **Secret**, nama `FIREBASE_SA`, isi: **seluruh isi berkas JSON** tadi.
3. **Hapus berkas JSON dari komputer** setelah ditempel. Berkas ini memberi akses penuh ke database: jangan kirim lewat chat/email, jangan masukkan ke GitHub.

## Langkah 3. Mayar

1. Daftar dan verifikasi akun di **mayar.id**. Untuk uji coba, pakai akun sandbox di **web.mayar.io**.
2. Dasbor Mayar → **Integration → API Key** → salin API key.
3. Cloudflare → Worker → Variables and Secrets:

   | Nama | Jenis | Isi |
   |---|---|---|
   | `MAYAR_API_KEY` | Secret | API key Mayar |
   | `MAYAR_BASE` | Text | `https://api.mayar.id/hl/v2` (produksi) atau `https://api.mayar.io/hl/v2` (sandbox) |

4. **Pasang jadwal cek pembayaran (pengganti webhook):** Cloudflare → Worker **temanii-ai** → **Settings → Triggers → Cron Triggers → Add** → isi `*/5 * * * *` → simpan. (Pengingat push memakai jadwal terpisah `* * * * *`, lihat `PANDUAN-PUSH.md`.) Worker akan memeriksa pesanan yang menunggu pembayaran setiap 5 menit langsung ke Mayar. Bila memakai terminal, jadwal ini sudah ada di `wrangler.toml` (`[triggers]`).
5. Tempel `worker.js` terbaru di editor Worker → **Deploy**.
6. Buka `…/health`. Bagian `premium` harus menunjukkan `serviceAccount` dan `mayar` sudah **terisi**.

### Webhook Mayar tidak wajib (akun Mayar dipakai bersama)

Temanii **tidak mengubah pengaturan akun Mayar**. Ia hanya membuat *single payment request* (link bayar) lewat API dan membaca statusnya. Pengaturan webhook akun Anda tetap untuk platform lain. Status lunas tetap terdeteksi tanpa webhook:

- Saat pasien kembali dari halaman bayar Mayar ke aplikasi (langsung).
- Saat pasien atau nakes membuka halaman pesanan (diperiksa setiap 20 detik) atau menekan **"Saya sudah bayar, cek status"**.
- Lewat jadwal otomatis Worker setiap 5 menit, meskipun tidak ada yang membuka aplikasi.

Di dasbor Mayar yang dipakai bersama, transaksi Temanii mudah dikenali dari namanya: **"Layanan kesehatan Temanii #KODE"**. Karena webhook akun mengarah ke platform lain, platform itu juga akan menerima notifikasi pembayaran Temanii. Pastikan platform tersebut mengabaikan transaksi yang bukan miliknya; biasanya ini sudah dilakukan dengan mencocokkan ID transaksinya sendiri.

Bila suatu saat Temanii memakai akun Mayar sendiri, webhook boleh dipasang untuk konfirmasi yang lebih cepat:
- isi secret `MAYAR_WEBHOOK_KEY` dengan kata acak panjang;
- di Mayar → Integration → Webhook, isi URL `https://temanii-ai.NAMA-SUBDOMAIN.workers.dev/mayar/webhook?key=ISI-KUNCI`.

> Webhook Mayar tidak memiliki tanda tangan. Karena itu, Worker tidak mempercayai isinya: Worker hanya memakai webhook sebagai "aba-aba", lalu menanyakan status pembayaran langsung ke API Mayar.

## Langkah 4. Persiapan admin (wajib sebelum menerima mitra)

1. **Admin → Mitra Premium**: buka halaman ini sekali dari perangkat admin. Langkah ini mendaftarkan kunci enkripsi admin sebagai penerima dokumen mitra. Dokumen yang diunggah **sebelum** ada admin terdaftar tidak bisa diproses, dan mitra akan diminta mencoba lagi.
2. **Admin → Layanan & tarif**:
   - Tekan **Simpan contoh ke katalog**.
   - Ubah **tarif standar** setiap layanan sesuai keputusan lembaga. Tarif bawaan hanya contoh.
   - Atur profesi atau jenis institusi yang boleh menawarkan tiap layanan.
3. **Admin → Keuangan → Pengaturan**:
   - Potongan aplikasi (5%).
   - Minimal penarikan (Rp100.000).
   - **Biaya transfer** yang ditanggung mitra: sesuaikan dengan biaya transfer bank/Mayar yang Anda bayar.
   - Batas respons nakes (180 detik).
   - Masa berlaku link bayar.

## Alur mitra

1. Mendaftar dari halaman sambutan (**"Daftar sebagai mitra"**) atau menu **Semua → Layanan Premium → Jadi mitra**.
2. Wizard 6 langkah:
   1. **Jenis**: praktik mandiri atau institusi.
   2. **Data**:
      - Praktik mandiri: NIK, STR, SIP/SIPP/SIPA dan masa berlaku, organisasi profesi, pendidikan, alamat praktik.
      - Institusi: NIB, izin operasional/fasyankes, NPWP, akta (LSM/yayasan), penanggung jawab, daftar tenaga kesehatan.
   3. **Dokumen**: difoto, dikompres, lalu **dienkripsi**. Hanya mitra dan admin yang bisa membukanya.
   4. **Layanan & usulan tarif**, dipilih dari katalog.
   5. **Rekening bank**.
   6. **Pernyataan & kirim**.
3. Admin memeriksa data dan dokumen. Admin juga dianjurkan mengecek nomor izin di situs resmi (Konsil/KKI, SATUSEHAT SDMK, OSS). Setelah itu admin menetapkan **tarif akhir** lalu **Setujui**, atau **Minta perbaikan** dengan catatan.
4. Setelah disetujui, Dasbor mitra berisi:
   - **Online/Offline**.
   - Pesanan masuk, dengan bunyi dan hitung mundur 3 menit.
   - Layanan: tambah, ubah, atau hapus. Setiap perubahan ditinjau admin.
   - Profil publik dan foto.
   - Rekening.
   - **Keuangan**: saldo, transaksi, tombol tarik saldo, dan riwayat penarikan.

## Pencairan dana

1. Mitra menekan **Tarik saldo**. Worker menghitung saldo di server dan memeriksa batas minimal. Selama ada penarikan yang masih diproses, mitra tidak bisa mengajukan penarikan baru.
2. Admin → **Keuangan → Penarikan menunggu transfer**. Di sana tercantum nama bank, nomor rekening, pemilik, dan nominal yang harus ditransfer (sudah dikurangi biaya).
3. Transfer lewat fitur pencairan di akun Mayar Anda (bila tersedia) atau transfer bank manual. Lalu tekan **Tandai sudah ditransfer** dan isi nomor referensi.
4. Bila ada masalah, misalnya nama rekening tidak cocok, tekan **Tolak** dan beri alasan. Saldo otomatis kembali ke mitra.

**Pengembalian dana (refund)** dilakukan di dasbor Mayar. Setelah itu tekan **Refund** pada transaksi di Admin → Keuangan, supaya pesanan tidak dihitung ke saldo mitra.

## Batasan yang perlu diketahui

- **Notifikasi pesanan hanya berbunyi saat aplikasi mitra terbuka** (di layar atau di latar belakang). Tidak ada push saat aplikasi ditutup. Status online otomatis habis 3 menit setelah aplikasi ditutup, sehingga pasien tidak memesan ke nakes yang tidak siaga.
- **Pengalihan otomatis** dijalankan dari perangkat pasien. Bila pasien menutup aplikasi saat menunggu, pengalihan berlanjut saat aplikasi dibuka lagi.
- **Konsultasi tatap muka:** pasien mengusulkan waktu dan nakes mengonfirmasi saat menerima. Alamat praktik tampil setelah pasien membayar.
- **Nama layanan tidak dikirim ke Mayar.** Tagihan hanya bertuliskan "Layanan kesehatan Temanii #KODE".

## Kepatuhan (wajib sebelum dibuka untuk publik)

Sebelum menerima pembayaran sungguhan, konsultasikan dengan penasihat hukum dan dinas kesehatan setempat tentang:
- pendaftaran penyelenggara sistem elektronik (PSE);
- ketentuan telemedisin dan kewajiban fasilitas pelayanan kesehatan;
- izin praktik nakes (SIP harus berlaku di tempat praktiknya);
- perpajakan atas bagi hasil;
- UU Pelindungan Data Pribadi (data kesehatan termasuk data pribadi spesifik).

Perbarui DPIA dengan alur data Premium: dokumen mitra, pesanan, pembayaran, dan chat konsultasi.
