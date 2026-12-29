import { readFileSync } from "node:fs";
import path from "node:path";

import { render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { demoProfile } from "@/lib/demo-profile";
import { pageCopy } from "@/lib/public-page/copy";
import { newPageDraft, pageContacts, type PageDraft } from "@/lib/public-page/draft";
import { DEFAULT_PAGE_LOOK, PAGE_DESIGNS, type PageDesign, type PageLook } from "@/lib/public-page/look";
import { DEFAULT_SECTION_LAYOUT } from "@/lib/resume-sections";
import { BUILT_IN_THEMES } from "@/lib/themes";

import { PublicPage } from "./public-page";

const profile = demoProfile();
const fresh = newPageDraft(DEFAULT_SECTION_LAYOUT, { entrySkills: true, photo: true });
const copyOf = (draft: Partial<PageDraft> = {}, language: string | null = null) => pageCopy({ profile, sections: DEFAULT_SECTION_LAYOUT, language, theme: BUILT_IN_THEMES[0] }, { ...fresh, ...draft });
const look = (changes: Partial<PageLook>) => ({ look: { ...DEFAULT_PAGE_LOOK, ...changes } });
const titles = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

describe("a public page (1.17)", () => {
  it.each(Object.keys(PAGE_DESIGNS) as PageDesign[])("has the name, and every section with a heading, in the %s design", (design) => {
    const { container } = render(<PublicPage copy={copyOf(look({ design }))} photo="/p/jane-doe/photo" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(profile.basics.name);
    expect(screen.getByRole("img", { name: profile.basics.name })).toHaveAttribute("src", "/p/jane-doe/photo");
    expect(titles().slice(0, 2)).toEqual(["Profile", "Experience"]);
    for (const region of screen.getAllByRole("region")) expect(region).toHaveAccessibleName();
    expect(container.querySelector(".page")).toHaveAttribute("data-design", design.toLowerCase());
    // Only the sidebar has room for a list of the sections.
    expect(screen.queryAllByRole("navigation")).toHaveLength(design === "SIDEBAR" ? 1 : 0);
  });

  it("follows the page's order, and leaves out what's off", () => {
    render(<PublicPage copy={copyOf({ order: ["skills", ...fresh.order.filter((key) => key !== "skills")], off: ["education", "languages"] })} photo={null} />);
    expect(titles().slice(0, 3)).toEqual(["Skills", "Profile", "Experience"]);
    expect(titles()).not.toContain("Education");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("links contact details without telling the other site where from", () => {
    render(<PublicPage copy={copyOf({ contacts: pageContacts(profile).map((contact) => contact.key) })} photo={null} />);
    const contacts = screen.getByRole("list", { name: "Contact" });
    expect(within(contacts).getByRole("link", { name: profile.basics.email })).toHaveAttribute("href", `mailto:${profile.basics.email}`);
    for (const link of screen.getAllByRole("link")) expect(link).toHaveAttribute("rel", "noreferrer");
  });

  it("uses the Base resume's language for its headings, and says so", () => {
    const { container } = render(<PublicPage copy={copyOf({}, "German")} photo={null} />);
    expect(titles()).toContain("Berufserfahrung");
    expect(container.querySelector(".page")).toHaveAttribute("lang", "de");
  });

  it("draws the resume in its theme instead when that's chosen", () => {
    const { container } = render(<PublicPage copy={copyOf({ show: "RESUME" })} photo={null} />);
    expect(container.querySelector("main.page-resume .page-sheet")).toHaveTextContent(profile.basics.name);
    expect(screen.getByRole("article", { name: "Resume" })).toBeInTheDocument();
  });

  it("puts the user's CSS last and in no layer, and can't be closed early by it", () => {
    const html = renderToStaticMarkup(<PublicPage copy={copyOf({ css: ".page-name > span { color: teal; }" })} photo={null} />);
    expect(html).toMatch(/<style>\.page-name > span \{ color: teal; \}<\/style>$/);
    // The check drops this from a copy; React wouldn't let it end the element either.
    const forced = renderToStaticMarkup(<PublicPage copy={{ ...copyOf(), css: "a{}</style><script>alert(1)</script>" }} photo={null} />);
    expect(forced).not.toMatch(/a\{\}<\/style>/);
    expect(copyOf({ css: "a{}</style><script>alert(1)</script>" }).css).toBe("");
  });

  it("has every class and property its README promises", () => {
    const read = (file: string) => readFileSync(path.join(import.meta.dirname, file), "utf8");
    const readme = read("README.md");
    const code = read("public-page.css") + read("public-page.tsx") + readFileSync(path.join(import.meta.dirname, "../../lib/public-page/look.ts"), "utf8");
    const names = new Set([...readme.matchAll(/`(?:\.|--)(page[\w-]*)`/g)].map(([, name]) => name));
    expect(names.size).toBeGreaterThan(40);
    expect([...names].filter((name) => !new RegExp(`(?<![\\w])${name}(?![\\w-])`).test(code))).toEqual([]);
    // And the other way around: a class on the page that isn't written down.
    const used = new Set([...read("public-page.tsx").matchAll(/className="([^"]+)"/g)].flatMap(([, classes]) => classes.split(" ")));
    expect([...used].filter((name) => !names.has(name))).toEqual([]);
  });
});
