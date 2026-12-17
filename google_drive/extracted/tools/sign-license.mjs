#!/usr/bin/env node
/**
 * Signiert FREQUNZY/MUSCAL-Pro-Lizenzschlüssel (ECDSA P-256, offline).
 *
 *   node tools/sign-license.mjs "Kundenname"
 *   node tools/sign-license.mjs "Kundenname" --exp 2027-12-31
 *   node tools/sign-license.mjs "Kundenname" --exp 0        # dauerhaft
 *
 * Private Key: .secrets/license-private.pem (NIEMALS ins Git!)
 * Das Payload-JSON muss zu buildLicensePayload() in src/lib/licensing.ts passen.
 */
import { readFileSync } from "node:fs";
import { createPrivateKey } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const keyPath = process.env.LICENSE_PRIVATE_KEY ?? join(root, ".secrets", "license-private.pem");

const [, , id, ...rest] = process.argv;
if (!id) {
  console.error("Usage: node tools/sign-license.mjs \"Kundenname\" [--exp YYYY-MM-DD|0]");
  process.exit(1);
}

let exp = 0;
const expIdx = rest.indexOf("--exp");
if (expIdx >= 0) {
  const raw = rest[expIdx + 1];
  if (raw === undefined) { console.error("--exp braucht einen Wert (YYYY-MM-DD oder 0)"); process.exit(1); }
  if (raw === "0") exp = 0;
  else {
    const t = Date.parse(`${raw}T23:59:59Z`);
    if (Number.isNaN(t)) { console.error(`Ungültiges Datum: ${raw}`); process.exit(1); }
    exp = Math.floor(t / 1000);
  }
}

const pem = readFileSync(keyPath, "utf8");
const key = createPrivateKey(pem); // PKCS#8 -> CryptoKey-ähnlich via webcrypto-Import

// WebCrypto (Node >= 18) – gleiche Formate wie im Browser: P1363 r||s
const subtle = globalThis.crypto.subtle;
const privKey = await subtle.importKey(
  "pkcs8",
  new Uint8Array(key.export({ format: "der", type: "pkcs8" })),
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign"],
);

// Payload exakt wie buildLicensePayload(): { v: 1, id, exp }
const payload = { v: 1, id, exp };
const payloadJson = JSON.stringify(payload);
const sig = await subtle.sign(
  { name: "ECDSA", hash: "SHA-256" },
  privKey,
  new TextEncoder().encode(payloadJson),
);

const b64url = (buf) =>
  Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const license = `FQZY1.${b64url(new TextEncoder().encode(payloadJson))}.${b64url(new Uint8Array(sig))}`;

console.log(`Kunde : ${id}`);
console.log(`Gültig: ${exp === 0 ? "dauerhaft" : new Date(exp * 1000).toISOString().slice(0, 10)}`);
console.log(`Key   : ${license}`);
