// PeerShares push sender. The database job in supabase/push_notifications.sql calls this when a notification is due.
// It takes what's due (push_claim), encrypts it for each of the player's devices, hands it to the browser maker's push
// service (Google, Apple, Mozilla, Microsoft) and reports back (push_done).
// Deploy with "Verify JWT" off: the caller is checked with the x-push-secret header instead, by the database.
// No libraries: Web Push is RFC 8291 (encryption) and RFC 8292 (VAPID, proving who sends), both done with WebCrypto.

const DB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

type Bytes = Uint8Array<ArrayBuffer>;
type Sub = { id: number; endpoint: string; p256dh: string; auth: string };
type Item = { id: number; user: string; kind: string; title: string; body: string; league: string | null; hash: string; ttl: number; subs: Sub[] };
type Notice = Omit<Item, "id"> & { ids: number[] };

async function rpc(fn: string, args: Record<string, unknown>) {
  const r = await fetch(`${DB}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`);
  return await r.json();
}

// ---------- bytes ----------
const utf8 = (s: string): Bytes => new TextEncoder().encode(s) as Bytes;
const b64 = (b: Uint8Array | ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
function join(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

// ---------- VAPID ----------
const ECDSA = { name: "ECDSA", namedCurve: "P-256" };
export async function makeKeys() {
  const k = await crypto.subtle.generateKey(ECDSA, true, ["sign", "verify"]) as CryptoKeyPair;
  return {
    public_key: b64(await crypto.subtle.exportKey("raw", k.publicKey)),
    private_key: JSON.stringify(await crypto.subtle.exportKey("jwk", k.privateKey)),
  };
}
export async function vapid(endpoint: string, pub: string, priv: CryptoKey) {
  const head = b64(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: DB })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, priv, utf8(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${b64(sig)}, k=${pub}`;
}

// ---------- encryption (aes128gcm) ----------
async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, n: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}
// salt and mine are only passed in by tests (the RFC's worked example); each real message gets fresh ones
export async function encrypt(text: string, sub: Pick<Sub, "p256dh" | "auth">, salt?: Bytes, mine?: CryptoKeyPair): Promise<Bytes> {
  salt ??= crypto.getRandomValues(new Uint8Array(16));
  mine ??= await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const theirs = unb64(sub.p256dh);
  const my = new Uint8Array(await crypto.subtle.exportKey("raw", mine.publicKey));
  const peer = await crypto.subtle.importKey("raw", theirs, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: peer }, mine.privateKey, 256));
  const ikm = await hkdf(unb64(sub.auth), shared, join(utf8("WebPush: info\0"), theirs, my), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(utf8(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, my.length]), my, sealed); // record size 4096, then our public key
}

// ---------- sending ----------
// Several of the same kind at once (orders that filled during class) become one notification.
const MANY: Record<string, (n: number) => string> = {
  limit: (n) => `${n} limit orders filled`,
  join: (n) => `${n} people want to join`,
  approved: (n) => `${n} leagues let you in`,
  asg: (n) => `${n} new assignments on the board`,
  move: (n) => `${n} of your stocks made big moves`,
};
export function bundle(items: Item[]): Notice[] {
  const by = new Map<string, Item[]>();
  for (const i of items) {
    const k = `${i.user} ${MANY[i.kind] ? i.kind : i.id}`;
    by.set(k, [...(by.get(k) || []), i]);
  }
  return [...by.values()].map((g) => {
    const { id: _id, ...first } = g[0];
    const ids = g.map((i) => i.id);
    if (g.length === 1) return { ...first, ids };
    const more = g.length > 4 ? `\nand ${g.length - 3} more` : "";
    return {
      ...first,
      ids,
      title: MANY[first.kind](g.length),
      // several price moves: one "ADA ▲ up 12.0%" line each, and tapping opens the portfolio
      body: g.slice(0, more ? 3 : 4).map((i) => (i.kind === "move" ? i.title : i.body)).join("\n") + more,
      hash: first.kind === "move" ? "#portfolio" : first.hash,
      ttl: Math.min(...g.map((i) => i.ttl)),
    };
  });
}

// "ok", "gone" (the device unsubscribed: forget it) or "fail"
async function send(n: Notice, sub: Sub, pub: string, priv: CryptoKey): Promise<"ok" | "gone" | "fail"> {
  try {
    const msg = { title: n.title, body: n.body, tag: `${n.kind}-${n.ids[0]}`, league: n.league, hash: n.hash };
    const r = await fetch(sub.endpoint, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: await vapid(sub.endpoint, pub, priv),
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        TTL: String(Math.max(60, Math.floor(n.ttl))),
        Urgency: "normal",
      },
      body: await encrypt(JSON.stringify(msg), sub),
    });
    if (r.ok) { await r.body?.cancel(); return "ok"; }
    if (r.status === 404 || r.status === 410) { await r.body?.cancel(); return "gone"; }
    console.error(`push service ${new URL(sub.endpoint).host}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  } catch (e) {
    console.error(`push service ${new URL(sub.endpoint).host}: ${(e as Error).message}`);
  }
  return "fail";
}

export async function run(secret: string) {
  const due = await rpc("push_claim", { p_secret: secret });
  if (!due.public_key) {
    const k = await makeKeys();
    const saved = await rpc("push_set_keys", { p_secret: secret, p_public: k.public_key, p_private: k.private_key });
    return { keys: saved ? "made" : "already there", sent: 0 };
  }
  if (!due.items.length) return { sent: 0 };
  const priv = await crypto.subtle.importKey("jwk", JSON.parse(due.private_key), ECDSA, false, ["sign"]);
  const done: number[] = [], gone = new Set<number>();
  let sent = 0;
  await Promise.all(bundle(due.items).map(async (n) => {
    const res = await Promise.all(n.subs.map((s) => send(n, s, due.public_key, priv)));
    n.subs.forEach((s, i) => { if (res[i] === "gone") gone.add(s.id); });
    const ok = res.filter((r) => r === "ok").length;
    sent += ok;
    // Finished once any device has it (trying again would repeat it there), or when there's nothing left to try.
    // Otherwise push_claim offers it again in 5 minutes.
    if (ok || !res.includes("fail")) done.push(...n.ids);
  }));
  await rpc("push_done", { p_secret: secret, p_ids: done, p_gone: [...gone] });
  return { sent };
}

Deno.serve(async (req: Request) => {
  const secret = req.headers.get("x-push-secret");
  if (req.method !== "POST" || !secret) return new Response("Not found", { status: 404 });
  try {
    return Response.json(await run(secret));
  } catch (e) {
    console.error((e as Error).message);
    return new Response("Failed", { status: 500 }); // the reason is in the function's log, not in the answer
  }
});
