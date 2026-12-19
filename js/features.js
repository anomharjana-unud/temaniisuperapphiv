// Ikon flat dua nada + daftar fitur bersama (Semua Menu, Kesehatanku, navigasi samping).
// Setiap ikon: lapisan isian lembut (currentColor, transparan) + garis tegas. Warna mengikuti kategori.

const soft = (d) => `<g fill="currentColor" opacity=".22" stroke="none">${d}</g>`;
const line = (d) => `<g fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</g>`;
const svg = (s, l) => `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">${soft(s)}${line(l)}</svg>`;

export const FI = {
  skrining: svg('<rect x="5" y="4" width="14" height="17" rx="2.5"/>', '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4.5V3h6v1.5"/><path d="M8.5 11l2 2 4-4"/><path d="M8.5 17h7"/>'),
  tes: svg('<path d="M9 3h6v12a3 3 0 0 1-6 0z"/>', '<path d="M8 3h8"/><path d="M9 3v12a3 3 0 0 0 6 0V3"/><path d="M9 10h6"/><path d="M19 6.5c0 1.4-1 2.5-2 2.5"/>'),
  ims: svg('<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/>', '<path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z"/><path d="M12 9v6M9 12h6"/>'),
  ajak: svg('<circle cx="9" cy="8" r="3.5"/>', '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M18 8v6M15 11h6"/>'),
  prep: svg('<rect x="3.5" y="8" width="17" height="8" rx="4" transform="rotate(-35 12 12)"/>', '<rect x="3.5" y="8" width="17" height="8" rx="4" transform="rotate(-35 12 12)"/><path d="M9.7 8.6l4.6 6.8"/>'),
  pep: svg('<circle cx="12" cy="13" r="7.5"/>', '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5"/><path d="M5 4.5l-2 2M19 4.5l2 2"/>'),
  kondom: svg('<rect x="4" y="6" width="16" height="13" rx="3"/>', '<rect x="4" y="6" width="16" height="13" rx="3"/><circle cx="12" cy="12.5" r="3.2"/><path d="M8 3.5h8"/>'),
  napza: svg('<path d="M7 17l8-8 2 2-8 8H7z"/>', '<path d="M7 17l8-8 2 2-8 8H7z"/><path d="M14 6l4 4M16 4l4 4M5 19l-2 2"/><path d="M10.5 12.5l1 1"/>'),
  baru: svg('<path d="M12 21c-4 0-6-3-6-6 3 0 6 2 6 6zM12 21c4 0 6-3 6-6-3 0-6 2-6 6z"/>', '<path d="M12 21V11"/><path d="M12 21c-4 0-6-3-6-6 3 0 6 2 6 6zM12 21c4 0 6-3 6-6-3 0-6 2-6 6z"/><path d="M12 11c0-3 2-6 5-7-.5 3-2 6-5 7zM12 11C12 8 10 5 7 4c.5 3 2 6 5 7z"/>'),
  mulai: svg('<circle cx="12" cy="12" r="8.5"/>', '<circle cx="12" cy="12" r="8.5"/><path d="M10 8.5l5 3.5-5 3.5z"/>'),
  obat: svg('<rect x="6" y="8" width="12" height="13" rx="2.5"/>', '<rect x="6" y="8" width="12" height="13" rx="2.5"/><rect x="5" y="3.5" width="14" height="4.5" rx="1.5"/><path d="M12 11.5v6M9 14.5h6"/>'),
  kepatuhan: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/>', '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M9 15l2 2 4-4"/>'),
  kembali: svg('<path d="M12 20s-7-4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 16 12 20 12 20z"/>', '<path d="M12 20s-7-4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 16 12 20 12 20z"/><path d="M3 4v4h4"/><path d="M3.5 8A8 8 0 0 1 11 3.5"/>'),
  pindah: svg('<rect x="4" y="4" width="16" height="13" rx="3"/>', '<rect x="4" y="4" width="16" height="13" rx="3"/><path d="M4 11h16"/><circle cx="8" cy="14" r=".6"/><circle cx="16" cy="14" r=".6"/><path d="M7 17v3M17 17v3"/>'),
  hamil: svg('<circle cx="13" cy="14.5" r="5"/>', '<circle cx="11" cy="5" r="2.2"/><path d="M10 8c-2 1-3 3.5-3 6v6"/><path d="M13 9.5a5 5 0 1 1-1 10"/><path d="M11 20h3"/>'),
  lab: svg('<path d="M9 3h6v5l5 9a2.5 2.5 0 0 1-2.2 3.5H6.2A2.5 2.5 0 0 1 4 17l5-9z"/>', '<path d="M9 3h6M10 3v5l-6 9.2A2.3 2.3 0 0 0 6 20.5h12a2.3 2.3 0 0 0 2-3.3L14 8V3"/><path d="M7 14h10"/>'),
  efek: svg('<rect x="9.5" y="2.5" width="5" height="14" rx="2.5"/>', '<path d="M14.5 13.5V5a2.5 2.5 0 0 0-5 0v8.5a4 4 0 1 0 5 0z"/><circle cx="12" cy="17" r="1.5"/><path d="M12 15.5V9"/>'),
  tb: svg('<path d="M10 8c-3 0-6 4-6 9 0 2 1 3 3 3s3-1 3-3zM14 8c3 0 6 4 6 9 0 2-1 3-3 3s-3-1-3-3z"/>', '<path d="M12 3v8M12 11l-2 2M12 11l2 2"/><path d="M10 8c-3 0-6 4-6 9 0 2 1 3 3 3s3-1 3-3V8zM14 8c3 0 6 4 6 9 0 2-1 3-3 3s-3-1-3-3V8z"/>'),
  jiwa: svg('<path d="M12 20s-7-4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 16 12 20 12 20z"/>', '<path d="M12 20s-7-4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 16 12 20 12 20z"/><path d="M8 12.5h2.2l1.3-2.5 1.6 4 1.2-1.5H16"/>'),
  kualitas: svg('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>', '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
  chat: svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H10l-5 4v-4.2A2.5 2.5 0 0 1 4 13.5z"/>', '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H10l-5 4v-4.2A2.5 2.5 0 0 1 4 13.5z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>'),
  ai: svg('<path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.9z"/>', '<path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM5.5 16.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>'),
  komunitas: svg('<circle cx="12" cy="8" r="3.2"/>', '<circle cx="12" cy="8" r="3.2"/><path d="M6.5 20a5.5 5.5 0 0 1 11 0"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M1.8 18a3.5 3.5 0 0 1 4-3.4M22.2 18a3.5 3.5 0 0 0-4-3.4"/>'),
  konselor: svg('<path d="M12 13s-4-2.3-4-5.3A2.2 2.2 0 0 1 12 6.4a2.2 2.2 0 0 1 4 1.3C16 10.7 12 13 12 13z"/>', '<path d="M12 13s-4-2.3-4-5.3A2.2 2.2 0 0 1 12 6.4a2.2 2.2 0 0 1 4 1.3C16 10.7 12 13 12 13z"/><path d="M3 14l3.5-1.5c1-.4 2 0 2.6.8L10 15h4a1.5 1.5 0 0 1 0 3H9"/><path d="M21 14l-3.5-1.5c-1-.4-2 0-2.6.8"/><path d="M3 18.5l4 2h8l3-2"/>'),
  edukasi: svg('<path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z"/>', '<path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z"/><path d="M12 6v13.5"/>'),
  poin: svg('<circle cx="12" cy="12" r="8.5"/>', '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5.5"/><path d="M12 9.5v5M10 12h4"/>'),
  pencapaian: svg('<path d="M7 4h10v5a5 5 0 0 1-10 0z"/>', '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 3M17 6h2.5a2.5 2.5 0 0 1-2.6 3"/><path d="M12 14v3M8.5 20.5h7M9.5 17h5l.5 3.5h-6z"/>'),
  checkin: svg('<circle cx="12" cy="12" r="4.5"/>', '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  privasi: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/>', '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4"/>'),
  layanan: svg('<path d="M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21z"/>', '<path d="M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21z"/><path d="M12 6.5v6M9 9.5h6"/>'),
  dasbor: svg('<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/>', '<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/>'),
  admin: svg('<circle cx="12" cy="12" r="3.5"/>', '<circle cx="12" cy="12" r="3"/><path d="M12 2.5l2 2.6 3.2-.6.6 3.2 2.7 1.9-1.6 2.9 1.6 2.9-2.7 1.9-.6 3.2-3.2-.6-2 2.6-2-2.6-3.2.6-.6-3.2-2.7-1.9L4.6 12 3 9.1l2.7-1.9.6-3.2 3.2.6z"/>'),
  pasang: svg('<rect x="6" y="2.5" width="12" height="19" rx="3"/>', '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M12 7v7M9 11.5l3 3 3-3"/><path d="M10.5 18.5h3"/>'),
  rohani: svg('<path d="M12 3c2 3 5 4.5 5 9a5 5 0 0 1-10 0c0-4.5 3-6 5-9z"/>', '<path d="M12 3c2 3 5 4.5 5 9a5 5 0 0 1-10 0c0-4.5 3-6 5-9z"/><path d="M12 21v-3M9.5 14.5c.5 1.5 1.5 2.3 2.5 2.3s2-.8 2.5-2.3"/>'),
  produktif: svg('<rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/>', '<rect x="3.5" y="7.5" width="17" height="12" rx="2.5"/><path d="M9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2"/><path d="M3.5 12.5h17M11 12.5v2h2v-2"/>'),
  psikolog: svg('<circle cx="12" cy="9" r="5"/>', '<path d="M7.5 20v-3.2A6.5 6.5 0 1 1 18 11.5c0 1.4-.6 2-1 2.5l.9 2.3-1.9.4V19h-3"/><path d="M10 8.5a2 2 0 0 1 4 0c0 1.5-2 1.5-2 3M12 13.5v.1"/>')
};

// Kategori warna: hangat dengan satu warna sejuk sebagai pembeda pemantauan.
export const CAT = {
  tes: "c-rose", cegah: "c-coral", obat: "c-plum", pantau: "c-sage", dukung: "c-amber", lain: "c-slate", staf: "c-ink"
};

FI.riwayat = FI.pencapaian;
FI.premium = svg('<circle cx="17.5" cy="15.5" r="2.5"/>', '<path d="M6 3.5H5a1.5 1.5 0 0 0-1.5 1.5v4a4.5 4.5 0 0 0 9 0V5A1.5 1.5 0 0 0 11 3.5h-1"/><path d="M8 13.5v1.5a5 5 0 0 0 10 0v-2"/><circle cx="18" cy="11" r="2"/>');
FI.mitra = svg('<rect x="4" y="7" width="16" height="12" rx="2.5"/>', '<rect x="4" y="7" width="16" height="12" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M12 10.5v5M9.5 13h5"/>');
FI.pesanan = svg('<rect x="5" y="3.5" width="14" height="17" rx="2.5"/>', '<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>');
FI.tampilan = svg('<circle cx="12" cy="12" r="9"/>', '<circle cx="12" cy="12" r="9"/><path d="M7.5 16l3-8h1l3 8M8.6 13.2h4.8"/><path d="M16 11.5v4.5"/><circle cx="16" cy="9.6" r=".6"/>');

FI.nilai = svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.500 2.500 0 0 1 20 5.500v8a2.500 2.500 0 0 1-2.500 2.500H10l-5 4v-4.200a2.500 2.500 0 0 1-1-2.300z"/>', '<path d="M4 5.500A2.500 2.500 0 0 1 6.500 3h11A2.500 2.500 0 0 1 20 5.500v8a2.500 2.500 0 0 1-2.500 2.500H10l-5 4v-4.200a2.500 2.500 0 0 1-1-2.300z"/><path d="M12 5.800l1.200 2.500 2.700.3-2 1.800.6 2.700-2.500-1.300-2.500 1.300.6-2.700-2-1.800 2.700-.3z"/>');
FI.instrumen = svg('<rect x="4.500" y="3" width="15" height="18" rx="2.500"/>', '<rect x="4.500" y="3" width="15" height="18" rx="2.500"/><circle cx="8.500" cy="8" r="1.200"/><path d="M11.500 8h5"/><circle cx="8.500" cy="12.500" r="1.200"/><path d="M11.500 12.500h5"/><circle cx="8.500" cy="17" r="1.200"/><path d="M11.500 17h3"/>');
FI.pengingat = svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15z"/>', '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15z"/><path d="M10 20.500a2.200 2.200 0 0 0 4 0M12 5V3"/><path d="M3.500 7.500A9 9 0 0 1 6 4.500M20.500 7.500A9 9 0 0 0 18 4.500"/>');

FI.hepb = svg('<path d="M4 9c0-3 3-4.500 7-4.500 5 0 9 1.500 9 4.500 0 4-5 9.500-10 9.500-4 0-6-4-6-9.500z"/>', '<path d="M4 9c0-3 3-4.500 7-4.500 5 0 9 1.500 9 4.500 0 4-5 9.500-10 9.500-4 0-6-4-6-9.500z"/><path d="M12 4.500c-.500 3 .500 5.500 3 7.500"/>');
FI.jantung = FI.jiwa;
FI.paru = svg('<path d="M12 4c3 4 5.500 6.500 5.500 10a5.500 5.500 0 0 1-11 0C6.500 10.500 9 8 12 4z" opacity="0"/><circle cx="12" cy="12" r="8.500"/>', '<path d="M3 9h9.500a2.500 2.500 0 1 0-2.400-3.200M3 13h14.500a2.800 2.800 0 1 1-2.700 3.600M3 17h7"/>');
FI.pita = svg('<path d="M12 3c-3 0-4 2.500-3 5.500L16.500 21l2.500-2-8-11.500z"/>', '<path d="M9 8.500C8 5.500 9 3 12 3s4 2.500 3 5.500L7.500 21 5 19l7-10.500"/><path d="M12 8.500L19 19l-2.500 2-4-6.500"/>');
FI.gula = svg('<path d="M12 3.500c3.500 4 6 7 6 10.500a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-10.500z"/>', '<path d="M12 3.500c3.500 4 6 7 6 10.500a6 6 0 0 1-12 0c0-3.500 2.500-6.500 6-10.500z"/><path d="M9.500 14h5M12 11.500v5"/>');
FI.timbang = svg('<rect x="3.500" y="4.500" width="17" height="15" rx="3.500"/>', '<rect x="3.500" y="4.500" width="17" height="15" rx="3.500"/><path d="M7.500 11a4.500 4.500 0 0 1 9 0z"/><path d="M12 11l1.500-2.500"/>');
FI.ukur = svg('<rect x="3.500" y="5" width="17" height="14" rx="2.500"/>', '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M6.500 13l2.500-3 2.500 4 2.500-5 1.500 4h2"/>');
FI.rencana = svg('<circle cx="18" cy="6" r="2.500"/>', '<path d="M5 20c0-4 4-4 7-4s5-1.500 5-4.500V9"/><circle cx="5" cy="20" r="1.500"/><path d="M17 9V3l4 2-4 2"/>');
FI.rokok = svg('<rect x="3" y="14" width="13" height="4" rx="1"/>', '<rect x="3" y="14" width="13" height="4" rx="1"/><path d="M12 14v4M19 14v4M21.500 14v4M19 11c0-2-2.500-2-2.500-4M4 4l16 17"/>');
FI.gerak = svg('<circle cx="14" cy="4.500" r="2"/>', '<circle cx="14" cy="4.500" r="2"/><path d="M7 11l3.500-3 3.500 2-2 5 3 2v4M12 15l-3 2-3.500 3M14 10l2 2h3"/>');
FI.sayur = svg('<path d="M14 8c3 3 1 7-9 12 1-9 6-14 9-12z"/>', '<path d="M14 8c3.500 3 1 7.500-9.500 12C6.500 10 11 5.500 14 8z"/><path d="M14.500 8.500c0-2.500 1-4.500 3-5.500M15 8.500c2-1 4-1 5.500.500M11 12l1.500 1.500M8.500 15l1.500 1.500"/>');
FI.garam = svg('<path d="M7 9h10l1.500 9a2.500 2.500 0 0 1-2.500 3H8a2.500 2.500 0 0 1-2.500-3z"/>', '<path d="M7 9h10l1.500 9a2.500 2.500 0 0 1-2.500 3H8a2.500 2.500 0 0 1-2.500-3z"/><path d="M8 9a4 4 0 0 1 8 0M10.500 6.800v.1M13.500 6.800v.1M12 5.800v.1"/>');
FI.masadepan = svg('<path d="M4 20L10 8l4 5 6-9v16z"/>', '<path d="M4 20c3-1 4-5 8-5s5-8 8-11"/><path d="M4 20c4 0 8 0 16-2"/><path d="M16.500 4H20v3.500"/>');
FI.rawat = FI.kepatuhan; FI.topik = FI.mulai;

/** [kunci ikon, label, tautan, kategori] */
export const GROUPS = [
  ["Layanan Premium", "dukung", [["premium", "Konsultasi nakes", "#/premium"], ["pesanan", "Pesananku", "#/pesanan"], ["mitra", "Jadi mitra / dasbor mitra", "#/mitra"]]],
  ["Tes dan skrining", "tes", [["skrining", "Skrining risiko HIV", "#/skrining"], ["tes", "Tes HIV", "#/tes"], ["ajak", "Ajak tes", "#/ajak-tes"], ["instrumen", "Skrining lainnya", "#/instrumen"], ["riwayat", "Riwayat skrining", "#/riwayat"]]],
  ["TB, sifilis, hepatitis B & IMS", "cegah", [["tb", "Skrining TB", "#/tb"], ["ims", "Cek IMS", "#/ims"], ["tes", "Hasil tes sifilis", "#/sifilis"], ["hepb", "Hepatitis B", "#/hepatitis"]]],
  ["Jantung, gula, paru & kanker", "pantau", [["jantung", "Cek jantung & gula", "#/cek-jantung"], ["masadepan", "Dua masa depan", "#/masa-depan"], ["rencana", "Rencana aksi", "#/rencana"], ["ukur", "Tensi, gula & berat", "#/ukur"], ["paru", "Asma & PPOK", "#/paru"], ["pita", "Deteksi dini kanker", "#/kanker"]]],
  ["Pencegahan", "cegah", [["prep", "PrEP", "#/prep"], ["pep", "PEP darurat", "#/pep"], ["kondom", "Kondom & pelicin", "#/layanan/kondom"], ["napza", "Napza lebih aman", "#/napza"]]],
  ["Pengobatan", "obat", [["baru", "Baru tahu status", "#/baru-tahu"], ["mulai", "Mulai ARV", "#/mulai-arv"], ["rawat", "Rencana pengobatan", "#/rawat"], ["obat", "Obat & stok", "#/obatku"], ["kepatuhan", "Kepatuhan", "#/kepatuhan"], ["pengingat", "Pengingat & alarm", "#/pengingat"], ["kembali", "Kembali berobat", "#/kembali"], ["pindah", "Mudik & pindah", "#/pindah"], ["hamil", "Kehamilan", "#/hamil"]]],
  ["Pemantauan", "pantau", [["lab", "Hasil lab", "#/catatan"], ["efek", "Keluhan & efek samping", "#/efek"], ["jiwa", "Kesehatan jiwa", "#/srq"], ["kualitas", "Kualitas hidup", "#/kualitas"]]],
  ["Layanan & catatan pemeriksaan", "pantau", [["kartu", "Kartu Pasien (QR)", "#/kartu"], ["rekam", "Catatan pemeriksaan", "#/rekam"], ["kunjungan", "Kunjungan & antrean", "#/kunjungan"], ["layanan", "Cari layanan", "#/layanan"], ["pengumuman", "Pengumuman", "#/pengumuman"]]],
  ["Dukungan", "dukung", [["chat", "Chat pendamping", "#/chat"], ["pilihpend", "Pilih pendamping", "#/pilih-pendamping"], ["ai", "Tanya AI", "#/asisten"], ["komunitas", "Komunitas", "#/komunitas"], ["konselor", "Konselor & rohani", "#/dukungan"], ["layanan", "Cari layanan", "#/layanan"]]],
  ["Lainnya", "lain", [["topik", "Topik kesehatanku", "#/topik"], ["edukasi", "Edukasi", "#/edukasi"], ["poin", "Poin Sehat", "#/poin"], ["pencapaian", "Perjalananmu", "#/pencapaian"], ["checkin", "Check-in harian", "#/checkin"], ["nilai", "Nilai Temanii", "#/nilai"], ["privasi", "Privasi & keamanan", "#/privasi"], ["notif", "Notifikasi", "#/notifikasi"], ["tampilan", "Tampilan & aksesibilitas", "#/tampilan"], ["fasyankes", "Untuk layanan kesehatan", "#/fasyankes-daftar"], ["pilihpend", "Daftar jadi pendamping", "#/pendamping-daftar"]]]
];

let n = 0;
/** Satu tile fitur dengan ikon dan animasi masuk berurutan. */
export function ftile(key, label, href, cat, { sub = "", badge = "", act = "" } = {}) {
  const i = n++;
  const tag = act ? `button type="button" data-act="${act}"` : `a href="${href}"`;
  return `<${tag} class="ftile ${CAT[cat] || ""}" style="--i:${i % 24}" data-name="${label.toLowerCase()}">
    <span class="fi">${FI[key] || ""}</span><span class="fl">${label}</span>${sub ? `<span class="fs">${sub}</span>` : ""}${badge ? `<span class="fb">${badge}</span>` : ""}</${act ? "button" : "a"}>`;
}
export const resetTiles = () => { n = 0; };

// v8: kartu pasien, catatan pemeriksaan, kunjungan, pengumuman, pendamping, layanan kesehatan, notifikasi
FI.kartu = svg('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>', '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M13.5 13.5h3v3M20.5 16.5v4h-4M6 6h2v2H6zM16 6h2v2h-2zM6 16h2v2H6z"/>');
FI.rekam = svg('<rect x="5" y="4" width="14" height="17" rx="2.5"/>', '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4.5V3h6v1.5"/><path d="M12 9v6M9 12h6"/><path d="M8.5 18h7"/>');
FI.kunjungan = svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/>', '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 13v4M10 15h4"/>');
FI.pengumuman = svg('<path d="M4 10v4l11 5V5z"/>', '<path d="M4 10v4h2l9 5V5L6 10z"/><path d="M6 14l1.5 5h2.5l-1-4.5"/><path d="M18 9.5a3.5 3.5 0 0 1 0 5"/>');
FI.pilihpend = svg('<circle cx="9" cy="8" r="3.5"/>', '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 11l2 2 4-4"/>');
FI.fasyankes = svg('<rect x="4" y="6" width="16" height="15" rx="2"/>', '<rect x="4" y="6" width="16" height="15" rx="2"/><path d="M9 6V3.5h6V6"/><path d="M12 10v6M9 13h6"/><path d="M4 21h16"/>');
FI.notif = FI.pengingat;
