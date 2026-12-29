import { z } from "zod";

import {
  CustomSectionCountsAs,
  CustomSectionFormat,
  DateStyle,
  Density,
  HeaderStyle,
  HeadingStyle,
  LanguageLevel,
  PhotoPosition,
  PhotoShape,
  SidebarStyle,
  ThemeAlign,
  ThemeFont,
  ThemeLayout,
} from "@/generated/prisma/enums";
import { BASICS_FIELDS, linksFrom, type Basics, type ProfileData } from "@/lib/profile";
import { themeLooksSchema } from "@/lib/theme-file";
import { THEME_STYLE_DEFAULTS, type ThemeData } from "@/lib/themes";

// A profile and a theme as a stored copy holds them: what a sent application
// keeps (src/lib/frozen-copy.ts, #299), and what a public page's visitors get
// (src/lib/public-page/copy.ts).

const text = z.string().default("");
const list = <T extends z.ZodType>(item: T) => z.array(item).default([]);
const when = { startYear: z.number().nullable().default(null), startMonth: z.number().nullable().default(null), endYear: z.number().nullable().default(null), endMonth: z.number().nullable().default(null), current: z.boolean().default(false) };

/**
 * The profile as a copy holds it. Every field has a default, so a copy made
 * by an older version keeps reading when the profile gains a field: add new
 * fields here, with one. `satisfies` below fails the build otherwise.
 */
export const frozenProfileSchema = z.object({
  basics: z.record(z.string(), z.unknown()).transform((raw): Basics => ({
    ...(Object.fromEntries(BASICS_FIELDS.map((field) => [field, typeof raw[field] === "string" ? raw[field] : ""])) as Record<(typeof BASICS_FIELDS)[number], string>),
    showAge: raw.showAge === true,
    links: linksFrom(raw.links, raw),
  })),
  skills: list(z.object({ id: z.string(), name: text, group: text })),
  languages: list(z.object({ id: z.string(), name: text, level: z.enum(LanguageLevel) })),
  experience: list(z.object({ id: z.string(), role: text, company: text, location: text, descriptor: text, volunteering: z.boolean().default(false), bullets: text, skillIds: z.array(z.string()).default([]), ...when })),
  projects: list(z.object({ id: z.string(), name: text, link: text, bullets: text, skillIds: z.array(z.string()).default([]), ...when })),
  education: list(z.object({ id: z.string(), degree: text, school: text, notes: text, ...when })),
  certifications: list(
    z.object({
      id: z.string(),
      name: text,
      issuer: text,
      year: z.number().nullable().default(null),
      month: z.number().nullable().default(null),
      expiryYear: z.number().nullable().default(null),
      expiryMonth: z.number().nullable().default(null),
      credentialId: text,
      link: text,
      onResumes: z.boolean().default(true),
    }),
  ),
  publications: list(z.object({ id: z.string(), citation: text, link: text, onResumes: z.boolean().default(true) })),
  references: list(z.object({ id: z.string(), name: text, relation: text, company: text, email: text, phone: text })),
  customSections: list(
    z.object({
      id: z.string(),
      title: text,
      format: z.enum(CustomSectionFormat),
      // Copies made before E24-5 say nothing: every section was Extra activities then.
      countsAs: z.enum(CustomSectionCountsAs).catch("EXTRA_ACTIVITIES"),
      items: list(z.object({ id: z.string(), title: text, subtitle: text, details: text, link: text, onResumes: z.boolean().default(true), ...when })),
    }),
  ),
  facts: list(z.object({ id: z.string(), text })),
}) satisfies z.ZodType<Omit<ProfileData, "photo">, unknown>;

/** A theme as a copy holds it. One that no longer reads gives way to the document's own. */
export const frozenTheme = z
  .object({
    id: z.string(),
    name: z.string(),
    builtIn: z.boolean(),
    headFont: z.enum(ThemeFont),
    bodyFont: z.enum(ThemeFont),
    accent: z.string(),
    layout: z.enum(ThemeLayout),
    align: z.enum(ThemeAlign),
    headingStyle: z.enum(HeadingStyle),
    density: z.enum(Density),
    headerStyle: z.enum(HeaderStyle).default(THEME_STYLE_DEFAULTS.headerStyle),
    sidebarStyle: z.enum(SidebarStyle).default(THEME_STYLE_DEFAULTS.sidebarStyle),
    dateStyle: z.enum(DateStyle).default(THEME_STYLE_DEFAULTS.dateStyle),
    photoShape: z.enum(PhotoShape).default(THEME_STYLE_DEFAULTS.photoShape),
    photoPosition: z.enum(PhotoPosition).default(THEME_STYLE_DEFAULTS.photoPosition),
    ...themeLooksSchema,
  })
  .nullable()
  .catch(null) satisfies z.ZodType<ThemeData | null, unknown>;
