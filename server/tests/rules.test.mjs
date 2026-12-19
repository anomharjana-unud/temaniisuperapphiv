// Uji aturan keamanan Firestore dengan emulator. Jalankan: npm install && npm test
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, getDocs, writeBatch, increment, limit } from "firebase/firestore";

let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-temanii", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 } });
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, "users/admin1"), { role: "admin", alias: "admin" });
    await setDoc(doc(db, "users/pend1"), { role: "pendamping", alias: "pend1" });
    await setDoc(doc(db, "users/pend2"), { role: "pendamping", alias: "pend2" });
    await setDoc(doc(db, "users/ani"), { role: "user", alias: "ani", companionId: "pend1", share: { adherence: true, lab: false } });
    await setDoc(doc(db, "users/budi"), { role: "user", alias: "budi" });
    await setDoc(doc(db, "users/ani/doses/d1"), { kind: "arv" });
    await setDoc(doc(db, "users/ani/labs/l1"), { type: "vl" });
    await setDoc(doc(db, "content/c1"), { title: "Dasar" });
    await setDoc(doc(db, "highlights/h1"), { title: "Info", active: true });
    await setDoc(doc(db, "faq/f1"), { q: "?" });
  });
});

// ===================== Layanan Premium =====================
const now = () => Date.now();
async function seedPremium() {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const u of ["dok", "off"]) await setDoc(doc(db, "users/" + u), { role: "user", alias: u });
    await setDoc(doc(db, "catalog/konsul-hiv"), { name: "Konsultasi HIV", price: 50000, mode: "chat" });
    await setDoc(doc(db, "partners/dok"), { type: "praktik", kind: "dokter", status: "approved", bank: { bank: "BCA", number: "1", holder: "dr" } });
    await setDoc(doc(db, "providers/dok"), { name: "dr. A", active: true, online: true, lastSeen: now() });
    await setDoc(doc(db, "providers/dok/services/s1"), { catalogId: "konsul-hiv", name: "Konsultasi HIV", mode: "chat", price: 55000, status: "approved" });
    await setDoc(doc(db, "providers/off"), { name: "dr. B", active: true, online: true, lastSeen: now() - 3600e3 });
    await setDoc(doc(db, "providers/off/services/s1"), { catalogId: "konsul-hiv", name: "Konsultasi HIV", mode: "chat", price: 55000, status: "approved" });
  });
}
const order = (o = {}) => ({ userId: "ani", alias: "Mawar", providerId: "dok", serviceId: "s1", catalogId: "konsul-hiv", svcName: "Konsultasi HIV", mode: "chat", price: 55000, duration: 30,
  status: "requested", tried: ["dok"], deadline: now() + 180000, createdAt: now(), schedule: "", auto: false, ...o });

test("premium: katalog & profil nakes publik; hanya admin menulis katalog", async () => {
  await seedPremium();
  const guest = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(guest, "catalog/konsul-hiv")));
  await assertSucceeds(getDoc(doc(guest, "providers/dok")));
  await assertFails(setDoc(doc(as("ani"), "catalog/x"), { name: "x", price: 1 }));
  await assertSucceeds(setDoc(doc(as("admin1"), "catalog/x"), { name: "x", price: 1 }));
  await assertSucceeds(getDoc(doc(guest, "settings/premium")));
});
test("premium: pendaftaran mitra privat; mitra tidak bisa menyetujui diri sendiri", async () => {
  await assertSucceeds(setDoc(doc(as("budi"), "partners/budi"), { type: "praktik", kind: "dokter", status: "draft" }));
  await assertFails(getDoc(doc(as("ani"), "partners/budi")));
  await assertSucceeds(getDoc(doc(as("admin1"), "partners/budi")));
  await assertFails(updateDoc(doc(as("budi"), "partners/budi"), { status: "approved" }));
  await assertSucceeds(updateDoc(doc(as("budi"), "partners/budi"), { status: "review" }));
  await assertFails(setDoc(doc(as("budi"), "providers/budi"), { name: "Palsu", active: true }));
  await assertFails(updateDoc(doc(as("dok"), "providers/dok"), { active: true, name: "Ganti nama" }));
  await assertSucceeds(updateDoc(doc(as("dok"), "providers/dok"), { online: true, lastSeen: now(), bio: "Halo" }));
  // layanan: usulan tanpa tarif, mitra tidak bisa menyetujui/mengatur tarif sendiri
  await assertSucceeds(addDoc(collection(as("dok"), "providers/dok/services"), { catalogId: "konsul-hiv", name: "x", proposedPrice: 99000, status: "proposed" }));
  await assertFails(addDoc(collection(as("dok"), "providers/dok/services"), { catalogId: "konsul-hiv", name: "x", price: 1000, status: "approved" }));
  await assertFails(updateDoc(doc(as("dok"), "providers/dok/services/s1"), { price: 1000 }));
  await assertFails(addDoc(collection(as("budi"), "providers/budi/services"), { catalogId: "konsul-hiv", name: "x", proposedPrice: 1, status: "proposed" })); // belum disetujui
});
test("premium: alur pendaftaran mitra persis seperti aplikasi (draf → kirim → disetujui → foto profil)", async () => {
  const m = as("mitra1");
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "users/mitra1"), { role: "user", alias: "mitra1" }));
  const base = { type: "praktik", kind: "dokter", createdAt: 1, updatedAt: 2 };
  await assertSucceeds(setDoc(doc(m, "partners/mitra1"), { ...base, agree: null, status: "draft" }, { merge: true }));          // langkah 1
  await assertSucceeds(setDoc(doc(m, "partners/mitra1"), { ...base, identity: { name: "dr. C", nik: "3201" }, status: "draft" }, { merge: true }));
  await assertSucceeds(setDoc(doc(m, "partners/mitra1"), { ...base, docs: { ktp: { id: "d1" } }, status: "draft" }, { merge: true }));
  await assertSucceeds(setDoc(doc(m, "partners/mitra1"), { ...base, proposals: [{ catalogId: "konsul-hiv", proposedPrice: 50000 }], status: "draft" }, { merge: true }));
  await assertSucceeds(setDoc(doc(m, "partners/mitra1"), { ...base, bank: { bank: "BCA", number: "123", holder: "dr. C" }, status: "draft" }, { merge: true }));
  await assertSucceeds(setDoc(doc(m, "partners/mitra1"), { ...base, status: "review", submittedAt: 3, agree: { all: true, at: 3 } }, { merge: true })); // KIRIM
  await assertFails(setDoc(doc(m, "partners/mitra1"), { note: "" }, { merge: true }));                                         // catatan hanya admin
  // admin menyetujui: profil publik + layanan + status
  const a = as("admin1");
  await assertSucceeds(setDoc(doc(a, "providers/mitra1"), { name: "dr. C", kind: "dokter", active: true, online: false, lastSeen: 0 }, { merge: true }));
  await assertSucceeds(addDoc(collection(a, "providers/mitra1/services"), { catalogId: "konsul-hiv", name: "x", mode: "chat", duration: 30, desc: "", proposedPrice: 50000, price: 50000, status: "approved", updatedAt: 1 }));
  await assertSucceeds(updateDoc(doc(a, "partners/mitra1"), { status: "approved", reviewedAt: 4, reviewedBy: "admin1", note: "", proposals: [] }));
  // mitra disetujui: rekening, foto profil (pubmedia), profil, online
  await assertSucceeds(setDoc(doc(m, "partners/mitra1"), { bank: { bank: "BRI", number: "456", holder: "dr. C", changedAt: 5 }, updatedAt: 5 }, { merge: true }));
  await assertFails(setDoc(doc(m, "partners/mitra1"), { status: "review" }, { merge: true }));
  await assertSucceeds(setDoc(doc(m, "pubmedia/foto1"), { data: "data:image/jpeg;base64,/9j/AA", w: 1, h: 1, by: "mitra1", at: 1 }));
  await assertFails(setDoc(doc(m, "pubmedia/foto2"), { data: "data:image/jpeg;base64,/9j/AA", w: 1, h: 1, by: "orang-lain", at: 1 }));
  await assertFails(setDoc(doc(as("budi"), "pubmedia/foto3"), { data: "data:image/jpeg;base64,/9j/AA", w: 1, h: 1, by: "budi", at: 1 })); // belum disetujui
  await assertSucceeds(updateDoc(doc(m, "providers/mitra1"), { photo: "pm:foto1" }));
  await assertSucceeds(updateDoc(doc(m, "providers/mitra1"), { bio: "Halo", years: "5", langs: "Indonesia", schedule: "Sen-Jum", city: "Bandung" }));
  await assertSucceeds(updateDoc(doc(m, "providers/mitra1"), { online: true, lastSeen: Date.now() }));
  await assertSucceeds(addDoc(collection(m, "providers/mitra1/services"), { catalogId: "konsul-prep", name: "PrEP", mode: "chat", duration: 20, proposedPrice: 40000, desc: "", status: "proposed", updatedAt: 1, note: "" }));
});
test("premium: dokumen mitra hanya pemilik & admin", async () => {
  const d = { owner: "budi", kind: "ktp", name: "ktp.jpg", mime: "image/jpeg", size: 10, ct: "abc", iv: "iv", wrap: {}, at: 1 };
  await assertSucceeds(setDoc(doc(as("budi"), "partnerDocs/d1"), d));
  await assertFails(setDoc(doc(as("ani"), "partnerDocs/d2"), d));
  await assertFails(getDoc(doc(as("ani"), "partnerDocs/d1")));
  await assertSucceeds(getDoc(doc(as("admin1"), "partnerDocs/d1")));
});
test("premium: pesanan hanya ke nakes online dengan tarif yang benar; pasien tidak bisa menandai lunas", async () => {
  await assertSucceeds(setDoc(doc(as("ani"), "orders/o1"), order()));
  await assertFails(setDoc(doc(as("ani"), "orders/o2"), order({ price: 1000 })));                       // tarif dipalsukan
  await assertFails(setDoc(doc(as("ani"), "orders/o3"), order({ providerId: "off", tried: ["off"] })));  // nakes offline
  await assertFails(setDoc(doc(as("ani"), "orders/o4"), order({ status: "paid" })));
  await assertFails(setDoc(doc(as("budi"), "orders/o5"), order()));                                     // atas nama orang lain
  await assertFails(getDoc(doc(as("budi"), "orders/o1")));
  await assertSucceeds(getDoc(doc(as("dok"), "orders/o1")));
  await assertFails(updateDoc(doc(as("ani"), "orders/o1"), { status: "paid" }));
  await assertFails(updateDoc(doc(as("dok"), "orders/o1"), { status: "paid" }));
  await assertFails(updateDoc(doc(as("ani"), "orders/o1"), { status: "accepted" }));
  await assertSucceeds(updateDoc(doc(as("dok"), "orders/o1"), { status: "accepted", acceptedAt: now() }));
  await assertFails(updateDoc(doc(as("dok"), "orders/o1"), { pay: { link: "https://palsu" } }));
  // chat konsultasi tertutup sebelum dibayar
  await assertFails(addDoc(collection(as("ani"), "orders/o1/messages"), { from: "user", sender: "ani", at: now(), ct: "x", iv: "y", ku: "a", kc: "b", cu: "dok", type: "text" }));
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), "orders/o1"), { status: "paid", fee: 2750, net: 52250 }));
  await assertSucceeds(addDoc(collection(as("ani"), "orders/o1/messages"), { from: "user", sender: "ani", at: now(), ct: "x", iv: "y", ku: "a", kc: "b", cu: "dok", type: "text" }));
  await assertFails(addDoc(collection(as("admin1"), "orders/o1/messages"), { from: "user", sender: "admin1", at: now(), ct: "x", iv: "y", ku: "a", kc: "b", cu: "dok", type: "text" }));
  await assertFails(getDocs(collection(as("admin1"), "orders/o1/messages")));
  await assertFails(setDoc(doc(as("ani"), "reviews/o1"), { providerId: "dok", stars: 5, text: "", alias: "M", svcName: "x", at: 1 })); // belum selesai
  await assertSucceeds(updateDoc(doc(as("ani"), "orders/o1"), { status: "completed", completedAt: now(), completedBy: "ani" }));
  await assertSucceeds(setDoc(doc(as("ani"), "reviews/o1"), { providerId: "dok", stars: 5, text: "Bagus", alias: "M", svcName: "x", at: 1 }));
  await assertFails(setDoc(doc(as("ani"), "reviews/o1"), { providerId: "dok", stars: 1, text: "", alias: "M", svcName: "x", at: 2 }));  // sekali saja
  await assertFails(setDoc(doc(as("budi"), "reviews/o9"), { providerId: "dok", stars: 1, text: "", alias: "M", svcName: "x", at: 2 }));
});
test("premium: penarikan dana hanya dibuat server; admin menandai transfer", async () => {
  await assertFails(addDoc(collection(as("dok"), "payouts"), { providerId: "dok", amount: 1e9, status: "requested" }));
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "payouts/p1"), { providerId: "dok", amount: 100000, fee: 5000, transfer: 95000, status: "requested" }));
  await assertSucceeds(getDoc(doc(as("dok"), "payouts/p1")));
  await assertFails(getDoc(doc(as("ani"), "payouts/p1")));
  await assertFails(updateDoc(doc(as("dok"), "payouts/p1"), { status: "transferred" }));
  await assertSucceeds(updateDoc(doc(as("admin1"), "payouts/p1"), { status: "transferred", ref: "TRF1", transferredAt: now(), by: "admin1" }));
});

after(async () => env?.cleanup());

test("pengguna baru tidak bisa mengangkat dirinya jadi admin", async () => {
  await assertFails(setDoc(doc(as("eko"), "users/eko"), { role: "admin", alias: "eko" }));
  await assertSucceeds(setDoc(doc(as("eko"), "users/eko"), { role: "user", alias: "eko" }));
  await assertFails(updateDoc(doc(as("eko"), "users/eko"), { role: "pendamping" }));
});
test("pengguna tidak bisa membaca profil orang lain", async () => {
  await assertFails(getDoc(doc(as("budi"), "users/ani")));
});
test("pendamping hanya membaca data dampingan yang diizinkan", async () => {
  await assertSucceeds(getDoc(doc(as("pend1"), "users/ani")));
  await assertSucceeds(getDoc(doc(as("pend1"), "users/ani/doses/d1")));
  await assertFails(getDoc(doc(as("pend1"), "users/ani/labs/l1")));   // lab tidak dibagikan
  await assertFails(getDoc(doc(as("pend2"), "users/ani/doses/d1")));  // bukan pendampingnya
  await assertSucceeds(getDocs(query(collection(as("pend1"), "users"), where("companionId", "==", "pend1"))));
});
test("admin tidak membaca catatan kesehatan, tapi bisa mengubah peran", async () => {
  await assertFails(getDoc(doc(as("admin1"), "users/ani/doses/d1")));
  await assertSucceeds(updateDoc(doc(as("admin1"), "users/budi"), { role: "pendamping" }));
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), "users/budi"), { role: "user" }));
});
test("pengguna hanya boleh menunjuk pendamping sungguhan", async () => {
  await assertFails(updateDoc(doc(as("budi"), "users/budi"), { companionId: "ani" }));
  await assertSucceeds(updateDoc(doc(as("budi"), "users/budi"), { companionId: "pend2" }));
});
test("klaim poin: pengguna tidak bisa menyetujui sendiri", async () => {
  await assertFails(addDoc(collection(as("ani"), "claims"), { uid: "ani", status: "disetujui", points: 100, action: "tes_hiv" }));
  await assertSucceeds(addDoc(collection(as("ani"), "claims"), { uid: "ani", companionId: "pend1", status: "menunggu", points: 0, action: "tes_hiv" }));
  await assertSucceeds(addDoc(collection(as("pend1"), "claims"), { uid: "ani", companionId: "pend1", status: "disetujui", points: 100, reviewer: "pend1", action: "tes_hiv" }));
  await assertFails(addDoc(collection(as("pend2"), "claims"), { uid: "ani", companionId: "pend2", status: "disetujui", points: 100, reviewer: "pend2", action: "tes_hiv" }));
});
test("chat terenkripsi: hanya pemilik dan pendampingnya, tanpa teks polos", async () => {
  const enc = (from, sender) => ({ from, sender, at: 1, ct: "c2FuZGk=", iv: "aXY=", ku: "k1", kc: "k2", cu: "pend1", type: "text" });
  await assertSucceeds(addDoc(collection(as("ani"), "chats/ani/messages"), enc("user", "ani")));
  await assertSucceeds(addDoc(collection(as("pend1"), "chats/ani/messages"), enc("pendamping", "pend1")));
  await assertFails(addDoc(collection(as("pend2"), "chats/ani/messages"), enc("pendamping", "pend2")));
  await assertFails(addDoc(collection(as("ani"), "chats/ani/messages"), { ...enc("user", "ani"), text: "teks polos" }));
  await assertFails(addDoc(collection(as("ani"), "chats/ani/messages"), enc("pendamping", "ani")));
  await assertFails(getDocs(collection(as("budi"), "chats/ani/messages")));
  await assertFails(getDocs(collection(as("admin1"), "chats/ani/messages")));
});
test("kunci: publik terbaca, cadangan privat hanya pemilik", async () => {
  await assertSucceeds(setDoc(doc(as("ani"), "keys/ani"), { current: "k1", pubs: { k1: { kty: "EC" } }, at: 1 }));
  await assertSucceeds(getDoc(doc(as("budi"), "keys/ani")));
  await assertFails(setDoc(doc(as("budi"), "keys/ani"), { current: "x", pubs: {}, at: 1 }));
  await assertSucceeds(setDoc(doc(as("ani"), "users/ani/private/keybackup"), { v: 1, ct: "x", iv: "y", salt: "z" }));
  await assertFails(getDoc(doc(as("pend1"), "users/ani/private/keybackup")));
  await assertFails(getDoc(doc(as("admin1"), "users/ani/private/keybackup")));
});
test("grup: hanya anggota membaca; kunci terbungkus hanya untuk penerimanya", async () => {
  await assertFails(getDocs(collection(as("budi"), "rooms/r1/messages")));
  await assertSucceeds(setDoc(doc(as("budi"), "rooms/r1/members/budi"), { name: "Mawar", joinedAt: 1, readAt: 1 }));
  await assertFails(setDoc(doc(as("ani"), "rooms/r1/members/ani"), { name: "Ani", staff: true, joinedAt: 1 }));
  await assertSucceeds(setDoc(doc(as("budi"), "roomState/r1"), { v: 1, by: "budi", at: 1 }));
  await assertFails(setDoc(doc(as("ani"), "roomState/r1"), { v: 1, by: "ani", at: 1 }));
  await assertSucceeds(setDoc(doc(as("budi"), "rooms/r1/keys/budi"), { v: 1, ct: "x", iv: "y", by: "budi", byKid: "k", forKid: "k" }));
  await assertSucceeds(addDoc(collection(as("budi"), "rooms/r1/messages"), { sender: "budi", name: "Mawar", at: 2, ct: "x", iv: "y", v: 1, type: "text" }));
  await assertSucceeds(getDocs(collection(as("budi"), "rooms/r1/messages")));
  await assertFails(getDoc(doc(as("ani"), "rooms/r1/keys/budi")));
  // ani belum anggota: tidak bisa membaca atau meminta kunci
  await assertFails(setDoc(doc(as("ani"), "rooms/r1/requests/ani"), { kid: "k", at: 1 }));
  await assertSucceeds(setDoc(doc(as("ani"), "rooms/r1/members/ani"), { name: "Melati", joinedAt: 3, readAt: 3 }));
  await assertSucceeds(setDoc(doc(as("ani"), "rooms/r1/requests/ani"), { kid: "k", at: 3 }));
  await assertSucceeds(setDoc(doc(as("budi"), "rooms/r1/keys/ani"), { v: 1, ct: "x", iv: "y", by: "budi", byKid: "k", forKid: "k" }));
  await assertFails(setDoc(doc(as("ani"), "rooms/r1/keys/ani"), { v: 1, ct: "palsu", iv: "y", by: "budi", byKid: "k", forKid: "k" }));
});

test("konten: materi & sorotan terbuka publik (tautan dibagikan), hanya admin menulis", async () => {
  const guest = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(as("ani"), "content/c1")));
  await assertSucceeds(getDoc(doc(guest, "content/c1")));
  await assertSucceeds(getDoc(doc(guest, "highlights/h1")));
  await assertFails(getDoc(doc(guest, "faq/f1")));          // koleksi lain tetap perlu masuk
  await assertFails(getDoc(doc(guest, "users/ani")));
  await assertFails(setDoc(doc(as("pend1"), "content/c2"), { title: "x" }));
  await assertSucceeds(setDoc(doc(as("admin1"), "content/c2"), { title: "x" }));
  await assertSucceeds(setDoc(doc(as("admin1"), "highlights/h2"), { title: "x", active: true }));
  await assertFails(setDoc(doc(as("ani"), "highlights/h3"), { title: "x" }));
});
test("gambar publik: hanya admin mengunggah data URL gambar", async () => {
  const img = { data: "data:image/jpeg;base64,/9j/AAAA", w: 10, h: 10, by: "admin1", at: 1 };
  await assertSucceeds(setDoc(doc(as("admin1"), "pubmedia/p1"), img));
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), "pubmedia/p1")));
  await assertFails(setDoc(doc(as("ani"), "pubmedia/p2"), img));
  await assertFails(setDoc(doc(as("admin1"), "pubmedia/p3"), { ...img, data: "data:text/html;base64,PHNjcmlwdD4=" }));
});
test("penghitung dibaca/dibagikan: hanya bisa bertambah 1", async () => {
  const guest = env.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(guest, "contentStats/c1"), { reads: 1 }));
  await assertSucceeds(updateDoc(doc(guest, "contentStats/c1"), { reads: 2 }));
  await assertSucceeds(updateDoc(doc(as("ani"), "contentStats/c1"), { shares: 1 }));
  await assertFails(updateDoc(doc(as("ani"), "contentStats/c1"), { reads: 100 }));
  await assertFails(updateDoc(doc(as("ani"), "contentStats/c1"), { reads: 3, shares: 2 }));
  await assertFails(updateDoc(doc(as("ani"), "contentStats/c1"), { reads: 0 }));
  await assertFails(setDoc(doc(guest, "contentStats/c9"), { reads: 50 }));
  await assertFails(setDoc(doc(guest, "contentStats/c8"), { reads: 1, palsu: true }));
});
test("chat: edit 15 menit hanya isi sandi; hapus untuk semua; sematkan", async () => {
  const now = Date.now();
  const base = { from: "user", sender: "ani", at: now, ct: "c2FuZGk=", iv: "aXY=", ku: "k1", kc: "k2", cu: "pend1", type: "text" };
  const m = await addDoc(collection(as("ani"), "chats/ani/messages"), base);
  await assertSucceeds(updateDoc(doc(as("ani"), m.path), { ct: "YmFydQ==", iv: "aXYy", editedAt: now }));
  await assertFails(updateDoc(doc(as("pend1"), m.path), { ct: "cGFsc3U=", iv: "aXYz", editedAt: now }));   // bukan pengirim
  await assertFails(updateDoc(doc(as("ani"), m.path), { ct: "YmFydQ==", iv: "aXYy", editedAt: now, at: 5 })); // tidak boleh ubah lain
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "chats/ani/messages/lama"), { ...base, at: now - 3600e3 }));
  await assertFails(updateDoc(doc(as("ani"), "chats/ani/messages/lama"), { ct: "YmFydQ==", iv: "aXYy", editedAt: now })); // lewat 15 menit
  await assertSucceeds(updateDoc(doc(as("ani"), m.path), { type: "deleted", ct: "", iv: "", delAt: now }));
  for (const t of ["audio", "doc"]) await assertSucceeds(addDoc(collection(as("ani"), "chats/ani/messages"), { ...base, type: t, media: "m1" }));
  await assertSucceeds(setDoc(doc(as("ani"), "chats/ani"), { pins: ["a", "b"] }, { merge: true }));
  await assertFails(setDoc(doc(as("ani"), "chats/ani"), { pins: ["a", "b", "c", "d"] }, { merge: true }));
});
test("grup: sematan hanya moderator; preferensi chat (bintang/hapus untuk saya) privat", async () => {
  await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), "rooms/r2/members/pend1"), { name: "Pend", staff: true, joinedAt: 1 }); await setDoc(doc(c.firestore(), "rooms/r2/members/budi"), { name: "Mawar", joinedAt: 1 }); });
  await assertSucceeds(setDoc(doc(as("pend1"), "rooms/r2/state/pins"), { ids: ["m1"], by: "pend1", at: 1 }));
  await assertFails(setDoc(doc(as("budi"), "rooms/r2/state/pins"), { ids: ["m1"], by: "budi", at: 1 }));
  await assertSucceeds(getDoc(doc(as("budi"), "rooms/r2/state/pins")));
  await assertFails(getDoc(doc(as("ani"), "rooms/r2/state/pins")));
  await assertSucceeds(setDoc(doc(as("ani"), "users/ani/prefs/chat"), { hidden: { m1: 1 }, star: { m2: "c:ani" } }));
  await assertFails(getDoc(doc(as("pend1"), "users/ani/prefs/chat")));
  await assertFails(getDoc(doc(as("admin1"), "users/ani/prefs/chat")));
});
test("statistik agregat hanya dibaca admin", async () => {
  await assertSucceeds(setDoc(doc(as("ani"), "stats/ani"), { city: "Bandung" }));
  await assertFails(getDoc(doc(as("pend1"), "stats/ani")));
  await assertSucceeds(getDoc(doc(as("admin1"), "stats/ani")));
});

test("ringkasan chat: pendamping hanya melihat dampingannya", async () => {
  await assertSucceeds(setDoc(doc(as("ani"), "chats/ani"), { companionId: "pend1", lastAt: 1, lastFrom: "user", lastPreview: "halo", staffUnread: 1 }, { merge: true }));
  await assertSucceeds(getDocs(query(collection(as("pend1"), "chats"), where("companionId", "==", "pend1"))));
  await assertSucceeds(setDoc(doc(as("pend1"), "chats/ani"), { staffUnread: 0, staffReadAt: 2 }, { merge: true }));
  await assertFails(getDoc(doc(as("pend2"), "chats/ani")));
  await assertFails(setDoc(doc(as("pend2"), "chats/ani"), { staffUnread: 0 }, { merge: true }));
  await assertFails(setDoc(doc(as("ani"), "chats/ani"), { rahasia: "x" }, { merge: true }));
});

// ===================== Versi 6 =====================
const owned = (uid, col, id, data, ownerUid = uid) => { const d = as(uid), b = writeBatch(d); b.set(doc(d, "owners", id), { uid: ownerUid, col, at: 1 }); b.set(doc(d, col, id), data); return b.commit(); };
const fb = (o = {}) => ({ kind: "saran", text: "Tambah mode gelap", name: "", anon: true, at: 1, hidden: false, flags: 0, ...o });
const study = (o = {}) => ({ iid: "mauq-v1", iver: 1, answers: { m01: "6" }, score: 6, rid: "abc", demo: { umur: "25-34", gender: "", lama: "" }, at: 1, consent: true, ...o });
test("v6 rating: satu per akun, 1-5, hanya pemilik dan admin yang membaca", async () => {
  await assertSucceeds(setDoc(doc(as("ani"), "appRatings/ani"), { stars: 5, at: 1, first: 1 }));
  await assertSucceeds(setDoc(doc(as("ani"), "appRatings/ani"), { stars: 4, at: 2, first: 1 }));
  for (const s of [0, 6, 4.5, "5"]) await assertFails(setDoc(doc(as("ani"), "appRatings/ani"), { stars: s, at: 1 }));
  await assertFails(setDoc(doc(as("budi"), "appRatings/ani"), { stars: 1, at: 1 }));
  await assertFails(getDoc(doc(as("budi"), "appRatings/ani"))); await assertFails(getDocs(collection(as("pend1"), "appRatings"))); await assertSucceeds(getDocs(collection(as("admin1"), "appRatings")));
});
test("v6 masukan: anonim benar-benar tanpa uid, nama tidak bisa dipalsukan, pemilik bisa menarik", async () => {
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), "users/ani"), { displayName: "Mawar" }));
  await assertSucceeds(owned("ani", "feedback", "f1", fb()));
  await assertSucceeds(owned("ani", "feedback", "f2", fb({ anon: false, name: "Mawar" })));
  await assertFails(owned("ani", "feedback", "f3", fb({ anon: false, name: "Admin Temanii" })));
  await assertFails(owned("ani", "feedback", "f3", fb({ name: "Mawar" }))); await assertFails(owned("ani", "feedback", "f3", fb({ uid: "ani" })));
  await assertFails(owned("ani", "feedback", "f3", fb({ text: "x".repeat(1001) }))); await assertFails(owned("ani", "feedback", "f3", fb(), "budi"));
  await assertFails(setDoc(doc(as("ani"), "feedback/f3"), fb())); await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), "feedback/f3"), fb()));
  await assertSucceeds(getDocs(query(collection(as("budi"), "feedback"), where("hidden", "==", false), limit(60))));
  await assertFails(getDoc(doc(as("budi"), "owners/f1"))); await assertFails(getDoc(doc(as("admin1"), "owners/f1")));
  // orang lain tidak bisa mengaku pemilik masukan yang sudah ada
  await assertFails(setDoc(doc(as("budi"), "owners/f1"), { uid: "budi", col: "feedback", at: 1 })); await assertFails(deleteDoc(doc(as("budi"), "feedback/f1")));
  await assertSucceeds(updateDoc(doc(as("budi"), "feedback/f1"), { flags: increment(1) })); await assertFails(updateDoc(doc(as("budi"), "feedback/f1"), { flags: 99 })); await assertFails(updateDoc(doc(as("budi"), "feedback/f1"), { text: "diubah" }));
  await assertSucceeds(updateDoc(doc(as("admin1"), "feedback/f2"), { hidden: true, reply: "Terima kasih" })); await assertFails(updateDoc(doc(as("admin1"), "feedback/f2"), { text: "diubah admin" })); await assertFails(getDoc(doc(as("budi"), "feedback/f2")));
  const d = as("ani"), b = writeBatch(d); b.delete(doc(d, "feedback/f1")); b.delete(doc(d, "owners/f1")); await assertSucceeds(b.commit());
});
test("v6 data studi: wajib izin, tanpa uid, hanya admin membaca", async () => {
  for (const col of ["evaluations", "responses"]) {
    await assertSucceeds(owned("ani", col, col + "1", study())); await assertFails(owned("ani", col, col + "2", study({ consent: false }))); await assertFails(owned("ani", col, col + "2", study({ uid: "ani" }))); await assertFails(owned("ani", col, col + "2", study({ demo: { umur: "", hiv: "positif" } })));
    await assertFails(getDoc(doc(as("ani"), col, col + "1"))); await assertFails(getDocs(collection(as("pend1"), col))); await assertSucceeds(getDocs(collection(as("admin1"), col))); await assertFails(updateDoc(doc(as("admin1"), col, col + "1"), { score: 1 }));
    await assertFails(deleteDoc(doc(as("budi"), col, col + "1"))); await assertSucceeds(deleteDoc(doc(as("ani"), col, col + "1")));
  }
  await assertSucceeds(getDocs(query(collection(as("ani"), "owners"), where("uid", "==", "ani"))));
  await assertSucceeds(setDoc(doc(as("ani"), "users/ani/private/research"), { rid: "abc" })); await assertFails(getDoc(doc(as("admin1"), "users/ani/private/research")));
});
test("v6 instrumen: pengguna membaca, hanya admin mengubah; hasil pribadi tertutup dari admin", async () => {
  await assertSucceeds(setDoc(doc(as("admin1"), "instruments/i1"), { title: "Uji", active: true, items: [] })); await assertSucceeds(setDoc(doc(as("admin1"), "instruments/i1/versions/1"), { items: [] }));
  await assertSucceeds(getDoc(doc(as("ani"), "instruments/i1"))); await assertFails(setDoc(doc(as("pend1"), "instruments/i1"), { title: "x" })); await assertFails(getDoc(doc(as("ani"), "instruments/i1/versions/1")));
  await assertSucceeds(setDoc(doc(as("ani"), "users/ani/screenings/s9"), { type: "instrumen", iid: "i1", score: 3 })); await assertFails(getDoc(doc(as("admin1"), "users/ani/screenings/s9")));
});
test("v6 penghitung: hanya +1, aktif hanya setelah masuk, hanya admin membaca", async () => {
  const g = env.unauthenticatedContext().firestore(), inc = (o) => Object.fromEntries(o.map((k) => [k, increment(1)]));
  await assertSucceeds(setDoc(doc(g, "usage/2026-12-16"), inc(["visits", "v_web", "v_guest", "devices", "new_dev"]), { merge: true })); await assertSucceeds(setDoc(doc(g, "usage/2026-12-16"), inc(["visits", "v_pwa"]), { merge: true }));
  await assertFails(setDoc(doc(g, "usage/2026-12-16"), { visits: increment(50) }, { merge: true })); await assertFails(setDoc(doc(g, "usage/2026-12-16"), { visits: 0 }, { merge: true })); await assertFails(setDoc(doc(g, "usage/2026-12-16"), inc(["active"]), { merge: true }));
  await assertSucceeds(setDoc(doc(as("ani"), "usage/2026-12-16"), inc(["active"]), { merge: true })); await assertSucceeds(setDoc(doc(as("ani"), "usage/2026-12"), inc(["active"]), { merge: true })); await assertFails(setDoc(doc(as("ani"), "usage/apa-saja"), inc(["active"]), { merge: true }));
  await assertFails(setDoc(doc(as("ani"), "usage/2026-12-16"), { uid: "ani" }, { merge: true })); await assertFails(getDoc(doc(as("ani"), "usage/2026-12-16"))); await assertSucceeds(getDocs(collection(as("admin1"), "usage")));
  await assertSucceeds(setDoc(doc(as("ani"), "instrumentStats/i1"), inc(["done", "shared"]), { merge: true })); await assertFails(setDoc(doc(as("ani"), "instrumentStats/i1"), { done: increment(2) }, { merge: true })); await assertFails(getDoc(doc(as("ani"), "instrumentStats/i1")));
});
test("v6 direktori & pengaturan: paket terbitan, status LEN, rata-rata rating", async () => {
  await assertSucceeds(setDoc(doc(as("admin1"), "servicePacks/p0"), { items: [] })); await assertSucceeds(getDocs(collection(as("ani"), "servicePacks"))); await assertFails(setDoc(doc(as("pend1"), "servicePacks/p0"), { items: [] }));
  await assertSucceeds(setDoc(doc(as("admin1"), "settings/len"), { text: "x" })); await assertSucceeds(getDoc(doc(as("ani"), "settings/len"))); await assertFails(setDoc(doc(as("ani"), "settings/appstats"), { avg: 5 })); await assertFails(getDoc(doc(as("ani"), "settings/rahasia")));
  await assertSucceeds(setDoc(doc(as("admin1"), "pubmedia/a1"), { data: "data:audio/mpeg;base64,AAAA", by: "admin1", at: 1 })); await assertFails(setDoc(doc(as("dok"), "pubmedia/a2"), { data: "data:audio/mpeg;base64,AAAA", by: "dok", at: 1 }));
});
test("v6 push: hanya milik sendiri dan hanya ke penyedia push resmi", async () => {
  const sub = (o = {}) => ({ uid: "ani", endpoint: "https://fcm.googleapis.com/fcm/send/abc", mins: [480, 510], off: 480, next: 5, once: [], at: 1, ...o });
  await assertSucceeds(setDoc(doc(as("ani"), "pushSubs/p1"), sub())); for (const e of ["https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-sg2p.notify.windows.com/w/?token=x"]) await assertSucceeds(setDoc(doc(as("ani"), "pushSubs/p1"), sub({ endpoint: e })));
  for (const e of ["https://jahat.example/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.jahat.example/x", "https://jahat.example/?https://fcm.googleapis.com/"]) await assertFails(setDoc(doc(as("ani"), "pushSubs/p1"), sub({ endpoint: e })));
  await assertFails(setDoc(doc(as("budi"), "pushSubs/p1"), sub({ uid: "budi" }))); await assertFails(getDoc(doc(as("budi"), "pushSubs/p1"))); await assertFails(getDoc(doc(as("admin1"), "pushSubs/p1"))); await assertFails(setDoc(doc(as("ani"), "pushSubs/p2"), sub({ obat: "ARV" }))); await assertSucceeds(deleteDoc(doc(as("ani"), "pushSubs/p1")));
});

// ===================== v7: diagnosis, hasil ukur, rencana aksi =====================
test("diagnosis dan hasil ukur hanya terbuka bagi pendamping bila diizinkan", async () => {
  await assertSucceeds(setDoc(doc(as("ani"), "users/ani/conditions/tb"), { stage: "so", active: true })); await assertSucceeds(setDoc(doc(as("ani"), "users/ani/measures/m1"), { t: "td", s: 150, d: 95 })); await assertSucceeds(setDoc(doc(as("ani"), "users/ani/plans/aksi"), { habits: ["gerak"] }));
  for (const c of ["conditions/tb", "measures/m1", "plans/aksi"]) { await assertFails(getDoc(doc(as("pend1"), "users/ani/" + c))); await assertFails(getDoc(doc(as("admin1"), "users/ani/" + c))); await assertFails(getDoc(doc(as("budi"), "users/ani/" + c))); }
  await assertSucceeds(updateDoc(doc(as("ani"), "users/ani"), { share: { adherence: true, lab: false, conditions: true, measures: true } }));
  await assertSucceeds(getDoc(doc(as("pend1"), "users/ani/conditions/tb"))); await assertSucceeds(getDoc(doc(as("pend1"), "users/ani/measures/m1")));
  await assertFails(getDoc(doc(as("pend1"), "users/ani/plans/aksi"))); await assertFails(getDoc(doc(as("pend2"), "users/ani/conditions/tb"))); await assertFails(getDoc(doc(as("admin1"), "users/ani/conditions/tb")));
  await assertFails(setDoc(doc(as("pend1"), "users/ani/conditions/tb"), { stage: "ro" })); await assertFails(setDoc(doc(as("pend1"), "users/ani/measures/m2"), { t: "td", by: "pend1" }));
  await assertSucceeds(updateDoc(doc(as("ani"), "users/ani"), { share: { adherence: true, lab: false } })); await assertFails(getDoc(doc(as("pend1"), "users/ani/conditions/tb")));
});
test("pengingat terjadwal: maksimal 40 tanggal", async () => {
  const sub = (n) => ({ uid: "ani", endpoint: "https://fcm.googleapis.com/fcm/send/v7", mins: [], off: 480, next: 5, once: Array.from({ length: n }, (_, i) => i + 1), at: 1 });
  await assertSucceeds(setDoc(doc(as("ani"), "pushSubs/v7"), sub(40))); await assertFails(setDoc(doc(as("ani"), "pushSubs/v7"), sub(41)));
});

// ===================== Versi 8: layanan kesehatan, izin akses, penilaian, pendamping, pengumuman =====================
async function seedV8() {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const u of ["kepala", "resep", "dokA", "pasien", "lain", "dokB"]) await setDoc(doc(db, "users/" + u), { role: "user", alias: u });
    await setDoc(doc(db, "facilities/fasA"), { name: "Klinik A", active: true, owner: "kepala" });
    await setDoc(doc(db, "facilities/fasB"), { name: "Klinik B", active: true, owner: "dokB" });
    await setDoc(doc(db, "facStaff/kepala"), { fid: "fasA", role: "pengelola", name: "Kepala", active: true, at: 1, by: "admin1" });
    await setDoc(doc(db, "facStaff/dokB"), { fid: "fasB", role: "dokter", name: "dr B", active: true, at: 1, by: "admin1" });
    await setDoc(doc(db, "companions/pend2"), { name: "Pend 2", listed: true, online: true });
  });
}
const vcode = (o = {}) => ({ uid: "pasien", fid: null, bookingId: null, scopes: ["identitas", "obat"], profile: { name: "Mawar", birthDate: "1990-01-01" }, at: now(), expires: now() + 86400e3, usedBy: null, usedFid: null, usedAt: 0, ...o });

test("v8 layanan: pengelola mengundang, petugas bergabung dengan kode (tidak bisa memilih layanan/peran sendiri)", async () => {
  await seedV8();
  await assertFails(setDoc(doc(as("resep"), "facStaff/resep"), { fid: "fasA", role: "pengelola", name: "x", active: true, at: 1 }));
  await assertFails(setDoc(doc(as("dokA"), "facInvites/INVXXXX1"), { fid: "fasA", role: "dokter", by: "dokA", at: 1, expires: now() + 86400e3, usedBy: null }));
  await assertSucceeds(setDoc(doc(as("kepala"), "facInvites/INVRESEP"), { fid: "fasA", role: "resepsionis", by: "kepala", at: 1, expires: now() + 86400e3, usedBy: null }));
  await assertSucceeds(setDoc(doc(as("kepala"), "facInvites/INVDOKTR"), { fid: "fasA", role: "dokter", by: "kepala", at: 1, expires: now() + 86400e3, usedBy: null }));
  // bergabung dengan peran lain dari undangan: ditolak
  const R0 = as("resep"); let b = writeBatch(R0);
  b.set(doc(R0, "facStaff/resep"), { fid: "fasA", role: "dokter", name: "R", active: true, at: 1, invite: "INVRESEP" });
  b.update(doc(R0, "facInvites/INVRESEP"), { usedBy: "resep", usedAt: 1 });
  await assertFails(b.commit());
  for (const [u, c, role] of [["resep", "INVRESEP", "resepsionis"], ["dokA", "INVDOKTR", "dokter"]]) {
    const d = as(u); b = writeBatch(d);
    b.set(doc(d, "facStaff/" + u), { fid: "fasA", role, name: u, active: true, at: 1, invite: c });
    b.update(doc(d, "facInvites/" + c), { usedBy: u, usedAt: 1 });
    await assertSucceeds(b.commit());
  }
  // undangan sekali pakai
  const d = as("lain"); b = writeBatch(d);
  b.set(doc(d, "facStaff/lain"), { fid: "fasA", role: "dokter", name: "L", active: true, at: 1, invite: "INVDOKTR" });
  b.update(doc(d, "facInvites/INVDOKTR"), { usedBy: "lain", usedAt: 1 });
  await assertFails(b.commit());
  await assertFails(updateDoc(doc(as("resep"), "facStaff/resep"), { role: "pengelola" }));
  await assertSucceeds(getDocs(query(collection(as("kepala"), "facStaff"), where("fid", "==", "fasA"))));
  await assertFails(getDocs(query(collection(as("dokB"), "facStaff"), where("fid", "==", "fasA"))));
  await assertFails(updateDoc(doc(as("dokA"), "facilities/fasA"), { hours: "08-16" }));
  await assertSucceeds(updateDoc(doc(as("kepala"), "facilities/fasA"), { hours: "08-16" }));
});

test("v8 kode kunjungan & izin: petugas menerima pasien; pendaftaran hanya identitas; data HIV tidak bocor", async () => {
  const P = as("pasien");
  await assertFails(setDoc(doc(P, "visitCodes/ABCDEFGH"), vcode({ uid: "lain" })));
  await assertSucceeds(setDoc(doc(P, "visitCodes/ABCDEFGH"), vcode()));
  await assertSucceeds(setDoc(doc(P, "visitCodes/ABCDEFGH/clinical/summary"), { meds: [{ name: "Amlodipin" }], at: 1 }));
  await assertFails(getDoc(doc(as("lain"), "visitCodes/ABCDEFGH")));              // bukan petugas
  await assertSucceeds(getDoc(doc(as("resep"), "visitCodes/ABCDEFGH")));          // petugas pendaftaran: identitas
  await assertFails(getDoc(doc(as("resep"), "visitCodes/ABCDEFGH/clinical/summary")));
  await assertSucceeds(getDoc(doc(as("dokA"), "visitCodes/ABCDEFGH/clinical/summary")));
  // izin harus sama persis dengan pilihan pasien di kode
  const R = as("resep");
  let b = writeBatch(R);
  b.update(doc(R, "visitCodes/ABCDEFGH"), { usedBy: "resep", usedFid: "fasA", usedAt: 1 });
  b.set(doc(R, "consents/pasien_fasA"), { uid: "pasien", fid: "fasA", facName: "Klinik A", scopes: ["identitas", "obat", "hiv"], profile: vcode().profile, via: "ABCDEFGH", active: true, until: 0, at: 1, by: "resep" });
  await assertFails(b.commit());
  b = writeBatch(R);
  b.update(doc(R, "visitCodes/ABCDEFGH"), { usedBy: "resep", usedFid: "fasA", usedAt: 1 });
  b.set(doc(R, "consents/pasien_fasA"), { uid: "pasien", fid: "fasA", facName: "Klinik A", scopes: ["identitas", "obat"], profile: vcode().profile, via: "ABCDEFGH", active: true, until: 0, at: 1, by: "resep" });
  b.set(doc(collection(R, "bookings")), { uid: "pasien", companionId: null, facilityId: "fasA", serviceName: "Klinik A", serviceId: "", purpose: "kunjungan", date: "2026-12-19", slotLabel: "Datang langsung", code: "ABCDEFGH", status: "hadir", walkin: true, queueNo: 1, arrivedAt: 1, at: 1, by: "resep", handledBy: "resep", handledAt: 1 });
  await assertSucceeds(b.commit());
  // layanan lain tidak bisa memakai izin/kode ini
  await assertFails(getDoc(doc(as("dokB"), "consents/pasien_fasA")));
  await assertFails(getDoc(doc(as("dokB"), "visitCodes/ABCDEFGH")));
  await assertSucceeds(getDocs(query(collection(as("resep"), "consents"), where("fid", "==", "fasA"), where("active", "==", true))));
  await assertSucceeds(setDoc(doc(P, "consents/pasien_fasA/clinical/summary"), { meds: [], at: 2 }));
  await assertFails(getDoc(doc(as("resep"), "consents/pasien_fasA/clinical/summary")));
  await assertSucceeds(getDoc(doc(as("dokA"), "consents/pasien_fasA/clinical/summary")));
  // kode janji untuk layanan B tidak bisa dibaca layanan A
  await assertSucceeds(setDoc(doc(P, "visitCodes/BBBBCCCC"), vcode({ fid: "fasB" })));
  await assertFails(getDoc(doc(as("resep"), "visitCodes/BBBBCCCC")));
  await assertSucceeds(getDoc(doc(as("dokB"), "visitCodes/BBBBCCCC")));
  // admin tetap tidak membuka ringkasan kesehatan
  await assertFails(getDoc(doc(as("admin1"), "consents/pasien_fasA/clinical/summary")));
});

test("v8 catatan pemeriksaan: hanya tenaga kesehatan berizin; pasien mencabut izin", async () => {
  const rec = (o = {}) => ({ fid: "fasA", facName: "Klinik A", by: "dokA", byName: "dr A", byRole: "dokter", at: now(), date: "2026-12-19", complaint: "batuk", rx: [{ name: "Parasetamol", times: ["07:00"] }], accepted: null, status: "final", ...o });
  await assertFails(addDoc(collection(as("resep"), "users/pasien/records"), rec({ by: "resep" })));
  await assertFails(addDoc(collection(as("dokB"), "users/pasien/records"), rec({ fid: "fasB", by: "dokB" })));
  const r = await assertSucceeds(addDoc(collection(as("dokA"), "users/pasien/records"), rec()));
  await assertSucceeds(getDocs(query(collection(as("dokA"), "users/pasien/records"), where("fid", "==", "fasA"))));
  await assertFails(getDocs(collection(as("dokA"), "users/pasien/records")));      // tanpa izin "riwayat"
  await assertFails(getDoc(doc(as("admin1"), "users/pasien/records/" + r.id)));
  await assertSucceeds(updateDoc(doc(as("dokA"), "users/pasien/records/" + r.id), { complaint: "batuk 2 minggu" }));
  await assertFails(updateDoc(doc(as("dokA"), "users/pasien/records/" + r.id), { accepted: { at: 1 } }));
  await assertSucceeds(updateDoc(doc(as("pasien"), "users/pasien/records/" + r.id), { accepted: { at: 1 } }));
  await assertFails(getDoc(doc(as("dokA"), "users/pasien/meds/m1")));              // data mentah lain tetap tertutup
  // pasien mencabut izin
  await assertSucceeds(updateDoc(doc(as("pasien"), "consents/pasien_fasA"), { active: false, scopes: ["identitas"], updAt: 1 }));
  await assertFails(getDoc(doc(as("dokA"), "users/pasien/records/" + r.id)));
  await assertFails(addDoc(collection(as("dokA"), "users/pasien/records"), rec()));
  await assertFails(updateDoc(doc(as("dokA"), "consents/pasien_fasA"), { active: true }));
});

test("v8 antrean: pasien mendaftar; petugas layanan mengelola; layanan lain tidak melihat", async () => {
  const P = as("pasien");
  const ref = doc(collection(P, "bookings"));
  await assertSucceeds(setDoc(ref, { uid: "pasien", companionId: null, facilityId: "fasA", serviceId: "", serviceName: "Klinik A", purpose: "kunjungan", date: "2026-12-20", slotLabel: "08.00", code: "QQQQRRRR", queueNo: 2, status: "baru", at: 1 }));
  await assertFails(setDoc(doc(collection(P, "bookings")), { uid: "pasien", facilityId: "tidakada", status: "baru", at: 1 }));
  await assertSucceeds(setDoc(doc(P, "facilities/fasA/days/2026-12-20"), { n: 1 }));
  await assertSucceeds(updateDoc(doc(P, "facilities/fasA/days/2026-12-20"), { n: 2 }));
  await assertFails(updateDoc(doc(P, "facilities/fasA/days/2026-12-20"), { n: 10 }));
  await assertSucceeds(getDocs(query(collection(as("resep"), "bookings"), where("facilityId", "==", "fasA"), where("date", "==", "2026-12-20"))));
  await assertFails(getDocs(query(collection(as("dokB"), "bookings"), where("facilityId", "==", "fasA"))));
  await assertSucceeds(updateDoc(doc(as("resep"), "bookings/" + ref.id), { status: "dikonfirmasi", handledBy: "resep", handledAt: 1 }));
  await assertFails(updateDoc(doc(as("resep"), "bookings/" + ref.id), { uid: "lain" }));
  await assertFails(updateDoc(doc(P, "bookings/" + ref.id), { status: "selesai" }));
  await assertSucceeds(updateDoc(doc(as("dokA"), "bookings/" + ref.id), { status: "selesai", handledBy: "dokA", handledAt: 2, staffUid: "dokA", staffName: "dr A" }));
  // penilaian setelah selesai: publik dengan nama samaran; saran pribadi hanya untuk layanan & admin
  const rt = { targetType: "fac", targetId: "fasA", targetName: "Klinik A", staffUid: "dokA", staffName: "dr A", staffStars: 5, stars: 4, tags: ["Ramah"], text: "Baik", alias: "Mawar", at: 1, hidden: false };
  await assertFails(setDoc(doc(as("lain"), "ratings/b_" + ref.id), rt));
  await assertFails(setDoc(doc(P, "ratings/b_" + ref.id), { ...rt, staffUid: "resep" }));
  await assertSucceeds(setDoc(doc(P, "ratings/b_" + ref.id), rt));
  await assertSucceeds(setDoc(doc(P, "ratingNotes/b_" + ref.id), { targetType: "fac", targetId: "fasA", text: "Ruang tunggu panas", at: 1 }));
  await assertSucceeds(updateDoc(doc(P, "bookings/" + ref.id), { rated: true }));
  await assertSucceeds(getDocs(query(collection(as("lain"), "ratings"), where("targetId", "==", "fasA"), where("hidden", "==", false))));
  await assertFails(getDoc(doc(as("lain"), "ratingNotes/b_" + ref.id)));
  await assertSucceeds(getDoc(doc(as("resep"), "ratingNotes/b_" + ref.id)));
  await assertFails(updateDoc(doc(as("resep"), "ratings/b_" + ref.id), { reply: "Terima kasih", replyAt: 1 }));   // hanya pengelola
  await assertSucceeds(updateDoc(doc(as("kepala"), "ratings/b_" + ref.id), { reply: "Terima kasih", replyAt: 1 }));
  await assertFails(updateDoc(doc(as("kepala"), "ratings/b_" + ref.id), { hidden: true }));
  await assertSucceeds(updateDoc(doc(as("admin1"), "ratings/b_" + ref.id), { hidden: true, hiddenBy: "admin1" }));
  await assertFails(getDoc(doc(as("lain"), "ratings/b_" + ref.id)));
});

test("v8 pendamping: daftar dipilih; diterima pendamping; dinilai dampingannya", async () => {
  const P = as("pasien");
  await assertFails(setDoc(doc(P, "companionRequests/pasien"), { uid: "pasien", alias: "Mawar", companionId: "pend1", status: "baru", at: 1 })); // tidak terdaftar di daftar
  await assertSucceeds(setDoc(doc(P, "companionRequests/pasien"), { uid: "pasien", alias: "Mawar", companionId: "pend2", companionName: "Pend 2", note: "", status: "baru", at: 1 }));
  await assertFails(updateDoc(doc(P, "companionRequests/pasien"), { status: "diterima" }));
  await assertFails(updateDoc(doc(as("pend1"), "companionRequests/pasien"), { status: "diterima", decidedAt: 1 }));
  await assertSucceeds(updateDoc(doc(as("pend2"), "companionRequests/pasien"), { status: "diterima", decidedAt: 1 }));
  await assertSucceeds(updateDoc(doc(P, "users/pasien"), { companionId: "pend2" }));
  await assertFails(updateDoc(doc(as("pend2"), "companions/pend2"), { quota: 99 }));
  await assertSucceeds(updateDoc(doc(as("pend2"), "companions/pend2"), { online: true, lastSeen: 1 }));
  const rt = { targetType: "comp", targetId: "pend2", targetName: "Pend 2", stars: 5, tags: [], text: "", alias: "Mawar", at: 1, hidden: false };
  await assertFails(setDoc(doc(P, "ratings/c_pend2_lain"), rt));
  await assertFails(setDoc(doc(as("lain"), "ratings/c_pend2_lain"), rt));
  await assertSucceeds(setDoc(doc(P, "ratings/c_pend2_pasien"), rt));
  await assertSucceeds(setDoc(doc(P, "ratings/c_pend2_pasien"), { ...rt, stars: 4 }));
  await assertSucceeds(updateDoc(doc(as("pend2"), "ratings/c_pend2_pasien"), { reply: "Semangat", replyAt: 1 }));
  // pendaftaran pendamping tidak bisa menyetujui diri sendiri
  await assertSucceeds(setDoc(doc(as("lain"), "companionApps/lain"), { status: "review", name: "L" }));
  await assertFails(updateDoc(doc(as("lain"), "companionApps/lain"), { status: "approved" }));
  await assertFails(setDoc(doc(as("lain"), "companions/lain"), { name: "L", listed: true }));
});

test("v8 pengumuman & push: hanya admin menulis; perangkat tidak bisa mengisi kotak masuknya sendiri", async () => {
  await assertFails(setDoc(doc(as("ani"), "announcements/a1"), { title: "x" }));
  await assertSucceeds(setDoc(doc(as("admin1"), "announcements/a1"), { title: "Info", status: "draft" }));
  await assertSucceeds(getDoc(doc(as("ani"), "announcements/a1")));
  const sub = { uid: "ani", endpoint: "https://fcm.googleapis.com/fcm/send/abc", mins: [], off: 420, next: 0, once: [], role: "user", roles: ["user"], city: "denpasar", topics: [], lang: "id", upd: 1 };
  await assertSucceeds(setDoc(doc(as("ani"), "pushSubs/aaaa"), { ...sub, at: 1, annSeen: 1, inbox: [] }));
  await assertFails(setDoc(doc(as("ani"), "pushSubs/aaaa"), { ...sub, inbox: [{ kind: "chat" }] }, { merge: true }));
  await assertSucceeds(setDoc(doc(as("ani"), "pushSubs/aaaa"), { ...sub, upd: 2 }, { merge: true }));
  await assertFails(setDoc(doc(as("ani"), "pushSubs/bbbb"), { ...sub, endpoint: "https://evil.example.com/x" }));
});
