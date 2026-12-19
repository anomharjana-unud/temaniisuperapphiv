# Panduan Studi, Penilaian, dan Instrumen Skrining

## 1. Instrumen "Beri penilaian"

| Bagian | Butir | Mengukur |
|---|---|---|
| MAUQ, versi interaktif untuk pasien | 21 | Kemudahan & kepuasan (8), penataan informasi sistem (6), kebermanfaatan (7) |
| Penerimaan (buatan Temanii, mengacu TAM/UTAUT) | 6 | Niat memakai, kebiasaan, kepercayaan, kekhawatiran stigma, bahasa, kesiapan perangkat |
| NPS | 1 | Kesediaan menyarankan |
| Pertanyaan terbuka | 2 | Yang membantu dan yang perlu diperbaiki |

**Mengapa MAUQ, bukan PSSUQ.** PSSUQ dan SUS dibuat untuk sistem komputer umum. MAUQ dibuat khusus untuk aplikasi kesehatan, dan skornya berkorelasi kuat dengan keduanya.

**Skor.** 1 = sangat tidak setuju, 7 = sangat setuju, jadi makin tinggi makin baik. Naskah asli 2019 memakai arah sebaliknya. Sebutkan ini di bagian metode dan balik skornya (8 − skor) bila membandingkan dengan studi yang memakai arah asli. "Tidak berlaku" dianggap kosong, sedangkan penulis aslinya mengisi jawaban kosong dengan 4.

**Sebelum dipublikasikan:**
1. Terjemahan di aplikasi ini **belum divalidasi**. Lakukan terjemahan balik, telaah ahli, dan uji keterbacaan pada 5–10 pengguna.
2. Uji validitas konstruk (CFA) dan reliabilitas. Alfa Cronbach sudah dihitung di Laporan → Kepuasan setelah ada 10 isian lengkap.
3. Butir penerimaan adalah buatan sendiri. Laporkan terpisah dari skor MAUQ.
4. Urus **persetujuan etik**. Teks persetujuan di aplikasi perlu disesuaikan dengan ketentuan komite etik Anda.
5. Responden memilih sendiri untuk mengisi, sehingga hasilnya cenderung condong ke pengguna yang aktif atau puas. Laporkan tingkat respons.

Rujukan: Zhou L, Bao J, Setiawan IMA, Saptono A, Parmanto B. *The mHealth App Usability Questionnaire (MAUQ): Development and Validation Study.* JMIR Mhealth Uhealth 2019;7(4):e11500. doi:10.2196/11500 (CC BY 4.0). Adaptasi MAUQ di Makassar: doi:10.58209/hehp.14.1.19.

## 2. Data apa yang tersimpan

- **Data studi** (`evaluations`, `responses`): jawaban, skor, kelompok umur, gender, lama memakai, kode acak, dan tanggal (tanpa jam). Tidak ada uid, nama, kota, atau status HIV.
- **Kode acak** (`rid`) menghubungkan isian orang yang sama, misalnya untuk analisis sebelum dan sesudah.
- **Kepemilikan** dicatat terpisah di `owners`, supaya pengguna bisa menarik datanya. Panel admin tidak bisa membacanya, tetapi **pemilik proyek Firebase bisa** lewat konsol. Jadi sebutkan data ini *pseudonim* dalam protokol penelitian, bukan sepenuhnya anonim.
- Jawaban skrining pribadi tetap di catatan pengguna. Admin hanya menerima salinannya bila pengguna memilih "Ya, boleh tanpa identitas".

## 3. Membuat instrumen skrining

**Admin → Instrumen skrining**: buat baru, impor XLSForm, atau tambahkan contoh.

- **22 jenis isian**: pilihan tunggal/ganda, ya/tidak, daftar turun, peringkat, Likert, matriks, bintang, slider, NPS, teks singkat/panjang, angka bulat/desimal, tanggal, jam, tanggal-jam, GPS, perhitungan, catatan, persetujuan, dan bagian.
- **Logika tampil**: pilih syarat dari daftar, atau tulis rumus gaya XLSForm: `${umur} >= 18 and selected(${gejala}, 'batuk')`.
- **Perhitungan**: `round(${berat} div pow(${tinggi} div 100, 2), 1)`.
- **Skor dan kategori**: jumlah, rata-rata, persen, atau dari perhitungan. Setiap kategori punya saran dan tautan langkah berikutnya.
- **Tindak lanjut**: pilihan yang ditandai (misalnya pikiran menyakiti diri) langsung menampilkan nomor bantuan, dan memberi tanda merah ke pendamping bila pengguna berbagi data skriningnya. Pastikan ada yang memantau tanda itu.
- **Versi**: setiap perubahan pertanyaan menaikkan nomor versi. Jawaban lama tetap terbaca.

**XLSForm (KoboToolbox/ODK)**
- Ekspor dari Temanii bisa dibuka di KoboToolbox. Kolom `temanii_*` dan `score` tidak dipakai Kobo, tetapi menjaga skor saat berkas diimpor kembali.
- Saat mengimpor dari Kobo, jenis foto, audio, video, berkas, barcode, garis, dan area dilewati dan dilaporkan. Kelompok berulang diubah menjadi bagian biasa.

**Hak cipta.** Banyak instrumen (misalnya WHOQOL, MMSE) memerlukan izin. Isi kolom *Sumber* dan simpan bukti izinnya.

## 4. Membaca Laporan

| Tab | Isi | Untuk |
|---|---|---|
| Ringkasan | Angka utama, tren, perjalanan pengguna; tombol Cetak/PDF | Donor, mitra |
| Indikator program | Isi "Laporan Dinkes" sebelumnya, per bulan, CSV | Dinkes |
| Penggunaan | Kunjungan, DAU/WAU/MAU, pemasangan PWA per perangkat | Pemantauan |
| Kepuasan | Rating, MAUQ, NPS, alfa Cronbach, moderasi masukan | Evaluasi, studi |
| Skrining | Agregat per instrumen, unduhan Excel berkode + kamus data | Analisis, studi |

Statistik penggunaan **mulai dihitung sejak versi 6 dipasang**; data sebelumnya tidak ada. Angka kunjungan dan pemasangan bisa digelembungkan orang iseng karena dihitung sebelum login, jadi sajikan ke donor sebagai perkiraan.
