// Enkripsi end-to-end (E2EE) dengan WebCrypto.
// - Setiap akun punya pasangan kunci identitas ECDH P-256. Kunci privat hanya ada di perangkat
//   (IndexedDB) dan di cadangan yang dienkripsi dengan PIN (PBKDF2-SHA256, 600.000 putaran + AES-GCM).
// - Chat pendamping: kunci percakapan = HKDF(ECDH(privat saya, publik lawan)). Server hanya melihat sandi.
// - Grup komunitas: satu kunci acak AES-256 per ruang, dibagikan ke tiap anggota & moderator
//   dengan membungkusnya memakai kunci ECDH antara pemberi dan penerima.
import { db, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, limit } from "./firebase.js";
import { modal, toast, esc } from "./ui.js";

const subtle = crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (buf) => { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const ECDH = { name: "ECDH", namedCurve: "P-256" };
const ITER = 600000;

// ---------- penyimpanan lokal (IndexedDB) ----------
function idb() {
  return new Promise((res, rej) => { const r = indexedDB.open("catatan-k", 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function idbGet(k) { const d = await idb(); return new Promise((res) => { const t = d.transaction("k").objectStore("k").get(k); t.onsuccess = () => res(t.result || null); t.onerror = () => res(null); }); }
async function idbSet(k, v) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction("k", "readwrite"); t.objectStore("k").put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
async function idbDel(k) { const d = await idb(); return new Promise((res) => { const t = d.transaction("k", "readwrite"); t.objectStore("k").delete(k); t.oncomplete = res; t.onerror = res; }); }

// ---------- status kunci ----------
const S = { uid: null, ring: null, privs: new Map(), pubCache: new Map(), pairCache: new Map(), roomCache: new Map() };
// ring = { current: keyId, keys: { keyId: { priv: jwk, pub: jwk } } }
export const myKeyId = () => S.ring?.current || null;
export const keysReady = () => !!S.ring && S.uid != null;

async function loadRing(uid, ring) {
  S.uid = uid; S.ring = ring; S.privs.clear(); S.pairCache.clear(); S.roomCache.clear();
  for (const [id, k] of Object.entries(ring.keys)) S.privs.set(id, await subtle.importKey("jwk", k.priv, ECDH, false, ["deriveBits"]));
}
const newKeyId = () => b64(rand(6)).replace(/[+/=]/g, "").slice(0, 8);

async function pinKey(pin, salt) {
  const base = await subtle.importKey("raw", enc.encode(String(pin)), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const backupRef = (uid) => doc(db, "users", uid, "private", "keybackup");
const pubRef = (uid) => doc(db, "keys", uid);

async function saveBackup(uid, ring, pin) {
  const salt = rand(16), iv = rand(12), k = await pinKey(pin + ":" + uid, salt);
  const ct = await subtle.encrypt({ name: "AES-GCM", iv }, k, enc.encode(JSON.stringify(ring)));
  await setDoc(backupRef(uid), { v: 1, alg: "PBKDF2-SHA256/AES-GCM", iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct), at: Date.now() });
}
async function openBackup(uid, data, pin) {
  const k = await pinKey(pin + ":" + uid, unb64(data.salt));
  const pt = await subtle.decrypt({ name: "AES-GCM", iv: unb64(data.iv) }, k, unb64(data.ct));
  return JSON.parse(dec.decode(pt));
}
async function publish(uid, ring) {
  const pubs = Object.fromEntries(Object.entries(ring.keys).map(([id, k]) => [id, k.pub]));
  await setDoc(pubRef(uid), { current: ring.current, pubs, at: Date.now() }, { merge: true });
}

/**
 * Pastikan kunci tersedia setelah masuk/daftar (PIN sudah diketahui).
 * Urutan: kunci lokal → cadangan di server (dibuka dengan PIN) → buat kunci baru.
 */
export async function unlockKeys(uid, pin) {
  const local = await idbGet("ring:" + uid);
  if (local) { await loadRing(uid, local); await publish(uid, local).catch(() => {}); return "local"; }
  const snap = await getDoc(backupRef(uid)).catch(() => null);
  if (snap?.exists()) {
    try { const ring = await openBackup(uid, snap.data(), pin); await idbSet("ring:" + uid, ring); await loadRing(uid, ring); await publish(uid, ring).catch(() => {}); return "restored"; }
    catch { /* PIN berbeda dari saat cadangan dibuat: buat kunci baru, riwayat lama tidak terbaca */ }
  }
  const ring = { current: null, keys: { ...(local?.keys || {}) } };
  const kp = await subtle.generateKey(ECDH, true, ["deriveBits"]);
  const id = newKeyId();
  ring.keys[id] = { priv: await subtle.exportKey("jwk", kp.privateKey), pub: await subtle.exportKey("jwk", kp.publicKey) };
  ring.current = id;
  await idbSet("ring:" + uid, ring); await loadRing(uid, ring);
  await publish(uid, ring); await saveBackup(uid, ring, pin);
  return "created";
}
/** Muat kunci dari perangkat tanpa PIN (sesi yang masih tersimpan). */
export async function loadLocalKeys(uid) {
  if (S.uid === uid && S.ring) return true;
  const local = await idbGet("ring:" + uid); if (!local) return false;
  await loadRing(uid, local); return true;
}
/** Bila kunci belum ada di perangkat (mis. data browser dihapus), minta PIN sekali. */
export async function ensureKeys(uid, verifyPin) {
  if (await loadLocalKeys(uid)) return true;
  const v = await modal(`<form class="stack"><h2>Buka pesan terenkripsi</h2><p class="small muted">Pesanmu dienkripsi end-to-end. Masukkan PIN untuk memulihkan kunci di perangkat ini.</p>
    <input class="in" name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" placeholder="PIN 6 angka" required><button class="btn" data-val="__form">Buka</button></form>`);
  if (!v?.pin) return false;
  try { await verifyPin(v.pin); } catch { toast("PIN salah."); return false; }
  await unlockKeys(uid, v.pin); return true;
}
/** Setelah PIN diganti: cadangan dienkripsi ulang dengan PIN baru. */
export async function rebackup(uid, newPin) { if (S.ring) await saveBackup(uid, S.ring, newPin); }
export async function forgetLocalKeys(uid) { await idbDel("ring:" + uid); if (S.uid === uid) { S.uid = null; S.ring = null; S.privs.clear(); S.pairCache.clear(); S.roomCache.clear(); } }
export async function deleteServerKeys(uid) { await deleteDoc(backupRef(uid)).catch(() => {}); await deleteDoc(pubRef(uid)).catch(() => {}); }

// ---------- kunci publik orang lain ----------
async function peerPub(uid, keyId) {
  const ck = uid + "/" + (keyId || "current");
  if (S.pubCache.has(ck)) return S.pubCache.get(ck);
  const snap = await getDoc(pubRef(uid)); if (!snap.exists()) return null;
  const d = snap.data(); const id = keyId || d.current; const jwk = d.pubs?.[id]; if (!jwk) return null;
  const out = { id, key: await subtle.importKey("jwk", jwk, ECDH, false, []) };
  S.pubCache.set(ck, out); if (!keyId) S.pubCache.set(uid + "/" + id, out);
  return out;
}
export const peerHasKey = async (uid) => !!(await peerPub(uid).catch(() => null));
export const clearPeerCache = (uid) => { for (const k of [...S.pubCache.keys()]) if (k.startsWith(uid + "/")) S.pubCache.delete(k); };

async function derive(myId, peerUid, peerId, label) {
  const ck = [myId, peerUid, peerId, label].join("|");
  if (S.pairCache.has(ck)) return S.pairCache.get(ck);
  const priv = S.privs.get(myId); if (!priv) throw new Error("no-private-key");
  const pub = await peerPub(peerUid, peerId); if (!pub) throw new Error("no-peer-key");
  const bits = await subtle.deriveBits({ name: "ECDH", public: pub.key }, priv, 256);
  const hk = await subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  const key = await subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("temanii-e2ee-v1"), info: enc.encode(label) }, hk, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  S.pairCache.set(ck, key); return key;
}

// ---------- enkripsi isi ----------
export async function seal(key, obj) {
  const iv = rand(12); const ct = await subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj)));
  return { ct: b64(ct), iv: b64(iv) };
}
export async function open(key, ct, iv) { return JSON.parse(dec.decode(await subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ct)))); }
export async function sealBytes(key, bytes) { const iv = rand(12); return { ct: b64(await subtle.encrypt({ name: "AES-GCM", iv }, key, bytes)), iv: b64(iv) }; }
export async function openBytes(key, ct, iv) { return new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, key, unb64(ct))); }

// ---------- chat pengguna ↔ pendamping ----------
// Label HKDF memuat uid pengguna (pemilik percakapan) agar kunci khas per percakapan.
/** Kunci untuk MENULIS ke percakapan milik userUid dengan lawan peerUid. Mengembalikan {key, ku, kc, cu}. */
export async function chatKeyForSend(userUid, peerUid, iAmUser, label = "chat:" + userUid) {
  const mine = myKeyId(); const peer = await peerPub(peerUid); if (!peer) throw new Error("no-peer-key");
  const key = await derive(mine, peerUid, peer.id, label);
  return iAmUser ? { key, ku: mine, kc: peer.id, cu: peerUid } : { key, ku: peer.id, kc: mine, cu: uidSelf() };
}
/** Kunci untuk MEMBACA pesan m di percakapan milik userUid. */
export async function chatKeyForMsg(userUid, m, label = "chat:" + userUid) {
  const iAmUser = S.uid === userUid;
  const myId = iAmUser ? m.ku : m.kc; const peerUid = iAmUser ? m.cu : userUid; const peerId = iAmUser ? m.kc : m.ku;
  return derive(myId, peerUid, peerId, label);
}

// ---------- kunci dokumen (dokumen verifikasi mitra) ----------
/** Bungkus kunci acak `raw` untuk pengguna peerUid (ECDH + HKDF). Bisa untuk diri sendiri (peerUid = saya). */
export async function wrapKeyFor(peerUid, label, raw) {
  const mine = myKeyId(); if (!mine) throw new Error("no-private-key");
  const peer = peerUid === S.uid ? { id: mine } : await peerPub(peerUid); if (!peer) throw new Error("no-peer-key");
  const k = await derive(mine, peerUid, peer.id, label);
  const { ct, iv } = await seal(k, { k: b64(raw) });
  return { ct, iv, kid: mine, pkid: peer.id };
}
/** Buka kunci yang dibungkus pemilik ownerUid untuk saya (w dari wrapKeyFor). */
export async function unwrapKey(ownerUid, w, label) {
  const k = await derive(w.pkid, ownerUid, w.kid, label);
  return unb64((await open(k, w.ct, w.iv)).k);
}
const uidSelf = () => S.uid;

// ---------- kunci grup ----------
const roomState = (rid) => doc(db, "roomState", rid);
const roomKeyRef = (rid, uid) => doc(db, "rooms", rid, "keys", uid);
const reqCol = (rid) => collection(db, "rooms", rid, "requests");

/** Ambil kunci ruang untuk saya. null jika belum dibagikan. */
export async function roomKey(rid) {
  if (S.roomCache.has(rid)) return S.roomCache.get(rid);
  const snap = await getDoc(roomKeyRef(rid, S.uid)).catch(() => null);
  if (!snap?.exists()) return null;
  const d = snap.data();
  if (!S.privs.has(d.forKid)) return null; // dibungkus untuk kunci lama yang sudah hilang
  const wrapKey = await derive(d.forKid, d.by, d.byKid, "room:" + rid + ":" + d.v);
  const raw = await openBytes(wrapKey, d.ct, d.iv);
  const out = { v: d.v, key: await subtle.importKey("raw", raw, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]) };
  S.roomCache.set(rid, out); return out;
}
async function wrapFor(rid, rk, uid, forKid) {
  const peer = await peerPub(uid, forKid); if (!peer) return false;
  const wrapKey = await derive(myKeyId(), uid, peer.id, "room:" + rid + ":" + rk.v);
  const raw = new Uint8Array(await subtle.exportKey("raw", rk.key));
  const { ct, iv } = await sealBytes(wrapKey, raw);
  await setDoc(roomKeyRef(rid, uid), { v: rk.v, ct, iv, by: S.uid, byKid: myKeyId(), forKid: peer.id, at: Date.now() });
  return true;
}
/** Masuk ruang: buat kunci jika ruang baru, atau minta kunci dari anggota yang sudah punya. */
export async function joinRoomKey(rid) {
  let rk = await roomKey(rid); if (rk) return rk;
  const st = await getDoc(roomState(rid)).catch(() => null);
  if (!st?.exists()) {
    try {
      await setDoc(roomState(rid), { v: 1, by: S.uid, at: Date.now() });
      const key = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
      rk = { v: 1, key }; await wrapFor(rid, rk, S.uid, myKeyId()); S.roomCache.set(rid, rk); return rk;
    } catch { /* orang lain membuatnya lebih dulu */ }
  }
  await setDoc(doc(reqCol(rid), S.uid), { kid: myKeyId(), at: Date.now() }).catch(() => {});
  return null;
}
/** Anggota yang memegang kunci membagikannya ke peminta (berjalan diam-diam di latar). */
export async function serveRoomRequests(rid) {
  const rk = await roomKey(rid).catch(() => null); if (!rk) return 0;
  const reqs = await getDocs(query(reqCol(rid), limit(30))).catch(() => null); if (!reqs) return 0;
  let n = 0;
  for (const r of reqs.docs) {
    try { if (await wrapFor(rid, rk, r.id, r.data().kid)) { await deleteDoc(r.ref).catch(() => {}); n++; } } catch { /* kunci publik peminta belum ada */ }
  }
  return n;
}
export const forgetRoomKey = (rid) => S.roomCache.delete(rid);
