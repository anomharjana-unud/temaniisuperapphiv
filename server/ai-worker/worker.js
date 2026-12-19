// Temanii AI proxy — Cloudflare Worker (paket gratis: 100.000 permintaan/hari).
// Menyimpan kunci API di server (bukan di aplikasi), memeriksa token login Firebase,
// membatasi pemakaian per pengguna, lalu meneruskan ke Gemini / Claude / OpenAI dan
// mengalirkan jawaban kembali dalam format SSE yang seragam:  data: {"t":"potongan teks"}  …  data: [DONE]
//
// Variabel (wrangler.toml [vars]):  PROVIDER, MODEL, FALLBACK_MODEL, FIREBASE_PROJECT_ID, ALLOWED_ORIGINS, MAX_TOKENS, PER_USER_PER_HOUR, MAYAR_BASE
// Rahasia (npx wrangler secret put …): GEMINI_API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY
//   Pengingat push: VAPID_PUBLIC (variabel), VAPID_PRIVATE (rahasia), VAPID_SUBJECT (opsional); memakai FIREBASE_SA yang sama
//   Layanan Premium: FIREBASE_SA (JSON akun layanan Firebase), MAYAR_API_KEY, MAYAR_WEBHOOK_KEY
// Juga menangani pembayaran Layanan Premium: membuat link Mayar, memeriksa status lunas langsung ke Mayar,
// lalu menandai pesanan "paid" di Firestore (klien tidak bisa melakukannya sendiri), serta permintaan penarikan dana.
// Isi pertanyaan TIDAK dicatat atau disimpan oleh Worker ini.

const DEFAULT_MODEL = { gemini: "gemini-flash-latest", anthropic: "claude-haiku-5-5", openai: "" };
const JWK_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let jwkCache = { at: 0, keys: [] };
const hits = new Map(); // batas per pengguna (perkiraan, per isolat)

export default {
  // Tanpa webhook: setiap 5 menit (Cron Trigger) Worker memeriksa pesanan yang menunggu pembayaran langsung ke Mayar.
  // Pengingat push diperiksa tiap menit. Keduanya dipisah lewat pola cron agar batas 50 subrequest per pemanggilan tidak bercampur.
  async scheduled(event, env, ctx) { ctx.waitUntil(event?.cron === "* * * * *" ? sweepPush(env).then((n) => sweepBroadcast(env, n)) : sweepPayments(env)); },
  async fetch(req, env, ctx) {
    const origin = req.headers.get("Origin") || "";
    const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    const okOrigin = !allowed.length || allowed.includes(origin);
    const cors = { "Access-Control-Allow-Origin": okOrigin ? origin || "*" : "null", "Access-Control-Allow-Methods": "POST, GET, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    const path = url.pathname.toLowerCase().replace(/\/+$/, "") || "/"; // toleran: /health/, /Health, atau alamat utama
    if (req.method === "GET" && (path === "/health" || path === "/")) {
      const p = provider(env), keyName = { gemini: "GEMINI_API_KEY", anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY" }[p];
      const check = { apiKey: env[keyName] ? "terisi" : `BELUM: tambahkan secret ${keyName}`,
        firebaseProject: env.FIREBASE_PROJECT_ID && env.FIREBASE_PROJECT_ID !== "GANTI-PROJECT-ID" ? env.FIREBASE_PROJECT_ID : "BELUM: isi FIREBASE_PROJECT_ID",
        allowedOrigins: allowed.length && !allowed.some((o) => o.includes("GANTI")) ? allowed : "BELUM: isi ALLOWED_ORIGINS" };
      const premium = { serviceAccount: env.FIREBASE_SA ? "terisi" : "belum (Layanan Premium nonaktif)", mayar: env.MAYAR_API_KEY ? `terisi (${mayarBase(env).includes(".io") ? "sandbox" : "produksi"})` : "belum (Layanan Premium nonaktif)", webhookKey: env.MAYAR_WEBHOOK_KEY ? "terisi" : "tidak dipakai (status dicek otomatis lewat Cron Trigger tiap 5 menit)" };
      const push = { vapidPublic: env.VAPID_PUBLIC ? "terisi" : "belum (pengingat saat aplikasi tertutup nonaktif)", vapidPrivate: env.VAPID_PRIVATE ? "terisi" : "belum", serviceAccount: env.FIREBASE_SA ? "terisi" : "belum", cron: "pastikan ada Cron Trigger * * * * * (tiap menit)", version: "8 (pengingat, chat, pesanan, antrean, rekam, pengumuman)", batch: pushBudget(env) };
      return json({ ok: !Object.values(check).some((v) => String(v).startsWith("BELUM")), provider: p, model: model(env), check, premium, push }, 200, cors);
    }
    // ---- Pengingat push ----
    if (req.method === "GET" && path === "/push/key") return json({ key: env.VAPID_PUBLIC && env.VAPID_PRIVATE && env.FIREBASE_SA ? env.VAPID_PUBLIC : "" }, 200, cors);
    // Kotak masuk notifikasi: dipanggil service worker di HP setelah menerima push kosong. Kuncinya = id langganan (hash alamat push, rahasia).
    if (req.method === "POST" && path === "/push/inbox") {
      if (!okOrigin) return json({ error: "origin" }, 403, cors);
      if (!env.FIREBASE_SA) return json({ items: [] }, 200, cors);
      let body = {}; try { body = await req.json(); } catch {}
      try { return json(await pushInbox(env, String(body.sub || "")), 200, { ...cors, "Cache-Control": "no-store" }); } catch (e) { return json({ items: [], error: String(e.message || e) }, 200, cors); }
    }
    // ---- Layanan Premium ----
    if (req.method === "POST" && path === "/mayar/webhook") return mayarWebhook(req, env, url, ctx);
    if (req.method === "POST" && ["/pay/create", "/pay/check", "/payout/request", "/push/test", "/notify"].includes(path)) {
      if (!okOrigin) return json({ error: "origin" }, 403, cors);
      let puid; try { puid = await verifyFirebaseToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.FIREBASE_PROJECT_ID); }
      catch (e) { return json({ error: "auth", detail: String(e.message || e) }, 401, cors); }
      const now = Date.now(), k = "p:" + puid, ph = (hits.get(k) || []).filter((t) => now - t < 3600e3);
      if (ph.length >= 240) return json({ error: "rate_limited" }, 429, cors);
      ph.push(now); hits.set(k, ph);
      if (!env.FIREBASE_SA) return json({ error: "not_configured", detail: "FIREBASE_SA belum diisi" }, 503, cors);
      let body = {}; try { body = await req.json(); } catch {}
      try {
        if (path === "/pay/create") return json(await payCreate(env, puid, String(body.orderId || ""), origin), 200, cors);
        if (path === "/pay/check") return json(await payCheck(env, String(body.orderId || ""), puid), 200, cors);
        if (path === "/push/test") return json(await pushTest(env, puid), 200, cors);
        if (path === "/notify") return json(await notify(env, puid, String(body.kind || ""), String(body.ref || "")), 200, cors);
        if (path === "/payout/request") return json(await payoutRequest(env, puid, body), 200, cors);
      } catch (e) { const code = e.code || "error"; return json({ error: code, detail: String(e.message || e) }, e.status || 400, cors); }
    }
    if (req.method !== "POST" || path !== "/chat") return json({ error: "not_found", hint: "Buka /health untuk memeriksa Worker." }, 404, cors);
    if (!okOrigin) return json({ error: "origin" }, 403, cors);

    // 1) Hanya pengguna Temanii yang masuk (token Firebase sah)
    let uid;
    try { uid = await verifyFirebaseToken((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.FIREBASE_PROJECT_ID); }
    catch (e) { return json({ error: "auth", detail: String(e.message || e) }, 401, cors); }

    // 2) Batas pemakaian per pengguna
    const limit = Number(env.PER_USER_PER_HOUR || 40), now = Date.now();
    const h = (hits.get(uid) || []).filter((t) => now - t < 3600e3);
    if (h.length >= limit) return json({ error: "rate_limited", retryAfter: Math.ceil((3600e3 - (now - h[0])) / 1000) }, 429, cors);
    h.push(now); hits.set(uid, h);

    // 3) Validasi isi
    let body; try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400, cors); }
    const system = String(body.system || "").slice(0, 12000);
    const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-16)
      .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 6000) })).filter((m) => m.content);
    if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "bad_messages" }, 400, cors);
    const maxTokens = Math.min(Number(env.MAX_TOKENS || 1200), 4000);

    // 4) Teruskan ke penyedia dan alirkan jawabannya
    const p = provider(env);
    try {
      const upstream = await callProvider(p, env, model(env), system, msgs, maxTokens);
      let res = upstream;
      // Model cadangan hanya dipakai bila sekeluarga dengan penyedia (mis. gemini-* untuk Gemini).
      const fb = env.FALLBACK_MODEL && (p !== "gemini" || /^gemini/.test(env.FALLBACK_MODEL)) && (p !== "anthropic" || /^claude/.test(env.FALLBACK_MODEL)) && (p !== "openai" || !/^(gemini|claude)/.test(env.FALLBACK_MODEL)) ? env.FALLBACK_MODEL : "";
      if ((res.status === 429 || res.status === 503 || res.status === 404) && fb) res = await callProvider(p, env, fb, system, msgs, maxTokens);
      if (!res.ok) { const t = await res.text(); return json({ error: "upstream", status: res.status, detail: t.slice(0, 400) }, res.status === 429 ? 429 : 502, cors); }
      return new Response(transform(p, res.body), { headers: { ...cors, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
    } catch (e) { return json({ error: "upstream", detail: String(e.message || e) }, 502, cors); }
  }
};

const provider = (env) => (String(env.PROVIDER || "gemini").toLowerCase());
const model = (env) => env.MODEL || DEFAULT_MODEL[provider(env)] || "";
const json = (o, s, h) => new Response(JSON.stringify(o), { status: s, headers: { ...h, "Content-Type": "application/json" } });

async function callProvider(p, env, mdl, system, msgs, maxTokens) {
  if (p === "anthropic") {
    if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY belum diisi");
    return fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: mdl, max_tokens: maxTokens, system, messages: msgs, stream: true }) });
  }
  if (p === "openai") {
    if (!env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY belum diisi");
    if (!mdl) throw new Error("MODEL untuk OpenAI belum diisi");
    return fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ model: mdl, stream: true, max_completion_tokens: maxTokens, messages: [{ role: "system", content: system }, ...msgs] }) });
  }
  // Gemini (bawaan). Model Gemini terbaru menolak temperature/top_p, jadi tidak dikirim.
  if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY belum diisi");
  const contents = msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const send = (extra) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:streamGenerateContent?alt=sse`, {
    method: "POST", headers: { "x-goog-api-key": env.GEMINI_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: maxTokens, ...extra } }) });
  // "thinking" rendah = jawaban lebih cepat; bila model tidak mengenalnya, ulangi tanpa pengaturan itu.
  const r = await send({ thinkingConfig: { thinkingLevel: "low" } });
  return r.status === 400 ? send({}) : r;
}

/** Ubah aliran SSE tiap penyedia menjadi data: {"t":"…"} */
function transform(p, stream) {
  const dec = new TextDecoder(), enc = new TextEncoder(); let buf = "";
  const pick = (o) => {
    if (p === "anthropic") return o.type === "content_block_delta" ? o.delta?.text || "" : "";
    if (p === "openai") return o.choices?.[0]?.delta?.content || "";
    return (o.candidates?.[0]?.content?.parts || []).filter((x) => !x.thought).map((x) => x.text || "").join("");
  };
  return stream.pipeThrough(new TransformStream({
    transform(chunk, ctl) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split(/\r?\n/); buf = lines.pop();
      for (const l of lines) {
        if (!l.startsWith("data:")) continue; const d = l.slice(5).trim(); if (!d || d === "[DONE]") continue;
        try { const t = pick(JSON.parse(d)); if (t) ctl.enqueue(enc.encode(`data: ${JSON.stringify({ t })}\n\n`)); } catch { /* baris tidak lengkap */ }
      }
    },
    flush(ctl) { ctl.enqueue(enc.encode("data: [DONE]\n\n")); }
  }));
}

// ---------- verifikasi token Firebase (RS256) ----------
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
async function verifyFirebaseToken(token, projectId) {
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID belum diisi");
  const [h, p, s] = String(token).split("."); if (!s) throw new Error("token kosong");
  const header = JSON.parse(new TextDecoder().decode(b64url(h))), payload = JSON.parse(new TextDecoder().decode(b64url(p)));
  const now = Math.floor(Date.now() / 1000);
  if (header.alg !== "RS256") throw new Error("alg");
  if (payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error("aud/iss");
  if (!(payload.exp > now - 30) || !(payload.iat < now + 300) || !payload.sub) throw new Error("kedaluwarsa");
  if (Date.now() - jwkCache.at > 3600e3 || !jwkCache.keys.length) { const r = await fetch(JWK_URL); jwkCache = { at: Date.now(), keys: (await r.json()).keys || [] }; }
  const jwk = jwkCache.keys.find((k) => k.kid === header.kid); if (!jwk) throw new Error("kid");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error("tanda tangan");
  return payload.sub;
}


// =====================================================================
// LAYANAN PREMIUM: Firestore (akun layanan) + Mayar
// =====================================================================
const enc8 = new TextEncoder();
const b64uBytes = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uStr = (s) => b64uBytes(enc8.encode(s));
let saTok = { t: "", exp: 0 };
async function gToken(env) {
  if (saTok.t && Date.now() < saTok.exp - 60e3) return saTok.t;
  const sa = typeof env.FIREBASE_SA === "string" ? JSON.parse(env.FIREBASE_SA) : env.FIREBASE_SA;
  const now = Math.floor(Date.now() / 1000);
  const head = b64uStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64uStr(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc8.encode(head + "." + claim));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + head + "." + claim + "." + b64uBytes(sig) });
  const j = await r.json(); if (!j.access_token) throw Object.assign(new Error("Akun layanan Firebase ditolak"), { code: "sa_token", status: 503 });
  saTok = { t: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 }; return saTok.t;
}
const fsBase = (env) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
const fsEnc = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v }
  : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === "string" ? { stringValue: v }
  : Array.isArray(v) ? { arrayValue: { values: v.map(fsEnc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fsEnc(x)])) } };
const fsDec = (x) => !x ? null : "stringValue" in x ? x.stringValue : "integerValue" in x ? Number(x.integerValue) : "doubleValue" in x ? x.doubleValue
  : "booleanValue" in x ? x.booleanValue : "nullValue" in x ? null : "timestampValue" in x ? Date.parse(x.timestampValue)
  : "arrayValue" in x ? (x.arrayValue.values || []).map(fsDec) : "mapValue" in x ? fsDecFields(x.mapValue.fields || {}) : null;
const fsDecFields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, fsDec(v)]));
async function fs(env, method, path, body) {
  const r = await fetch(fsBase(env) + path, { method, headers: { Authorization: "Bearer " + await gToken(env), "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 404 && method === "GET") return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || "Firestore " + r.status), { code: r.status === 400 && /precondition|FAILED_PRECONDITION/i.test(j.error?.status || "") ? "conflict" : "firestore", status: r.status === 409 || /FAILED_PRECONDITION/.test(j.error?.status || "") ? 409 : 502 });
  return j;
}
async function fsGet(env, path) { const j = await fs(env, "GET", "/" + path); return j ? { id: j.name.split("/").pop(), data: fsDecFields(j.fields), updateTime: j.updateTime } : null; }
async function fsPatch(env, path, obj, updateTime) {
  const mask = Object.keys(obj).map((k) => "updateMask.fieldPaths=" + encodeURIComponent(k)).join("&");
  const pre = updateTime ? "&currentDocument.updateTime=" + encodeURIComponent(updateTime) : "";
  return fs(env, "PATCH", `/${path}?${mask}${pre}`, { fields: Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fsEnc(v)])) });
}
async function fsCreate(env, col, obj) { const j = await fs(env, "POST", "/" + col, { fields: Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, fsEnc(v)])) }); return j.name.split("/").pop(); }
async function fsWhere(env, col, field, value) {
  const j = await fs(env, "POST", ":runQuery", { structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: fsEnc(value) } }, limit: 2000 } });
  return (j || []).filter((x) => x.document).map((x) => ({ id: x.document.name.split("/").pop(), data: fsDecFields(x.document.fields), updateTime: x.document.updateTime }));
}
const fail = (code, msg, status = 400) => { throw Object.assign(new Error(msg), { code, status }); };
async function premiumSettings(env) {
  const s = (await fsGet(env, "settings/premium").catch(() => null))?.data || {};
  return { feePct: Number(s.feePct ?? 5), minPayout: Number(s.minPayout ?? 100000), payoutFee: Number(s.payoutFee ?? 5000), payExpireMin: Number(s.payExpireMin ?? 60) };
}

// ---------- Mayar ----------
const mayarBase = (env) => (env.MAYAR_BASE || "https://api.mayar.id/hl/v2").replace(/\/$/, "");
async function mayar(env, method, path, body) {
  if (!env.MAYAR_API_KEY) fail("not_configured", "MAYAR_API_KEY belum diisi", 503);
  const r = await fetch(mayarBase(env) + path, { method, headers: { Authorization: "Bearer " + env.MAYAR_API_KEY, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.statusCode && j.statusCode >= 400)) fail("mayar", "Mayar: " + (j.messages || r.status), 502);
  return j.data || {};
}

/** Buat link pembayaran untuk pesanan yang sudah diterima nakes. Nama layanan tidak dikirim (privasi). */
async function payCreate(env, uid, orderId, origin) {
  const o = await fsGet(env, "orders/" + orderId); if (!o) fail("not_found", "Pesanan tidak ditemukan", 404);
  const d = o.data;
  if (d.userId !== uid && d.providerId !== uid) fail("forbidden", "Bukan pesananmu", 403);
  if (d.status === "paid" || d.status === "completed") return { status: d.status };
  if (d.status !== "accepted") fail("state", "Pesanan belum diterima nakes");
  if (d.pay?.link && d.pay.expiresAt > Date.now() + 5 * 60e3) return { status: d.status, link: d.pay.link, expiresAt: d.pay.expiresAt };
  const st = await premiumSettings(env);
  const expiresAt = Date.now() + st.payExpireMin * 60e3;
  const code = orderId.slice(0, 8).toUpperCase();
  const m = await mayar(env, "POST", "/payments/create", {
    name: `Layanan kesehatan Temanii #${code}`, amount: Math.round(d.price),
    description: `Pembayaran konsultasi Temanii #${code}`,
    ...(origin ? { redirectUrl: `${origin}/#/pesanan/${orderId}` } : {}),
    expiredAt: new Date(expiresAt).toISOString(), extraData: { orderId }
  });
  const pay = { id: m.id, link: m.link || m.linkPayment, trx: m.transactionId || "", expiresAt, createdAt: Date.now() };
  await fsPatch(env, "orders/" + orderId, { pay });
  return { status: d.status, link: pay.link, expiresAt };
}
/** Periksa status pembayaran langsung ke Mayar; bila lunas, tandai pesanan "paid" dan hitung bagi hasil. */
async function payCheck(env, orderId, uid) {
  const o = await fsGet(env, "orders/" + orderId); if (!o) fail("not_found", "Pesanan tidak ditemukan", 404);
  const d = o.data;
  if (uid && d.userId !== uid && d.providerId !== uid) fail("forbidden", "Bukan pesananmu", 403);
  if (["paid", "completed", "refunded"].includes(d.status)) return { status: d.status };
  if (!d.pay?.id) return { status: d.status };
  const m = await mayar(env, "GET", "/payments/" + d.pay.id);
  const paid = String(m.status || "").toLowerCase() === "paid" || (m.transactions || []).some((t) => /paid|success|settle/i.test(String(t.status)));
  if (!paid) return { status: d.status, payStatus: m.status || "unpaid" };
  if (Math.round(Number(m.amount || d.price)) < Math.round(d.price)) fail("amount", "Nominal pembayaran tidak sesuai", 409);
  const st = await premiumSettings(env);
  const fee = Math.round((d.price * st.feePct) / 100);
  await fsPatch(env, "orders/" + orderId, { status: "paid", paidAt: Date.now(), feePct: st.feePct, fee, net: d.price - fee, payStatusAtPaid: d.status }, o.updateTime)
    .catch((e) => { if (e.status !== 409) throw e; });
  return { status: "paid" };
}
/** Webhook Mayar: isinya tidak dipercaya; pesanan dicari lalu status diperiksa ulang ke API Mayar. */
async function mayarWebhook(req, env, url, ctx) {
  if (env.MAYAR_WEBHOOK_KEY && url.searchParams.get("key") !== env.MAYAR_WEBHOOK_KEY) return json({ ok: false }, 401, {});
  let body = {}; try { body = await req.json(); } catch {}
  const data = body.data || body;
  const ids = new Set([data?.extraData?.orderId, data?.productId, data?.id, data?.paymentLinkId, data?.transactionId, data?.invoiceId].filter((x) => typeof x === "string" && x));
  const work = (async () => {
    for (const id of ids) {
      try {
        const direct = await fsGet(env, "orders/" + id).catch(() => null);
        const hits = direct ? [direct] : await fsWhere(env, "orders", "pay.id", id);
        for (const h of hits) await payCheck(env, h.id, null);
        if (hits.length) break;
      } catch (e) { console.log("webhook", String(e.message || e)); }
    }
  })();
  ctx?.waitUntil?.(work); if (!ctx?.waitUntil) await work;
  return json({ ok: true }, 200, {});
}
/** Permintaan penarikan dana mitra: saldo dihitung di server, minimal & biaya dari pengaturan admin. */
async function payoutRequest(env, uid, body) {
  const partner = await fsGet(env, "partners/" + uid);
  if (!partner || partner.data.status !== "approved") fail("forbidden", "Akun mitra belum disetujui", 403);
  const bank = partner.data.bank || {}; if (!bank.number || !bank.holder || !bank.bank) fail("bank", "Lengkapi data rekening dulu");
  const st = await premiumSettings(env);
  const [orders, payouts] = await Promise.all([fsWhere(env, "orders", "providerId", uid), fsWhere(env, "payouts", "providerId", uid)]);
  if (payouts.some((p) => p.data.status === "requested")) fail("pending", "Masih ada penarikan yang sedang diproses");
  const earned = orders.filter((o) => o.data.status === "completed").reduce((a, o) => a + Number(o.data.net || 0), 0);
  const withdrawn = payouts.filter((p) => p.data.status !== "rejected").reduce((a, p) => a + Number(p.data.amount || 0), 0);
  const available = earned - withdrawn;
  const amount = Math.floor(Number(body.amount) || available);
  if (available < st.minPayout) fail("min", `Saldo minimal Rp${st.minPayout.toLocaleString("id-ID")} untuk penarikan`);
  if (amount < st.minPayout || amount > available) fail("amount", "Nominal penarikan tidak valid");
  const transfer = amount - st.payoutFee; if (transfer <= 0) fail("amount", "Nominal terlalu kecil setelah biaya transfer");
  const id = await fsCreate(env, "payouts", { providerId: uid, name: partner.data.identity?.name || partner.data.legal?.orgName || "", amount, fee: st.payoutFee, transfer,
    bank: { bank: bank.bank, number: bank.number, holder: bank.holder }, status: "requested", requestedAt: Date.now() });
  return { id, amount, fee: st.payoutFee, transfer, available: available - amount };
}

/** Cron: cek pembayaran pesanan berstatus "accepted" (maks. 10 per putaran agar di bawah batas 50 subrequest paket gratis). */
async function sweepPayments(env) {
  if (!env.FIREBASE_SA || !env.MAYAR_API_KEY) return;
  try {
    const list = (await fsWhere(env, "orders", "status", "accepted"))
      .filter((o) => o.data.pay?.id && (o.data.pay.expiresAt || 0) > Date.now() - 6 * 3600e3)
      .sort((a, b) => (b.data.pay.createdAt || 0) - (a.data.pay.createdAt || 0)).slice(0, 10);
    for (const o of list) { try { await payCheck(env, o.id, null); } catch (e) { console.log("sweep", o.id, String(e.message || e)); } }
  } catch (e) { console.log("sweep", String(e.message || e)); }
}


// =====================================================================
// PENGINGAT PUSH (Web Push + VAPID, tanpa isi pesan)
// Firestore pushSubs/{id}: {uid, endpoint, mins: [menit-dalam-hari], off: selisih zona waktu (menit), next, once: [ms]}.
// Push dikirim TANPA isi, jadi penyedia push (Google, Mozilla, Apple, Microsoft) tidak menerima teks apa pun.
// Teks netral "Waktunya catatan harian" ditulis oleh service worker di HP pengguna.
// =====================================================================
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const jwtCache = new Map();
const pushHostOk = (ep) => { try { const u = new URL(ep); return u.protocol === "https:" && PUSH_HOSTS.test(u.hostname); } catch { return false; } };
async function vapidHeader(env, endpoint) {
  const aud = new URL(endpoint).origin, c = jwtCache.get(aud); if (c && c.exp > Date.now() + 600e3) return c.h;
  const pub = b64url(env.VAPID_PUBLIC); if (pub.length !== 65) throw new Error("VAPID_PUBLIC tidak sah");
  const jwk = { kty: "EC", crv: "P-256", d: String(env.VAPID_PRIVATE).trim(), x: b64uBytes(pub.slice(1, 33)), y: b64uBytes(pub.slice(33, 65)), ext: true };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]), exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const body = b64uStr(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + b64uStr(JSON.stringify({ aud, exp, sub: env.VAPID_SUBJECT || "mailto:admin@example.com" }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc8.encode(body));
  const h = `vapid t=${body}.${b64uBytes(sig)}, k=${env.VAPID_PUBLIC}`; jwtCache.set(aud, { h, exp: exp * 1000 }); return h;
}
/** Kirim satu push kosong. Mengembalikan kode status (404/410 = langganan sudah mati). */
async function sendPush(env, endpoint) {
  if (!pushHostOk(endpoint)) return 410;
  const r = await fetch(endpoint, { method: "POST", headers: { Authorization: await vapidHeader(env, endpoint), TTL: "1200", Urgency: "high", "Content-Length": "0" } }); return r.status;
}
/** Waktu pengingat berikutnya setelah t. mins memakai jam setempat pengguna (off = menit dari UTC). */
export function nextPush(d, t) {
  let best = Infinity; const off = Number(d.off) || 0, day = Math.floor((t + off * 6e4) / 864e5);
  for (const m of d.mins || []) for (const k of [0, 1]) { const at = (day + k) * 864e5 + m * 6e4 - off * 6e4; if (at > t && at < best) best = at; }
  for (const o of d.once || []) if (o > t && o < best) best = o; return best === Infinity ? 0 : best;
}
const fsName = (env, path) => `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`;
const fsCommit = (env, writes) => (writes.length ? fs(env, "POST", ":commit", { writes }) : null);
async function sweepPush(env, now = Date.now()) {
  if (!env.FIREBASE_SA || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return 0;
  try {
    const j = await fs(env, "POST", ":runQuery", { structuredQuery: { from: [{ collectionId: "pushSubs" }], where: { compositeFilter: { op: "AND", filters: [{ fieldFilter: { field: { fieldPath: "next" }, op: "GREATER_THAN", value: { integerValue: "0" } } }, { fieldFilter: { field: { fieldPath: "next" }, op: "LESS_THAN_OR_EQUAL", value: { integerValue: String(now) } } }] } }, orderBy: [{ field: { fieldPath: "next" }, direction: "ASCENDING" }], limit: Math.max(5, pushBudget(env) - 15) } });
    const due = (j || []).filter((x) => x.document).map((x) => ({ id: x.document.name.split("/").pop(), d: fsDecFields(x.document.fields) })); if (!due.length) return 1;
    // Jadwal berikutnya ditulis DULU, sehingga bila pengiriman gagal pengguna tidak menerima notifikasi berulang-ulang.
    await fsCommit(env, due.map(({ id, d }) => { const n = { next: nextPush(d, now), once: (d.once || []).filter((o) => o > now) }; return { update: { name: fsName(env, "pushSubs/" + id), fields: { next: fsEnc(n.next), once: fsEnc(n.once), remAt: fsEnc(now) } }, updateMask: { fieldPaths: ["next", "once", "remAt"] }, currentDocument: { exists: true } }; }));
    const res = await Promise.all(due.map(({ id, d }) => (now - d.next > 20 * 6e4 ? Promise.resolve(0) : sendPush(env, d.endpoint).catch((e) => { console.log("push", String(e.message || e)); return 0; })).then((s) => ({ id, s }))));
    const dead = res.filter((r) => r.s === 404 || r.s === 410); await fsCommit(env, dead.map((r) => ({ delete: fsName(env, "pushSubs/" + r.id) })));
    return due.length + 3; // jumlah subrequest yang terpakai (sisanya untuk pengumuman)
  } catch (e) { console.log("sweepPush", String(e.message || e)); return 0; }
}
async function pushTest(env, uid) {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) fail("not_configured", "VAPID belum diisi di Worker", 503);
  const subs = (await fsWhere(env, "pushSubs", "uid", uid)).slice(0, 5); if (!subs.length) fail("no_sub", "Perangkat belum terdaftar. Matikan lalu nyalakan lagi pengingatnya.", 404);
  await addInbox(env, subs, { kind: "test", url: "#/pengingat", at: Date.now() });
  const st = await Promise.all(subs.map((s) => sendPush(env, s.data.endpoint))); const ok = st.filter((x) => x >= 200 && x < 300).length; if (!ok) fail("push", "Layanan push menolak (kode " + st.join(", ") + ")", 502); return { sent: ok };
}
// =====================================================================
// VERSI 8: NOTIFIKASI CHAT, PESANAN, ANTREAN LAYANAN, REKAM MEDIS, PENDAMPING, DAN PENGUMUMAN
// Push tetap dikirim KOSONG. Setelah menerima push, service worker di HP mengambil teks netralnya dari
// /push/inbox memakai id langganannya sendiri (hash alamat push yang hanya diketahui HP itu dan server).
// Google/Apple/Mozilla tidak pernah menerima teks apa pun.
// =====================================================================
/** Batas subrequest per pemanggilan. Paket gratis: 50 (biarkan 45). Paket berbayar: naikkan PUSH_BATCH, mis. 500. */
const pushBudget = (env) => Math.max(20, Math.min(900, Number(env.PUSH_BATCH || 45)));
const TXT = {
  chat: ["Ada pesan baru.", "You have a new message."],
  chat_staff: ["Ada pesan baru dari dampingan.", "New message from someone you support."],
  order_new: ["Ada pesanan baru. Buka dasbor mitra.", "New order. Open your partner dashboard."],
  order: ["Ada kabar terbaru tentang pesananmu.", "There is an update on your order."],
  booking_new: ["Ada pendaftaran antrean baru.", "A new queue booking arrived."],
  booking: ["Ada kabar terbaru dari layanan kesehatan.", "An update from your health service."],
  record: ["Ada catatan baru dari layanan kesehatan.", "New notes from your health service."],
  creq_new: ["Ada permintaan pendampingan baru.", "New request for support."],
  creq: ["Permintaan pendampinganmu sudah dijawab.", "Your support request has a reply."],
  test: ["Push percobaan berhasil. Notifikasi akan tampil seperti ini.", "Test push worked. Notifications will look like this."],
  ann: ["Ada info baru untukmu.", "There is new info for you."]
};
const txt = (k, lang) => (TXT[k] || TXT.ann)[lang === "en" ? 1 : 0];
async function fsQuery(env, structuredQuery) {
  const j = await fs(env, "POST", ":runQuery", { structuredQuery });
  return (j || []).filter((x) => x.document).map((x) => ({ id: x.document.name.split("/").pop(), data: fsDecFields(x.document.fields), updateTime: x.document.updateTime }));
}
async function fsWhereIn(env, col, field, values) {
  if (!values.length) return [];
  return fsQuery(env, { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op: "IN", value: { arrayValue: { values: values.slice(0, 30).map(fsEnc) } } } }, limit: 200 });
}
/** Tambahkan satu butir ke kotak masuk setiap langganan (maks. 10 butir tersimpan). */
async function addInbox(env, subs, item) {
  return fsCommit(env, subs.map((s) => ({ update: { name: fsName(env, "pushSubs/" + s.id), fields: { inbox: fsEnc([...(s.data.inbox || []).slice(-9), item]) } }, updateMask: { fieldPaths: ["inbox"] }, currentDocument: { exists: true } })));
}
const norm = (v) => String(v || "").trim().toLowerCase();
/** Apakah pengumuman a ditujukan ke langganan d (peran, kota, topik). Daftar kosong = semua. */
export function annMatch(a, d) {
  const t = a.target || {};
  if ((t.roles || []).length && !t.roles.includes(d.role || "user") && !(d.roles || []).some((r) => t.roles.includes(r))) return false;
  if ((t.cities || []).length && !t.cities.map(norm).includes(norm(d.city))) return false;
  if ((t.topics || []).length && !(d.topics || []).some((x) => t.topics.includes(x))) return false;
  return true;
}
/** Siapa penerima notifikasi untuk satu kejadian. Pemanggil harus salah satu pihak; penerima ditentukan server, bukan klien. */
async function notify(env, me, kind, ref) {
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return { sent: 0, reason: "push_off" };
  if (!ref || ref.length > 200) fail("bad", "ref kosong");
  let to = [], key = kind, url = "#/beranda";
  const no = () => fail("forbidden", "Bukan pihak dalam kejadian ini", 403);
  if (kind === "chat") {
    const m = /^o:([^:/]+):([^:/]+)$/.exec(ref);
    if (m) { const o = (await fsGet(env, "orders/" + m[1]))?.data; if (!o || (o.userId !== me && o.providerId !== me)) no(); to = [o.userId === me ? o.providerId : o.userId]; url = "#/konsultasi/" + m[1]; }
    else { const c = (await fsGet(env, "chats/" + ref))?.data || {}; if (me === ref) { to = [c.companionId]; key = "chat_staff"; url = "#/staf/pesan/" + ref; } else if (me === c.companionId) { to = [ref]; url = "#/chat"; } else no(); }
  } else if (kind === "order") {
    const o = (await fsGet(env, "orders/" + ref))?.data; if (!o || (o.userId !== me && o.providerId !== me)) no();
    if (me === o.userId) { to = [o.providerId]; key = "order_new"; url = "#/mitra"; } else { to = [o.userId]; url = "#/pesanan/" + ref; }
  } else if (kind === "booking") {
    const b = (await fsGet(env, "bookings/" + ref))?.data; if (!b || !b.facilityId) return { sent: 0 };
    if (me === b.uid) { to = (await fsWhere(env, "facStaff", "fid", b.facilityId)).filter((s) => s.data.active !== false).map((s) => s.id); key = "booking_new"; url = "#/fasyankes/antrean"; }
    else { const st = (await fsGet(env, "facStaff/" + me))?.data; if (!st || st.fid !== b.facilityId || st.active === false) no(); to = [b.uid]; url = "#/kunjungan"; }
  } else if (kind === "record") {
    const [u, rid] = ref.split("/"); const r = u && rid ? (await fsGet(env, `users/${u}/records/${rid}`))?.data : null; const st = (await fsGet(env, "facStaff/" + me))?.data;
    if (!r || !st || r.fid !== st.fid || r.by !== me) no(); to = [u]; url = "#/rekam/" + rid;
  } else if (kind === "creq") {
    const q = (await fsGet(env, "companionRequests/" + ref))?.data; if (!q) no();
    if (me === ref) { to = [q.companionId]; key = "creq_new"; url = "#/staf/permintaan"; } else if (me === q.companionId) { to = [ref]; url = "#/pilih-pendamping"; } else no();
  } else fail("bad", "Jenis notifikasi tidak dikenal");
  to = [...new Set(to.filter((x) => x && x !== me))].slice(0, 30); if (!to.length) return { sent: 0 };
  const subs = (await fsWhereIn(env, "pushSubs", "uid", to)).filter((s) => !(s.data.mute || []).includes(kind)).slice(0, Math.max(5, pushBudget(env) - 10));
  if (!subs.length) return { sent: 0, reason: "no_device" };
  await addInbox(env, subs, { kind: key, url, at: Date.now() });
  const res = await Promise.all(subs.map((s) => sendPush(env, s.data.endpoint).catch(() => 0).then((st) => ({ id: s.id, st }))));
  const dead = res.filter((r) => r.st === 404 || r.st === 410); if (dead.length) await fsCommit(env, dead.map((r) => ({ delete: fsName(env, "pushSubs/" + r.id) }))).catch(() => {});
  return { sent: res.filter((r) => r.st >= 200 && r.st < 300).length };
}
/** Dipanggil service worker: kembalikan teks netral untuk push yang baru diterima, lalu kosongkan kotak masuknya. */
async function pushInbox(env, sub) {
  if (!/^[0-9a-f]{40}$/.test(sub)) fail("bad", "id langganan tidak sah");
  const s = await fsGet(env, "pushSubs/" + sub); if (!s) return { items: [], gone: true };
  const d = s.data, now = Date.now(), lang = d.lang || "id";
  const items = (d.inbox || []).filter((x) => now - (x.at || 0) < 3 * 864e5).slice(-5);
  const reminder = (d.remAt || 0) > (d.remAck || 0) && now - d.remAt < 30 * 6e4;
  let seen = Number(d.annSeen || d.at || now);
  const anns = await fsQuery(env, { from: [{ collectionId: "announcements" }], where: { fieldFilter: { field: { fieldPath: "startedAt" }, op: "GREATER_THAN", value: { integerValue: String(Math.round(seen)) } } }, orderBy: [{ field: { fieldPath: "startedAt" }, direction: "ASCENDING" }], limit: 10 }).catch(() => []);
  const show = [];
  for (const a of anns) {
    const x = a.data;
    if (x.status === "sending" && !(x.cursor && sub <= x.cursor)) break; // push untuk perangkat ini belum dikirim: biarkan untuk push berikutnya
    if (["sending", "sent"].includes(x.status) && x.push !== false && annMatch(x, d)) show.push(a);
    seen = Math.max(seen, x.startedAt || 0);
  }
  for (const a of show.slice(-2)) items.push({ kind: "ann", id: a.id, url: "#/pengumuman/" + a.id, title: a.data.showText ? String(a.data.title || "").slice(0, 80) : "", body: a.data.showText ? String(a.data.body || "").slice(0, 160) : "", at: a.data.startedAt });
  await fsPatch(env, "pushSubs/" + sub, { inbox: [], remAck: reminder ? now : Number(d.remAck || 0), annSeen: seen }).catch(() => {});
  return { items: items.map((x) => ({ kind: x.kind, url: x.url || "#/beranda", title: x.title || "", text: x.body || txt(x.kind, lang), tag: x.kind === "ann" ? "ann-" + x.id : "catatan-" + x.kind })), reminder, lang };
}
/** Cron: kirim pengumuman yang dijadwalkan admin ke perangkat sasaran, bertahap sesuai sisa kuota subrequest. */
async function sweepBroadcast(env, used = 0) {
  if (!env.FIREBASE_SA || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return 0;
  const budget = pushBudget(env) - used - 6; if (budget < 3) return 0;
  try {
    const now = Date.now();
    const list = await fsQuery(env, { from: [{ collectionId: "announcements" }], where: { fieldFilter: { field: { fieldPath: "status" }, op: "IN", value: { arrayValue: { values: [{ stringValue: "scheduled" }, { stringValue: "sending" }] } } } }, limit: 20 });
    const a = list.filter((x) => x.data.push !== false && Number(x.data.sendAt || 0) <= now).sort((x, y) => (x.data.status === "sending" ? 0 : 1) - (y.data.status === "sending" ? 0 : 1) || (x.data.sendAt || 0) - (y.data.sendAt || 0))[0];
    if (!a) return 0;
    let d = a.data;
    if (d.status === "scheduled") { d = { ...d, status: "sending", startedAt: now, cursor: "", sent: 0 }; await fsPatch(env, "announcements/" + a.id, { status: "sending", startedAt: now, cursor: "", sent: 0 }, a.updateTime); }
    const PAGE = 300, sq = { from: [{ collectionId: "pushSubs" }], orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }], limit: PAGE };
    if (d.cursor) sq.startAt = { values: [{ referenceValue: fsName(env, "pushSubs/" + d.cursor) }], before: false };
    const subs = await fsQuery(env, sq);
    let cursor = d.cursor || "", i = 0; const batch = [];
    for (; i < subs.length && batch.length < budget; i++) { const s = subs[i]; cursor = s.id; if (Number(s.data.at || 0) > d.startedAt) continue; if (annMatch(d, s.data)) batch.push(s); }
    const done = i >= subs.length && subs.length < PAGE;
    // Kursor ditulis DULU, supaya kotak masuk perangkat dalam batch ini sudah mengenali pengumumannya saat push tiba.
    await fsPatch(env, "announcements/" + a.id, { cursor, status: done ? "sent" : "sending", ...(done ? { doneAt: now } : {}) });
    const res = await Promise.all(batch.map((s) => sendPush(env, s.data.endpoint).catch(() => 0).then((st) => ({ id: s.id, st }))));
    const ok = res.filter((r) => r.st >= 200 && r.st < 300).length;
    await fsPatch(env, "announcements/" + a.id, { sent: Number(d.sent || 0) + ok }).catch(() => {});
    const dead = res.filter((r) => r.st === 404 || r.st === 410); if (dead.length) await fsCommit(env, dead.map((r) => ({ delete: fsName(env, "pushSubs/" + r.id) }))).catch(() => {});
    return ok;
  } catch (e) { console.log("sweepBroadcast", String(e.message || e)); return 0; }
}
export const _test = { sweepPush, sweepBroadcast, sendPush, vapidHeader, pushHostOk, pushInbox, notify, annMatch };

