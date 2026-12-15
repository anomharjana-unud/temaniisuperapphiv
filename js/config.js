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
  appId: "1:951903349850:web:edfd05a1c40ead03697c63",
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
  // Tanya AI lewat Cloudflare Worker (server/ai-worker). Kunci API TIDAK disimpan di aplikasi.
  // Isi endpoint dengan alamat Worker Anda, mis. "https://temanii-ai.nama-akun.workers.dev". Kosong = mode FAQ saja.
  ai: {
    endpoint: "ai: { endpoint: "https://temanii-ai.anomharjana.workers.dev", providerLabel: "Google Gemini", freeTierNotice: true },",
    providerLabel: "Google Gemini",   // ditampilkan ke pengguna pada pemberitahuan privasi
    freeTierNotice: true              // true bila memakai tingkat gratis Gemini (data bisa dipakai Google untuk peningkatan layanan)
  }
};
