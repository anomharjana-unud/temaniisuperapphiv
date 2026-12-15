// Konten awal. Dipakai jika koleksi Firestore masih kosong, dan diimpor ke Firestore oleh alat
// seed di paket server. Semua konten klinis WAJIB ditinjau tim klinis sebelum dipakai pengguna.
export const DEFAULTS = {
  rooms: [
    { id: "baru-tahu", name: "Baru tahu status", desc: "Saling menguatkan di bulan-bulan pertama", order: 1 },
    { id: "hidup-arv", name: "Hidup dengan ARV", desc: "Tips minum obat, kerja, dan keseharian", order: 2 },
    { id: "pengguna-prep", name: "Pengguna PrEP", desc: "Berbagi pengalaman memakai PrEP", order: 3 },
    { id: "keluarga", name: "Keluarga dan pasangan", desc: "Untuk yang mendampingi orang tersayang", order: 4 }
  ],
  highlights: [
    { id: "tips-uu", order: 1, cat: "Fakta", title: "Tidak terdeteksi = tidak menular", summary: "Minum ARV rutin bisa membuat virus tidak terdeteksi, sehingga HIV tidak menular lewat hubungan seksual.", body: "Tes viral load membantu memastikan pengobatanmu berhasil. Tanyakan jadwal tes viral load ke layanan kesehatanmu.", contentId: "uu", tone: "rose" },
    { id: "tips-pep", order: 2, cat: "Penting", title: "Terpapar? PEP maksimal 72 jam", summary: "Makin cepat dimulai, makin baik. Datangi IGD atau puskesmas terdekat.", body: "PEP (profilaksis pascapajanan) diminum selama 28 hari. Jangan menunggu sampai besok bila kamu baru saja berisiko.", cta: "Lihat panduan PEP", ctaLink: "#/pep", tone: "coral" },
    { id: "tips-tb", order: 3, cat: "Tips", title: "Batuk lebih dari 2 minggu?", summary: "Orang dengan HIV lebih berisiko TB. Skrining TB hanya butuh 30 detik.", cta: "Skrining TB", ctaLink: "#/tb", tone: "plum" },
    { id: "tips-jiwa", order: 4, cat: "Tips", title: "Jaga kesehatan jiwamu juga", summary: "Catat perasaanmu setiap hari dan lihat perkembangannya di menu Dukungan.", cta: "Buka Dukungan", ctaLink: "#/dukungan", tone: "sage" }
  ],
  content: [
    { id: "dasar-hiv", order: 1, cat: "Dasar", title: "Dasar HIV dan IMS", meta: "3 menit", body: "HIV adalah virus yang melemahkan sistem kekebalan tubuh. HIV menular lewat darah, cairan kelamin, dan ASI, terutama melalui seks tanpa kondom dan alat suntik bergantian.\n\nHIV tidak menular lewat bersalaman, berpelukan, makan bersama, berbagi toilet, atau gigitan nyamuk.\n\nInfeksi menular seksual (IMS) seperti sifilis dan gonore sering tidak bergejala, tapi bisa diobati. Tes rutin adalah cara terbaik untuk tahu." },
    { id: "uu", order: 2, cat: "Pengobatan", title: "Tidak terdeteksi, tidak menular", meta: "2 menit", body: "Dengan minum ARV setiap hari, jumlah virus dalam darah bisa turun sampai tidak terdeteksi oleh tes viral load.\n\nOrang dengan viral load yang tetap tidak terdeteksi tidak menularkan HIV lewat hubungan seks.\n\nKuncinya: minum obat rutin dan cek viral load sesuai jadwal dari petugas." },
    { id: "prep-pep", order: 3, cat: "Pencegahan", title: "PrEP dan PEP: bedanya apa?", meta: "2 menit", body: "PrEP diminum SEBELUM berisiko, untuk orang HIV-negatif yang berisiko tinggi. Bisa pil harian, pil sesuai kebutuhan (2-1-1) untuk laki-laki yang tidak memakai terapi hormon estradiol, atau suntik 6 bulanan (lenacapavir) yang masih tahap uji coba di Indonesia.\n\nPEP diminum SETELAH kemungkinan terpapar, harus dimulai dalam 72 jam dan diminum selama 28 hari.\n\nKeduanya tidak mencegah IMS lain, jadi tetap pakai kondom dan pelicin." },
    { id: "prep-len", order: 3.5, cat: "Pencegahan", title: "PrEP suntik 6 bulanan (lenacapavir)", meta: "3 menit", summary: "Satu kali suntik untuk 6 bulan. Siapa yang cocok, urutannya, dan ketersediaannya di Indonesia.", body: "Lenacapavir (LEN) adalah PrEP yang disuntikkan petugas di bawah kulit perut setiap 26 minggu. Cocok untuk orang yang sulit minum pil setiap hari.\n\n## Urutannya\n- Tes HIV dulu, hasilnya harus negatif\n- Hari ke-1: dua suntikan kecil dan tablet\n- Hari ke-2: tablet lanjutan di rumah\n- Setelah itu suntik ulang tiap 26 minggu, boleh 2 minggu lebih cepat atau lambat\n\n## Yang perlu diketahui\n- Benjolan atau nyeri di tempat suntik sering terjadi\n- Beri tahu petugas bila sedang minum obat TB atau obat kejang\n- Jangan berhenti tanpa rencana: bicarakan pengganti PrEP dengan petugas\n- LEN tidak mencegah IMS lain\n\nDi Indonesia, LEN masih tahap uji coba dengan jumlah terbatas. Tanyakan ke layanan PrEP di kotamu.", source: "HIV.gov (Juni 2026), WHO 2025", sourceUrl: "https://clinicalinfo.hiv.gov/en/node/13006" },
    { id: "hak", order: 4, cat: "Hak", title: "Hakmu atas layanan setara", meta: "4 menit", body: "Setiap orang berhak mendapat layanan kesehatan tanpa diskriminasi, termasuk orang dengan HIV dan populasi kunci.\n\nStatus HIV adalah informasi kesehatan pribadi. Petugas wajib menjaga kerahasiaannya.\n\nJika kamu diperlakukan tidak adil di layanan kesehatan atau tempat kerja, kamu bisa melapor lewat menu Layanan > Bantuan hukum." },
    { id: "keluarga", order: 5, cat: "Keluarga", title: "Cara keluarga mendukung", meta: "3 menit", body: "Dukungan keluarga membantu orang dengan HIV tetap berobat.\n\nYang membantu: mendengarkan tanpa menghakimi, mengingatkan minum obat dengan lembut, dan menjaga rahasia.\n\nYang tidak membantu: menyalahkan, menyebarkan status tanpa izin, atau memisahkan alat makan (HIV tidak menular lewat alat makan)." },
    { id: "renungan-harapan", order: 7, cat: "Rohani", title: "Renungan: harapan di hari yang berat", meta: "2 menit", body: "Ambil napas pelan. Hari ini tidak harus sempurna.\n\nBanyak orang menemukan kekuatan dalam doa, keyakinan, atau keheningan. Luangkan waktu sejenak dengan cara yang paling dekat dengan keyakinanmu.\n\nJika kamu ingin bicara dengan pemuka agama yang ramah dan tidak menghakimi, minta pendampingmu untuk menghubungkan." },
    { id: "kerja-produktif", order: 8, cat: "Produktif", title: "Tetap bekerja dan berkarya", meta: "3 menit", body: "Orang dengan HIV yang minum obat rutin bisa bekerja seperti orang lain.\n\nAtur jadwal minum obat yang cocok dengan jam kerja, dan simpan obat dalam wadah netral bila perlu.\n\nKamu tidak wajib memberi tahu status HIV kepada tempat kerja. Jika mengalami diskriminasi, gunakan menu Layanan > Bantuan hukum." },
    { id: "membuka-status", order: 6, cat: "Psikososial", title: "Membuka status ke orang terdekat", meta: "4 menit", body: "Tidak ada kewajiban untuk memberi tahu semua orang. Kamu yang menentukan kapan dan kepada siapa.\n\nPilih waktu dan tempat yang tenang. Siapkan fakta sederhana, misalnya bahwa ARV membuat virus bisa tidak terdeteksi.\n\nBeri orang itu waktu untuk mencerna. Pendamping atau konselor bisa membantumu berlatih." }
  ],
  quiz: [
    { id: "q1", statement: "HIV bisa menular lewat makan sepiring atau berpelukan.", answer: "mitos", explain: "HIV tidak menular lewat makan bersama, bersalaman, berpelukan, atau bersin." },
    { id: "q2", statement: "Orang dengan HIV yang rutin minum ARV bisa hidup panjang dan produktif.", answer: "fakta", explain: "Dengan pengobatan rutin, harapan hidup mendekati orang tanpa HIV." },
    { id: "q3", statement: "PEP masih efektif jika dimulai seminggu setelah terpapar.", answer: "mitos", explain: "PEP harus dimulai dalam 72 jam setelah paparan. Makin cepat, makin baik." },
    { id: "q4", statement: "Banyak IMS tidak menimbulkan gejala.", answer: "fakta", explain: "Karena itu orang yang berisiko dianjurkan tes IMS rutin." },
    { id: "q5", statement: "Viral load yang tidak terdeteksi berarti HIV sudah sembuh.", answer: "mitos", explain: "Virus masih ada di tubuh. ARV tetap harus diminum setiap hari." },
    { id: "q6", statement: "PrEP juga mencegah sifilis dan gonore.", answer: "mitos", explain: "PrEP hanya mencegah HIV. Kondom tetap perlu untuk mencegah IMS lain." },
    { id: "q7", statement: "Ibu hamil dengan HIV bisa melahirkan bayi yang tidak tertular.", answer: "fakta", explain: "Dengan ARV rutin selama hamil dan perawatan bayi yang tepat, risiko penularan ke bayi sangat kecil." },
    { id: "q8", statement: "Nyamuk bisa menularkan HIV.", answer: "mitos", explain: "HIV tidak menular lewat gigitan nyamuk atau serangga." }
  ],
  faq: [
    { id: "f1", keywords: ["cerita", "status", "pacar", "pasangan", "keluarga", "buka"], q: "Bagaimana cara cerita status ke orang terdekat?", a: "Wajar kalau takut. Pilih waktu dan tempat yang tenang, siapkan fakta sederhana (misalnya virus yang tidak terdeteksi berkat ARV tidak menular lewat seks), dan beri dia waktu. Kamu juga bisa berlatih dulu dengan pendamping atau konselor.", source: "Modul: Membuka status", link: "#/edukasi/membuka-status" },
    { id: "f2", keywords: ["lupa", "minum", "obat", "terlewat", "kelewat"], q: "Aku lupa minum obat, harus bagaimana?", a: "Catat dosis yang terlewat di Temanii supaya pendamping tahu. Untuk aturan minum dosis yang terlewat, ikuti arahan dari dokter atau petugas farmasi karena berbeda untuk tiap jenis obat. Jangan menggandakan dosis tanpa arahan petugas.", source: "Modul: Kepatuhan ARV", link: "#/kepatuhan" },
    { id: "f3", keywords: ["prep", "pep", "beda", "bedanya"], q: "Apa beda PrEP dan PEP?", a: "PrEP diminum sebelum berisiko oleh orang HIV-negatif. PEP diminum setelah kemungkinan terpapar, harus dimulai dalam 72 jam dan diminum 28 hari.", source: "Modul: PrEP dan PEP", link: "#/edukasi/prep-pep" },
    { id: "f3b", keywords: ["suntik", "lenacapavir", "len", "injeksi", "bulanan", "6"], q: "Apa itu PrEP suntik 6 bulanan (LEN)?", a: "Lenacapavir (LEN) adalah PrEP yang disuntikkan petugas tiap 26 minggu, jadi tidak perlu minum pil setiap hari. Hasil tes HIV harus negatif sebelum setiap suntikan. Di Indonesia LEN masih tahap uji coba dengan jumlah terbatas, jadi tanyakan dulu ke layanan PrEP di kotamu.", source: "Modul: PrEP suntik", link: "#/prep/len" },
    { id: "f4", keywords: ["kerja", "kantor", "pecat", "atasan", "hak"], q: "Apakah kantor boleh tahu statusku?", a: "Status HIV adalah informasi kesehatan pribadi. Kamu tidak wajib memberitahukannya. Jika mengalami diskriminasi, kamu bisa mencari bantuan hukum lewat menu Layanan.", source: "Modul: Hakmu atas layanan setara", link: "#/edukasi/hak" },
    { id: "f5", keywords: ["tidak", "terdeteksi", "menular", "uu", "u=u"], q: "Apa artinya tidak terdeteksi?", a: "Artinya jumlah virus di darahmu terlalu sedikit untuk terbaca tes. Orang yang viral load-nya tetap tidak terdeteksi tidak menularkan HIV lewat seks. Tetap minum obat setiap hari.", source: "Modul: Tidak terdeteksi, tidak menular", link: "#/edukasi/uu" },
    { id: "f6", keywords: ["tes", "mandiri", "hivst", "sendiri"], q: "Bagaimana cara tes HIV mandiri?", a: "Kamu bisa meminta alat tes mandiri lewat menu Tes HIV, lalu ikuti video panduannya. Hasil reaktif harus dikonfirmasi di layanan kesehatan.", source: "Modul: Tes HIV", link: "#/tes" },
    { id: "f7", keywords: ["kondom", "pelicin", "gratis", "dapat"], q: "Di mana dapat kondom dan pelicin?", a: "Cari titik layanan terdekat di menu Layanan. Banyak puskesmas dan organisasi komunitas menyediakannya.", source: "Direktori layanan", link: "#/layanan" },
    { id: "f8", keywords: ["hamil", "bayi", "menyusui", "anak"], q: "Bisakah aku hamil dan punya bayi yang sehat?", a: "Bisa. Dengan ARV rutin selama hamil, persalinan di layanan yang siap, dan perawatan bayi sesuai jadwal, risiko bayi tertular sangat kecil. Bicarakan pilihan menyusui dengan petugas.", source: "Modul: Kehamilan sehat", link: "#/hamil" },
    { id: "f9", keywords: ["sedih", "cemas", "takut", "stres", "tidur"], q: "Aku sering cemas dan sulit tidur.", a: "Terima kasih sudah cerita. Itu sering dialami. Kamu bisa mengisi skrining kesehatan jiwa singkat, bicara dengan konselor, atau bergabung dengan kelompok dukungan.", source: "Modul: Kesehatan jiwa", link: "#/srq" }
  ],
  services: [
    { id: "contoh-a", name: "[Puskesmas A]", type: "Puskesmas", city: "[Kota]", address: "[Alamat]", hours: "Senin–Sabtu 08.00–14.00", phone: "", friendly: true, tags: ["tes", "prep", "arv", "ims", "tb", "kia", "kondom"] },
    { id: "contoh-b", name: "[Klinik B]", type: "Klinik", city: "[Kota]", address: "[Alamat]", hours: "Setiap hari 08.00–20.00", phone: "", friendly: true, tags: ["tes", "pep", "ims", "kondom"] },
    { id: "contoh-c", name: "[RSUD C]", type: "Rumah sakit", city: "[Kota]", address: "[Alamat]", hours: "IGD 24 jam", phone: "", friendly: false, tags: ["pep", "arv", "psikolog", "tb", "kia"] },
    { id: "contoh-d", name: "[LSM D]", type: "Komunitas", city: "[Kota]", address: "[Alamat]", hours: "Senin–Jumat 09.00–17.00", phone: "", friendly: true, tags: ["kondom", "hukum", "lass", "psikolog"] }
  ],
  rewards: [
    { id: "pulsa", name: "Pulsa [nominal]", cost: 200, active: true },
    { id: "kuota", name: "Kuota internet [ukuran]", cost: 300, active: true }
  ],
  // Kuesioner kualitas hidup SEMENTARA (bukan WHOQOL). Ganti dengan WHOQOL-HIV BREF versi Indonesia setelah izin WHO.
  qol: [
    { id: "q-umum", order: 1, domain: "Umum", text: "Bagaimana kamu menilai kualitas hidupmu dalam 2 minggu terakhir?" },
    { id: "q-fisik", order: 2, domain: "Fisik", text: "Seberapa cukup tenagamu untuk kegiatan sehari-hari?" },
    { id: "q-psiko", order: 3, domain: "Psikologis", text: "Seberapa sering kamu merasa tenang dan bisa menikmati hidup?" },
    { id: "q-mandiri", order: 4, domain: "Kemandirian", text: "Seberapa mampu kamu bekerja atau menjalankan kegiatan rutin?" },
    { id: "q-sosial", order: 5, domain: "Hubungan sosial", text: "Seberapa puas kamu dengan dukungan dari orang-orang di sekitarmu?" },
    { id: "q-lingk", order: 6, domain: "Lingkungan", text: "Seberapa mudah kamu mendapatkan layanan kesehatan yang kamu butuhkan?" },
    { id: "q-spirit", order: 7, domain: "Spiritualitas", text: "Seberapa besar kamu merasa hidupmu bermakna?" }
  ]
};

// SRQ-20 — teks pendamping. GANTI dengan teks resmi versi Kemenkes sebelum dipakai.
export const SRQ20 = [
  "Apakah kamu sering sakit kepala?", "Apakah nafsu makanmu buruk?", "Apakah tidurmu tidak nyenyak?", "Apakah kamu mudah merasa takut?",
  "Apakah tanganmu gemetar?", "Apakah kamu merasa cemas, tegang, atau khawatir?", "Apakah pencernaanmu terganggu?", "Apakah kamu sulit berpikir jernih?",
  "Apakah kamu merasa tidak bahagia?", "Apakah kamu lebih sering menangis?", "Apakah kamu sulit menikmati kegiatan sehari-hari?", "Apakah kamu sulit mengambil keputusan?",
  "Apakah pekerjaan sehari-harimu terganggu?", "Apakah kamu merasa tidak mampu berperan dalam hidup?", "Apakah kamu kehilangan minat pada banyak hal?", "Apakah kamu merasa tidak berharga?",
  "Apakah kamu punya pikiran untuk mengakhiri hidup?", "Apakah kamu merasa lelah sepanjang waktu?", "Apakah perutmu terasa tidak enak?", "Apakah kamu mudah lelah?"
];
export const SRQ_SUICIDE_INDEX = 16;

// Nilai poin per aksi terverifikasi (contoh — tetapkan bersama mitra/donor).
export const POINT_ACTIONS = {
  tes_hiv: { label: "Tes HIV di layanan", points: 100 },
  ambil_obat: { label: "Ambil obat tepat waktu", points: 50 },
  viral_load: { label: "Cek viral load sesuai jadwal", points: 100 },
  ajak_tes: { label: "Teman yang diajak sudah tes", points: 100 },
  tes_ims: { label: "Tes IMS rutin", points: 50 }
};
