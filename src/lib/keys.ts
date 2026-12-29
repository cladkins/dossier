import "server-only";

import { hkdfSync } from "node:crypto";

import { env } from "@/lib/env";

/**
 * What a key derived from DOSSIER_SECRET is for. Each purpose gets its own key
 * (a different HKDF `info`), so a key can't be reused for something else.
 */
export type KeyPurpose = "api-key-encryption" | "job-source-key-encryption" | "typesafe-key-encryption" | "decisions-key-encryption" | "openrouter-scoring-key-encryption" | "scoring-ai-key-encryption" | "personal-token-fingerprint" | "notification-secret-encryption" | "print-token" | "google-token-encryption" | "google-client-secret-encryption" | "oauth-state" | "tenant-header" | "connector-client" | "connector-code" | "connector-access" | "connector-refresh";

const cached = new Map<KeyPurpose, Uint8Array>();

/** A 256-bit key for `purpose`, derived from `secret` (DOSSIER_SECRET by default) with HKDF-SHA256. */
export function deriveKey(purpose: KeyPurpose, secret?: string): Uint8Array {
  if (secret !== undefined) return hkdf(secret, purpose);
  let key = cached.get(purpose);
  if (!key) {
    key = hkdf(env.DOSSIER_SECRET, purpose);
    cached.set(purpose, key);
  }
  return key;
}

function hkdf(secret: string, purpose: KeyPurpose): Uint8Array {
  return new Uint8Array(hkdfSync("sha256", secret, "", `dossier ${purpose} v1`, 32));
}
