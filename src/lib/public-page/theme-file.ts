import { z } from "zod";

import { CSS_MAX_LENGTH, cssProblem } from "./css";
import { pageLookSchema, resolvedLook, type PageLook } from "./look";
import type { ThemeData } from "@/lib/themes";

// A public page's look as a file to share, as resume themes are
// (src/lib/theme-file.ts): the design with its options and the user's own CSS,
// and nothing from the profile.

const FORMAT = "dossier-page-theme";
/** Bump when the file's shape changes; opening one refuses versions it doesn't know. */
const VERSION = 1;
export const PAGE_THEME_NAME_MAX = 60;
/** A file is its CSS and a few options. */
export const PAGE_THEME_FILE_MAX = CSS_MAX_LENGTH * 4;

const css = z.string().superRefine((value, context) => {
  const problem = cssProblem(value);
  if (problem) context.addIssue({ code: "custom", message: problem });
});

const fileSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(VERSION),
  name: z.string().trim().max(PAGE_THEME_NAME_MAX).transform((name) => name || "Page theme"),
  look: pageLookSchema,
  css: css.default(""),
});

/** What a page theme file holds. Its colour and fonts are written out, so it looks the same whatever resume theme its next user has. */
export function pageThemeFile(name: string, look: PageLook, css: string, theme: ThemeData) {
  return { format: FORMAT, version: VERSION, name: name.trim() || "Page theme", look: resolvedLook(look, theme), css };
}

/** "Ink and paper.dossier-page-theme.json": the name, without characters files can't have. */
export function pageThemeFileName(name: string): string {
  return `${name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim() || "Page theme"}.dossier-page-theme.json`;
}

/** A page theme file's contents, checked, or why it can't be used, in plain words. */
export function parsePageThemeFile(json: unknown): { ok: true; name: string; look: PageLook; css: string } | { ok: false; error: string } {
  const header = (typeof json === "object" && json !== null ? json : {}) as { format?: unknown; version?: unknown };
  if (header.format === "dossier-theme") return { ok: false, error: "That's a resume theme. Open it on Base resume → Themes instead." };
  if (header.format !== FORMAT) return { ok: false, error: "That file isn't a Dossier page theme." };
  if (typeof header.version !== "number" || header.version > VERSION) return { ok: false, error: "That theme comes from a newer version of Dossier. Update this server first." };
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    // What the CSS or a font has wrong is written for people; the rest only says where the file is broken.
    if (issue.path[0] === "css" && issue.code === "custom") return { ok: false, error: `That theme's CSS can't be used. ${issue.message}` };
    return { ok: false, error: issue.message.startsWith("That") ? issue.message : `That theme file is damaged (${issue.path.join(".")}).` };
  }
  const { name, look, css } = parsed.data;
  return { ok: true, name, look, css };
}
