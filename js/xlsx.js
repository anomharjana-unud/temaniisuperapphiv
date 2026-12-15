// Pembaca & penulis Excel (.xlsx) ringan tanpa pustaka luar. Dipakai untuk templat direktori layanan,
// impor/ekspor XLSForm, dan unduhan laporan. Semua diproses di perangkat; berkas tidak dikirim ke mana pun.
const enc = new TextEncoder(), dec = new TextDecoder();
const MAX_UNZIP = 40e6;

// ---------- ZIP ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zipStore(files) {
  const parts = [], central = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), d = typeof text === "string" ? enc.encode(text) : text, crc = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x5c21, true);
    h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    parts.push(new Uint8Array(h.buffer), n, d);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(14, 0x5c21, true);
    c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), n); off += 30 + n.length + d.length;
  }
  const cs = central.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)), cnt = Object.keys(files).length;
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, cnt, true); e.setUint16(10, cnt, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, x) => a + x.length, 0));
  let p = 0; for (const x of all) { out.set(x, p); p += x.length; } return out;
}
async function inflate(u8) {
  if (!("DecompressionStream" in globalThis)) throw new Error("Peramban ini terlalu lama untuk membaca Excel. Perbarui peramban, atau unggah dalam format CSV.");
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
}
async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf); let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65600); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("Berkas bukan Excel .xlsx yang sah. Bila formatnya .xls, simpan ulang sebagai .xlsx.");
  const cnt = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true), total = 0; const map = new Map();
  for (let i = 0; i < cnt; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), us = dv.getUint32(p + 24, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); total += us;
    if (/\.(xml|rels)$/.test(name) && total > MAX_UNZIP) throw new Error("Berkas Excel terlalu besar.");
    map.set(name.replace(/^\//, ""), { method, cs, lo }); p += 46 + nl + xl + cl;
  }
  return { has: (n) => map.has(n), async text(n) {
    const f = map.get(n); if (!f) return ""; const s = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true), raw = u8.subarray(s, s + f.cs);
    return dec.decode(f.method === 0 ? raw : await inflate(raw)); } };
}

// ---------- baca ----------
const xml = (t) => new DOMParser().parseFromString(t, "application/xml");
const tags = (n, t) => [...n.getElementsByTagNameNS("*", t)];
const colIdx = (ref) => { let n = 0; for (const c of ref.replace(/\d+/g, "")) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const richText = (n) => tags(n, "t").filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join("");
/** Baca .xlsx atau .csv → [{name, rows: [[sel, …]]}]. Angka tetap angka, teks tetap teks. */
export async function readSheets(file) {
  const name = file.name || "", buf = await file.arrayBuffer();
  if (buf.byteLength > 12e6) throw new Error("Berkas terlalu besar (maksimal 12 MB).");
  if (/\.csv$/i.test(name)) return [{ name: "csv", rows: parseCsv(dec.decode(buf).replace(/^﻿/, "")) }];
  const z = await unzip(buf); if (!z.has("xl/workbook.xml")) throw new Error("Berkas bukan Excel .xlsx yang sah.");
  const rels = Object.fromEntries(tags(xml(await z.text("xl/_rels/workbook.xml.rels")), "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  const sst = z.has("xl/sharedStrings.xml") ? tags(xml(await z.text("xl/sharedStrings.xml")), "si").map(richText) : [];
  const out = [];
  for (const s of tags(xml(await z.text("xl/workbook.xml")), "sheet")) {
    const id = [...s.attributes].find((a) => a.localName === "id" && a.name !== "sheetId")?.value, t = rels[id]; if (!t) continue;
    const path = t.startsWith("/") ? t.slice(1) : "xl/" + t.replace(/^\.\//, ""), rows = []; let rn = 0;
    for (const r of tags(xml(await z.text(path)), "row")) {
      rn = Number(r.getAttribute("r")) || rn + 1; const row = []; let ci = -1;
      for (const c of tags(r, "c")) {
        const ref = c.getAttribute("r"); ci = ref ? colIdx(ref) : ci + 1; const ty = c.getAttribute("t"), v = tags(c, "v")[0]?.textContent;
        row[ci] = ty === "s" ? sst[Number(v)] ?? "" : ty === "inlineStr" ? richText(c) : ty === "b" ? (v === "1" ? "TRUE" : "FALSE") : ty === "str" || ty === "e" ? v ?? "" : v == null || v === "" ? "" : Number(v);
      }
      if (rn > 20000) throw new Error("Terlalu banyak baris (maksimal 20.000)."); rows[rn - 1] = Array.from(row, (x) => x ?? "");
    }
    out.push({ name: s.getAttribute("name") || "", rows: Array.from(rows, (r) => r || []) });
  }
  return out;
}
export function parseCsv(t) {
  const first = t.split("\n")[0] || "", sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = [[]]; let cur = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { rows[rows.length - 1].push(cur); cur = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(cur.replace(/\r$/, "")); cur = ""; rows.push([]); } else cur += c; }
  rows[rows.length - 1].push(cur); return rows;
}
/** Baris pertama jadi judul kolom → [{kolom: nilai, __row}] (baris kosong dilewati). */
export function toObjects(rows, headerRow = 0) {
  const h = (rows[headerRow] || []).map((x) => String(x).trim());
  return rows.slice(headerRow + 1).map((r, i) => ({ o: Object.fromEntries(h.map((k, j) => [k, r[j] ?? ""]).filter(([k]) => k)), n: headerRow + i + 2 }))
    .filter(({ o }) => Object.values(o).some((v) => String(v).trim() !== "")).map(({ o, n }) => ({ ...o, __row: n }));
}

// ---------- tulis ----------
const X = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const colName = (i) => { let s = ""; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
// gaya: 0 biasa, 1 judul kolom, 2 teks (mempertahankan nol di depan), 3 teks panjang, 4 judul kolom wajib, 5 judul besar
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="15"/><color rgb="FF6B1E2A"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF6B5B5D"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF8F2737"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
/** sheets: [{name, rows, widths, header (default 1), required: [indeks kolom], text: [indeks kolom bergaya teks], lists: [{col, values}]}]. Sel boleh {v, s}. */
export function writeXlsx(sheets) {
  const used = new Set(), names = sheets.map((s) => { let n = String(s.name).replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet", k = 2, b = n; while (used.has(n.toLowerCase())) n = b.slice(0, 28) + " " + k++; used.add(n.toLowerCase()); return n; });
  const f = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${X(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": STYLES
  };
  sheets.forEach((s, i) => {
    const hdr = s.header ?? 1, W = s.widths || [];
    const cell = (c, ri, ci) => { const o = c && typeof c === "object" ? c : { v: c }; const v = o.v, st = o.s ?? (ri < hdr ? ((s.required || []).includes(ci) ? 4 : 1) : (s.text || []).includes(ci) ? 2 : 0), r = colName(ci) + (ri + 1);
      if (v === "" || v == null) return st ? `<c r="${r}" s="${st}"/>` : "";
      return typeof v === "number" && Number.isFinite(v) ? `<c r="${r}" s="${st}"><v>${v}</v></c>` : `<c r="${r}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`; };
    const dv = (s.lists || []).map((l) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Pilihan" error="Pilih dari daftar." sqref="${colName(l.col)}${hdr + 1}:${colName(l.col)}5000"><formula1>"${X(l.values.join(","))}"</formula1></dataValidation>`);
    const cols = W.length || s.text ? `<cols>${Array.from({ length: Math.max(W.length, ...(s.text || []).map((x) => x + 1), 1) }, (_, c) => `<col min="${c + 1}" max="${c + 1}" width="${W[c] || 14}" customWidth="1"${(s.text || []).includes(c) ? ' style="2"' : ""}/>`).join("")}</cols>` : "";
    f[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${hdr ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${hdr}" topLeftCell="A${hdr + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : ""}${cols}<sheetData>${s.rows.map((r, ri) => `<row r="${ri + 1}"${ri < hdr ? ' ht="32" customHeight="1"' : ""}>${r.map((c, ci) => cell(c, ri, ci)).join("")}</row>`).join("")}</sheetData>${dv.length ? `<dataValidations count="${dv.length}">${dv.join("")}</dataValidations>` : ""}</worksheet>`;
  });
  return zipStore(f);
}
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
