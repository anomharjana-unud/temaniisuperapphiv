// ============================================================
// KONFIGURASI TEMANII — ubah file ini sebelum dipublikasikan.
// ============================================================

// 1) Tempel konfigurasi dari Firebase Console:
//    Project settings > General > Your apps > Web app > "SDK setup and configuration" > Config.
//    Nilai ini memang dimuat di browser (bukan rahasia). Keamanan data dijaga oleh
//    firestore.rules di paket server, bukan oleh kerahasiaan nilai ini.
export const firebaseConfig = {
  apiKey: "AIzaSyBHyiD3IjgNFfA8wEzbsQFsUo7u6aqZT3k",
  authDomain: "temanii-app.firebaseapp.com",
  projectId: "temanii-app",
  appId: ":951903349850:web:edfd05a1c40ead03697c63",
  messagingSenderId: "951903349850"
};

// 2) Pengaturan aplikasi.
export const APP = {
  name: "Temanii",
  // Nama netral yang tampil di judul tab, notifikasi, dan saat dipasang di layar utama.
  disguiseName: "Catatan Harian",
  // Nama samaran diubah menjadi email internal <nama>@<domain ini> untuk Firebase Auth.
  // Domain .invalid sengaja dipakai agar tidak pernah menjadi alamat email sungguhan.
  authEmailDomain: "temanii.invalid",
  pinLength: 6,                 // Firebase mewajibkan kata sandi minimal 6 karakter.
  minAge: 18,
  lockAfterMs: 60 * 1000,       // kunci otomatis setelah 1 menit di latar belakang
  crisisNumber: "[nomor layanan krisis]", // GANTI dengan nomor resmi
  emergencyNumber: "119",
  quickExitUrl: "https://www.google.com/search?q=resep+masakan+sederhana",
  // Ambang klinis — WAJIB dikonfirmasi tim klinis sebelum dipakai.
  clinical: {
    doseWindowHours: 2,          // ±2 jam = tepat waktu
    stockWarnDays: 7, stockCriticalDays: 3,
    srqCutoff: 6,                // SRQ-20: skor ≥ 6 = perlu perhatian
    prepRetestDays: 90,
    pepDays: 28, pepWindowHours: 72,
    adherenceFlagPct: 80, inactiveFlagDays: 7, missedInARowFlag: 2
  },
  // AI di perangkat (offline). Model diunduh sekali dari Hugging Face lalu disimpan di perangkat (OPFS).
  // Lisensi: wllama (MIT), Qwen3.5 (Apache 2.0). Ganti URL bila Anda menyalin model ke hosting sendiri.
  ai: {
    models: [
      { id: "ringan", name: "Teman Ringan", base: "Qwen3.5-0.8B (Q4_K_M)", size: "533 MB", bytes: 533e6, minMemGB: 2, note: "Cocok untuk sebagian besar HP",
        url: "https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf" },
      { id: "pintar", name: "Teman Pintar", base: "Qwen3.5-2B (Q4_K_M)", size: "1,28 GB", bytes: 1.28e9, minMemGB: 6, note: "Jawaban lebih baik; untuk laptop atau HP RAM ≥ 6 GB",
        url: "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf" }
    ],
    nCtx: 3072,          // panjang konteks percakapan (token)
    maxTokens: 700,      // panjang jawaban maksimal per giliran
    temperature: 0.6
  }
};
