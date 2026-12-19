# Lembar telaah klinis Temanii versi 7

Dokumen ini merangkum semua ambang, algoritme, dan angka simulasi yang dipakai aplikasi, supaya tim klinis bisa memeriksanya tanpa membaca kode. Semua modul **langsung aktif** setelah dipublikasikan. Isi aturannya ada di `js/care.js` (algoritme dan teks) dan `js/risk.js` (hitungan).

Prinsip: aplikasi **tidak menentukan diagnosis atau dosis**. Pengguna menyalin hasil dan jadwal dari petugas.

## 1. TB
| Keadaan | Hasil di aplikasi |
|---|---|
| Batuk + batuk darah | Periksa hari ini, tanda merah ke pendamping |
| Batuk ≥ 2 minggu, atau batuk + gejala lain, atau gejala lain tanpa batuk (demam, berat turun, keringat malam, sesak) | Terduga TB: tes dahak (TCM) |
| Orang dengan HIV: satu gejala apa pun, termasuk batuk baru | Terduga TB |
| Batuk < 2 minggu tanpa gejala lain (bukan ODHIV) | Pantau |
| Tanpa gejala, kontak serumah/erat 3 bulan terakhir | Perlu diperiksa, tanya TPT |
| Tanpa gejala, HIV atau imun lemah | Tanya TPT |

Pendampingan: SO 6 bulan (bisa diubah 4/9/12), RO 6/9/18/20, TPT 3/6 bulan (termasuk minum seminggu sekali). Cek dahak SO: akhir bulan 2, sebulan sebelum selesai, dan akhir pengobatan. RO: tiap bulan. Kontrol SO: tiap 2 minggu pada tahap awal, lalu bulanan.
Sumber: Juknis TBC SO Kemenkes 2025; Buku Panduan Nakes TBC Kemenkes 2025.

## 2. Sifilis
- TP reaktif + RPR reaktif: kemungkinan aktif. TP reaktif + RPR nonreaktif: sifilis lama atau sangat dini, perlu tes treponema kedua. TP reaktif saat hamil: pengobatan jangan ditunda.
- Jadwal suntik: dini 1 kali (hamil 2 kali, jarak 7 hari), laten lanjut 3 kali mingguan. Hamil dengan jarak > 9 hari: peringatan merah.
- Titer ulang: dini bulan 1, 3, 6, 12; laten 6, 12, 18, 24; ODHIV 1, 3, 6, 9, 12. Turun 4 kali lipat = berhasil; naik 4 kali lipat = segera kontrol.
- Pantang seks sampai 2 minggu setelah suntikan terakhir. Kontak 3 bulan terakhir diobati.

Sumber: PNPK Sifilis, KMK HK.01.07/MENKES/291/2026. **Rincian jadwal diambil dari ringkasan pihak ketiga atas KMK ini**, yang juga mencatat bahwa jadwal titer di dokumen aslinya tidak seragam (bulan 9 atau 12). Mohon dicocokkan dengan dokumen aslinya.

## 3. Hepatitis B
Panel: HBsAg+ = infeksi, rujuk; anti-HBs+ tanpa anti-HBc = kebal vaksin; anti-HBs+ dan anti-HBc+ = pernah terinfeksi dan kebal; semua negatif = vaksin bulan 0, 1, 6; anti-HBc saja = dinilai dokter. APRI = (AST/40)/trombosit × 100, ambang > 0,5.
Pemantauan bawaan: ALT dan HBV DNA 12 bulan, USG 6 bulan (bisa disesuaikan petugas).
Sumber: WHO 2024; KMK 84/2026.

## 4. IMS lain
Keluhan → kemungkinan penyebab, tanpa menyebut obat. Darurat hari ini: nyeri testis, nyeri perut bawah, gangguan mata/telinga/saraf. Setelah diobati: pantang 7 hari dan sampai pasangan diobati, pasangan 2 bulan terakhir, tes ulang 3 bulan (gonore, klamidia, trikomonas).
Sumber: WHO 2021 dan 2024, Pedoman IMS Kemenkes 2015, CDC.

## 5. PTM
| Ukuran | Ambang (KMK 84/2026) |
|---|---|
| Tekanan darah | Pra 130–139/85–89; derajat 1 140–159/90–99; derajat 2 160–179/100–109; derajat 3 ≥ 180/110 |
| Gula puasa | 100–125 prediabetes; ≥ 126 diabetes; < 70 rendah |
| Gula sewaktu | 140–199 ulangi; ≥ 200 kisaran diabetes; ≥ 300 hubungi petugas hari itu (ambang Temanii) |
| HbA1c | 5,7–6,4 prediabetes; ≥ 6,5 diabetes |
| IMT | < 18,5; 18,5–22,9; 23–24,9; 25–29,9; ≥ 30 |
| Lingkar perut | Laki-laki ≥ 90 cm, perempuan ≥ 80 cm |
| Lemak | Total ≥ 200, LDL ≥ 130, HDL < 40, trigliserida ≥ 150 |
| PUMA (usia ≥ 40) | ≥ 6: spirometri |

- **Asma**: 4 pertanyaan kontrol gaya GINA (0 baik, 1–2 sebagian, 3–4 buruk).
- **Serviks**: mulai 30 tahun, 25 bila HIV. Jadwal berikutnya diisi petugas (usulan 5 tahun, 3 tahun bila HIV).
- **Payudara**: SADARI bulanan; SADANIS tahunan mulai 30 tahun.

## 6. Simulasi "Dua masa depan"
1. **Peluang 10 tahun** memakai model WHO 2019 dengan kalibrasi Asia Tenggara. Kode diuji terhadap 400 nilai acuan dari program Stata penulis model; selisihnya praktis nol.
2. **Umur jantung** = umur orang acuan (tidak merokok, sistolik 120, IMT 22,5, tanpa diabetes) yang risikonya sama.
3. **Pengaruh kebiasaan**:

| Kebiasaan | Angka | Sumber |
|---|---|---|
| Berhenti merokok | HR 0,61 pada 5 tahun pertama, lalu mendekati bukan perokok pada tahun ke-15 | Duncan 2019 |
| Berhenti merokok dan diabetes | RR perokok 1,37 turun menjadi 1,18 (5–9 tahun setelah berhenti) | Pan 2015 |
| Berhenti merokok dan harapan hidup | Rata-rata 10, 9, dan 6 tahun lebih lama bila berhenti pada umur 25–34, 35–44, dan 45–54 | Jha 2013 |
| Mengurangi batang | Satu batang masih membawa 46% (L) / 31% (P) kelebihan risiko koroner 20 batang | Hackshaw 2018 |
| Sayur dan buah | RR 0,92 koroner dan 0,84 stroke per 200 g, sampai 800 g/hari | Aune 2017 |
| Aktivitas 150 menit/minggu | RR 0,79 koroner, 0,80 stroke, 0,74 diabetes | Garcia 2023, Smith 2016 |
| Garam | 5,56 mmHg per 100 mmol natrium (± 5,8 g garam) | Filippini 2021 |
| Berat badan | 1,05 mmHg/kg; diabetes RR 1,72 per 5 IMT, atau 16% per kg bila gula pernah tinggi dan IMT ≥ 25 | Neter 2003, Jayedi 2022, Hamman 2006 |
| Minuman manis | +13% diabetes per gelas/hari | Imamura 2015 |

4. **Batas gabungan**: jantung tidak lebih baik dari HR 0,38 (0,48 bila diabetes), diabetes tidak lebih baik dari HR 0,25 (Zhang 2020 dan 2021).

### Asumsi yang perlu disetujui tim klinis
- Asupan garam diperkirakan dari jawaban: jarang 5 g, beberapa kali seminggu 8 g, hampir tiap makan 11 g.
- Pengaruh tiap kebiasaan dianggap terpisah lalu dikalikan, dengan batas di atas.
- Tekanan darah, berat, dan kolesterol dianggap tetap sampai usia 80.
- Usia < 40 dihitung mulai usia 40. Tensi kosong dianggap 120. Diabetes tanpa data kolesterol memakai 5,0 mmol/L.
- FINDRISC memakai bobot aslinya dari Finlandia. Versi Indonesia (FINDRISC-BI) memakai titik potong lebih rendah, jadi aplikasi menyarankan cek gula mulai skor 9.
- Garis risiko bila memakai target tensi dengan obat dibatasi paling rendah 30% dari risiko awal (ambang Temanii).

### Yang sengaja tidak dilakukan
- Tidak menyebut "umur X kamu akan sakit".
- Tidak menyebut "makan buah X hari menurunkan risiko X%". Hitungan hari hanya menunjukkan kemajuan kebiasaan (rata-rata mulai terbentuk sekitar 2 bulan; Singh 2024).
- Tidak menghitung persentase untuk orang yang sudah pernah serangan jantung atau stroke.

## 7. Izin dan pengakuan
- Model WHO CVD: WHO CVD Risk Chart Working Group; parameter kalibrasi dari `whocvdrisk` (Kaptoge & Pennells, Cambridge), dicocokkan dengan paket `WHORiskCalculator` (lisensi MIT).
- FINDRISC, PUMA, dan MAUQ: periksa izin pemakaian sebelum publikasi ilmiah atau pemakaian komersial.
- Terjemahan Inggris SRQ-20 dan MAUQ di aplikasi adalah terjemahan Temanii. Untuk studi, gantilah dengan versi Inggris bakunya di `js/en.js`.
