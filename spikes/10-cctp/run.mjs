// Spike 10: Circle CCTP V2 from an EVM testnet into Stellar testnet, through Circle's CctpForwarder.
//
//   node spikes/10-cctp/run.mjs            reads apps/web/.env.local
//
// Needs: `stellar` identity "item4" (stellar keys generate item4 --network testnet --fund) to pay the Stellar mint,
// and CCTP_SPIKE_EVM_PRIVATE_KEY (0x..., env or apps/web/.env.local) holding Base Sepolia ETH + USDC for the burn.
// Without that key, or without funds on it, the script runs every step that needs no funds (on-chain reads on both
// chains, hookData and message encoding, a full eth_call simulation of the burn, a Stellar simulation of
// mint_and_forward with a well-formed message) and prints the address to fund.
//
// Optional env: CCTP_SPIKE_AMOUNT (USDC, default 1), CCTP_SPIKE_RECIPIENT (G/C strkey, default the item4 key),
// CCTP_SPIKE_FAST=1 (fast transfer, pays Circle's fee), CCTP_SPIKE_BURN_TX=0x... (skip the burn, resume polling).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  Account, Address, Asset, BASE_FEE, Contract, Horizon, Keypair, Networks, Operation, StrKey, TransactionBuilder, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import {
  concat, createPublicClient, createWalletClient, encodeAbiParameters, encodeFunctionData, erc20Abi, formatUnits, http, keccak256,
  numberToHex, pad, parseAbi, parseUnits, toBytes, toHex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { arbitrumSepolia, baseSepolia, sepolia } from "viem/chains";

const root = fileURLToPath(new URL("../../", import.meta.url));
const envFile = root + "apps/web/.env.local";
const fileEnv = existsSync(envFile)
  ? Object.fromEntries(
      readFileSync(envFile, "utf8").split("\n")
        .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
    )
  : {};
const env = { ...fileEnv, ...Object.fromEntries(Object.entries(process.env).filter(([, v]) => v)) };

// --- Addresses (docs/SPIKES.md R2; every one is read back on chain below) ---
const STELLAR_DOMAIN = 27;
const TOKEN_MESSENGER_MINTER = "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP";
const MESSAGE_TRANSMITTER = "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY";
const FORWARDER = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
const STELLAR_USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const TOKEN_MESSENGER_V2 = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA";
const MESSAGE_TRANSMITTER_V2 = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";
const IRIS = env.CCTP_IRIS_API_URL || "https://iris-api-sandbox.circle.com";
const EVM = [
  { name: "Base Sepolia", chain: baseSepolia, domain: 6, usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", rpc: env.CCTP_BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org" },
  { name: "Arbitrum Sepolia", chain: arbitrumSepolia, domain: 3, usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d", rpc: "https://sepolia-rollup.arbitrum.io/rpc" },
  { name: "Ethereum Sepolia", chain: sepolia, domain: 0, usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", rpc: "https://ethereum-sepolia-rpc.publicnode.com" },
];
const SOURCE = EVM[0];

const tmAbi = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
  "function localMessageTransmitter() view returns (address)",
  "function messageBodyVersion() view returns (uint32)",
  "function remoteTokenMessengers(uint32) view returns (bytes32)",
  "function getMinFeeAmount(uint256 amount) view returns (uint256)",
  "event DepositForBurn(address indexed burnToken, uint256 amount, address indexed depositor, bytes32 mintRecipient, uint32 destinationDomain, bytes32 destinationTokenMessenger, bytes32 destinationCaller, uint256 maxFee, uint32 indexed minFinalityThreshold, bytes hookData)",
]);
const mtAbi = parseAbi(["function localDomain() view returns (uint32)", "function version() view returns (uint32)"]);

const log = (...a) => console.log(...a);
const step = (s) => log(`\n== ${s}`);
const results = [];
const check = (name, ok, detail = "") => {
  results.push([name, ok]);
  log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `: ${detail}` : ""}`);
};

// --- Encoding (mirrors circlefin/stellar-cctp contracts/cctp-forwarder/src/message.rs) ---
/** 32-byte contract id of a C... strkey: what address_to_bytes32 gives for a contract address. */
const contractBytes32 = (c) => toHex(StrKey.decodeContract(c));
/** 24 bytes (zero: no Circle forwarding-service magic), u32 BE hook version 0, u32 BE length, strkey as UTF-8. */
function hookData(recipient) {
  const s = toBytes(recipient);
  return concat([toHex(new Uint8Array(24)), pad(numberToHex(0), { size: 4 }), pad(numberToHex(s.length), { size: 4 }), toHex(s)]);
}
/** A MessageV2 + BurnMessageV2 as the source chain would emit it (nonce and finalityExecuted are filled by Iris). */
function messageV2({ sourceDomain, sender, burnToken, amount, messageSender, maxFee, hook, finalityExecuted = 2000, nonce }) {
  const u32 = (n) => pad(numberToHex(n), { size: 4 });
  const u256 = (n) => pad(numberToHex(n), { size: 32 });
  const body = concat([
    u32(1), pad(burnToken, { size: 32 }), contractBytes32(FORWARDER), u256(amount), pad(messageSender, { size: 32 }),
    u256(maxFee), u256(0n), u256(0n), hook,
  ]);
  return concat([
    u32(1), u32(sourceDomain), u32(STELLAR_DOMAIN), nonce ?? keccak256(toBytes(`spike-10-${Date.now()}`)), sender,
    contractBytes32(TOKEN_MESSENGER_MINTER), contractBytes32(FORWARDER), u32(2000), u32(finalityExecuted), body,
  ]);
}
/** Decodes the fields the backend checks. Offsets from cctp-utils message/mod.rs and burn_message/mod.rs. */
function decodeMessage(hex) {
  const b = toBytes(hex);
  const u32 = (o) => new DataView(b.buffer, b.byteOffset + o, 4).getUint32(0);
  const b32 = (o) => toHex(b.slice(o, o + 32));
  const body = 148;
  const hook = b.slice(body + 228);
  const len = hook.length >= 32 ? new DataView(hook.buffer, hook.byteOffset + 28, 4).getUint32(0) : 0;
  return {
    version: u32(0), sourceDomain: u32(4), destinationDomain: u32(8), nonce: b32(12), sender: b32(44), recipient: b32(76),
    destinationCaller: b32(108), minFinality: u32(140), finalityExecuted: u32(144),
    burnToken: b32(body + 4), mintRecipient: b32(body + 36), amount: BigInt(b32(body + 68)), maxFee: BigInt(b32(body + 132)),
    feeExecuted: BigInt(b32(body + 164)),
    hookVersion: hook.length >= 32 ? new DataView(hook.buffer, hook.byteOffset + 24, 4).getUint32(0) : null,
    hookRecipient: new TextDecoder().decode(hook.slice(32, 32 + len)),
  };
}

// --- Stellar helpers ---
const soroban = new rpc.Server(env.NEXT_PUBLIC_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org");
const horizon = new Horizon.Server(env.NEXT_PUBLIC_STELLAR_HORIZON_URL || "https://horizon-testnet.stellar.org");
const readOnly = async (contractId, method, args = []) => {
  const src = new Account(Keypair.fromRawEd25519Seed(Buffer.alloc(32)).publicKey(), "0");
  const tx = new TransactionBuilder(src, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .setTimeout(60).addOperation(new Contract(contractId).call(method, ...args)).build();
  const sim = await soroban.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return sim.result ? scValToNative(sim.result.retval) : undefined;
};
const mintCall = (message, attestation) =>
  new Contract(FORWARDER).call("mint_and_forward", nativeToScVal(Buffer.from(toBytes(message))), nativeToScVal(Buffer.from(toBytes(attestation))));
async function simulateMint(payer, message, attestation) {
  const tx = new TransactionBuilder(await soroban.getAccount(payer.publicKey()), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .setTimeout(60).addOperation(mintCall(message, attestation)).build();
  return soroban.simulateTransaction(tx);
}
const usdcBalance = (addr) =>
  readOnly(STELLAR_USDC_SAC, "balance", [new Address(addr).toScVal()]).then((v) => BigInt(v), () => null);

// =====================================================================================================
const payer = Keypair.fromSecret(execFileSync("stellar", ["keys", "show", "item4"], { encoding: "utf8" }).trim());
const recipient = env.CCTP_SPIKE_RECIPIENT || payer.publicKey();

step("Stellar recipient");
if (recipient.startsWith("G")) {
  // The forwarder transfers USDC to the recipient; a G account needs a USDC trustline first (a C account does not).
  const acc = await horizon.loadAccount(recipient);
  const has = acc.balances.some((b) => b.asset_code === "USDC" && b.asset_issuer === env.NEXT_PUBLIC_USDC_ISSUER);
  if (!has && recipient === payer.publicKey()) {
    const t = new TransactionBuilder(acc, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .setTimeout(60).addOperation(Operation.changeTrust({ asset: new Asset("USDC", env.NEXT_PUBLIC_USDC_ISSUER) })).build();
    t.sign(payer);
    log(`added USDC trustline: ${(await horizon.submitTransaction(t)).hash}`);
  } else log(`USDC trustline: ${has ? "yes" : "MISSING (the mint would fail)"}`);
}
const localDomain = await readOnly(MESSAGE_TRANSMITTER, "get_local_domain").catch((e) => `error ${e.message.slice(0, 80)}`);
check("MessageTransmitter local domain is 27", localDomain === STELLAR_DOMAIN, String(localDomain));
const fTmm = await readOnly(FORWARDER, "get_token_messenger_minter");
const fMt = await readOnly(FORWARDER, "get_message_transmitter");
check("forwarder points at the TokenMessengerMinter", fTmm === TOKEN_MESSENGER_MINTER, fTmm);
check("forwarder points at the MessageTransmitter", fMt === MESSAGE_TRANSMITTER, fMt);
const msgVersion = await readOnly(FORWARDER, "get_expected_message_version");
const burnVersion = await readOnly(FORWARDER, "get_expected_burn_msg_version");
check("forwarder expects message v1 and burn message v1", msgVersion === 1 && burnVersion === 1, `${msgVersion}/${burnVersion}`);
check("forwarder not paused", (await readOnly(FORWARDER, "paused")) === false);
log(`forwarder bytes32 (mintRecipient, destinationCaller): ${contractBytes32(FORWARDER)}`);
log(`TokenMessengerMinter bytes32 (message recipient):       ${contractBytes32(TOKEN_MESSENGER_MINTER)}`);

step("EVM side, read on chain");
const evmReads = {};
for (const c of EVM) {
  const client = createPublicClient({ chain: c.chain, transport: http(c.rpc) });
  try {
    const [symbol, decimals, mt, remote, localDom] = await Promise.all([
      client.readContract({ address: c.usdc, abi: erc20Abi, functionName: "symbol" }),
      client.readContract({ address: c.usdc, abi: erc20Abi, functionName: "decimals" }),
      client.readContract({ address: TOKEN_MESSENGER_V2, abi: tmAbi, functionName: "localMessageTransmitter" }),
      client.readContract({ address: TOKEN_MESSENGER_V2, abi: tmAbi, functionName: "remoteTokenMessengers", args: [STELLAR_DOMAIN] }),
      client.readContract({ address: MESSAGE_TRANSMITTER_V2, abi: mtAbi, functionName: "localDomain" }),
    ]);
    const minFee = await client
      .readContract({ address: TOKEN_MESSENGER_V2, abi: tmAbi, functionName: "getMinFeeAmount", args: [1_000_000n] })
      .catch(() => "n/a");
    evmReads[c.name] = { minFee };
    check(
      `${c.name}: USDC ${c.usdc}, domain ${c.domain}, remote messenger for 27 = Stellar TMM`,
      symbol === "USDC" && decimals === 6 && mt.toLowerCase() === MESSAGE_TRANSMITTER_V2.toLowerCase() &&
        localDom === c.domain && remote === contractBytes32(TOKEN_MESSENGER_MINTER),
      `symbol ${symbol}, decimals ${decimals}, localDomain ${localDom}, remote(27) ${remote}, getMinFeeAmount(1 USDC) ${minFee}`,
    );
  } catch (e) {
    check(`${c.name} reads`, false, e.shortMessage ?? e.message);
  }
}

step("hookData and message encoding");
const hook = hookData(recipient);
log(`recipient ${recipient}\nhookData  ${hook}`);
check("hookData is 32 + strkey length bytes", toBytes(hook).length === 32 + recipient.length);
const synthetic = messageV2({
  sourceDomain: SOURCE.domain, sender: pad(TOKEN_MESSENGER_V2, { size: 32 }), burnToken: SOURCE.usdc, amount: 1_000_000n,
  messageSender: pad("0x000000000000000000000000000000000000dEaD", { size: 32 }), maxFee: 0n, hook,
});
const dec = decodeMessage(synthetic);
check("decoder round trip", dec.destinationDomain === 27 && dec.hookRecipient === recipient && dec.mintRecipient === contractBytes32(FORWARDER));

step("Stellar: simulate mint_and_forward with a well-formed message and a fake attestation");
// The forwarder validates the message (format, versions, recipient = TMM, mintRecipient = forwarder, hookData) before
// it calls the MessageTransmitter, which then checks the attestation. So a good message must fail only there.
const fakeAttestation = toHex(new Uint8Array(65));
const good = await simulateMint(payer, synthetic, fakeAttestation);
const goodErr = rpc.Api.isSimulationError(good) ? good.error : "no error";
const forwarderCode = goodErr.match(/Error\(Contract, #(73\d\d)\)/)?.[1];
check("forwarder accepts our message (fails later, at the attestation)", !forwarderCode && /Error\(Contract/.test(goodErr), goodErr.split("\n")[0]);
const badHook = concat([toHex(new Uint8Array(24)), pad(numberToHex(1), { size: 4 }), toHex(toBytes(hook).slice(28))]);
const bad = await simulateMint(payer, messageV2({ ...{ sourceDomain: SOURCE.domain, sender: pad(TOKEN_MESSENGER_V2, { size: 32 }), burnToken: SOURCE.usdc, amount: 1_000_000n, messageSender: pad("0x000000000000000000000000000000000000dEaD", { size: 32 }), maxFee: 0n }, hook: badHook }), fakeAttestation);
const badErr = rpc.Api.isSimulationError(bad) ? bad.error : "no error";
check("control: hook version 1 is refused by the forwarder (InvalidHookVersion 7313)", /#7313/.test(badErr), badErr.split("\n")[0]);

step("Real Stellar-bound CCTP traffic on testnet (forwarder events in RPC retention)");
try {
  const latest = (await soroban.getLatestLedger()).sequence;
  const ev = await soroban.getEvents({ startLedger: latest - 100_000, filters: [{ type: "contract", contractIds: [FORWARDER] }], limit: 5 });
  log(`${ev.events.length} forwarder events since ledger ${latest - 100_000}`);
  for (const e of ev.events.filter((x) => scValToNative(x.topic[0]) === "mint_and_forward").slice(0, 1)) {
    if (scValToNative(e.topic[0]) !== "mint_and_forward") continue;
    log(`  ${e.txHash} ${e.topic.map((t) => scValToNative(t)).join(",")} ${JSON.stringify(scValToNative(e.value), (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
    const tx = await soroban.getTransaction(e.txHash);
    let parsed = TransactionBuilder.fromXdr(tx.envelopeXdr.toXDR("base64"), Networks.TESTNET);
    if ("innerTransaction" in parsed) parsed = parsed.innerTransaction;
    // stellar-sdk 17 serialises the host function as SEP-51 JSON: bytes come out as hex.
    const op = JSON.parse(JSON.stringify(parsed.operations[0].func)).invoke_contract;
    if (op.function_name === "mint_and_forward") {
      const raw = `0x${op.args[0].bytes}`;
      const m = decodeMessage(raw);
      log(`    message ${raw}`);
      log(`    hook magic (first 24 bytes): ${toHex(toBytes(raw).slice(148 + 228, 148 + 228 + 24))}`);
      log(`    decoded: domain ${m.sourceDomain} -> ${m.destinationDomain}, mintRecipient ${m.mintRecipient === contractBytes32(FORWARDER) ? "= forwarder" : m.mintRecipient}, destinationCaller ${m.destinationCaller === contractBytes32(FORWARDER) ? "= forwarder" : m.destinationCaller}, hook v${m.hookVersion} -> ${m.hookRecipient}, amount ${m.amount}, fee ${m.feeExecuted}, finality ${m.finalityExecuted}`);
      const validRecipient = StrKey.isValidEd25519PublicKey(m.hookRecipient) || StrKey.isValidContract(m.hookRecipient) || StrKey.isValidMed25519PublicKey(m.hookRecipient);
      check("a real mint_and_forward message decodes with our layout", m.destinationDomain === 27 && m.hookVersion === 0 && validRecipient);
    }
  }
} catch (e) {
  log(`could not scan events: ${e.message}`);
}

step(`Iris reachability (${IRIS})`);
let irisOk = false;
try {
  const r = await fetch(`${IRIS}/v2/burn/USDC/fees/${SOURCE.domain}/${STELLAR_DOMAIN}`);
  irisOk = true;
  log(`fees ${SOURCE.domain} -> 27: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
} catch (e) {
  log(`Iris unreachable from this machine: ${e.cause?.code ?? e.cause?.message ?? e.message} (TLS interception on this network; the app calls Iris from the server)`);
}

step(`${SOURCE.name}: simulate the approve + depositForBurnWithHook`);
const evmKey = env.CCTP_SPIKE_EVM_PRIVATE_KEY;
const account = evmKey ? privateKeyToAccount(evmKey) : null;
const pub = createPublicClient({ chain: SOURCE.chain, transport: http(SOURCE.rpc) });
const amount = parseUnits(env.CCTP_SPIKE_AMOUNT || "1", 6);
const fast = env.CCTP_SPIKE_FAST === "1";
const minFeeFast = typeof evmReads[SOURCE.name]?.minFee === "bigint" ? evmReads[SOURCE.name].minFee : 0n;
// Fast transfers (threshold 1000) pay Circle's fee, capped by maxFee; standard (2000) pays none.
const maxFee = fast ? (amount * 2n) / 1000n + minFeeFast : 0n;
const burnArgs = [amount, STELLAR_DOMAIN, contractBytes32(FORWARDER), SOURCE.usdc, contractBytes32(FORWARDER), maxFee, fast ? 1000 : 2000, hook];
const from = account?.address ?? "0x000000000000000000000000000000000000bEEF";
// FiatToken v2.2 storage: balances at slot 9, allowances at slot 10. Overridden only for this eth_call.
const balSlot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [from, 9n]));
const allowSlot = keccak256(
  encodeAbiParameters([{ type: "address" }, { type: "bytes32" }], [TOKEN_MESSENGER_V2, keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [from, 10n]))]),
);
try {
  await pub.call({
    account: from,
    to: TOKEN_MESSENGER_V2,
    data: encodeFunctionData({ abi: tmAbi, functionName: "depositForBurnWithHook", args: burnArgs }),
    stateOverride: [
      { address: from, balance: parseUnits("1", 18) },
      { address: SOURCE.usdc, stateDiff: [{ slot: balSlot, value: pad(numberToHex(amount * 10n), { size: 32 }) }, { slot: allowSlot, value: pad(numberToHex(amount * 10n), { size: 32 }) }] },
    ],
  });
  check(`depositForBurnWithHook simulates OK (balance and allowance overridden), ${fast ? "fast" : "standard"}`, true);
} catch (e) {
  check("depositForBurnWithHook simulation", false, (e.shortMessage ?? e.message).split("\n")[0]);
}

step("Live run");
if (!account) {
  log(`No CCTP_SPIKE_EVM_PRIVATE_KEY. Create one (never commit it), e.g.\n  node -e "console.log(require('viem/accounts').generatePrivateKey())"\nput it in apps/web/.env.local as CCTP_SPIKE_EVM_PRIVATE_KEY=0x..., fund it and rerun.`);
  summary();
  process.exit(0);
}
const [eth, usdc] = await Promise.all([
  pub.getBalance({ address: account.address }),
  pub.readContract({ address: SOURCE.usdc, abi: erc20Abi, functionName: "balanceOf", args: [account.address] }),
]);
log(`EVM address ${account.address}: ${formatUnits(eth, 18)} ETH, ${formatUnits(usdc, 6)} USDC on ${SOURCE.name}`);
let burnTx = env.CCTP_SPIKE_BURN_TX;
if (!burnTx && (eth === 0n || usdc < amount)) {
  log(`\nFUND ME: send Base Sepolia ETH (gas, e.g. https://www.alchemy.com/faucets/base-sepolia) and at least ${formatUnits(amount, 6)} USDC
(https://faucet.circle.com, network "Base Sepolia") to ${account.address}, then rerun: node spikes/10-cctp/run.mjs`);
  summary();
  process.exit(0);
}
const wallet = createWalletClient({ account, chain: SOURCE.chain, transport: http(SOURCE.rpc) });
if (!burnTx) {
  const allowance = await pub.readContract({ address: SOURCE.usdc, abi: erc20Abi, functionName: "allowance", args: [account.address, TOKEN_MESSENGER_V2] });
  if (allowance < amount) {
    const h = await wallet.writeContract({ address: SOURCE.usdc, abi: erc20Abi, functionName: "approve", args: [TOKEN_MESSENGER_V2, amount] });
    await pub.waitForTransactionReceipt({ hash: h });
    log(`approve ${h}`);
  }
  burnTx = await wallet.writeContract({ address: TOKEN_MESSENGER_V2, abi: tmAbi, functionName: "depositForBurnWithHook", args: burnArgs });
  const rc = await pub.waitForTransactionReceipt({ hash: burnTx });
  check("burn mined", rc.status === "success", `${SOURCE.chain.blockExplorers.default.url}/tx/${burnTx}`);
}
log(`burn tx ${burnTx}`);
if (!irisOk) {
  log("Iris is unreachable here, so the attestation cannot be fetched from this machine. Rerun from another network with CCTP_SPIKE_BURN_TX set.");
  summary();
  process.exit(0);
}

step("Poll Iris for the attestation");
let msg;
for (let i = 0; i < 180; i++) {
  const r = await fetch(`${IRIS}/v2/messages/${SOURCE.domain}?transactionHash=${burnTx}`);
  const j = r.ok ? await r.json() : null;
  msg = j?.messages?.[0];
  if (msg?.status === "complete" && msg.attestation && msg.attestation !== "PENDING") break;
  if (i % 6 === 0) log(`  ${new Date().toISOString()} ${r.status} ${msg?.status ?? "no message yet"}`);
  await new Promise((s) => setTimeout(s, 10_000));
}
if (msg?.status !== "complete") {
  log("attestation not ready after 30 min; rerun with CCTP_SPIKE_BURN_TX to resume");
  summary();
  process.exit(1);
}
const real = decodeMessage(msg.message);
log(`decoded: ${JSON.stringify(real, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
check("Iris message: destination 27, mintRecipient and destinationCaller = forwarder, hook recipient as sent",
  real.destinationDomain === 27 && real.mintRecipient === contractBytes32(FORWARDER) && real.destinationCaller === contractBytes32(FORWARDER) && real.hookRecipient === recipient);

step("Stellar: mint_and_forward paid by item4");
const before = await usdcBalance(recipient);
const tx = new TransactionBuilder(await soroban.getAccount(payer.publicKey()), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
  .setTimeout(60).addOperation(mintCall(msg.message, msg.attestation)).build();
const prepared = await soroban.prepareTransaction(tx);
prepared.sign(payer);
const sent = await soroban.sendTransaction(prepared);
const final = await soroban.pollTransaction(sent.hash, { attempts: 30 });
check("mint_and_forward succeeded", final.status === "SUCCESS", `https://stellar.expert/explorer/testnet/tx/${sent.hash}`);
const after = await usdcBalance(recipient);
log(`recipient USDC (7 decimals): ${before} -> ${after} (burned ${amount} at 6 decimals = ${amount * 10n} at 7, fee ${real.feeExecuted})`);
check("recipient received burned amount minus fee", before !== null && after !== null && after - before === (amount - real.feeExecuted) * 10n);
summary();

function summary() {
  const failed = results.filter(([, ok]) => !ok);
  log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? `; failed: ${failed.map(([n]) => n).join("; ")}` : ""}`);
}
