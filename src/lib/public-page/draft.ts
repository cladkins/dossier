import { z } from "zod";

import { partKey } from "@/lib/own-parts";
import type { ProfileData, ProfileLink } from "@/lib/profile";
import { displayLink } from "@/lib/resume-content";
import { arrangedSections, customKey, sectionHeading, sectionName, type BuiltInSection, type SectionLayout } from "@/lib/resume-sections";

import { cssProblem } from "./css";
import { DEFAULT_PAGE_LOOK, pageLookSchema, storedPageLook } from "./look";

// What the user chose for a profile's public page, before Publish: which
// sections and entries are on it, which contact details, and how it looks.
// Entries are listed when they're hidden, so a new job shows up in the draft;
// contact details when they're shown, so a new one never does by itself.

const keyList = (max: number) => z.array(z.string().max(600)).max(max);

const css = z.string().superRefine((value, context) => {
  const problem = cssProblem(value);
  if (problem) context.addIssue({ code: "custom", message: problem });
});

/** The choices as the screen sends them. */
export const pageDraftSchema = z.object({
  /** Section keys in the page's order, as on the Base resume (src/lib/resume-sections.ts). */
  order: keyList(200),
  /** Sections that aren't on the page. */
  off: keyList(200),
  /** Entries that aren't, by the keys below. */
  hidden: keyList(5000),
  /** The contact details that are: "email", "place", and links by their address. */
  contacts: keyList(100),
  photo: z.boolean(),
  /** Whether each role and project lists the skills used in it. */
  entrySkills: z.boolean(),
  /** A web page of its own, or the resume in its theme. */
  show: z.enum(["PAGE", "RESUME"]),
  /** The resume theme behind either; null for the Base resume's. */
  themeId: z.string().max(100).nullable(),
  look: pageLookSchema,
  css,
});
export type PageDraft = z.output<typeof pageDraftSchema>;

/** Where a page starts: the Base resume's sections, in its order, and no contact details. */
export function newPageDraft(sections: SectionLayout, { entrySkills, photo }: { entrySkills: boolean; photo: boolean }): PageDraft {
  return { order: sections.order, off: sections.off, hidden: [], contacts: [], photo, entrySkills: sections.entrySkills ?? entrySkills, show: "PAGE", themeId: null, look: DEFAULT_PAGE_LOOK, css: "" };
}

/**
 * The choices as stored. Something that no longer reads falls back to what a
 * new page has, except for what's hidden: without that list nothing may be
 * published, so the whole draft doesn't read (null).
 */
export function readPageDraft(stored: unknown, fresh: PageDraft): PageDraft | null {
  const lists = z.object({ off: pageDraftSchema.shape.off, hidden: pageDraftSchema.shape.hidden, contacts: pageDraftSchema.shape.contacts }).safeParse(stored);
  if (!lists.success) return null;
  const rest = z
    .object({
      order: pageDraftSchema.shape.order.catch(fresh.order),
      photo: z.boolean().catch(false),
      entrySkills: z.boolean().catch(fresh.entrySkills),
      show: pageDraftSchema.shape.show.catch("PAGE"),
      themeId: pageDraftSchema.shape.themeId.catch(null),
      look: storedPageLook,
      css: css.catch(""),
    })
    .parse(stored);
  return { ...rest, ...lists.data };
}

/** What each entry goes by in `hidden`. */
export const entryKey = {
  ...partKey,
  skill: (id: string) => `skill:${id}`,
  language: (id: string) => `language:${id}`,
};

export const EMAIL_CONTACT = "email";
export const PLACE_CONTACT = "place";
/** A link goes by its address: one that's changed is a new one, and starts hidden. */
export const linkContact = ({ url }: Pick<ProfileLink, "url">) => `link:${url.trim()}`;

/** Never on a public page, so never offered: references are other people's details. */
const NEVER: readonly string[] = ["references"] satisfies BuiltInSection[];

type PageEntry = { key: string; label: string };
export type PageSection = { key: string; name: string; entries: PageEntry[] };

const joined = (...parts: string[]) => parts.map((part) => part.trim()).filter(Boolean).join(" · ") || "Untitled";
const firstWords = (text: string) => {
  const line = text.replace(/[*_]/g, "").replace(/\s+/g, " ").trim();
  return line.length > 80 ? `${line.slice(0, 79).trimEnd()}…` : line || "Untitled";
};

/**
 * The sections a page can show, in its order, each with its entries. What the
 * user keeps off resumes stays off here too, and sections with nothing to
 * show aren't listed.
 */
export function pageSections(profile: Omit<ProfileData, "photo">, order: readonly string[], titles: SectionLayout = { order: [], off: [] }): PageSection[] {
  const roles = (volunteering: boolean) => profile.experience.filter((entry) => entry.volunteering === volunteering).map((entry) => ({ key: entryKey.role(entry.id), label: joined(entry.role, entry.company) }));
  const entries: Record<string, PageEntry[]> = {
    summary: profile.basics.summary.trim() ? [{ key: "summary", label: "Summary" }] : [],
    experience: roles(false),
    volunteering: roles(true),
    projects: profile.projects.map((entry) => ({ key: entryKey.project(entry.id), label: joined(entry.name) })),
    education: profile.education.map((entry) => ({ key: entryKey.education(entry.id), label: joined(entry.degree, entry.school) })),
    certifications: profile.certifications.filter((entry) => entry.onResumes).map((entry) => ({ key: entryKey.certification(entry.id), label: joined(entry.name, entry.issuer) })),
    publications: profile.publications.filter((entry) => entry.onResumes).map((entry) => ({ key: entryKey.publication(entry.id), label: firstWords(entry.citation) })),
    skills: profile.skills.map((skill) => ({ key: entryKey.skill(skill.id), label: joined(skill.name) })),
    languages: profile.languages.map((language) => ({ key: entryKey.language(language.id), label: joined(language.name) })),
    ...Object.fromEntries(
      profile.customSections.map((section) => [
        customKey(section.id),
        section.items.filter((item) => item.onResumes).map((item) => ({ key: entryKey.item(item.id), label: firstWords(joined(item.title, item.subtitle)) })),
      ]),
    ),
  };
  return arrangedSections(order, profile.customSections.map((section) => customKey(section.id)))
    .filter((key) => !NEVER.includes(key) && (entries[key]?.length ?? 0) > 0)
    .map((key) => ({ key, name: sectionHeading(titles, key, sectionName(key, profile.customSections)), entries: entries[key] }));
}

export type PageContact = { key: string; label: string; value: string };

/** The contact details a page can show. A phone number, the street address and the date of birth aren't among them. */
export function pageContacts({ basics }: Pick<ProfileData, "basics">): PageContact[] {
  const place = [basics.city, basics.country].map((part) => part.trim()).filter(Boolean).join(", ");
  return [
    ...(basics.email.trim() ? [{ key: EMAIL_CONTACT, label: "Email", value: basics.email.trim() }] : []),
    ...(place ? [{ key: PLACE_CONTACT, label: "City and country", value: place }] : []),
    ...basics.links.map((link) => ({ key: linkContact(link), label: link.label, value: displayLink(link.url) })),
  ];
}

