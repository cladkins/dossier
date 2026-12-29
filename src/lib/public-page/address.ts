import { z } from "zod";

// A public page's address: /p/{slug}, or /p/{slug}/{token} for a private link.

const SLUG_MIN = 3;
export const SLUG_MAX = 60;

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(SLUG_MIN, `Use at least ${SLUG_MIN} characters.`)
  .max(SLUG_MAX, `Use at most ${SLUG_MAX} characters.`)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letters from a to z, numbers, and dashes between them.");

/** Letters and numbers nobody mixes up, 32 of them. */
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
/** Characters picked at random, each worth five bits. */
function random(length: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte % 32]).join("");
}

/** A name as part of an address: "José Müller" is "jose-muller". */
const slugFrom = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ß/g, "ss")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");

/** A new address: the name, and an ending nobody can guess, since "anyone with the link" should mean people who were given it. */
export const newSlug = (name: string) => [slugFrom(name), random(10)].filter(Boolean).join("-");

/** A private link's token: 130 random bits. */
export const newLinkToken = () => random(26);

export const pagePath = (slug: string, token?: string) => `/p/${slug}${token ? `/${token}` : ""}`;

/**
 * Whether an address only opens on this computer or in this home or office:
 * localhost, a private network's numbers, a name without a dot, or one of the
 * endings kept for local networks. Such a page can't be sent to an employer.
 */
export function isLocalAddress(origin: string): boolean {
  let host: string;
  try {
    host = new URL(origin).hostname.replace(/^\[|\]$/g, "").toLowerCase();
  } catch {
    return true;
  }
  if (host.includes(":")) return host === "::1" || /^(?:f[cd]|fe[89ab])/.test(host);
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    return a === 127 || a === 10 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  return !host.includes(".") || /\.(?:localhost|local|lan|home|internal|home\.arpa)$/.test(host);
}
