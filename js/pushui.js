// Kartu "aktifkan notifikasi" untuk semua jenis akun (pengguna, pendamping, mitra, layanan, admin).
// Isi notifikasi selalu netral; teks asli hanya terlihat setelah aplikasi dibuka.
import { pushSupported, pushOn, enablePush } from "./reminders.js";
import { toast } from "./ui.js";

export function pushCard(text = "Aktifkan notifikasi agar pesan, antrean, dan pengumuman tetap masuk saat aplikasi tertutup. Isi pesan tidak ditampilkan di layar kunci.") {
  if (!pushSupported() || pushOn()) return "";
  return `<section class="card soft push-card" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px"><span class="small" style="flex:1;min-width:200px">${text}</span><button type="button" class="btn sm" data-act="push-on">Aktifkan notifikasi</button></section>`;
}
export const pushHandlers = (after) => ({
  "push-on": async (el) => {
    el.disabled = true;
    try { await enablePush(); toast("Notifikasi aktif di perangkat ini."); el.closest(".push-card")?.remove(); after?.(); }
    catch (e) { el.disabled = false; toast(e.message || "Notifikasi belum bisa diaktifkan.", 6000); }
  }
});
