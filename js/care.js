// Isi klinis & algoritme skrining (TB, sifilis, hepatitis B, IMS, PTM). Tanpa tampilan dan tanpa akses data supaya mudah ditelaah dan diuji.
// Aplikasi tidak menentukan dosis: pengguna menyalin jadwal dari label atau resep.
import { L } from "./lang.js";
import { ymd, addDays, parseYmd, daysBetween } from "./util.js";

export const SRC = {
  tbso: ["Juknis TBC Sensitif Obat, Kemenkes 2025", "https://p2.kemkes.go.id/wp-content/uploads/2025/12/Buku-Petunjuk-Teknis-Penatalaksanaan-Tuberkulosis-Sensitif-Obat-di-Indonesia_FINAL.pdf"],
  tb: ["Buku Panduan Nakes TBC, Kemenkes 2025", "https://www.tbindonesia.or.id/wp-content/uploads/2025/01/Buku-Panduan-Tenaga-Medis-dan-Kesehatan-Tuberkulosis.pdf"],
  sif: ["PNPK Sifilis, KMK 291/2026", "https://keslan.kemkes.go.id/unduhan/fileunduhan1785740954_134529.pdf"],
  hbv: ["WHO Hepatitis B Guidelines 2024", "https://www.who.int/publications/i/item/9789240090903"],
  ims: ["WHO STI Guidelines 2021 & 2024", "https://www.who.int/publications/i/item/9789240024168"],
  imsid: ["Pedoman Tatalaksana IMS, Kemenkes 2015", "https://siha.kemkes.go.id/portal/files_upload/Pedoman_Nasional_Tatalaksana_IMS_2015.pdf"],
  cdc: ["CDC STI Treatment Guidelines: Retesting", "https://www.cdc.gov/std/treatment-guidelines/clinical-retesting.htm"],
  ckg: ["Juknis Cek Kesehatan Gratis, KMK 84/2026", "https://kesprimkom.kemkes.go.id/assets/uploads/contents/others/2026kepmenkes084.pdf"],
  hpv: ["RAN Eliminasi Kanker Leher Rahim, KMK 2176/2023", "https://www.kemkes.go.id/id/skrining-kanker-leher-rahim-terintegrasi-program-ckg-pemerintah-perluas-akses-dna-hpv-dan-self-sampling"],
  gina: ["GINA Strategy Report", "https://ginasthma.org/reports/"]
};

// ---------- topik kesehatan yang dipilih pengguna ----------
export const TOPICS = [
  ["hiv", L("HIV & pencegahannya", "HIV and prevention"), L("Tes, PrEP, PEP, dan pengobatan ARV", "Testing, PrEP, PEP, and HIV treatment"), "ajak"],
  ["ims", L("Sifilis & IMS lain", "Syphilis and other STIs"), L("Cek gejala, jadwal suntik, dan tes ulang", "Symptom check, injection schedule, and retests"), "ims"],
  ["tb", L("TB (tuberkulosis)", "TB (tuberculosis)"), L("Skrining, pengobatan, dan pencegahan", "Screening, treatment, and prevention"), "tb"],
  ["hepb", L("Hepatitis B", "Hepatitis B"), L("Baca hasil tes, vaksin, dan pemantauan", "Understand results, vaccine, and monitoring"), "hepb"],
  ["jantung", L("Jantung, tekanan darah & gula", "Heart, blood pressure and sugar"), L("Hipertensi, diabetes, kolesterol, berat badan", "Hypertension, diabetes, cholesterol, weight"), "jantung"],
  ["paru", L("Asma & PPOK", "Asthma and COPD"), L("Cek napas dan kontrol gejala", "Breathing check and symptom control"), "paru"],
  ["kanker", L("Kanker serviks & payudara", "Cervical and breast cancer"), L("Jadwal deteksi dini", "Early detection schedule"), "pita"]
];
export const topicsOf = (p) => (Array.isArray(p?.topics) && p.topics.length ? p.topics : p?.hivStatus ? ["hiv"] : []);
export const isHiv = (p) => ["positif", "baru"].includes(p?.hivStatus);

// ---------- algoritme skrining ----------
export const TB_Q = [
  ["batuk", L("Sedang batuk?", "Do you have a cough?")], ["lama", L("Batuknya sudah 2 minggu atau lebih?", "Has the cough lasted 2 weeks or more?"), "batuk"],
  ["darah", L("Batuk berdarah?", "Coughing up blood?"), "batuk"], ["demam", L("Demam hilang timbul, terutama sore atau malam?", "Fever that comes and goes, mostly in the evening or at night?")],
  ["bb", L("Berat badan atau nafsu makan turun tanpa sebab?", "Losing weight or appetite for no reason?")], ["keringat", L("Keringat malam tanpa beraktivitas?", "Night sweats without exertion?")], ["sesak", L("Sesak atau nyeri dada?", "Short of breath or chest pain?")]
];
export const TB_R = [["kontak", L("Serumah atau sering bersama orang dengan TB dalam 3 bulan terakhir", "Lived with or often near someone with TB in the last 3 months")], ["dm", L("Diabetes", "Diabetes")], ["imun", L("Daya tahan tubuh lemah atau minum obat penekan imun", "Weak immune system or on immune-suppressing medicine")], ["pernah", L("Pernah sakit TB", "Had TB before")], ["rokok", L("Merokok", "Smoke")]];
/** Hasil: level darurat | terduga | kontak | aman; tpt = perlu ditanyakan terapi pencegahan. */
export function tbScreen(a, r, hiv) {
  const other = ["demam", "bb", "keringat", "sesak", "darah"].filter((k) => a[k] && (k !== "darah" || a.batuk)), any = a.batuk || other.length > 0;
  const level = a.batuk && a.darah ? "darurat" : hiv ? (any ? "terduga" : "aman") : (a.batuk && (a.lama || other.length)) || other.length ? "terduga" : a.batuk ? "pantau" : "aman";
  const risk = hiv || r.includes("kontak") || r.includes("imun");
  return { level: level === "aman" && r.includes("kontak") ? "kontak" : level, positive: level === "darurat" || level === "terduga", tpt: risk && !any };
}
export const IMS_Q = [
  ["cairanp", L("Cairan atau nanah dari penis", "Discharge or pus from the penis"), "L"], ["cairanv", L("Keputihan berbau, berubah warna, atau gatal", "Vaginal discharge that smells, changed colour, or itches"), "P"],
  ["nyeri", L("Nyeri atau panas saat buang air kecil", "Pain or burning when urinating")], ["luka", L("Luka, lecet, atau lenting di kelamin, anus, atau mulut", "Sore, ulcer, or blister on the genitals, anus, or mouth")],
  ["ruam", L("Ruam di badan, telapak tangan, atau telapak kaki", "Rash on the body, palms, or soles")], ["benjol", L("Kutil atau benjolan di kelamin atau anus", "Warts or lumps on the genitals or anus")],
  ["anus", L("Nyeri, cairan, atau darah dari anus", "Pain, discharge, or blood from the anus")], ["perut", L("Nyeri perut bawah atau nyeri saat berhubungan", "Lower belly pain or pain during sex"), "P"],
  ["testis", L("Buah zakar bengkak atau nyeri", "Swollen or painful testicle"), "L"], ["mata", L("Mata atau penglihatan kabur, pendengaran turun, atau sakit kepala berat bersama ruam atau luka", "Blurred vision, hearing loss, or severe headache together with a rash or sore")]
];
export const IMS_R = [["nokondom", L("Seks tanpa kondom dalam 3 bulan terakhir", "Sex without a condom in the last 3 months")], ["baru", L("Pasangan baru atau lebih dari satu", "New or more than one partner")], ["mitra", L("Pasangan didiagnosis atau bergejala IMS", "A partner has an STI or symptoms")], ["hamil", L("Sedang hamil", "Pregnant now")], ["pernahsif", L("Pernah sifilis", "Had syphilis before")]];
const DX = { go: [L("Gonore", "Gonorrhoea"), "go"], kt: [L("Klamidia", "Chlamydia"), "kt"], tv: [L("Trikomonas", "Trichomonas"), "tv"], bv: [L("Infeksi bakteri atau jamur vagina", "Bacterial or yeast vaginal infection"), "bv"], sif: [L("Sifilis", "Syphilis"), "sif"], hsv: [L("Herpes", "Herpes"), "hsv"], hpv: [L("Kutil kelamin (HPV)", "Genital warts (HPV)"), "hpv"] };
export function imsScreen(sel, r) {
  const h = (k) => sel.includes(k), dx = new Set(), urgent = [];
  if (h("cairanp") || h("nyeri")) { dx.add("go"); dx.add("kt"); } if (h("cairanv")) ["tv", "bv", "go", "kt"].forEach((x) => dx.add(x));
  if (h("luka")) { dx.add("sif"); dx.add("hsv"); } if (h("ruam")) dx.add("sif"); if (h("benjol")) { dx.add("hpv"); dx.add("sif"); } if (h("anus")) ["go", "kt", "hsv", "sif"].forEach((x) => dx.add(x));
  if (h("perut") || h("testis")) { dx.add("go"); dx.add("kt"); } if (h("mata")) dx.add("sif");
  if (h("testis")) urgent.push(L("Buah zakar nyeri mendadak bisa berarti terpuntir dan perlu IGD hari ini.", "Sudden testicle pain can mean twisting and needs emergency care today."));
  if (h("perut")) urgent.push(L("Nyeri perut bawah perlu diperiksa hari ini, apalagi bila hamil, terlambat haid, atau demam.", "Lower belly pain needs a check today, even more so if you are pregnant, missed a period, or have a fever."));
  if (h("mata")) urgent.push(L("Gangguan mata, telinga, atau saraf perlu dinilai di rumah sakit hari ini.", "Eye, ear, or nerve symptoms need a hospital assessment today."));
  const level = urgent.length ? "darurat" : sel.length ? "gejala" : r.some((x) => x !== "pernahsif") ? "rutin" : "aman";
  return { level, dx: [...dx].map((k) => DX[k][0]), dxk: [...dx], urgent, positive: level === "darurat" || level === "gejala" };
}
export const HEPB_R = [["ibu", L("Ibu atau saudara kandung punya hepatitis B", "Mother or sibling has hepatitis B")], ["serumah", L("Serumah atau berpasangan dengan orang hepatitis B", "Live with or have a partner with hepatitis B")], ["transfusi", L("Pernah transfusi atau cuci darah", "Had a transfusion or dialysis")], ["jarum", L("Pernah berbagi jarum, tato, atau tindik tak steril", "Shared needles, or had unsterile tattoos or piercings")], ["seks", L("Lebih dari satu pasangan seks, atau pernah IMS", "More than one sex partner, or had an STI")], ["nakes", L("Bekerja dengan darah atau cairan tubuh", "Work with blood or body fluids")], ["hamil", L("Sedang hamil", "Pregnant now")]];
/** Tafsir panel hepatitis B. Nilai: "pos" | "neg" | "". */
export function hepbPanel({ sag, sab, cab }) {
  if (sag === "pos") return "infeksi"; if (sag !== "neg") return sab === "pos" ? "kebal" : "belum";
  if (sab === "pos") return cab === "pos" ? "sembuh" : "kebal"; if (cab === "pos") return "core"; return sab === "neg" ? "rentan" : "neg";
}

// ---------- rencana pendampingan per kondisi ----------
const mth = (d, n) => { const x = parseYmd(d), day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return ymd(x); };
export const addMonths = mth;
const plus = (d, n) => ymd(addDays(parseYmd(d), n));
export const TB_STAGE = [["so", L("TB sensitif obat (SO)", "Drug-sensitive TB")], ["ro", L("TB resistan obat (RO)", "Drug-resistant TB")], ["tpt", L("Pencegahan TB (TPT)", "TB preventive treatment (TPT)")]];
export const TB_DUR = { so: [[6, L("6 bulan (baku)", "6 months (standard)")], [4, L("4 bulan", "4 months")], [9, L("9 bulan", "9 months")], [12, L("12 bulan", "12 months")]], ro: [[6, L("6 bulan (BPaLM/BPaL)", "6 months (BPaLM/BPaL)")], [9, L("9 bulan", "9 months")], [18, L("18 bulan", "18 months")], [20, L("20 bulan", "20 months")]], tpt: [[3, L("3 bulan", "3 months")], [6, L("6 bulan", "6 months")]] };

/** Jadwal bertanggal suatu rencana: [{k, t, date}]. Yang sudah dikerjakan ada di c.done[k]. */
export function schedule(code, c) {
  const s = c.start, ev = [], add = (k, t, date) => ev.push({ k, t, date }); if (!s) return ev;
  if (code === "tb") {
    const n = Number(c.months) || 6, sputum = L("Cek dahak", "Sputum test"), visit = L("Kontrol", "Check-up");
    if (c.stage === "so") { [2, n - 1, n].filter((m, i, a) => m > 0 && a.indexOf(m) === i).forEach((m) => add("dahak" + m, `${sputum} · ${L(`akhir bulan ke-${m}`, `end of month ${m}`)}`, mth(s, m))); for (let w = 2; w <= 6; w += 2) add("k" + w + "w", visit + ` · ${L("minggu", "week")} ${w}`, plus(s, w * 7)); for (let m = 3; m < n - 1; m++) add("k" + m, `${visit} · ${L("bulan", "month")} ${m}`, mth(s, m)); }
    else if (c.stage === "ro") for (let m = 1; m <= n; m++) add("dahak" + m, `${visit} & ${sputum.toLowerCase()} · ${L("bulan", "month")} ${m}`, mth(s, m));
    else for (let m = 1; m <= n; m++) add("k" + m, `${visit} ${L("& ambil obat", "& refill")} · ${L("bulan", "month")} ${m}`, mth(s, m));
  }
  if (code === "sifilis") {
    const inj = c.stage === "laten" ? 3 : c.stage === "dini" ? (c.pregnant ? 2 : 1) : 0, done = c.inj || [];
    for (let i = 0; i < inj; i++) add("inj" + (i + 1), L(`Suntik penisilin ke-${i + 1} dari ${inj}`, `Penicillin injection ${i + 1} of ${inj}`), done[i] || (i ? plus(done[i - 1] || ev[ev.length - 1].date, 7) : s));
    const m = c.hiv ? [1, 3, 6, 9, 12] : c.stage === "laten" ? [6, 12, 18, 24] : [1, 3, 6, 12]; m.forEach((x) => add("rpr" + x, L(`Tes ulang titer RPR · bulan ${x}`, `Repeat RPR titre · month ${x}`), mth(s, x)));
  }
  if (code === "vaksinhb") [0, 1, 6].forEach((m, i) => add("v" + (i + 1), L(`Vaksin hepatitis B dosis ${i + 1}`, `Hepatitis B vaccine dose ${i + 1}`), mth(s, m)));
  if (code === "ims") { if (c.stage !== "hsv") add("pantang", L("Boleh berhubungan lagi bila pasangan juga sudah diobati dan gejala hilang", "Sex is OK again if your partner was treated too and symptoms are gone"), plus(c.end || s, 7)); if (["go", "kt", "tv"].includes(c.stage)) add("ulang", L("Tes ulang 3 bulan", "3-month retest"), mth(s, 3)); add("hivsif", L("Tes HIV dan sifilis", "HIV and syphilis test"), s); }
  return ev.sort((a, b) => (a.date < b.date ? -1 : 1));
}
/** Titer RPR ditulis sebagai penyebut (32 = 1:32). Dibanding titer saat terapi. */
export function titerStatus(list) {
  const x = [...(list || [])].sort((a, b) => (a.date < b.date ? -1 : 1)); if (x.length < 2) return null; const a = x[0].v || .5, b = x[x.length - 1].v || .5, min = Math.min(...x.map((t) => t.v || .5));
  if (b >= min * 4) return ["naik", "serious"]; if (b <= a / 4) return ["turun", "good"]; return ["tunggu", "warning"];
}
export const injGap = (inj) => (inj || []).some((d, i) => i && daysBetween(parseYmd(inj[i - 1]), parseYmd(d)) > 9);

const chk = (k, t, days, note = "") => ({ k, t, days, note }), yr = 365;
const DAILY = (w) => L(`Minum ${w} setiap hari, juga saat merasa sehat. Jangan berhenti sendiri.`, `Take ${w} every day, even when you feel well. Do not stop on your own.`);
export const COND = {
  tb: { topic: "tb", fi: "tb", name: L("Pengobatan TB", "TB treatment"), med: L("obat TB", "TB medicine"), src: ["tbso", "tb"],
    stages: TB_STAGE, tasks: [["pmo", L("Pilih pengawas minum obat (PMO)", "Choose a treatment supporter (PMO)")], ["hiv", L("Tes HIV", "HIV test")], ["dm", L("Cek gula darah", "Blood sugar test")], ["kontak", L("Orang serumah diperiksa TB", "Household members checked for TB")], ["masker", L("Pakai masker dan buka jendela rumah", "Wear a mask and open windows at home")]],
    danger: [L("Mata atau kulit kuning, kencing seperti teh", "Yellow eyes or skin, tea-coloured urine"), L("Penglihatan kabur atau sulit membedakan merah dan hijau", "Blurred vision or trouble telling red from green"), L("Muntah terus atau tidak bisa makan", "Constant vomiting or unable to eat"), L("Ruam luas, bengkak wajah, atau sesak", "Widespread rash, swollen face, or trouble breathing"), L("Berdebar, pingsan, atau pendengaran turun", "Racing heart, fainting, or hearing loss"), L("Kesemutan atau kebas yang makin berat", "Tingling or numbness that gets worse"), L("Batuk darah", "Coughing up blood")],
    tips: [L("Air kencing merah atau oranye karena obat adalah hal biasa.", "Red or orange urine from the medicine is normal."), L("Jika lupa, minum begitu ingat pada hari yang sama. Jangan menggandakan dosis besok.", "If you forget, take it as soon as you remember the same day. Do not double up tomorrow."), L("Terlewat 2 hari atau lebih? Hubungi petugas hari itu juga.", "Missed 2 days or more? Contact your clinic that same day."), L("Beri tahu petugas semua obat lain, termasuk ARV, pil KB, dan obat diabetes, karena bisa saling memengaruhi.", "Tell staff about all other medicines, including HIV medicine, birth control pills, and diabetes medicine, as they can interact."), L("Makan cukup protein: telur, ikan, tempe, atau daging setiap hari.", "Eat enough protein every day: eggs, fish, tempeh, or meat.")] },
  sifilis: { topic: "ims", fi: "ims", name: L("Pengobatan sifilis", "Syphilis treatment"), src: ["sif"], stages: [["dini", L("Dini (kurang dari 1 tahun)", "Early (under 1 year)")], ["laten", L("Laten lanjut atau tidak tahu kapan", "Late latent or unknown duration")], ["khusus", L("Saraf, mata, telinga, atau jantung (di rumah sakit)", "Nerve, eye, ear, or heart (in hospital)")]],
    tasks: [["hiv", L("Tes HIV", "HIV test")], ["mitra", L("Pasangan 3 bulan terakhir diobati", "Partners from the last 3 months treated")], ["pantang", L("Tidak berhubungan seks sampai 2 minggu setelah suntikan terakhir", "No sex until 2 weeks after the last injection")]],
    danger: [L("Sesak, bengkak, atau gatal seluruh badan setelah suntik", "Trouble breathing, swelling, or itching all over after the injection"), L("Penglihatan kabur, pendengaran turun, atau sakit kepala berat", "Blurred vision, hearing loss, or severe headache"), L("Hamil dan perut kencang atau gerakan bayi berkurang", "Pregnant with tightening or less baby movement")],
    tips: [L("Demam, pegal, dan sakit kepala dalam 24 jam setelah suntik bisa terjadi. Ini reaksi kuman yang mati, bukan alergi.", "Fever, aches, and headache within 24 hours of the injection can happen. It is a reaction to dying germs, not an allergy."), L("Tes cepat bisa tetap positif seumur hidup. Kesembuhan dilihat dari titer RPR.", "The rapid test can stay positive for life. Cure is judged by the RPR titre."), L("Sifilis bisa tertular lagi. Pakai kondom dan tes rutin.", "You can catch syphilis again. Use condoms and test regularly.")] },
  hepb: { topic: "hepb", fi: "hepb", name: L("Hepatitis B kronis", "Chronic hepatitis B"), med: L("obat hepatitis B", "hepatitis B medicine"), src: ["hbv", "ckg"], stages: [["pantau", L("Dipantau, belum minum obat", "Monitored, no medicine yet")], ["obat", L("Minum obat antivirus", "On antiviral medicine")]],
    checks: [chk("lab", L("Tes fungsi hati (ALT) dan HBV DNA", "Liver test (ALT) and HBV DNA"), yr, L("Tiap 6–12 bulan", "Every 6–12 months")), chk("usg", L("USG hati (dan AFP)", "Liver ultrasound (and AFP)"), 182, L("Tiap 6 bulan bila sirosis atau ada keluarga kanker hati", "Every 6 months with cirrhosis or family liver cancer"))],
    tasks: [["hiv", L("Tes HIV dan hepatitis C", "HIV and hepatitis C test")], ["serumah", L("Pasangan dan orang serumah dites dan divaksin", "Partner and household tested and vaccinated")], ["gigi", L("Sikat gigi, pisau cukur, dan gunting kuku sendiri", "Own toothbrush, razor, and nail clippers")], ["alkohol", L("Berhenti minum alkohol", "Stop drinking alcohol")]],
    danger: [L("Mata atau kulit kuning", "Yellow eyes or skin"), L("Perut membesar atau kaki bengkak", "Swollen belly or legs"), L("Muntah darah atau BAB hitam", "Vomiting blood or black stools"), L("Bingung atau sangat mengantuk", "Confusion or extreme sleepiness")],
    tips: [L("Jangan menghentikan antivirus tanpa dokter. Hepatitis bisa kambuh berat.", "Do not stop the antiviral without your doctor. Hepatitis can flare badly."), L("Minum PrEP atau ARV berisi tenofovir? Obat itu juga menekan hepatitis B, jadi bicarakan dulu sebelum berhenti.", "On PrEP or HIV medicine with tenofovir? It also controls hepatitis B, so talk first before stopping."), L("Hamil? Beri tahu bidan. Bayi perlu vaksin dan imunoglobulin dalam 24 jam pertama.", "Pregnant? Tell your midwife. The baby needs the vaccine and immunoglobulin within 24 hours of birth."), L("Aman berpelukan, makan bersama, dan berbagi piring.", "Hugging, eating together, and sharing plates are safe.")] },
  vaksinhb: { topic: "hepb", fi: "prep", name: L("Vaksin hepatitis B", "Hepatitis B vaccine"), src: ["hbv"], stages: [["baku", L("3 dosis: bulan 0, 1, dan 6", "3 doses: months 0, 1, and 6")]], tips: [L("Terlambat dosis berikutnya? Lanjutkan saja, tidak perlu mengulang dari awal.", "Late for the next dose? Just continue, no need to start over."), L("Cek anti-HBs 1–2 bulan setelah dosis terakhir bila kamu hidup dengan HIV, nakes, atau berpasangan dengan orang hepatitis B.", "Check anti-HBs 1–2 months after the last dose if you live with HIV, are a health worker, or have a partner with hepatitis B.")] },
  ims: { topic: "ims", fi: "ims", name: L("Pengobatan IMS", "STI treatment"), med: L("obat IMS", "STI medicine"), src: ["ims", "imsid", "cdc"], stages: [["go", L("Gonore", "Gonorrhoea")], ["kt", L("Klamidia", "Chlamydia")], ["tv", L("Trikomonas", "Trichomonas")], ["hsv", L("Herpes", "Herpes")], ["hpv", L("Kutil kelamin", "Genital warts")], ["lain", L("Lainnya", "Other")]],
    tasks: [["habis", L("Obat dihabiskan", "Finished the medicine")], ["mitra", L("Pasangan 2 bulan terakhir diberi tahu dan diobati", "Partners from the last 2 months told and treated")], ["kondom", L("Pakai kondom", "Use condoms")]],
    danger: [L("Demam dengan nyeri perut bawah", "Fever with lower belly pain"), L("Buah zakar bengkak dan nyeri", "Swollen, painful testicle"), L("Gejala tidak membaik dalam 3–5 hari", "No improvement in 3–5 days")],
    tips: [L("Habiskan obat walau gejala sudah hilang.", "Finish the medicine even when symptoms are gone."), L("Herpes tidak hilang total, tetapi obat mengurangi kambuh dan penularan.", "Herpes does not go away fully, but medicine cuts flare-ups and spread."), L("Vaksin HPV tetap berguna walau pernah punya kutil.", "The HPV vaccine still helps even if you have had warts.")] },
  ht: { topic: "jantung", fi: "jantung", name: L("Hipertensi", "Hypertension"), med: L("obat tekanan darah", "blood pressure medicine"), src: ["ckg"], measure: ["td"], checks: [chk("kontrol", L("Kontrol ke dokter", "Doctor check-up"), 30), chk("lab", L("Fungsi ginjal, gula, dan lemak darah", "Kidney function, sugar, and lipids"), yr), chk("ekg", L("EKG (rekam jantung)", "ECG (heart tracing)"), yr, L("Usia 40 ke atas", "Age 40 and over"))],
    danger: [L("Nyeri dada, sesak, atau keringat dingin", "Chest pain, trouble breathing, or cold sweat"), L("Wajah perot, lengan lemah, atau bicara pelo", "Drooping face, weak arm, or slurred speech"), L("Tensi 180/110 atau lebih disertai sakit kepala berat atau pandangan kabur", "Pressure 180/110 or more with severe headache or blurred vision")],
    tips: [DAILY(L("obat tekanan darah", "blood pressure medicine")), L("Ukur tensi duduk tenang 5 menit, pagi sebelum obat dan malam sebelum tidur.", "Measure after sitting quietly for 5 minutes, in the morning before medicine and at bedtime."), L("Obat pereda nyeri tertentu menaikkan tensi. Tanya apoteker dulu.", "Some painkillers raise blood pressure. Ask a pharmacist first.")] },
  dm: { topic: "jantung", fi: "gula", name: L("Diabetes", "Diabetes"), med: L("obat diabetes", "diabetes medicine"), src: ["ckg"], measure: ["gula"], checks: [chk("a1c", "HbA1c", 91, L("Tiap 3 bulan, atau 6 bulan bila stabil", "Every 3 months, or 6 months when stable")), chk("mata", L("Periksa mata (retina)", "Eye (retina) exam"), yr), chk("ginjal", L("Tes ginjal (urine dan kreatinin)", "Kidney test (urine and creatinine)"), yr), chk("kaki", L("Periksa kaki oleh petugas", "Foot exam by staff"), yr), chk("tb", L("Skrining TB", "TB screening"), yr)],
    danger: [L("Gula di bawah 70: gemetar, keringat dingin, bingung. Segera minum 3–4 sendok teh gula dalam air, cek lagi 15 menit", "Sugar under 70: shaking, cold sweat, confusion. Take 3–4 teaspoons of sugar in water now and recheck in 15 minutes"), L("Tidak sadar atau kejang: jangan beri minum, telepon 119", "Unconscious or seizure: give nothing by mouth, call 119"), L("Gula di atas 300 disertai mual, napas cepat, atau sangat lemas", "Sugar over 300 with nausea, fast breathing, or extreme weakness"), L("Luka di kaki yang menghitam, bernanah, atau tidak sembuh", "A foot wound that turns black, has pus, or does not heal")],
    tips: [DAILY(L("obat diabetes", "diabetes medicine")), L("Lihat telapak dan sela jari kaki setiap malam.", "Look at your soles and between your toes every night."), L("Sedang sakit atau mau puasa? Tanyakan dulu penyesuaian obatnya.", "Sick or planning to fast? Ask first how to adjust your medicine.")] },
  lipid: { topic: "jantung", fi: "jantung", name: L("Kolesterol tinggi", "High cholesterol"), med: L("obat kolesterol", "cholesterol medicine"), src: ["ckg"], measure: ["lemak"], checks: [chk("lipid", L("Cek lemak darah", "Lipid test"), 91, L("Tiap 3 bulan sampai stabil", "Every 3 months until stable"))], danger: [L("Nyeri otot berat dengan kencing gelap saat minum statin", "Severe muscle pain with dark urine while on a statin"), L("Nyeri dada atau gejala stroke", "Chest pain or stroke symptoms")], tips: [DAILY(L("obat kolesterol", "cholesterol medicine")), L("Kurangi gorengan, santan kental, dan jeroan. Perbanyak ikan, tempe, dan sayur.", "Cut down on fried food, thick coconut milk, and offal. Eat more fish, tempeh, and vegetables.")] },
  pjk: { topic: "jantung", fi: "jantung", name: L("Penyakit jantung atau pernah stroke", "Heart disease or past stroke"), med: L("obat jantung", "heart medicine"), src: ["ckg"], measure: ["td"], checks: [chk("kontrol", L("Kontrol ke dokter", "Doctor check-up"), 30), chk("lipid", L("Cek lemak dan gula darah", "Lipid and sugar test"), 182)], danger: [L("Nyeri dada seperti ditekan lebih dari 15 menit, menjalar ke lengan atau rahang", "Crushing chest pain over 15 minutes, spreading to the arm or jaw"), L("Wajah perot, lengan lemah, atau bicara pelo", "Drooping face, weak arm, or slurred speech"), L("Sesak saat berbaring atau pingsan", "Trouble breathing when lying down, or fainting")], tips: [L("Jangan menghentikan pengencer darah tanpa dokter, termasuk sebelum cabut gigi.", "Do not stop blood thinners without your doctor, even before a tooth extraction."), L("Tanyakan program rehabilitasi jantung atau stroke.", "Ask about heart or stroke rehabilitation.")] },
  obes: { topic: "jantung", fi: "timbang", name: L("Berat badan berlebih", "Excess weight"), src: ["ckg"], measure: ["bb"], checks: [chk("evaluasi", L("Evaluasi berat badan", "Weight review"), 91, L("Target turun 5% dalam 3 bulan", "Aim for 5% loss in 3 months"))], tips: [L("Turun 0,5–1 kg per minggu sudah bagus dan lebih tahan lama.", "Losing 0.5–1 kg a week is good and lasts longer."), L("Setengah piring sayur dan buah, seperempat lauk, seperempat nasi.", "Half the plate vegetables and fruit, a quarter protein, a quarter rice.")], danger: [] },
  ppok: { topic: "paru", fi: "paru", name: L("PPOK", "COPD"), med: L("obat hirup", "inhaler"), src: ["ckg"], checks: [chk("kontrol", L("Kontrol ke dokter", "Doctor check-up"), 91), chk("spiro", L("Spirometri", "Spirometry"), yr), chk("flu", L("Vaksin influenza", "Flu vaccine"), yr)], tasks: [["teknik", L("Cara pakai obat hirup dicek petugas", "Inhaler technique checked by staff")], ["rokok", L("Berhenti merokok", "Stop smoking")], ["pneumo", L("Tanyakan vaksin pneumokokus", "Ask about the pneumococcal vaccine")]], danger: [L("Sesak sampai sulit bicara satu kalimat", "Too breathless to finish a sentence"), L("Bibir atau kuku kebiruan", "Blue lips or nails"), L("Dahak makin banyak dan berubah warna, disertai demam", "More phlegm that changed colour, with fever")], tips: [L("Berhenti merokok adalah langkah paling kuat untuk memperlambat PPOK.", "Stopping smoking is the strongest step to slow COPD."), L("Saat sesak, tarik napas lewat hidung dan hembuskan pelan lewat bibir yang dimonyongkan.", "When breathless, breathe in through the nose and out slowly through pursed lips.")] },
  asma: { topic: "paru", fi: "paru", name: L("Asma", "Asthma"), med: L("obat hirup pengontrol", "controller inhaler"), src: ["gina"], checks: [chk("kontrolasma", L("Cek kontrol asma", "Asthma control check"), 30), chk("kontrol", L("Kontrol ke dokter", "Doctor check-up"), 91)], tasks: [["teknik", L("Cara pakai obat hirup dicek petugas", "Inhaler technique checked by staff")], ["rencana", L("Punya rencana tertulis saat serangan", "Have a written action plan for attacks")]], danger: [L("Sesak tidak membaik setelah obat pelega", "Breathing does not improve after the reliever"), L("Sulit bicara, atau dada tertarik saat bernapas", "Hard to speak, or the chest pulls in when breathing"), L("Bibir kebiruan", "Blue lips")], tips: [L("Obat pengontrol dipakai rutin walau tidak sesak.", "Use the controller regularly even when you feel fine."), L("Bawa obat pelega ke mana pun kamu pergi.", "Carry your reliever everywhere."), L("Kenali pemicumu: debu, asap, udara dingin, atau bulu hewan.", "Know your triggers: dust, smoke, cold air, or pets.")] },
  kanker: { topic: "kanker", fi: "pita", name: L("Dalam pengobatan kanker", "In cancer treatment"), med: L("obat dari onkolog", "medicine from your oncologist"), src: ["hpv"], checks: [chk("kontrol", L("Kontrol ke dokter", "Doctor check-up"), 30)], danger: [L("Demam 38 °C atau lebih saat kemoterapi", "Fever of 38 °C or more during chemotherapy"), L("Perdarahan yang tidak berhenti", "Bleeding that does not stop"), L("Sesak, atau muntah terus", "Trouble breathing, or constant vomiting")], tips: [L("Selesaikan pengobatan sesuai jadwal. Catat keluhan untuk dibahas saat kontrol.", "Finish treatment on schedule. Note symptoms to discuss at check-ups."), L("Tanyakan layanan paliatif sejak awal untuk mengurangi nyeri dan mual.", "Ask about palliative care early to ease pain and nausea.")] }
};
/** Kondisi yang bisa ditambahkan pengguna, per topik. */
export const condOf = (topic) => Object.entries(COND).filter(([, v]) => v.topic === topic).map(([k]) => k);

/** Agenda dari semua rencana aktif: [{code, k, t, date, late}] urut tanggal. every() berulang dihitung dari pemeriksaan terakhir. */
export function agenda(list, today = ymd()) {
  const out = [];
  for (const c of list) { if (c.active === false || !COND[c.id]) continue;
    // Jadwal sebelum rencana dibuat dianggap lewat, kecuali suntikan sifilis yang tidak boleh terlewat.
    for (const e of schedule(c.id, c)) if (!c.done?.[e.k] && !(c.from && e.date < c.from && !e.k.startsWith("inj"))) out.push({ ...e, code: c.id });
    for (const x of COND[c.id].checks || []) { if (c.off?.includes(x.k)) continue; const last = c.last?.[x.k]; out.push({ code: c.id, k: x.k, t: x.t, rec: true, date: c.next?.[x.k] || (last ? plus(last, x.days) : plus(c.start || today, Math.min(x.days, 30))) }); } }
  return out.map((e) => ({ ...e, late: e.date < today })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// ---------- deteksi dini kanker ----------
/** Perempuan: usia mulai skrining serviks 30 (25 bila hidup dengan HIV). */
export const cervixDue = ({ sex, age, hiv, sexual, last, next }, today = ymd()) => (sex !== "P" ? "tidak" : !sexual ? "belumseks" : age < (hiv ? 25 : 30) ? "muda" : age > 69 && last ? "selesai" : !last ? "perlu" : next && next > today ? "terjadwal" : "perlu");
export const CANCER_RED = [["benjolan", L("Benjolan di payudara atau ketiak", "A lump in the breast or armpit")], ["puting", L("Puting tertarik, luka, atau keluar cairan berdarah", "Nipple pulled in, sore, or leaking blood")], ["kulit", L("Kulit payudara berkerut seperti kulit jeruk", "Breast skin dimpled like orange peel")], ["darahseks", L("Perdarahan setelah berhubungan atau setelah menopause", "Bleeding after sex or after menopause"), "P"], ["keputihan", L("Keputihan berbau bercampur darah", "Smelly, blood-stained discharge"), "P"]];
