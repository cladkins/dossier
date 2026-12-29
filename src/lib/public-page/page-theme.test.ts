import { describe, expect, it } from "vitest";

import { BUILT_IN_THEMES, contrastRatio } from "@/lib/themes";

import { isLocalAddress, newLinkToken, newSlug, slugSchema } from "./address";
import { DEFAULT_PAGE_LOOK, pageVariables, readableOn } from "./look";
import { pageThemeFile, pageThemeFileName, parsePageThemeFile } from "./theme-file";

const theme = { ...BUILT_IN_THEMES[0], accent: "#1f6f5c" };

describe("a page's look", () => {
  it("takes its color and fonts from the resume theme, or has its own", () => {
    expect(pageVariables(DEFAULT_PAGE_LOOK, theme)).toContain("--page-accent: #1f6f5c;");
    expect(pageVariables({ ...DEFAULT_PAGE_LOOK, accent: "#aa3300", headFont: "LORA" }, theme)).toMatch(/--page-accent: #aa3300;[\s\S]*--page-head-font: [^;]*--typeface-lora/);
    // Light or dark is the stylesheet's: the build rewrites light-dark() there, and can't reach it here.
    expect(pageVariables({ ...DEFAULT_PAGE_LOOK, scheme: "AUTO" }, theme)).not.toMatch(/light-dark|color-scheme/);
  });

  it("darkens or lightens the color until small text in it reads", () => {
    for (const color of ["#ffffff", "#000000", "#f6e27a", "#1f3a5f", "#ff0000"]) {
      for (const surface of ["#f3f1ec", "#262420"]) expect(contrastRatio(readableOn(color, surface), surface), `${color} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    // One that already reads stays as it is.
    expect(readableOn("#1f3a5f", "#f3f1ec")).toBe("#1f3a5f");
  });
});

describe("page theme files", () => {
  const css = ".page-name { font-style: italic }";
  const file = pageThemeFile(" Ink ", DEFAULT_PAGE_LOOK, css, theme);

  it("hold the look with its color and fonts written out, and nothing else", () => {
    expect(file).toEqual({ format: "dossier-page-theme", version: 1, name: "Ink", look: { ...DEFAULT_PAGE_LOOK, accent: theme.accent, headFont: theme.headFont, bodyFont: theme.bodyFont }, css });
    expect(parsePageThemeFile(JSON.parse(JSON.stringify(file)))).toEqual({ ok: true, name: "Ink", look: file.look, css });
    expect(pageThemeFileName('Ink: "one"/two')).toBe("Ink one two.dossier-page-theme.json");
    expect(pageThemeFileName("///")).toBe("Page theme.dossier-page-theme.json");
  });

  it.each([
    [null, "That file isn't a Dossier page theme."],
    [{ format: "dossier-theme", version: 4 }, "That's a resume theme. Open it on Base resume → Themes instead."],
    [{ ...file, version: 2 }, "That theme comes from a newer version of Dossier. Update this server first."],
    [{ ...file, look: { ...file.look, design: "FILM" } }, "That theme file is damaged (look.design)."],
    [{ ...file, look: { ...file.look, headFont: "COMIC" } }, "That theme uses a font Dossier doesn't have (COMIC)."],
    [{ ...file, css: "@import 'x'" }, "That theme's CSS can't be used. The CSS can't bring in other files with @import. Paste what's in them instead."],
  ])("say why one can't be used", (json, error) => {
    expect(parsePageThemeFile(json)).toEqual({ ok: false, error });
  });
});

describe("a page's address", () => {
  it("starts with the name and ends in something nobody can guess", () => {
    expect(newSlug("José Müller-Straße")).toMatch(/^jose-muller-strasse-[a-km-np-z2-9]{10}$/);
    expect(newSlug("张伟")).toMatch(/^[a-km-np-z2-9]{10}$/);
    expect(new Set(Array.from({ length: 50 }, () => newSlug("Jane Doe"))).size).toBe(50);
    expect(slugSchema.safeParse(newSlug("Jane Doe")).success).toBe(true);
    expect(newLinkToken()).toMatch(/^[a-km-np-z2-9]{26}$/);
  });

  it("can be the user's own, in letters, numbers and dashes", () => {
    expect(slugSchema.parse(" Jane-Doe ")).toBe("jane-doe");
    for (const slug of ["ab", "-jane", "jane-", "jane--doe", "jane doe", "jane/doe", "jäne", "../login", "a".repeat(61)]) expect(slugSchema.safeParse(slug).success, slug).toBe(false);
  });

  it("is told apart from one only this network can open", () => {
    for (const origin of ["http://localhost:3000", "http://127.0.0.1", "http://192.168.1.20:3000", "http://10.0.0.5", "http://172.20.1.1", "http://100.101.102.103", "http://nas", "http://nas.local", "http://dossier.home.arpa", "http://[::1]:3000", "http://[fd00::1]", "nonsense"]) {
      expect(isLocalAddress(origin), origin).toBe(true);
    }
    for (const origin of ["https://dossier.example.com", "http://203.0.113.9", "http://172.32.0.1", "https://[2001:db8::1]"]) expect(isLocalAddress(origin), origin).toBe(false);
  });
});
