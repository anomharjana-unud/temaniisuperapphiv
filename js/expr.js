// Mesin ekspresi gaya XLSForm (subset XPath) untuk logika lompat, validasi, dan perhitungan otomatis.
// Contoh: ${umur} >= 18 and selected(${gejala}, 'batuk')   ·   round(${berat} div pow(${tinggi} div 100, 2), 1)
// Ditafsirkan oleh kode ini sendiri (tanpa eval), jadi aman walau berasal dari berkas impor.
const cache = new Map();
function lex(s) {
  const out = []; let i = 0;
  const re = /\s*(?:(\d+\.?\d*|\.\d+)|'([^']*)'|"([^"]*)"|\$\{\s*([\w.-]+)\s*\}|([A-Za-z_][\w-]*)|(<=|>=|!=|==|[-+*=<>(),.]))/y;
  while (i < s.length) {
    if (/^\s*$/.test(s.slice(i))) break;
    re.lastIndex = i; const m = re.exec(s); if (!m) throw new Error(`Tanda tidak dikenal di "${s.slice(i, i + 12).trim()}"`);
    i = re.lastIndex;
    out.push(m[1] != null ? ["num", Number(m[1])] : m[2] != null ? ["str", m[2]] : m[3] != null ? ["str", m[3]] : m[4] ? ["ref", m[4]] : m[5] ? ["id", m[5]] : ["op", m[6] === "==" ? "=" : m[6]]);
  }
  return out;
}
const LV = [["or"], ["and"], ["=", "!="], ["<", "<=", ">", ">="], ["+", "-"], ["*", "div", "mod"]];
function parse(src) {
  const t = lex(src); let p = 0;
  const is = (v) => t[p] && (t[p][0] === "op" || t[p][0] === "id") && t[p][1] === v;
  const eat = (v) => { if (!is(v)) throw new Error(`Kurang tanda "${v}"`); p++; };
  const bin = (l) => { if (l === LV.length) return unary(); let a = bin(l + 1); while (t[p] && LV[l].some(is)) { const o = t[p++][1]; a = ["bin", o, a, bin(l + 1)]; } return a; };
  const unary = () => { if (is("-")) { p++; return ["neg", unary()]; } return prim(); };
  const prim = () => { const k = t[p++]; if (!k) throw new Error("Rumus belum selesai");
    if (k[0] === "num" || k[0] === "str") return ["lit", k[1]]; if (k[0] === "ref") return ["ref", k[1]];
    if (k[1] === "(") { const e = bin(0); eat(")"); return e; } if (k[1] === ".") return ["self"];
    if (k[0] === "id") { if (!FN[k[1]]) throw new Error(`Fungsi "${k[1]}" tidak didukung`); eat("("); const a = []; if (!is(")")) { a.push(bin(0)); while (is(",")) { p++; a.push(bin(0)); } } eat(")"); return ["fn", k[1], a]; }
    throw new Error(`Letak "${k[1]}" tidak tepat`); };
  const e = bin(0); if (p < t.length) throw new Error(`Letak "${t[p][1]}" tidak tepat`); return e;
}
const DATE = /^\d{4}-\d{2}-\d{2}/;
const arr = (v) => (Array.isArray(v) ? v : String(v ?? "").split(/\s+/).filter(Boolean));
const str = (v) => (v == null || (typeof v === "number" && Number.isNaN(v)) ? "" : Array.isArray(v) ? v.join(" ") : v === true ? "true" : v === false ? "false" : String(v));
const num = (v) => { if (typeof v === "number") return v; if (typeof v === "boolean") return v ? 1 : 0; const s = str(v).trim(); if (s === "") return NaN; if (DATE.test(s)) { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d) / 864e5; } return Number(s.replace(",", ".")); };
const bool = (v) => (typeof v === "boolean" ? v : typeof v === "number" ? v !== 0 && !Number.isNaN(v) : str(v) !== "" && str(v) !== "false");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const nums = (a) => a.flatMap((x) => (Array.isArray(x) ? x : [x])).map(num).filter((x) => !Number.isNaN(x));
const FN = {
  selected: (a, b) => arr(a).includes(str(b)), "count-selected": (a) => arr(a).length, "selected-at": (a, i) => arr(a)[num(i)] ?? "",
  not: (a) => !bool(a), true: () => true, false: () => false, boolean: (a) => bool(a), number: (a) => num(a), int: (a) => Math.trunc(num(a)), string: (a) => str(a),
  round: (a, d = 0) => { const k = 10 ** num(d); return Math.round(num(a) * k + 1e-9) / k; }, abs: (a) => Math.abs(num(a)), pow: (a, b) => num(a) ** num(b), sqrt: (a) => Math.sqrt(num(a)),
  sum: (...a) => nums(a).reduce((x, y) => x + y, 0), min: (...a) => (nums(a).length ? Math.min(...nums(a)) : NaN), max: (...a) => (nums(a).length ? Math.max(...nums(a)) : NaN),
  mean: (...a) => { const n = nums(a); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : NaN; },
  coalesce: (...a) => a.find((x) => str(x) !== "") ?? "", concat: (...a) => a.map(str).join(""), "string-length": (a) => str(a).length, contains: (a, b) => str(a).includes(str(b)), "starts-with": (a, b) => str(a).startsWith(str(b)),
  regex: (a, b) => { const p = str(b); if (p.length > 200) return false; try { return new RegExp(p).test(str(a).slice(0, 500)); } catch { return false; } },
  today: () => today(), now: () => new Date().toISOString(), date: (a) => str(a).slice(0, 10), if: null
};
FN.if = (c, a, b) => (bool(c) ? a : b);
function run(n, get, self) {
  switch (n[0]) {
    case "lit": return n[1]; case "ref": return get(n[1]) ?? ""; case "self": return self ?? ""; case "neg": return -num(run(n[1], get, self));
    case "fn": return FN[n[1]](...n[2].map((x) => run(x, get, self)));
    case "bin": { const o = n[1];
      if (o === "and") return bool(run(n[2], get, self)) && bool(run(n[3], get, self)); if (o === "or") return bool(run(n[2], get, self)) || bool(run(n[3], get, self));
      const a = run(n[2], get, self), b = run(n[3], get, self);
      if (o === "=" || o === "!=") { const x = str(a), y = str(b), nx = num(a), ny = num(b), eq = x === y || (x !== "" && y !== "" && !DATE.test(x) && !Number.isNaN(nx) && !Number.isNaN(ny) && nx === ny); return o === "=" ? eq : !eq; }
      const x = num(a), y = num(b);
      return o === "<" ? x < y : o === "<=" ? x <= y : o === ">" ? x > y : o === ">=" ? x >= y : o === "+" ? x + y : o === "-" ? x - y : o === "*" ? x * y : o === "div" ? x / y : x % y; }
  }
}
const ast = (src) => { if (!cache.has(src)) { if (cache.size > 2000) cache.clear(); cache.set(src, parse(src)); } return cache.get(src); };
/** Hitung rumus. get(nama) memberi jawaban pertanyaan lain; self = jawaban pertanyaan ini (tanda titik). */
export const evalExpr = (src, get, self) => run(ast(String(src)), get, self);
export const truthy = (src, get, self, fallback = true) => { if (!String(src || "").trim()) return fallback; try { return bool(evalExpr(src, get, self)); } catch { return fallback; } };
/** Periksa rumus; mengembalikan pesan kesalahan atau "". names: daftar nama pertanyaan yang sah. */
export function checkExpr(src, names) {
  if (!String(src || "").trim()) return "";
  try { const a = ast(String(src)); const bad = []; const w = (n) => { if (!Array.isArray(n)) return; if (n[0] === "ref" && names && !names.includes(n[1])) bad.push(n[1]); n.forEach((x) => Array.isArray(x) && w(x)); }; w(a); return bad.length ? `Pertanyaan \${${bad[0]}} tidak ditemukan` : ""; } catch (e) { return e.message; }
}
// ---------- bentuk sederhana untuk pembuat logika (tanpa menulis rumus) ----------
export const OPS = [["=", "sama dengan"], ["!=", "tidak sama dengan"], ["sel", "memilih"], ["nsel", "tidak memilih"], [">", "lebih dari"], [">=", "minimal"], ["<", "kurang dari"], ["<=", "maksimal"], ["fill", "terisi"], ["empty", "kosong"]];
const q = (v) => (/^-?\d+(\.\d+)?$/.test(String(v)) ? String(v) : `'${String(v).replace(/'/g, "")}'`);
export const buildRules = (rules, join = "and") => rules.filter((r) => r.q).map((r) => (r.op === "sel" ? `selected(\${${r.q}}, '${String(r.v).replace(/'/g, "")}')` : r.op === "nsel" ? `not(selected(\${${r.q}}, '${String(r.v).replace(/'/g, "")}'))` : r.op === "fill" ? `\${${r.q}} != ''` : r.op === "empty" ? `\${${r.q}} = ''` : `\${${r.q}} ${r.op} ${q(r.v)}`)).join(` ${join} `);
/** Kebalikan buildRules; null bila rumus terlalu rumit untuk ditampilkan sebagai baris pilihan. */
export function readRules(src) {
  if (!String(src || "").trim()) return { join: "and", rules: [] };
  let a; try { a = ast(String(src)); } catch { return null; }
  const one = (n) => { if (n[0] === "bin" && ["=", "!=", "<", "<=", ">", ">="].includes(n[1]) && n[2][0] === "ref" && n[3][0] === "lit") return n[3][1] === "" ? { q: n[2][1], op: n[1] === "=" ? "empty" : "fill", v: "" } : { q: n[2][1], op: n[1], v: String(n[3][1]) };
    const s = n[0] === "fn" && n[1] === "not" ? n[2][0] : n; if (s?.[0] === "fn" && s[1] === "selected" && s[2][0]?.[0] === "ref" && s[2][1]?.[0] === "lit") return { q: s[2][0][1], op: s === n ? "sel" : "nsel", v: String(s[2][1][1]) }; return null; };
  const join = a[0] === "bin" && a[1] === "or" ? "or" : "and", rules = []; let ok = true;
  const walk = (n) => { if (n[0] === "bin" && n[1] === join) { walk(n[2]); walk(n[3]); } else { const r = one(n); r ? rules.push(r) : (ok = false); } }; walk(a);
  return ok ? { join, rules } : null;
}
