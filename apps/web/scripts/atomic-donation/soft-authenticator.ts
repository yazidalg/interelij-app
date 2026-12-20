import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";

// A software WebAuthn authenticator (P-256, ES256) for scripts: the same role as Chrome's virtual authenticator in
// the e2e tests. It produces real WebAuthn assertions (authenticatorData, clientDataJSON, DER signature) that the
// on-chain WebAuthn verifier checks exactly as it checks a phone's passkey; only the key lives in memory.

const b64url = (b: Buffer | Uint8Array) => Buffer.from(b).toString("base64url");
const sha256 = (b: Buffer | string) => createHash("sha256").update(b).digest();

export function softAuthenticator(origin: string) {
  const creds = new Map<string, { key: KeyObject; counter: number }>();

  const authData = (rpId: string, counter: number) => {
    const c = Buffer.alloc(4);
    c.writeUInt32BE(counter);
    // rpIdHash || flags (user present + user verified) || signCount
    return Buffer.concat([sha256(rpId), Buffer.from([0x05]), c]);
  };

  return {
    async startRegistration({ optionsJSON }: { optionsJSON: { challenge: string; rp: { id?: string } } }) {
      const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
      const id = b64url(randomBytes(16));
      creds.set(id, { key: privateKey, counter: 0 });
      const raw = publicKey.export({ format: "jwk" });
      const point = Buffer.concat([Buffer.from([0x04]), Buffer.from(raw.x!, "base64url"), Buffer.from(raw.y!, "base64url")]);
      const clientDataJSON = JSON.stringify({ type: "webauthn.create", challenge: optionsJSON.challenge, origin, crossOrigin: false });
      return {
        id,
        rawId: id,
        type: "public-key" as const,
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(Buffer.from(clientDataJSON)),
          attestationObject: "",
          publicKey: b64url(point),
          publicKeyAlgorithm: -7,
          transports: ["internal" as const],
        },
      };
    },

    async startAuthentication({ optionsJSON }: { optionsJSON: { challenge: string; rpId?: string; allowCredentials?: { id: string }[] } }) {
      const id = optionsJSON.allowCredentials?.[0]?.id ?? [...creds.keys()][0];
      const cred = creds.get(id);
      if (!cred) throw new Error("soft authenticator: unknown credential");
      cred.counter += 1;
      const data = authData(optionsJSON.rpId ?? "localhost", cred.counter);
      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: "webauthn.get", challenge: optionsJSON.challenge, origin, crossOrigin: false }),
      );
      const signature = sign("sha256", Buffer.concat([data, sha256(clientDataJSON)]), { key: cred.key, dsaEncoding: "der" });
      return {
        id,
        rawId: id,
        type: "public-key" as const,
        clientExtensionResults: {},
        response: {
          authenticatorData: b64url(data),
          clientDataJSON: b64url(clientDataJSON),
          signature: b64url(signature),
        },
      };
    },
  };
}
