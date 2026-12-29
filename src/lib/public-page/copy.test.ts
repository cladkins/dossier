import { describe, expect, it } from "vitest";

import { LanguageLevel } from "@/generated/prisma/enums";
import type { ProfileData } from "@/lib/profile";
import { DEFAULT_SECTION_LAYOUT } from "@/lib/resume-sections";
import { BUILT_IN_THEMES } from "@/lib/themes";

import { pageCopy, readPageCopy, samePageCopy, type PageSource } from "./copy";
import { entryKey, linkContact, newPageDraft, pageContacts, pageSections, readPageDraft, type PageDraft } from "./draft";

const dates = { startYear: 2020, startMonth: 3, endYear: 2023, endMonth: 5, current: false };

/** A profile where every piece of text says what it is, so a copy can be searched for what shouldn't be in it. */
const profile: ProfileData = {
  basics: {
    name: "Jane Doe",
    headline: "HEADLINE",
    email: "EMAIL@example.com",
    phone: "PHONE",
    dob: "1990-04-17",
    address: "ADDRESS",
    city: "CITY",
    country: "COUNTRY",
    summary: "SUMMARY",
    showAge: true,
    links: [
      { label: "LINK-A", url: "https://a.example.com" },
      { label: "LINK-B", url: "https://b.example.com" },
    ],
  },
  photo: { src: "data:image/png;base64,PHOTO", onResumes: true },
  skills: [
    { id: "s1", name: "SKILL-ONE", group: "GROUP-ONE" },
    { id: "s2", name: "SKILL-TWO", group: "" },
    { id: "s3", name: "SKILL-THREE", group: "" },
  ],
  languages: [
    { id: "l1", name: "LANGUAGE-ONE", level: LanguageLevel.NATIVE },
    { id: "l2", name: "LANGUAGE-TWO", level: LanguageLevel.B1 },
  ],
  experience: [
    { id: "r1", role: "ROLE-ONE", company: "COMPANY-ONE", location: "LOCATION-ONE", descriptor: "DESCRIPTOR-ONE", volunteering: false, bullets: "BULLET-ONE", skillIds: ["s1", "s2"], ...dates },
    { id: "r2", role: "ROLE-TWO", company: "COMPANY-TWO", location: "LOCATION-TWO", descriptor: "DESCRIPTOR-TWO", volunteering: false, bullets: "BULLET-TWO", skillIds: ["s3"], ...dates },
    { id: "v1", role: "VOLUNTEER", company: "CHARITY", location: "", descriptor: "", volunteering: true, bullets: "GOOD-DEED", skillIds: [], ...dates },
  ],
  projects: [{ id: "p1", name: "PROJECT", link: "project.example.com", bullets: "PROJECT-BULLET", skillIds: ["s2"], ...dates }],
  education: [{ id: "e1", degree: "DEGREE", school: "SCHOOL", notes: "NOTES", ...dates }],
  certifications: [
    { id: "c1", name: "CERTIFICATE", issuer: "ISSUER", year: 2021, month: 1, expiryYear: null, expiryMonth: null, credentialId: "CREDENTIAL", link: "", onResumes: true },
    { id: "c2", name: "CERTIFICATE-OFF", issuer: "", year: null, month: null, expiryYear: null, expiryMonth: null, credentialId: "", link: "", onResumes: false },
  ],
  publications: [
    { id: "u1", citation: "PUBLICATION", link: "", onResumes: true },
    { id: "u2", citation: "PUBLICATION-OFF", link: "", onResumes: false },
  ],
  references: [{ id: "f1", name: "REFEREE", relation: "RELATION", company: "REF-COMPANY", email: "REF-EMAIL", phone: "REF-PHONE" }],
  customSections: [
    {
      id: "x1",
      title: "TALKS",
      format: "ENTRIES",
      countsAs: "EDUCATION",
      items: [
        { id: "i1", title: "TALK-ONE", subtitle: "", details: "", link: "", onResumes: true, ...dates },
        { id: "i2", title: "TALK-TWO", subtitle: "", details: "", link: "", onResumes: true, ...dates },
        { id: "i3", title: "TALK-OFF", subtitle: "", details: "", link: "", onResumes: false, ...dates },
      ],
    },
  ],
  facts: [{ id: "a1", text: "FACT" }],
};

const source: PageSource = { profile, sections: { ...DEFAULT_SECTION_LAYOUT, titles: { experience: "WHERE-I-WORKED", "custom:x1": "TITLE-TALKS" } }, language: null, theme: BUILT_IN_THEMES[0] };
const fresh = newPageDraft(source.sections, { entrySkills: true, photo: true });
const everything = pageSections(profile, fresh.order).map((section) => section.key);

/** The copy as it's stored, to search for words. */
const stored = (draft: Partial<PageDraft>) => JSON.stringify(pageCopy(source, { ...fresh, ...draft }));
const words = (draft: Partial<PageDraft>, ...list: string[]) => list.filter((word) => stored(draft).includes(word));

describe("what a public page's copy holds", () => {
  it("never has the phone number, street address, date of birth, references or facts, whatever is chosen", () => {
    const all = pageContacts(profile).map((contact) => contact.key);
    const tried = { contacts: [...all, "phone", "address", "dob", "age"], order: [...fresh.order, "references", "facts", "basics"] };
    expect(words(tried, "PHONE", "ADDRESS", "1990", "REFEREE", "RELATION", "REF-", "FACT")).toEqual([]);
    expect(pageCopy(source, { ...fresh, ...tried }).profile.basics.showAge).toBe(false);
    expect(everything).not.toContain("references");
  });

  it("has no contact details until they're ticked, each on its own", () => {
    expect(words({}, "EMAIL", "CITY", "COUNTRY", "LINK-A", "LINK-B", "example.com/")).toEqual([]);
    expect(words({ contacts: ["email"] }, "EMAIL", "CITY", "LINK-A")).toEqual(["EMAIL"]);
    expect(words({ contacts: ["place"] }, "EMAIL", "CITY", "COUNTRY", "LINK-A")).toEqual(["CITY", "COUNTRY"]);
    expect(words({ contacts: [linkContact(profile.basics.links[0])] }, "LINK-A", "LINK-B")).toEqual(["LINK-A"]);
  });

  it("leaves out a hidden entry with everything in it", () => {
    const hidden = [entryKey.role("r2"), entryKey.item("i2"), entryKey.language("l2")];
    expect(words({ hidden }, "ROLE-TWO", "COMPANY-TWO", "DESCRIPTOR-TWO", "BULLET-TWO", "TALK-TWO", "LANGUAGE-TWO")).toEqual([]);
    expect(words({ hidden }, "ROLE-ONE", "BULLET-ONE", "TALK-ONE", "LANGUAGE-ONE", "VOLUNTEER")).toHaveLength(5);
  });

  it("leaves out a section that's off, with its heading", () => {
    for (const [key, gone] of Object.entries({
      summary: ["SUMMARY"],
      experience: ["ROLE-ONE", "ROLE-TWO", "WHERE-I-WORKED"],
      volunteering: ["VOLUNTEER", "GOOD-DEED"],
      projects: ["PROJECT"],
      education: ["DEGREE", "SCHOOL", "NOTES"],
      certifications: ["CERTIFICATE", "ISSUER", "CREDENTIAL"],
      publications: ["PUBLICATION"],
      languages: ["LANGUAGE-ONE"],
      "custom:x1": ["TALKS", "TALK-ONE"],
    })) {
      expect(words({}, ...gone), key).toEqual(gone);
      expect(words({ off: [key] }, ...gone), key).toEqual([]);
    }
    // All off: only who it is.
    expect(words({ off: everything }, "HEADLINE", "SKILL", "ROLE", "LANGUAGE", "TALK", "PROJECT", "SUMMARY")).toEqual(["HEADLINE"]);
  });

  it("drops a section once all of its entries are hidden", () => {
    expect(words({ hidden: [entryKey.item("i1"), entryKey.item("i2")] }, "TALKS", "TALK-")).toEqual([]);
  });

  it("keeps what's kept off resumes off the page, and never says how the user files things", () => {
    expect(words({}, "CERTIFICATE-OFF", "PUBLICATION-OFF", "TALK-OFF", "LOCATION-ONE", '"countsAs":"EDUCATION"')).toEqual([]);
  });

  it("hides a skill everywhere: in the section and under the roles that use it", () => {
    expect(words({ hidden: [entryKey.skill("s2")] }, "SKILL-ONE", "SKILL-TWO", "SKILL-THREE")).toEqual(["SKILL-ONE", "SKILL-THREE"]);
    expect(pageCopy(source, { ...fresh, hidden: [entryKey.skill("s2")] }).profile.experience[0].skillIds).toEqual(["s1"]);
  });

  it("with the Skills section off, has only the skills its entries show", () => {
    const off = ["skills"];
    expect(words({ off, hidden: [entryKey.role("r2")] }, "SKILL-ONE", "SKILL-TWO", "SKILL-THREE")).toEqual(["SKILL-ONE", "SKILL-TWO"]);
    expect(pageCopy(source, { ...fresh, off }).sections.off).toContain("skills");
    expect(words({ off, entrySkills: false }, "SKILL-ONE", "SKILL-TWO", "SKILL-THREE")).toEqual([]);
  });

  it("follows the Base resume's choice of skills for an entry", () => {
    const chosen = { ...source, sections: { ...source.sections, skillsOf: { "experience:r1": ["s2"] } } };
    expect(pageCopy(chosen, fresh).profile.experience[0].skillIds).toEqual(["s2"]);
  });

  it("doesn't carry the photo, or a list of what was hidden", () => {
    const hidden = [entryKey.role("r2")];
    expect(words({ hidden }, "PHOTO", "hidden", "r2")).toEqual([]);
  });

  it("reads back as it was made, and tells a change", () => {
    const copy = pageCopy(source, fresh);
    const back = readPageCopy(JSON.parse(JSON.stringify(copy)))!;
    expect(samePageCopy(copy, back)).toBe(true);
    // PostgreSQL gives JSON back with its keys in another order.
    const reordered = readPageCopy(Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(copy))).reverse()))!;
    expect(samePageCopy(copy, reordered)).toBe(true);
    expect(samePageCopy(copy, pageCopy(source, { ...fresh, off: ["projects"] }))).toBe(false);
    expect(samePageCopy(copy, pageCopy({ ...source, profile: { ...profile, basics: { ...profile.basics, summary: "New" } } }, fresh))).toBe(false);
    // What the page doesn't show isn't a change to publish.
    expect(samePageCopy(copy, pageCopy({ ...source, profile: { ...profile, basics: { ...profile.basics, phone: "Another" } } }, fresh))).toBe(true);
  });

  it("isn't read when it isn't a copy, and drops CSS that a newer rule forbids", () => {
    expect(readPageCopy(null)).toBeNull();
    expect(readPageCopy({ profile: 1 })).toBeNull();
    const copy = { ...pageCopy(source, fresh), css: "body { background: url(https://example.com/x.png) }" };
    expect(readPageCopy(JSON.parse(JSON.stringify(copy)))?.css).toBe("");
  });
});

describe("the choices for a page", () => {
  it("start as the Base resume is, with nothing of the contact details", () => {
    const draft = newPageDraft({ order: ["skills", "experience"], off: ["projects"], entrySkills: false }, { entrySkills: true, photo: false });
    expect(draft).toMatchObject({ order: ["skills", "experience"], off: ["projects"], entrySkills: false, photo: false, contacts: [], hidden: [], css: "", show: "PAGE" });
  });

  it("list a new entry as shown and a new contact detail as hidden", () => {
    const later = { ...profile, experience: [...profile.experience, { ...profile.experience[0], id: "r3", role: "ROLE-NEW" }], basics: { ...profile.basics, links: [...profile.basics.links, { label: "LINK-NEW", url: "new.example.com" }] } };
    const copy = JSON.stringify(pageCopy({ ...source, profile: later }, fresh));
    expect(copy).toContain("ROLE-NEW");
    expect(copy).not.toContain("LINK-NEW");
  });

  it("don't read at all when what's hidden can't be read, rather than showing it", () => {
    expect(readPageDraft({ ...fresh, hidden: "r2" }, fresh)).toBeNull();
    expect(readPageDraft({ order: [] }, fresh)).toBeNull();
    expect(readPageDraft({}, fresh)).toBeNull();
    // The rest falls back, one by one.
    expect(readPageDraft({ ...fresh, show: "FILM", look: { design: "NOPE", scheme: "DARK" }, css: "@import 'x'" }, fresh)).toMatchObject({ show: "PAGE", css: "", look: { design: "COLUMN", scheme: "DARK", spacing: "COMFORTABLE" } });
  });

  it("name each entry the way the user knows it", () => {
    const sections = pageSections(profile, ["skills"], source.sections);
    expect(sections[0].key).toBe("summary");
    expect(sections.find((section) => section.key === "experience")).toMatchObject({ name: "WHERE-I-WORKED", entries: [{ label: "ROLE-ONE · COMPANY-ONE" }, { label: "ROLE-TWO · COMPANY-TWO" }] });
    expect(sections.find((section) => section.key === "custom:x1")?.entries.map((entry) => entry.label)).toEqual(["TALK-ONE", "TALK-TWO"]);
  });
});
