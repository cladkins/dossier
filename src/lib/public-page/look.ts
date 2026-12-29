import { z } from "zod";

import { ThemeFont } from "@/generated/prisma/enums";
import { contrastRatio, resolveTheme, type ThemeData } from "@/lib/themes";

// How a public page looks: one of a few ready-made designs with some options,
// its colours and fonts from the resume theme unless it has its own. The
// designs are drawn by src/components/public-page/public-page.css.

export const PAGE_DESIGNS = {
  COLUMN: { label: "Column", hint: "One quiet column, read from top to bottom." },
  SIDEBAR: { label: "Sidebar", hint: "Your name and contact details stay in view on the left." },
  BANNER: { label: "Banner", hint: "A band of your color at the top, section titles in the margin." },
  CARDS: { label: "Cards", hint: "Each section on a card of its own." },
} as const;
export type PageDesign = keyof typeof PAGE_DESIGNS;

export const PAGE_SCHEMES = {
  LIGHT: { label: "Light" },
  DARK: { label: "Dark" },
  AUTO: { label: "The visitor's" },
} as const;

export const PAGE_PHOTO_SHAPES = {
  CIRCLE: { label: "Circle" },
  ROUNDED: { label: "Rounded" },
  SQUARE: { label: "Square" },
} as const;

export const PAGE_SKILL_STYLES = {
  CHIPS: { label: "Chips" },
  LINE: { label: "A line of text" },
} as const;

export const PAGE_SPACINGS = {
  COMPACT: { label: "Compact" },
  COMFORTABLE: { label: "Comfortable" },
  AIRY: { label: "Airy" },
} as const;

const keys = <T extends string>(options: Record<T, unknown>) => Object.keys(options) as [T, ...T[]];

export type PageLook = {
  design: PageDesign;
  scheme: keyof typeof PAGE_SCHEMES;
  photoShape: keyof typeof PAGE_PHOTO_SHAPES;
  skills: keyof typeof PAGE_SKILL_STYLES;
  spacing: keyof typeof PAGE_SPACINGS;
  /** The page's own colour and fonts; null takes the resume theme's. */
  accent: string | null;
  headFont: ThemeFont | null;
  bodyFont: ThemeFont | null;
};

export const DEFAULT_PAGE_LOOK: PageLook = { design: "COLUMN", scheme: "LIGHT", photoShape: "CIRCLE", skills: "CHIPS", spacing: "COMFORTABLE", accent: null, headFont: null, bodyFont: null };

const accent = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "The color has to be one like #1f6f5c.")
  .transform((color) => color.toLowerCase());

/** A look as saved or in a theme file: every option has to be one there is. */
export const pageLookSchema = z.object({
  design: z.enum(keys(PAGE_DESIGNS)),
  scheme: z.enum(keys(PAGE_SCHEMES)),
  photoShape: z.enum(keys(PAGE_PHOTO_SHAPES)),
  skills: z.enum(keys(PAGE_SKILL_STYLES)),
  spacing: z.enum(keys(PAGE_SPACINGS)),
  accent: accent.nullable(),
  headFont: z.enum(ThemeFont, { error: (issue) => `That theme uses a font Dossier doesn't have (${String(issue.input)}).` }).nullable(),
  bodyFont: z.enum(ThemeFont, { error: (issue) => `That theme uses a font Dossier doesn't have (${String(issue.input)}).` }).nullable(),
}) satisfies z.ZodType<PageLook, unknown>;

/** A look as read back: an option that no longer exists reads as its default. */
export const storedPageLook = z
  .object(Object.fromEntries(Object.entries(pageLookSchema.shape).map(([key, option]) => [key, (option as z.ZodType).catch(DEFAULT_PAGE_LOOK[key as keyof PageLook])])) as unknown as typeof pageLookSchema.shape)
  .catch(DEFAULT_PAGE_LOOK);

/** The colour and fonts a look comes down to, with the resume theme's where it has none of its own. */
export function resolvedLook(look: PageLook, theme: ThemeData): PageLook & { accent: string; headFont: ThemeFont; bodyFont: ThemeFont } {
  return { ...look, accent: look.accent ?? theme.accent, headFont: look.headFont ?? theme.headFont, bodyFont: look.bodyFont ?? theme.bodyFont };
}

/** The surfaces the page's text sits on, light and dark: the darkest light one and the lightest dark one, so a colour that reads there reads on all of them. */
const LIGHT_SURFACE = "#f3f1ec";
const DARK_SURFACE = "#262420";

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (from: string, to: string, share: number) =>
  `#${channels(from)
    .map((channel, index) => Math.round(channel + (channels(to)[index] - channel) * share).toString(16).padStart(2, "0"))
    .join("")}`;

/** A colour moved towards black or white until small text in it reads on the surface (4.5:1). */
export function readableOn(color: string, surface: string): string {
  const towards = contrastRatio(surface, "#000000") > contrastRatio(surface, "#ffffff") ? "#000000" : "#ffffff";
  for (let share = 0; share < 1; share += 0.05) {
    const moved = mix(color, towards, share);
    if (contrastRatio(moved, surface) >= 4.5) return moved;
  }
  return towards;
}

/**
 * The look as the custom properties public-page.css draws with. They're in
 * its cascade layer, so the user's own CSS, which is in none, always wins.
 * What depends on light or dark is in the stylesheet, which says why.
 */
export function pageVariables(look: PageLook, theme: ThemeData): string {
  const resolved = resolvedLook(look, theme);
  const fonts = resolveTheme({ ...theme, accent: resolved.accent, headFont: resolved.headFont, bodyFont: resolved.bodyFont });
  return `@layer public-page {
  :root {
    --page-accent: ${resolved.accent};
    --page-on-accent: ${fonts.onAccent};
    --page-accent-on-light: ${readableOn(resolved.accent, LIGHT_SURFACE)};
    --page-accent-on-dark: ${readableOn(resolved.accent, DARK_SURFACE)};
    --page-head-font: ${fonts.headFamily};
    --page-body-font: ${fonts.bodyFamily};
  }
}`;
}
