/**
 * FREQUNZY/MUSCAL Pro-Lizenz – offline verifizierbar, kein Server.
 *
 * Format: FQZY1.<base64url(payload)>.<base64url(signature)>
 * payload = JSON { v: 1, id: string, exp: number }   (exp = Unix-Sekunden, 0 = dauerhaft)
 * Signatur = ECDSA P-256 / SHA-256 (WebCrypto, IEEE-P1363-Rohformat r||s)
 *
 * Der Private Key liegt AUSSERHALB des Repos (Entwickler-Umgebung) und wird
 * mit tools/sign-license.mjs genutzt. Im Client ist nur der Public Key.
 */

/* Stripe Payment Link: im Stripe-Dashboard unter "Payment Links" anlegen und
   entweder hier eintragen oder beim Build/Dev-Server als Umgebungsvariable
   VITE_STRIPE_PAYMENT_LINK setzen (z. B. https://buy.stripe.com/xxxx).
   Erst dann erscheint der Kauf-Button; ohne Link bleibt die App ehrlich im
   "Verkauf vorbereitet"-Zustand. */
const ENV_STRIPE_LINK =
  typeof import.meta !== "undefined" ? (import.meta.env?.VITE_STRIPE_PAYMENT_LINK ?? "").trim() : "";

export const STRIPE_PAYMENT_LINK = ENV_STRIPE_LINK;

export const PRO_PRICE_HINT = "einmalig 19 €";

/** Free-Tier: wie viele lokale Projekte gespeichert werden dürfen. */
export const PRO_MAX_FREE_PROJECTS = 5;

export const LICENSE_STORAGE_KEY = "indieaner.license";
const LICENSE_VERSION = 1;

/** Public Key (JWK) – passend zum Private Key in .secrets/license-private.pem */
const LICENSE_PUBLIC_JWK: JsonWebKey = {
  key_ops: ["verify"],
  ext: true,
  kty: "EC",
  x: "Ag_enk6gAgtCo0hxgI1OIGyJjWMbf0fUwpEs2dyBfsA",
  y: "g6Eb6QcJfie7ioTLdFDgMxeWz9rf9CEoAReHrISLVfs",
  crv: "P-256",
};

export type LicenseVerdict =
  | { status: "free" }
  | { status: "valid"; id: string; exp: number }
  | { status: "invalid" }
  | { status: "expired"; id: string; exp: number };

export interface LicensePayload {
  v: number;
  id: string;
  exp: number;
}

/* ---------------- base64url (ohne Padding, URL-sicher) ---------------- */

function bytesToB64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const norm = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(norm.padEnd(norm.length + ((4 - (norm.length % 4)) % 4), "="));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function encodeJson(obj: unknown): string {
  return bytesToB64url(new TextEncoder().encode(JSON.stringify(obj)));
}

function decodeJson<T>(s: string): T {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(s))) as T;
}

/* ---------------- Payload (identisch im Sign-Tool!) ---------------- */

export function buildLicensePayload(id: string, exp: number): LicensePayload {
  return { v: LICENSE_VERSION, id, exp };
}

export function serializeLicense(payload: LicensePayload): string {
  return `FQZY${LICENSE_VERSION}.${encodeJson(payload)}`;
}

/* ---------------- Verifikation (Browser, offline) ---------------- */

async function importPublicKey(jwk: JsonWebKey = LICENSE_PUBLIC_JWK): Promise<CryptoKey> {
  /* key_ops streichen: ein leeres Array kollidiert mit der usage-Anforderung ("verify")
     und löst in strengen WebCrypto-Implementierungen (Node) einen DataError aus. */
  const { key_ops: _ignored, ...clean } = jwk;
  return crypto.subtle.importKey(
    "jwk",
    clean,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
}

/**
 * Prüft einen Lizenzschlüssel vollständig offline.
 * `publicJwk` ist nur für Tests (Test-Schlüsselpaar); Produktivbetrieb nutzt den eingebauten Key.
 * Nie wirft die Funktion – ein ungültiger Key liefert { status: "invalid" }.
 */
export async function verifyLicense(key: string, publicJwk?: JsonWebKey): Promise<LicenseVerdict> {
  try {
    const trimmed = key.trim();
    if (!trimmed.startsWith(`FQZY${LICENSE_VERSION}.`)) return { status: "invalid" };

    const [head, payloadB64, sigB64] = trimmed.split(".");
    if (head !== `FQZY${LICENSE_VERSION}` || !payloadB64 || !sigB64) return { status: "invalid" };

    const payload = decodeJson<LicensePayload>(payloadB64);
    if (
      typeof payload !== "object" || payload === null ||
      payload.v !== LICENSE_VERSION ||
      typeof payload.id !== "string" || payload.id.length === 0 ||
      typeof payload.exp !== "number" || !Number.isFinite(payload.exp)
    ) return { status: "invalid" };

    const pub = await importPublicKey(publicJwk);
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pub,
      b64urlToBytes(sigB64),
      new TextEncoder().encode(JSON.stringify(payload)),
    );
    if (!ok) return { status: "invalid" };

    if (payload.exp > 0 && payload.exp * 1000 < Date.now()) {
      return { status: "expired", id: payload.id, exp: payload.exp };
    }
    return { status: "valid", id: payload.id, exp: payload.exp };
  } catch {
    return { status: "invalid" };
  }
}

/* ---------------- Speicher (localStorage) ---------------- */

export function getStoredLicense(): string {
  try {
    return localStorage.getItem(LICENSE_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function storeLicense(key: string): void {
  try {
    if (key) localStorage.setItem(LICENSE_STORAGE_KEY, key);
    else localStorage.removeItem(LICENSE_STORAGE_KEY);
  } catch {
    /* privater Modus / Speicher voll – Lizenz bleibt dann nur in der Sitzung */
  }
}
