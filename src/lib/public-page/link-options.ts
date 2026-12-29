import { z } from "zod";

// What a private link to a public page can be made with.

export const LINK_NAME_MAX = 80;

/** The expiries on offer, in days; null for none. */
export const LINK_EXPIRIES = [
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
  { days: 90, label: "3 months" },
  { days: null, label: "Never" },
] as const;
export type LinkExpiry = (typeof LINK_EXPIRIES)[number]["days"];

export const DEFAULT_LINK_EXPIRY: LinkExpiry = 90;

export const linkExpirySchema = z.union([z.literal(14), z.literal(30), z.literal(90), z.null()]) satisfies z.ZodType<LinkExpiry>;
