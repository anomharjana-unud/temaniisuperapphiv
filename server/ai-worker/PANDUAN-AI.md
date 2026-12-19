# Panduan Tanya AI Temanii (Gemini gratis lewat Cloudflare Worker)

Tanya AI di aplikasi tidak memanggil Gemini, Claude, atau OpenAI secara langsung. Kunci API yang ditaruh di aplikasi web bisa dilihat siapa pun, jadi permintaan lewat **Worker** kecil ini:

```
Aplikasi Temanii ──(token login Firebase)──▶ Cloudflare Worker ──(kunci API rahasia)──▶ Gemini / Claude / OpenAI
```

Yang dilakukan Worker:
- **Memeriksa token login Firebase.** Hanya pengguna Temanii yang sudah masuk yang bisa memakai AI.
- **Menyimpan kunci API sebagai rahasia** di Cloudflare. Kunci tidak pernah masuk ke aplikasi atau GitHub.
- **Membatasi pemakaian**: 40 pertanyaan per jam per pengguna (bisa diubah), supaya kuota gratis tidak dihabiskan satu orang.
- **Hanya menerima permintaan dari alamat aplikasi Anda** (CORS).
- **Mengalirkan jawaban** kata demi kata, jadi jawaban mulai tampil dalam 1–2 detik.

Biaya awal: **Rp0**. Cloudflare Workers gratis untuk 100.000 permintaan per hari, dan Gemini API punya paket gratis.

---

## Langkah 1. Buat kunci Gemini API (gratis)

1. Buka **https://aistudio.google.com** dan masuk dengan akun Google lembaga (bukan akun pribadi).
2. Klik **Get API key** → **Create API key**. Pilih atau buat proyek baru, misalnya `temanii-ai`.
3. Salin kuncinya (diawali `AIza…`). **Jangan** tempel di grup chat, email, atau GitHub.
4. Jangan pasang penagihan (billing) dulu. Tanpa billing, proyek tetap di paket gratis.

> **Penting (privasi):** di paket gratis, Google dapat memakai pertanyaan dan jawaban untuk meningkatkan layanannya. Karena itu aplikasi sudah menampilkan pemberitahuan ini kepada pengguna, menyamarkan nomor HP dan email, dan tidak mengirim nama, status HIV, atau data kesehatan apa pun. Untuk peluncuran resmi dengan data nyata, pindahlah ke paket berbayar (data tidak dipakai melatih) setelah DPIA. Lihat bagian *Paket gratis vs berbayar* di bawah.

## Langkah 2. Buat akun Cloudflare (gratis)

Daftar di **https://dash.cloudflare.com/sign-up**. Kartu kredit tidak diperlukan untuk Workers gratis.

## Langkah 3. Pasang Worker

Pilih **salah satu** cara.

### Cara A: lewat dasbor Cloudflare (tanpa instal apa pun)

1. Dasbor Cloudflare → **Workers & Pages** → **Create** → **Create Worker**. Beri nama `temanii-ai` → **Deploy**.
2. Klik **Edit code**. Hapus semua isi, tempel seluruh isi `worker.js` dari paket ini → **Deploy**.
3. Buka **Settings** → **Variables and Secrets**, lalu tambahkan:

   | Nama | Jenis | Isi |
   |---|---|---|
   | `GEMINI_API_KEY` | **Secret** | kunci dari Langkah 1 |
   | `FIREBASE_PROJECT_ID` | Text | ID proyek Firebase (Project settings → General → Project ID) |
   | `ALLOWED_ORIGINS` | Text | `https://NAMA-AKUN.github.io` (alamat GitHub Pages Anda, tanpa garis miring di akhir dan tanpa nama repo) |
   | `PROVIDER` | Text | `gemini` |
   | `FALLBACK_MODEL` | Text | `gemini-flash-lite-latest` |
   | `PER_USER_PER_HOUR` | Text | `40` |
   | `MAX_TOKENS` | Text | `1200` |

4. Klik **Deploy** sekali lagi agar variabel terpakai.

### Cara B: lewat terminal (untuk tim teknis)

Butuh Node.js 20 atau lebih baru.

```bash
cd ai-worker
# ubah FIREBASE_PROJECT_ID dan ALLOWED_ORIGINS di wrangler.toml
npx wrangler login
npx wrangler secret put GEMINI_API_KEY      # tempel kunci saat diminta
npx wrangler deploy
```

## Langkah 4. Uji Worker

Buka `https://temanii-ai.NAMA-SUBDOMAIN.workers.dev/health` di peramban. Hasilnya harus seperti ini:

```json
{"ok":true,"provider":"gemini","model":"gemini-flash-latest","check":{"apiKey":"terisi","firebaseProject":"temanii-xxxx","allowedOrigins":["https://nama-akun.github.io"]}}
```

Bila `"ok":false`, bagian `check` menyebut apa yang masih `BELUM` diisi. Tambahkan di Settings → Variables and Secrets, lalu **Deploy** ulang. Alamat utama Worker (tanpa `/health`) juga menampilkan hasil yang sama.

## Langkah 5. Sambungkan ke aplikasi

Di repo GitHub, buka `js/config.js`, isi alamat Worker, lalu simpan (commit):

```js
ai: { endpoint: "https://temanii-ai.NAMA-SUBDOMAIN.workers.dev", providerLabel: "Google Gemini", freeTierNotice: true },
```

Buka aplikasi → **Tanya AI**. Header menampilkan "AI · Google Gemini". Bila `endpoint` kosong atau internet putus, Teman tetap menjawab dari FAQ terverifikasi (Admin → Konten → Asisten).

---

## Mengganti penyedia AI

Cukup ubah variabel Worker. Aplikasi tidak perlu diubah, kecuali `providerLabel` (teks yang dilihat pengguna).

| Penyedia | `PROVIDER` | Rahasia | `MODEL` | `FALLBACK_MODEL` |
|---|---|---|---|---|
| Google Gemini (gratis) | `gemini` | `GEMINI_API_KEY` | kosong = `gemini-flash-latest` | `gemini-flash-lite-latest` |
| Anthropic Claude (berbayar) | `anthropic` | `ANTHROPIC_API_KEY` | kosong = `claude-haiku-5-5` | kosong |
| OpenAI (berbayar) | `openai` | `OPENAI_API_KEY` | **wajib diisi**, nama model dari halaman harga OpenAI | kosong |

- `gemini-flash-latest` adalah alias yang selalu menunjuk model Flash terbaru. Google mengumumkan pergantian modelnya 2 minggu sebelumnya. Untuk perilaku yang benar-benar tetap, isi `MODEL` dengan nama versi tertentu dari halaman model Gemini.
- Model cadangan hanya dipakai bila model utama penuh (kode 429/503), dan hanya bila namanya sekeluarga dengan penyedia.

## Paket gratis vs berbayar

| | Gemini gratis | Gemini berbayar / Claude / OpenAI |
|---|---|---|
| Biaya | Rp0 | per token (Claude Haiku & Gemini Flash termasuk yang termurah) |
| Batas | permintaan per menit & per hari **per proyek**, berubah sewaktu-waktu; lihat di AI Studio → Rate limits | jauh lebih tinggi |
| Data dipakai melatih | **Ya** | Tidak |
| Cocok untuk | uji coba dengan data dummy | peluncuran dengan pengguna nyata |

Bila banyak pengguna bertanya bersamaan dan kuota menit habis, pengguna melihat catatan "Banyak yang sedang bertanya…" dan Teman menjawab dari FAQ. Untuk menaikkan kuota, pasang billing di proyek Google AI Studio (menjadi paket berbayar).

## Pemecahan masalah

| Gejala | Penyebab dan solusi |
|---|---|
| `/health` tidak terbuka | Worker belum di-deploy, atau alamatnya salah. |
| Aplikasi selalu: "AI sedang tidak tersedia…" | Cek konsol peramban. Galat CORS = `ALLOWED_ORIGINS` tidak sama persis dengan alamat aplikasi (perhatikan `https://` dan tanpa `/` di akhir). Kode 401 = `FIREBASE_PROJECT_ID` salah. |
| Sering "Banyak yang sedang bertanya…" (429) | Kuota gratis Gemini habis. Tunggu sebentar, kurangi `PER_USER_PER_HOUR`, atau pasang billing. |
| Jawaban terpotong | Naikkan `MAX_TOKENS` (maksimal 4000). |
| Error `GEMINI_API_KEY belum diisi` | Rahasia belum ditambahkan, atau Worker belum di-deploy ulang setelah ditambahkan. |

Log Worker bisa dilihat di Cloudflare → Workers → temanii-ai → **Logs**. Log tidak berisi isi pertanyaan.
