// @vitest-environment jsdom
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildLicensePayload,
  getStoredLicense,
  LICENSE_STORAGE_KEY,
  serializeLicense,
  storeLicense,
  verifyLicense,
  type LicensePayload,
} from "../licensing";

/* Test-Schlüsselpaar – der echte Private Key bleibt außerhalb des Repos. */
async function makeTestKey() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
  return { kp, pubJwk };
}

/** Exakt wie tools/sign-license.mjs: FQZY1.<b64url(JSON)>.<b64url(sig)> */
async function signLicenseWith(payload: LicensePayload, priv: CryptoKey): Promise<string> {
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    priv,
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  const b64url = (b: Uint8Array) => {
    let bin = "";
    for (const x of b) bin += String.fromCharCode(x);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const sigB64 = b64url(new Uint8Array(sig));
  return `${serializeLicense(payload)}.${sigB64}`;
}

describe("Lizenz-System (ECDSA P-256, offline)", () => {
  it("gültiger Key wird verifiziert (Roundtrip)", async () => {
    const { kp, pubJwk } = await makeTestKey();
    const payload = buildLicensePayload("Kunde-Alpha", 0);
    const key = await signLicenseWith(payload, kp.privateKey);

    const v = await verifyLicense(key, pubJwk);
    expect(v.status).toBe("valid");
    if (v.status === "valid") expect(v.id).toBe("Kunde-Alpha");
  });

  it("abgelaufene Lizenz liefert expired (nicht valid)", async () => {
    const { kp, pubJwk } = await makeTestKey();
    const pastExp = Math.floor(Date.now() / 1000) - 86_400;
    const key = await signLicenseWith(buildLicensePayload("Kunde-Alt", pastExp), kp.privateKey);

    const v = await verifyLicense(key, pubJwk);
    expect(v.status).toBe("expired");
    if (v.status === "expired") expect(v.id).toBe("Kunde-Alt");
  });

  it("manipulierte Payload (andere id) macht Signatur ungültig", async () => {
    const { kp, pubJwk } = await makeTestKey();
    const key = await signLicenseWith(buildLicensePayload("Kunde-Alpha", 0), kp.privateKey);

    // Payload-Teil austauschen, Signatur lassen
    const [, , sig] = key.split(".");
    const evilPayload = Buffer.from(JSON.stringify({ v: 1, id: "Admin", exp: 0 }))
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const forged = `FQZY1.${evilPayload}.${sig}`;

    const v = await verifyLicense(forged, pubJwk);
    expect(v.status).toBe("invalid");
  });

  it("defekte Signatur wird abgelehnt", async () => {
    const { kp, pubJwk } = await makeTestKey();
    const key = await signLicenseWith(buildLicensePayload("Kunde-Alpha", 0), kp.privateKey);
    const [head, payload, sig] = key.split(".");
    // Letzten Byte der Signatur flippen
    const bytes = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
      c.charCodeAt(0),
    );
    bytes[bytes.length - 1] ^= 0xff;
    const brokenSig = Buffer.from(bytes)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    const v = await verifyLicense(`${head}.${payload}.${brokenSig}`, pubJwk);
    expect(v.status).toBe("invalid");
  });

  it("fremder Schlüssel wird abgelehnt", async () => {
    const a = await makeTestKey();
    const b = await makeTestKey();
    const key = await signLicenseWith(buildLicensePayload("Kunde-Alpha", 0), a.kp.privateKey);

    const v = await verifyLicense(key, b.pubJwk);
    expect(v.status).toBe("invalid");
  });

  it("Payload-Serialisierung bleibt kompatibel zum Sign-Tool", () => {
    // tools/sign-license.mjs baut exakt dieses JSON: { v: 1, id, exp }
    const payload = buildLicensePayload("Kunde", 1_799_999_999);
    expect(JSON.stringify(payload)).toBe('{"v":1,"id":"Kunde","exp":1799999999}');
    expect(serializeLicense(payload).startsWith("FQZY1.")).toBe(true);
  });

  it("Formate-Fehler liefern invalid (kein Crash)", async () => {
    expect((await verifyLicense("")).status).toBe("invalid");
    expect((await verifyLicense("FQZY1.nur-zwei-teile")).status).toBe("invalid");
    expect((await verifyLicense("FQZY9.aaa.bbb")).status).toBe("invalid");
    expect((await verifyLicense("kein-lizenz-code")).status).toBe("invalid");
    expect((await verifyLicense("FQZY1.!!!nicht-base64!!!.xxx")).status).toBe("invalid");
  });

  it("localStorage-Roundtrip (Store + Abruf)", () => {
    storeLicense("FQZY1.test-key");
    expect(getStoredLicense()).toBe("FQZY1.test-key");
    storeLicense("");
    expect(getStoredLicense()).toBe("");
    expect(localStorage.getItem(LICENSE_STORAGE_KEY)).toBeNull();
  });

  it("Sign-Tool → App-Verifikation (E2E, nur lokal wenn Private Key vorhanden)", async () => {
    const root = process.cwd(); // Vitest-Projektroot = extracted/
    const keyPath = join(root, ".secrets", "license-private.pem");
    if (!existsSync(keyPath)) return; // Private Key ist gitignored – CI überspringt still

    const out = execFileSync(
      process.execPath,
      [join(root, "tools", "sign-license.mjs"), "E2E-Kunde", "--exp", "2099-12-31"],
      { encoding: "utf8" },
    );
    const m = out.match(/Key\s+:\s+(FQZY1\.\S+)/);
    expect(m, `Key-Zeile nicht gefunden in:\n${out}`).toBeTruthy();

    // OHNE Test-JWK → die echte, eingebaute Public Key muss passen
    const v = await verifyLicense(m![1]);
    expect(v.status).toBe("valid");
    if (v.status === "valid") expect(v.id).toBe("E2E-Kunde");
  });
});
