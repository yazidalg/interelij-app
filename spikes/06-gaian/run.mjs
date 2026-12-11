// Spike 6: Gaian API v2 sandbox. Quote USDC (Stellar, chainId 148) to IDR, place order, send USDC, verify, poll status.
// Usage: node spikes/06-gaian/run.mjs   (reads apps/web/.env.local; payout account must hold a little testnet USDC)
import { createHmac, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Horizon, Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";

const root = fileURLToPath(new URL("../../", import.meta.url));
const env = Object.fromEntries(
  readFileSync(root + "apps/web/.env.local", "utf8").split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const BASE = env.GAIAN_API_URL;
const payout = Keypair.fromSecret(env.PAYOUT_ACCOUNT_SECRET);
const horizon = new Horizon.Server(env.NEXT_PUBLIC_STELLAR_HORIZON_URL);

// --- Signed client: base64url(HMAC_SHA256(secret, key+method+path+query+body+ts)), "=" padding kept ---
const canonical = (p) => (p ? JSON.stringify(Object.fromEntries(Object.keys(p).sort().map((k) => [k, p[k]]))) : "");
async function gaian(method, path, { query = "", body } = {}) {
  const ts = Math.floor(Date.now() / 1000).toString();
  const raw = canonical(body);
  const sig = createHmac("sha256", env.GAIAN_API_SECRET)
    .update(env.GAIAN_API_KEY + method + path + query + raw + ts).digest("base64").replace(/\+/g, "-").replace(/\//g, "_");
  const res = await fetch(BASE + path + (query ? "?" + query : ""), {
    method,
    headers: {
      "content-type": "application/json", "X-Gaian-Key": env.GAIAN_API_KEY,
      "X-Gaian-Signature": sig, "X-Gaian-Timestamp": ts, "X-Request-ID": randomUUID(),
    },
    body: raw || undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
const show = (label, r) => console.log(`${label}: ${r.status} ${JSON.stringify(r.json).slice(0, 400)}`);

// --- 1. Auth + indicative IDR rate ---
const rate = await gaian("GET", "/api/v2/exchange-rate", { query: "country=ID" });
show("exchange-rate ID", rate);

// --- 2. User + Stellar wallet (persisted across runs) ---
const buildDir = fileURLToPath(new URL("./build/", import.meta.url));
mkdirSync(buildDir, { recursive: true });
const stateFile = buildDir + "state.json";
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
if (!state.userId) {
  const u = await gaian("POST", "/api/v2/users", { body: { email: `payout+${Date.now()}@interelij.test` } });
  show("create user", u);
  state.userId = u.json?.data?.userId;
  if (!state.userId) { console.log("FAIL"); process.exit(1); }
  const w = await gaian("POST", `/api/v2/users/${state.userId}/wallets`, { body: { address: payout.publicKey(), chain: "stellar" } });
  show("link wallet", w);
  writeFileSync(stateFile, JSON.stringify(state, null, 2));
}
console.log("userId:", state.userId);
show("markets", await gaian("GET", `/api/v2/users/${state.userId}/markets`));

// --- 3. Quote: Indonesian QRIS first, then the sandbox VietQR sample (spec fallback) ---
// Static QRIS built to the EMVCo layout with a valid CRC; merchant data is fake.
const crc16 = (s) => {
  let crc = 0xffff;
  for (const c of Buffer.from(s, "utf8")) { crc ^= c << 8; for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff; }
  return crc.toString(16).toUpperCase().padStart(4, "0");
};
const tlv = (id, v) => id + String(v.length).padStart(2, "0") + v;
const qrisBody = tlv("00", "01") + tlv("01", "11")
  + tlv("26", tlv("00", "ID.CO.QRIS.WWW") + tlv("01", "936008980000000001") + tlv("02", "ID1026000000001") + tlv("03", "UMI"))
  + tlv("51", tlv("00", "ID.CO.QRIS.WWW") + tlv("02", "ID1026000000001") + tlv("03", "UMI"))
  + tlv("52", "5411") + tlv("53", "360") + tlv("58", "ID") + tlv("59", "TOKO BANGUNAN SEJAHTERA") + tlv("60", "JAKARTA") + tlv("61", "10110") + "6304";
const QRIS = qrisBody + crc16(qrisBody);
const VIETQR = "00020101021238600010A00000072701300006970407011697040000000000180208QRIBFTTA53037045802VN63047A5B";

const base = { chainId: 148, settlementCurrency: "USDC", userId: state.userId, fromAddress: payout.publicKey() };
let quote = await gaian("POST", "/api/v2/quote", { body: { ...base, qrString: QRIS, amount: 16000, country: "ID" } });
show("quote IDR (QRIS)", quote);
let corridor = "IDR";
if (!quote.json?.success) {
  corridor = "VND (sandbox VietQR fallback)";
  quote = await gaian("POST", "/api/v2/quote", { body: { ...base, qrString: VIETQR, amount: 26000, country: "VN" } });
  show("quote VND (VietQR)", quote);
}
if (!quote.json?.success) { console.log("FAIL"); process.exit(1); }

// --- 4. Order ---
const order = await gaian("POST", "/api/v2/orders", { body: { quoteId: quote.json.data.quoteId } });
show("order", order);
const o = order.json?.data;
if (!o?.encodedTransaction) { console.log("FAIL"); process.exit(1); }

// --- 5. Sign + broadcast the encoded Stellar transaction from the payout account ---
const tx = TransactionBuilder.fromXDR(o.encodedTransaction, Networks.TESTNET);
console.log("encoded tx source:", tx.source, "ops:", tx.operations.map((op) => `${op.type} ${op.amount ?? ""} ${op.asset?.code ?? ""} -> ${op.destination ?? ""}`).join("; "));
tx.sign(payout);
const sent = await horizon.submitTransaction(tx);
console.log("sent:", sent.hash, `https://stellar.expert/explorer/testnet/tx/${sent.hash}`);

// --- 6. Verify + poll (no webhooks) ---
show("verify", await gaian("POST", `/api/v2/orders/${o.orderId}/verify`, { body: { transactionHash: sent.hash } }));
let last;
for (let i = 0; i < 20; i++) {
  last = await gaian("GET", `/api/v2/orders/${o.orderId}`);
  const label = last.json?.data?.statusLabel;
  console.log(`poll ${i}: ${label}`);
  if (["completed", "success", "failed", "refunded", "expired", "cancelled"].includes(label)) break;
  await new Promise((r) => setTimeout(r, 6000));
}
show("final", last);
const done = ["completed", "success"].includes(last.json?.data?.statusLabel);
console.log(`corridor: ${corridor}`);
console.log(done && corridor === "IDR" ? "PASS" : done ? "PASS (fallback corridor)" : "FAIL");
