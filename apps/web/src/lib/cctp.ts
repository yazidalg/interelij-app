import { StrKey } from "@stellar/stellar-sdk";
import { bytesToHex, concat, hexToBytes, numberToHex, pad, parseAbi, stringToBytes, type Hex } from "viem";

// Circle CCTP V2 into Stellar testnet (docs/SPIKES.md, spike 10). Shared by the browser (burn) and the server (relay).
//
// A burn on an EVM testnet names Circle's CctpForwarder on Stellar as mintRecipient and destinationCaller, and the
// real Stellar recipient in hookData. Anyone may then call CctpForwarder.mint_and_forward(message, attestation): it
// mints through the TokenMessengerMinter and transfers the USDC to that recipient. Layouts below are byte for byte
// from circlefin/stellar-cctp (cctp-utils message and burn_message, cctp-forwarder/src/message.rs) and were checked
// against real Stellar-bound messages on testnet (spikes/10-cctp/result.txt).

export const STELLAR_DOMAIN = 27;
export const CCTP_STELLAR = {
  tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
  messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
  forwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
} as const;
/** Same address on every EVM testnet (Circle's EVM contracts page). */
export const TOKEN_MESSENGER_V2 = "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA" as const;

/** Finality thresholds: 1000 = fast (Circle's fee, seconds to a minute), 2000 = standard (no fee, waits for finality). */
export const FINALITY = { fast: 1000, standard: 2000 } as const;

export type SourceChain = {
  key: "base-sepolia" | "arbitrum-sepolia" | "ethereum-sepolia";
  name: string;
  /** CCTP domain id. */
  domain: number;
  chainId: number;
  usdc: `0x${string}`;
  explorer: string;
  rpcUrl: string;
};

// Each chain's USDC, domain and remote messenger for domain 27 were read on chain in spike 10.
export const SOURCE_CHAINS: SourceChain[] = [
  {
    key: "base-sepolia", name: "Base Sepolia", domain: 6, chainId: 84532, usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    explorer: "https://sepolia.basescan.org", rpcUrl: process.env.NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org",
  },
  {
    key: "arbitrum-sepolia", name: "Arbitrum Sepolia", domain: 3, chainId: 421614, usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    explorer: "https://sepolia.arbiscan.io", rpcUrl: process.env.NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL || "https://sepolia-rollup.arbitrum.io/rpc",
  },
  {
    key: "ethereum-sepolia", name: "Ethereum Sepolia", domain: 0, chainId: 11155111, usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    explorer: "https://sepolia.etherscan.io", rpcUrl: process.env.NEXT_PUBLIC_ETHEREUM_SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
  },
];
export const chainByDomain = (domain: number) => SOURCE_CHAINS.find((c) => c.domain === domain);

export const tokenMessengerAbi = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

/** The 32-byte id of a Stellar contract (C...), as Soroban's address_to_bytes32 gives it. */
export const contractBytes32 = (contractId: string): Hex => bytesToHex(StrKey.decodeContract(contractId));
export const FORWARDER_BYTES32 = contractBytes32(CCTP_STELLAR.forwarder);
export const TOKEN_MESSENGER_MINTER_BYTES32 = contractBytes32(CCTP_STELLAR.tokenMessengerMinter);

export const isStellarRecipient = (a: string) =>
  StrKey.isValidEd25519PublicKey(a) || StrKey.isValidContract(a) || StrKey.isValidMed25519PublicKey(a);

/**
 * hookData for the forwarder: 24 bytes (zero; Circle's forwarding service uses "cctp-forward" here, which does not
 * cover Stellar), u32 big-endian hook version 0, u32 big-endian strkey length, the recipient's strkey as UTF-8.
 */
export function encodeHookData(recipient: string): Hex {
  if (!isStellarRecipient(recipient)) throw new Error("Not a Stellar G, M or C address");
  const s = stringToBytes(recipient);
  return concat([bytesToHex(new Uint8Array(24)), pad(numberToHex(0), { size: 4 }), pad(numberToHex(s.length), { size: 4 }), bytesToHex(s)]);
}

export function decodeHookData(hook: Hex | Uint8Array): { version: number; recipient: string } | null {
  const b = typeof hook === "string" ? hexToBytes(hook) : hook;
  if (b.length < 32) return null;
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const len = view.getUint32(28);
  if (b.length < 32 + len) return null;
  return { version: view.getUint32(24), recipient: new TextDecoder().decode(b.slice(32, 32 + len)) };
}

/** The arguments of depositForBurnWithHook for a burn into `recipient` on Stellar. Amount in 6-decimal units. */
export function burnArgs(input: { amount: bigint; chain: SourceChain; recipient: string; fast: boolean; maxFee: bigint }) {
  return [
    input.amount, STELLAR_DOMAIN, FORWARDER_BYTES32, input.chain.usdc, FORWARDER_BYTES32, input.maxFee,
    input.fast ? FINALITY.fast : FINALITY.standard, encodeHookData(input.recipient),
  ] as const;
}

export type CctpMessage = {
  version: number;
  sourceDomain: number;
  destinationDomain: number;
  nonce: Hex;
  sender: Hex;
  recipient: Hex;
  destinationCaller: Hex;
  minFinalityThreshold: number;
  finalityThresholdExecuted: number;
  burn: {
    version: number;
    burnToken: Hex;
    mintRecipient: Hex;
    /** Burned amount, 6 decimals. */
    amount: bigint;
    messageSender: Hex;
    maxFee: bigint;
    feeExecuted: bigint;
    hook: { version: number; recipient: string } | null;
  };
};

const MESSAGE_BODY = 148;
const HOOK_DATA = 228;

/** Decodes a CCTP V2 message carrying a burn message. Throws on anything too short to be one. */
export function decodeCctpMessage(hex: Hex): CctpMessage {
  const b = hexToBytes(hex);
  if (b.length < MESSAGE_BODY + HOOK_DATA) throw new Error("Not a CCTP V2 burn message");
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u32 = (o: number) => view.getUint32(o);
  const b32 = (o: number) => bytesToHex(b.slice(o, o + 32));
  const u256 = (o: number) => BigInt(b32(o));
  const body = MESSAGE_BODY;
  return {
    version: u32(0), sourceDomain: u32(4), destinationDomain: u32(8), nonce: b32(12), sender: b32(44), recipient: b32(76),
    destinationCaller: b32(108), minFinalityThreshold: u32(140), finalityThresholdExecuted: u32(144),
    burn: {
      version: u32(body), burnToken: b32(body + 4), mintRecipient: b32(body + 36), amount: u256(body + 68),
      messageSender: b32(body + 100), maxFee: u256(body + 132), feeExecuted: u256(body + 164),
      hook: decodeHookData(b.slice(body + HOOK_DATA)),
    },
  };
}

/**
 * Why a message must not be relayed for `expectedRecipient`, or null when it is a burn into Stellar through the
 * forwarder for that recipient, from a supported chain's USDC.
 */
export function messageProblem(m: CctpMessage, expected: { sourceDomain: number; recipient: string }): string | null {
  const chain = chainByDomain(m.sourceDomain);
  if (m.destinationDomain !== STELLAR_DOMAIN) return `Destination domain is ${m.destinationDomain}, not Stellar (27)`;
  if (m.sourceDomain !== expected.sourceDomain || !chain) return "Burn came from another chain";
  if (m.recipient !== TOKEN_MESSENGER_MINTER_BYTES32) return "Message is not for Stellar's TokenMessengerMinter";
  if (m.burn.mintRecipient !== FORWARDER_BYTES32) return "Mint recipient is not the CCTP forwarder";
  if (m.destinationCaller !== FORWARDER_BYTES32 && BigInt(m.destinationCaller) !== BigInt(0)) return "Another contract must relay this message";
  if (BigInt(m.burn.burnToken) !== BigInt(chain.usdc)) return "Burned token is not USDC";
  if (!m.burn.hook || m.burn.hook.version !== 0) return "hookData is not forwarder version 0";
  if (m.burn.hook.recipient !== expected.recipient) return "Burn is for another Stellar recipient";
  if (m.burn.amount <= m.burn.feeExecuted) return "Nothing left to mint after the fee";
  return null;
}

/** USDC that reaches the recipient, in Stellar's 7-decimal units: (burned - fee) at 6 decimals, times 10. */
export const mintedUnits = (m: CctpMessage) => (m.burn.amount - m.burn.feeExecuted) * BigInt(10);

/** A 6-decimal USDC amount from what the donor typed ("2.5"), or null. */
export function parseUsdc6(input: string): bigint | null {
  const m = input.trim().match(/^(\d{1,9})(?:\.(\d{0,6}))?$/);
  if (!m) return null;
  const units = BigInt(m[1]) * BigInt(1_000_000) + BigInt((m[2] ?? "").padEnd(6, "0") || "0");
  return units > BigInt(0) ? units : null;
}

/** Max fee for a fast burn: Circle's minimum fee in basis points, plus one bp of headroom, rounded up. */
export function fastMaxFee(amount: bigint, minimumFeeBps: number): bigint {
  // Basis points may be fractional (e.g. 0.5); work in hundredths of a bp to stay in integers.
  const centiBps = BigInt(Math.ceil((minimumFeeBps + 1) * 100));
  return (amount * centiBps + BigInt(999_999)) / BigInt(1_000_000);
}
