import { ThemeLayout, type DateFormat, type PaperSize, type Tone } from "@/generated/prisma/enums";
import { SIGN_OFF_UNIT, type Unit } from "@/lib/application-data";
import { documentLabels, type DocumentLabels } from "@/lib/document-labels";
import { documentLanguage } from "@/lib/document-language";
import { contactFromText, defaultFrame, isFrameUnit, withFrame, withoutLeftOut, type FrameUnitId } from "@/lib/letter-frame";
import type { Basics, ProfileData } from "@/lib/profile";
import { resumeContent, type ContactItem, type ResumeContent, type ResumeOptions } from "@/lib/resume-content";
import { DEFAULT_SECTION_LAYOUT, linksAs, type SectionLayout } from "@/lib/resume-sections";
import { resolveTheme, type ResolvedTheme, type ThemeData } from "@/lib/themes";
import { TONES } from "@/lib/tones";

import { xmlText } from "./xml-text";

// Prepare Word's content using the same resume and letter data as the preview.

/** Enough of a resume's own words to tell its script and direction. */
function resumeSample(content: ResumeContent): string {
  return [
    content.name,
    content.headline,
    content.summary,
    ...[...content.experience, ...content.volunteering].flatMap((role) => [role.role, ...role.bullets]),
    ...content.projects.flatMap((project) => [project.name, ...project.bullets]),
    ...content.customSections.flatMap((section) => section.items.flatMap((item) => [item.title, ...item.bullets])),
  ].join(" ");
}

export type ResumeInput = Omit<ResumeOptions, "links" | "skillsOf"> & {
  theme: ThemeData;
  profile: ProfileData;
  paper: PaperSize;
  /** Overrides the theme's layout, e.g. a tailored resume in a single column. */
  layout?: ThemeLayout;
  sections?: SectionLayout;
  fit?: number;
  language?: string | null;
};

export type PreparedResume = {
  theme: ThemeData;
  resolved: ResolvedTheme;
  paper: PaperSize;
  labels: DocumentLabels;
  content: ResumeContent;
  sections: SectionLayout;
  lang?: string;
  dir: "ltr" | "rtl";
};

/** The resume's content and effective settings for the Word renderer. */
export function prepareResume(input: ResumeInput): PreparedResume {
  const { theme, profile, paper, layout, language, sections: asked = DEFAULT_SECTION_LAYOUT, fit = 0, ...options } = input;
  // Its renamed headings are the user's text too.
  const sections = xmlText(asked);
  const resolved = resolveTheme(theme, layout, fit);
  const labels = documentLabels(language);
  const content = xmlText(resumeContent(profile, {
    ...options,
    links: linksAs(sections),
    entrySkills: sections.entrySkills ?? options.entrySkills,
    skillsOf: sections.skillsOf,
  }, labels));
  const { lang, dir } = documentLanguage(language, resumeSample(content));
  return { theme, resolved, paper, labels, content, sections, lang, dir };
}

/** The contact items in a typed contact line ("a · b · c"). */
const contactsIn = (line: string): ContactItem[] =>
  line
    .split(/\s+·\s+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map(contactFromText);

export type LetterInput = {
  theme: ThemeData;
  paper: PaperSize;
  /** The sender, for a letter without its own sender and signature units. */
  basics: Basics;
  /** The letter's parts: frame units, paragraphs ("paragraph:1", …) and its "sign-off". */
  units: Unit[];
  company: string;
  location: string;
  tone: Tone;
  /** The date for a letter without its own date unit, at UTC midnight. */
  date: Date;
  dateFormat: DateFormat;
  /** Overrides the "sign-off" unit; without either, the tone's sign-off. */
  signOff?: string;
  /** The language it's written in (SET-7); without one, it's read from the text. */
  language?: string | null;
  /** Removed parts must not be reconstructed from the old letter defaults. */
  leftOut?: readonly string[];
};

export type PreparedLetter = {
  theme: ThemeData;
  resolved: ResolvedTheme;
  paper: PaperSize;
  labels: DocumentLabels;
  lang?: string;
  dir: "ltr" | "rtl";
  senderName: string;
  /** One entry per contact line; each is the items between " · ". */
  contactLines: ContactItem[][];
  date: string;
  recipient: string[];
  greeting: string;
  paragraphs: { id: string; text: string }[];
  closing: string;
  signature: string;
};

/**
 * A cover letter (APP-10) in a single column, whatever the theme's resume
 * layout: sender, date, recipient, greeting, paragraphs, sign-off and the
 * name under it. Every part is a unit (E8-11); a letter written before that
 * shows the parts it lacks as letters always had them.
 */
export function prepareLetter(input: LetterInput): PreparedLetter {
  const { theme, paper, tone, date, dateFormat, signOff, language, leftOut = [] } = input;
  const { basics, units, company, location } = xmlText({ basics: input.basics, units: input.units, company: input.company, location: input.location });
  const resolved = resolveTheme(theme, ThemeLayout.SINGLE);
  const labels = documentLabels(language);
  const parts = withFrame(units, withoutLeftOut(defaultFrame({ basics, company, location, date, dateFormat, labels }), leftOut));
  const text = (id: FrameUnitId) => parts.find((unit) => unit.id === id)?.text.trim() ?? "";
  const paragraphs = parts.filter((unit) => !isFrameUnit(unit.id) && unit.id !== SIGN_OFF_UNIT);
  const closing = leftOut.includes(SIGN_OFF_UNIT)
    ? ""
    : signOff ?? parts.find((unit) => unit.id === SIGN_OFF_UNIT)?.text.trim() ?? TONES[tone].signOff;
  const [name = "", ...contactLines] = text("sender").split("\n");
  const { lang, dir } = documentLanguage(language, paragraphs.map((unit) => unit.text).join(" "));

  return {
    theme,
    resolved,
    paper,
    labels,
    lang,
    dir,
    senderName: name.trim(),
    contactLines: contactLines.map(contactsIn).filter((items) => items.length > 0),
    date: text("date"),
    recipient: text("recipient")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
    greeting: text("greeting"),
    paragraphs: paragraphs.filter((unit) => unit.text.trim()).map((unit) => ({ id: unit.id, text: unit.text.trim() })),
    closing,
    signature: text("signature"),
  };
}
