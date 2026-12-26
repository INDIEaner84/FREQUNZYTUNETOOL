/// <reference types="vite/client" />

/**
 * Optionale Build-/Dev-Zeit-Konfiguration (siehe `.env.example`).
 * Ohne Werte bleibt die App vollständig funktionsfähig – Verkauf und
 * Drive-Sync sind dann lediglich nicht vorkonfiguriert.
 */
interface ImportMetaEnv {
  /** Stripe Payment Link, z. B. https://buy.stripe.com/xxxx */
  readonly VITE_STRIPE_PAYMENT_LINK?: string;
  /** Google OAuth Client-ID (Typ "Webanwendung") für den Drive-Sync. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
