import { z } from "zod";

import { frozenProfileSchema, frozenTheme } from "@/lib/frozen-profile";
import type { ProfileData } from "@/lib/profile";
import { BUILT_IN_SECTIONS, customKey, sectionLayoutSchema, shownSkillIds, type SectionLayout } from "@/lib/resume-sections";
import { BUILT_IN_THEMES, type ThemeData } from "@/lib/themes";

import { cssProblem } from "./css";
import { EMAIL_CONTACT, entryKey, linkContact, pageSections, PLACE_CONTACT, type PageDraft } from "./draft";
import { storedPageLook } from "./look";

// The copy of a profile its public page shows (1.17). Publish makes it, with
// only what the user chose: what's hidden isn't marked as hidden in the copy,
// it isn't in it. Visitors are drawn a page from this and nothing else, so a
// mistake in how a page is drawn can't show more than was chosen.

const pageCopySchema = z.object({
  profile: frozenProfileSchema,
  sections: sectionLayoutSchema,
  /** The Base resume's language, for headings, dates and levels; null for English. */
  language: z.string().nullable().default(null),
  show: z.enum(["PAGE", "RESUME"]).catch("PAGE"),
  theme: frozenTheme.transform((theme) => theme ?? BUILT_IN_THEMES[0]),
  look: storedPageLook,
  // Checked again when it's read: a copy could have been made before a rule was added.
  css: z.string().transform((css) => (cssProblem(css) ? "" : css)).catch(""),
});
export type PageCopy = z.output<typeof pageCopySchema>;

/** The stored copy, or null when there's none, or none that reads. */
export function readPageCopy(stored: unknown): PageCopy | null {
  const parsed = pageCopySchema.safeParse(stored);
  return parsed.success ? parsed.data : null;
}

/** What a page shows besides the profile and the choices: the Base resume's headings, each entry's skills, and its language. */
export type PageSource = { profile: ProfileData; sections: SectionLayout; language: string | null; theme: ThemeData };

/**
 * The copy to publish. It names what goes in, field by field: a field the
 * profile gains later stays out until it's added here. Never in it: the phone
 * number, street address, date of birth, references and facts.
 */
export function pageCopy({ profile, sections, language, theme }: PageSource, draft: PageDraft): PageCopy {
  const hidden = new Set(draft.hidden);
  const contacts = new Set(draft.contacts);
  // The sections that are on and have an entry left to show, in the page's order.
  const shown = pageSections(profile, draft.order)
    .filter((section) => !draft.off.includes(section.key))
    .map((section) => ({ key: section.key, entries: new Set(section.entries.map((entry) => entry.key).filter((key) => !hidden.has(key))) }))
    .filter((section) => section.entries.size > 0);
  const shows = new Set(shown.flatMap((section) => [...section.entries]));
  const on = (key: string) => shown.some((section) => section.key === key);
  const when = <T extends { startYear: number | null; startMonth: number | null; endYear: number | null; endMonth: number | null; current: boolean }>({ startYear, startMonth, endYear, endMonth, current }: T) => ({ startYear, startMonth, endYear, endMonth, current });

  const { basics } = profile;
  // An entry's skills: the Base resume's choice for it, without the ones hidden here.
  const skillsOf = (key: string, ids: readonly string[]) => (draft.entrySkills ? shownSkillIds(sections, key, ids).filter((id) => !hidden.has(entryKey.skill(id))) : []);
  const experience = profile.experience
    .filter((entry) => shows.has(entryKey.role(entry.id)))
    .map((entry) => ({ id: entry.id, role: entry.role, company: entry.company, location: "", descriptor: entry.descriptor, volunteering: entry.volunteering, bullets: entry.bullets, skillIds: skillsOf(entryKey.role(entry.id), entry.skillIds), ...when(entry) }));
  const projects = profile.projects
    .filter((entry) => shows.has(entryKey.project(entry.id)))
    .map((entry) => ({ id: entry.id, name: entry.name, link: entry.link, bullets: entry.bullets, skillIds: skillsOf(entryKey.project(entry.id), entry.skillIds), ...when(entry) }));
  // Skills are drawn by name, so the ones an entry shows are in the copy even with the Skills section off.
  const named = new Set([...experience, ...projects].flatMap((entry) => entry.skillIds));
  const titles = Object.fromEntries(Object.entries(sections.titles ?? {}).filter(([key]) => on(key)));

  return pageCopySchema.parse({
    profile: {
      basics: {
        name: basics.name,
        headline: basics.headline,
        email: contacts.has(EMAIL_CONTACT) ? basics.email : "",
        phone: "",
        dob: "",
        address: "",
        city: contacts.has(PLACE_CONTACT) ? basics.city : "",
        country: contacts.has(PLACE_CONTACT) ? basics.country : "",
        summary: on("summary") ? basics.summary : "",
        showAge: false,
        links: basics.links.filter((link) => contacts.has(linkContact(link))),
      },
      skills: profile.skills.filter((skill) => shows.has(entryKey.skill(skill.id)) || named.has(skill.id)).map(({ id, name, group }) => ({ id, name, group })),
      languages: profile.languages.filter((language) => shows.has(entryKey.language(language.id))).map(({ id, name, level }) => ({ id, name, level })),
      experience,
      projects,
      education: profile.education.filter((entry) => shows.has(entryKey.education(entry.id))).map((entry) => ({ id: entry.id, degree: entry.degree, school: entry.school, notes: entry.notes, ...when(entry) })),
      certifications: profile.certifications
        .filter((entry) => shows.has(entryKey.certification(entry.id)))
        .map(({ id, name, issuer, year, month, expiryYear, expiryMonth, credentialId, link }) => ({ id, name, issuer, year, month, expiryYear, expiryMonth, credentialId, link, onResumes: true })),
      publications: profile.publications.filter((entry) => shows.has(entryKey.publication(entry.id))).map(({ id, citation, link }) => ({ id, citation, link, onResumes: true })),
      references: [],
      customSections: profile.customSections
        .filter((section) => on(customKey(section.id)))
        .map((section) => ({
          id: section.id,
          title: section.title,
          format: section.format,
          // How the user files the section isn't the visitors' business.
          countsAs: "EXTRA_ACTIVITIES",
          items: section.items
            .filter((item) => shows.has(entryKey.item(item.id)))
            .map((item) => ({ id: item.id, title: item.title, subtitle: item.subtitle, details: item.details, link: item.link, onResumes: true, ...when(item) })),
        })),
      facts: [],
    },
    sections: {
      order: shown.map((section) => section.key),
      off: BUILT_IN_SECTIONS.filter((key) => !on(key)),
      ...(Object.keys(titles).length > 0 ? { titles } : {}),
      entrySkills: draft.entrySkills,
    },
    language,
    show: draft.show,
    theme,
    look: draft.look,
    css: draft.css,
  });
}

/** Whether two copies would show the same page. Both have been through the schema, so their keys are in the same order. */
export const samePageCopy = (a: PageCopy, b: PageCopy) => JSON.stringify(a) === JSON.stringify(b);
