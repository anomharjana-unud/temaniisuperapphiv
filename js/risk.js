// Model risiko & proyeksi PTM. Murni hitungan (tanpa tampilan) supaya bisa diuji terpisah.
// Sumber setiap angka tercantum di SOURCES; hasilnya perkiraan untuk edukasi, bukan diagnosis.

// ---------- Risiko kardiovaskular 10 tahun, model WHO 2019, kalibrasi Asia Tenggara (GBD 2017) ----------
// Kaptoge dkk. Lancet Glob Health 2019;7:e1332–45. Parameter kalibrasi: whocvdrisk (Cambridge).
// Urutan koefisien: umur, x (kolesterol/IMT), sistolik, [diabetes], merokok, x×umur, sistolik×umur, [diabetes×umur], merokok×umur, S0.
const LAB = {
  L: { chd: [.0719227, .2284944, .0132183, .6410114, .5638109, -.0045806, -.0001576, -.0124966, -.0182545, .9540108], stroke: [.0986578, .029526, .0222629, .6268712, .4981217, .00142, -.0004147, -.026302, -.0150561, .9849257] },
  P: { chd: [.1020713, .2050377, .015823, 1.070358, 1.053223, -.0051932, -.0001378, -.0234174, -.0332666, .9894159], stroke: [.1056632, .0257782, .0206278, .8581998, .7443627, -.0021387, -.0004897, -.0209826, -.0200822, .9890569] }
};
const NON = {
  L: { chd: [.073593, .0337219, .0133937, 0, .5954767, -.0010432, -.0001837, 0, -.0200831, .9544258], stroke: [.097674, .0159518, .0227294, 0, .4999862, -.0003516, -.0004374, 0, -.0153895, .984826] },
  P: { chd: [.1049418, .0257616, .016726, 0, 1.093132, -.0006537, -.0001966, 0, -.0343739, .9887124], stroke: [.1046105, .0036406, .0216741, 0, .7399405, -.0000129, -.0005311, 0, -.0203997, .9885706] }
};
// [konstanta, kemiringan] pada skala log-log komplementer.
const CAL = {
  lab: { L: { chd: [-.164317, 1.092762], stroke: [-.614515, .665658] }, P: { chd: [-.444916, .784497], stroke: [-.802251, .595501] } },
  non: { L: { chd: [-.15274, 1.161634], stroke: [-.651293, .644235] }, P: { chd: [-.405802, .814679], stroke: [-.714891, .609435] } }
};
export function rawRisk(model, ep, { sex, age, sbp, bmi, chol, smoke, dm }) {
  const b = (model === "lab" ? LAB : NON)[sex][ep], a = age - 60, s = sbp - 120, x = model === "lab" ? chol - 6 : bmi - 25, k = smoke ? 1 : 0, d = dm ? 1 : 0;
  const lp = b[0] * a + b[1] * x + b[2] * s + b[3] * d + b[4] * k + b[5] * x * a + b[6] * s * a + b[7] * d * a + b[8] * k * a;
  return 1 - Math.pow(b[9], Math.exp(lp));
}
export const calibrate = (p, [c, s]) => 1 - Math.exp(-Math.exp(c + s * Math.log(-Math.log(1 - p))));
/** {chd, stroke, total}: peluang 10 tahun (0–1). chol dalam mmol/L. model "lab" bila kolesterol atau diabetes diketahui. */
export function whoRisk(p) {
  const model = p.model || (p.chol || p.dm ? "lab" : "non"), q = { ...p, chol: p.chol || CHOL_AVG }, o = {};
  for (const ep of ["chd", "stroke"]) o[ep] = calibrate(rawRisk(model, ep, q), CAL[model][p.sex][ep]);
  o.total = 1 - (1 - o.chd) * (1 - o.stroke); o.model = model; return o;
}
export const CHOL_AVG = 5.0; // dipakai hanya bila ada diabetes tetapi kolesterol belum diketahui (ditulis di layar)

// ---------- Umur jantung ----------
// Umur orang "acuan" (tidak merokok, sistolik 120, IMT 22,5 atau kolesterol 4,5 mmol/L, tanpa diabetes) yang risikonya sama.
export const HEART_MAX = 85;
export function heartAge(total, sex, model) {
  const f = (age) => whoRisk({ sex, age, sbp: 120, bmi: 22.5, chol: model === "lab" ? 4.5 : 0, smoke: false, dm: false, model }).total;
  if (total >= f(HEART_MAX)) return HEART_MAX; let a = 25, b = HEART_MAX;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; f(m) < total ? (a = m) : (b = m); } return Math.round((a + b) / 2);
}

// ---------- Pengaruh kebiasaan (meta-analisis) ----------
const lerp = (x, pts) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return p + ((x - a) / (b - a)) * (q - p); } return pts[pts.length - 1][1]; };
// Aktivitas fisik, menit/minggu intensitas sedang (150 menit ≈ 8,75 mMET-jam). Garcia 2023.
const PA = { chd: [[0, 1], [75, .86], [150, .79], [300, .74]], stroke: [[0, 1], [75, .86], [150, .80], [300, .77]], dm: [[0, 1], [150, .74], [300, .64]] }; // dm: Smith 2016
const FV = { chd: .92, stroke: .84 };                 // per 200 g/hari, sampai 800 g. Aune 2017
const CIG = { L: { chd: [1.04, .46], stroke: [.64, .41] }, P: { chd: [1.84, .31], stroke: [1.16, .34] } }; // [kelebihan risiko 20 batang, bagian pada 1 batang]. Hackshaw 2018
export const QUIT5 = .61;                             // berhenti < 5 tahun dibanding tetap merokok. Duncan 2019
export const SALT_SBP = 5.56 / 5.84;                  // mmHg per gram garam (100 mmol natrium ≈ 5,84 g garam). Filippini 2021
export const KG_SBP = 1.05;                           // mmHg per kg. Neter 2003
export const CAP = { cvd: .38, cvdDm: .48, dm: .25 }; // batas gabungan gaya hidup. Zhang 2020 dan 2021
export const PORSI = 80;                              // gram per porsi sayur/buah
const cigF = (c, m) => (c <= 0 ? 0 : Math.min(1, m + ((1 - m) * (c - 1)) / 19));
const rrPa = (ep, from, to) => Math.min(1, lerp(to, PA[ep]) / lerp(from, PA[ep]));
const rrFv = (ep, from, to) => Math.pow(FV[ep], Math.max(0, Math.min(800, to * PORSI) - Math.min(800, from * PORSI)) / 200);
export const bmi = (kg, cm) => (kg && cm ? kg / (cm / 100) ** 2 : 0);
const haz = (r) => -Math.log(1 - Math.min(.999, r)), unhaz = (h) => 1 - Math.exp(-h);

/** Tekanan sistolik perkiraan setelah rencana: garam + berat badan, atau target pengobatan dari dokter (mana yang lebih rendah). */
export function planSbp(p, plan) {
  const life = p.sbp - Math.max(0, p.salt - plan.salt) * SALT_SBP - Math.max(0, p.kg - plan.kg) * KG_SBP;
  return Math.max(Math.min(p.sbp, 110), Math.min(life, plan.sbpGoal || 999));
}
/**
 * p: {sex, age, sbp, kg, cm, chol, dm, cig, fv (porsi/hari), pa (menit/minggu), salt (g/hari)}; plan: {cig, fv, pa, salt, kg, sbpGoal}.
 * at = umur yang dilihat. Hasil {now, plan, model}: peluang 10 tahun mulai umur itu.
 */
export function project(p, plan, at = p.age) {
  const age = Math.max(40, Math.min(80, at)), yrs = age - p.age, base = { sex: p.sex, age, sbp: p.sbp, bmi: bmi(p.kg, p.cm), chol: p.chol, smoke: p.cig > 0, dm: p.dm };
  const a = whoRisk(base), b = whoRisk({ ...base, sbp: planSbp(p, plan), bmi: bmi(Math.min(p.kg, plan.kg), p.cm), model: a.model }), ns = p.cig > 0 && plan.cig === 0 ? whoRisk({ ...base, smoke: false, model: a.model }) : null;
  let H0 = 0, H1 = 0;
  for (const ep of ["chd", "stroke"]) {
    const h0 = haz(a[ep]); let rr = haz(b[ep]) / h0; const bp = rr; rr = 1;
    if (ns) { const never = haz(ns[ep]) / h0; rr *= yrs < 5 ? Math.max(QUIT5, never) : lerp(yrs, [[5, Math.max(QUIT5, never)], [15, never]]); }
    else if (p.cig > 0) { const [E, m] = CIG[p.sex][ep]; rr *= Math.min(1, (1 + cigF(plan.cig, m) * E) / (1 + cigF(p.cig, m) * E)); }
    rr *= rrPa(ep, p.pa, plan.pa) * rrFv(ep, p.fv, plan.fv);
    H0 += h0; H1 += h0 * Math.max(rr, p.dm ? CAP.cvdDm : CAP.cvd) * bp;
  }
  H1 = Math.max(H1, H0 * (plan.sbpGoal ? .3 : p.dm ? CAP.cvdDm : CAP.cvd)); // gabungan gaya hidup tidak melebihi bukti yang ada
  return { now: unhaz(H0), plan: unhaz(Math.min(H0, H1)), model: a.model, age, sbp: planSbp(p, plan) };
}

// ---------- Diabetes ----------
/** FINDRISC (Lindström & Tuomilehto 2003), 0–26. fam: 0 tidak, 3 keluarga jauh, 5 keluarga inti. */
export function findrisc({ age, sex, bmi: b, waist, active, fvDaily, bpMed, highGlu, fam }) {
  const w = !waist ? 0 : sex === "L" ? (waist < 94 ? 0 : waist <= 102 ? 3 : 4) : (waist < 80 ? 0 : waist <= 88 ? 3 : 4);
  return (age < 45 ? 0 : age < 55 ? 2 : age < 65 ? 3 : 4) + (b < 25 ? 0 : b <= 30 ? 1 : 3) + w + (active ? 0 : 2) + (fvDaily ? 0 : 1) + (bpMed ? 2 : 0) + (highGlu ? 5 : 0) + (Number(fam) || 0);
}
/** [tingkat, peluang 10 tahun menurut formulir aslinya] */
export const findriscBand = (s) => (s < 7 ? ["rendah", .01] : s <= 11 ? ["agak", .04] : s <= 14 ? ["sedang", .17] : s <= 20 ? ["tinggi", .33] : ["sangat", .5]);
/** Rasio risiko diabetes setelah rencana. ssb = gelas minuman manis per hari. */
export function dmRatio(p, plan) {
  const lose = Math.max(0, p.kg - plan.kg);
  let rr = p.highGlu && bmi(p.kg, p.cm) >= 25 ? Math.pow(.84, lose) : Math.pow(1.72, -(bmi(lose, p.cm) || 0) / 5); // Hamman 2006 (pradiabetes) atau Jayedi 2022
  rr *= rrPa("dm", p.pa, plan.pa) * Math.pow(1.13, -Math.max(0, (p.ssb || 0) - (plan.ssb || 0)));                  // Imamura 2015
  if (p.cig > 0 && plan.cig === 0) rr *= 1.18 / 1.37;                                                               // Pan 2015, 5–9 tahun setelah berhenti
  return Math.max(CAP.dm, Math.min(1, rr));
}
/** Tambahan harapan hidup rata-rata bila berhenti merokok pada umur ini (Jha 2013). */
export const quitYears = (age) => (age < 25 ? 0 : age < 35 ? 10 : age < 45 ? 9 : age < 55 ? 6 : 0);

// ---------- Klasifikasi hasil ukur: Juknis Cek Kesehatan Gratis (KMK HK.01.07/MENKES/84/2026) ----------
// Kembalian: [kode, nada] dengan nada good | warning | serious | critical.
export const bmiClass = (b) => (b < 18.5 ? ["kurus", "warning"] : b < 23 ? ["normal", "good"] : b < 25 ? ["lebih", "warning"] : b < 30 ? ["ob1", "serious"] : ["ob2", "serious"]);
export const waistHigh = (w, sex) => !!w && w >= (sex === "L" ? 90 : 80);
export function bpClass(s, d) {
  if (s >= 180 || d >= 110) return ["ht3", "critical"]; if (s >= 160 || d >= 100) return ["ht2", "serious"]; if (s >= 140 || d >= 90) return ["ht1", "serious"];
  if (s >= 130 || d >= 85) return ["pra", "warning"]; return s < 90 || d < 60 ? ["rendah", "warning"] : ["normal", "good"];
}
/** ctx: puasa | sewaktu | 2jam (TTGO) | a1c. dm = sudah didiagnosis diabetes. */
export function gluClass(v, ctx) {
  if (ctx === "a1c") return v >= 6.5 ? ["dm", "serious"] : v >= 5.7 ? ["pra", "warning"] : ["normal", "good"];
  if (v < 70) return ["hipo", "critical"]; if (v >= 300) return ["hiper", "critical"];
  if (ctx === "puasa") return v >= 126 ? ["dm", "serious"] : v >= 100 ? ["pra", "warning"] : ["normal", "good"];
  return v >= 200 ? ["dm", "serious"] : v >= 140 ? ["pra", "warning"] : ["normal", "good"];
}
export const lipidHigh = ({ tc, ldl, hdl, tg }) => [tc >= 200 && "tc", ldl >= 130 && "ldl", hdl > 0 && hdl < 40 && "hdl", tg >= 150 && "tg"].filter(Boolean);
export const mmol = (mgdl) => (mgdl ? mgdl / 38.67 : 0);
/** Kategori risiko jantung: <5% rendah, 5–<20% sedang, ≥20% tinggi. */
export const cvdBand = (r) => (r < .05 ? "rendah" : r < .2 ? "sedang" : "tinggi");

// ---------- Paru ----------
/** Skor PUMA (0–9), usia ≥ 40. Juknis CKG: ≥ 6 berisiko tinggi PPOK. py = bungkus-tahun. */
export const puma = ({ sex, age, py, sesak, dahak, batuk, spiro }) => (sex === "L" ? 1 : 0) + (age >= 60 ? 2 : age >= 50 ? 1 : 0) + (py > 30 ? 2 : py >= 20 ? 1 : 0) + [sesak, dahak, batuk, spiro].filter(Boolean).length;
export const packYears = (cigPerDay, years) => (Number(cigPerDay || 0) / 20) * Number(years || 0);
/** Kontrol asma 4 minggu terakhir (GINA): jumlah "ya" dari 4 pertanyaan. */
export const asthmaControl = (n) => (n === 0 ? ["baik", "good"] : n <= 2 ? ["sebagian", "warning"] : ["buruk", "serious"]);
/** APRI = (AST / batas atas normal) / trombosit (10⁹/L) × 100. Ambang WHO 2024 & CKG: > 0,5. */
export const apri = (ast, plt, uln = 40) => (ast / uln / plt) * 100;

// [kunci, penulis & tahun, isi singkat id, isi singkat en, tautan]
export const SOURCES = [
  ["who", "WHO CVD Risk Chart Working Group 2019", "Model risiko jantung & stroke 10 tahun, kalibrasi Asia Tenggara", "10-year heart and stroke risk model, Southeast Asia calibration", "https://doi.org/10.1016/S2214-109X(19)30318-3"],
  ["ckg", "Kemenkes 2026 (KMK 84/2026)", "Ambang tekanan darah, gula, IMT, lemak, PUMA, dan tindak lanjut", "Cut-offs for blood pressure, glucose, BMI, lipids, PUMA, and follow-up", "https://kesprimkom.kemkes.go.id/assets/uploads/contents/others/2026kepmenkes084.pdf"],
  ["find", "Lindström & Tuomilehto 2003", "Skor risiko diabetes FINDRISC", "FINDRISC diabetes risk score", "https://doi.org/10.2337/diacare.26.3.725"],
  ["quit", "Duncan 2019, JAMA", "Berhenti merokok < 5 tahun: risiko jantung 39% lebih rendah dibanding tetap merokok (perokok berat)", "Quitting for < 5 years: 39% lower heart risk than continuing to smoke (heavy smokers)", "https://doi.org/10.1001/jama.2019.10298"],
  ["cig", "Hackshaw 2018, BMJ", "1 batang sehari masih membawa sekitar separuh kelebihan risiko 20 batang pada laki-laki", "One cigarette a day still carries about half the excess risk of 20 a day in men", "https://doi.org/10.1136/bmj.j5855"],
  ["jha", "Jha 2013, NEJM", "Berhenti pada umur 25–34, 35–44, 45–54: rata-rata hidup 10, 9, dan 6 tahun lebih lama", "Quitting at 25–34, 35–44, 45–54: about 10, 9, and 6 more years of life", "https://doi.org/10.1056/NEJMsa1211128"],
  ["fv", "Aune 2017, Int J Epidemiol", "Tiap 200 g sayur & buah per hari: jantung koroner −8%, stroke −16%", "Each 200 g of fruit & vegetables a day: coronary disease −8%, stroke −16%", "https://doi.org/10.1093/ije/dyw319"],
  ["pa", "Garcia 2023, Br J Sports Med", "150 menit/minggu: jantung koroner −21%, stroke −20%", "150 minutes a week: coronary disease −21%, stroke −20%", "https://doi.org/10.1136/bjsports-2022-105669"],
  ["padm", "Smith 2016, Diabetologia", "150 menit/minggu: diabetes −26%", "150 minutes a week: diabetes −26%", "https://doi.org/10.1007/s00125-016-4079-0"],
  ["salt", "Filippini 2021, Circulation", "Kurangi sekitar 6 g garam/hari: sistolik turun 5,6 mmHg", "About 6 g less salt a day: systolic down 5.6 mmHg", "https://doi.org/10.1161/CIRCULATIONAHA.120.050371"],
  ["kg", "Neter 2003, Hypertension", "Tiap 1 kg berat turun: sistolik turun 1 mmHg", "Each 1 kg lost: systolic down 1 mmHg", "https://doi.org/10.1161/01.HYP.0000094221.86888.AE"],
  ["dpp", "Hamman 2006, Diabetes Care", "Pada orang berisiko tinggi: tiap 1 kg berat turun, diabetes −16%", "In high-risk people: each 1 kg lost, diabetes −16%", "https://doi.org/10.2337/dc06-0560"],
  ["bmi", "Jayedi 2022, BMJ", "Tiap IMT naik 5 angka: diabetes 1,72 kali", "Each 5-unit higher BMI: 1.72 times the diabetes risk", "https://doi.org/10.1136/bmj-2021-067516"],
  ["ssb", "Imamura 2015, BMJ", "Tiap 1 gelas minuman manis sehari: diabetes +13%", "Each daily sugary drink: diabetes +13%", "https://doi.org/10.1136/bmj.h3576"],
  ["smdm", "Pan 2015, Lancet Diabetes Endocrinol", "Perokok: risiko diabetes 1,37 kali", "Smokers: 1.37 times the diabetes risk", "https://doi.org/10.1016/S2213-8587(15)00316-2"],
  ["cap", "Zhang 2020 & 2021", "Batas gabungan gaya hidup sehat: jantung −62%, diabetes −75%", "Ceiling for combined healthy habits: heart −62%, diabetes −75%", "https://doi.org/10.1136/jech-2020-214050"],
  ["habit", "Singh 2024, Healthcare", "Kebiasaan sehat mulai terbentuk setelah sekitar 2 bulan (median 59–66 hari)", "Healthy habits start to form after about 2 months (median 59–66 days)", "https://doi.org/10.3390/healthcare12232488"]
];
