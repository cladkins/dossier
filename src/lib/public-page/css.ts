// The user's own CSS on a public page. It can restyle everything on the page,
// but it can't load anything: a picture from another site would tell that site
// about every visitor. The page's Content-Security-Policy blocks those loads
// in the browser whatever the CSS says (publicPagePolicy in src/lib/csp.ts);
// this check says so while it's written, and keeps such CSS, and a shared
// theme that has it, from being saved at all.

export const CSS_MAX_LENGTH = 50_000;

/** CSS with its escapes read the way a browser reads them, so "u\72l(" is "url(". */
const unescaped = (css: string) =>
  css
    .replace(/\\([0-9a-f]{1,6})(?:\r\n|[ \t\r\n\f])?/gi, (_, code: string) => {
      const point = parseInt(code, 16);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "\ufffd";
    })
    .replace(/\\(?:\r\n|[\s\S])/g, (escape) => (/[\r\n\f]/.test(escape[1]) ? "" : escape[1]));

const PICTURES = "Pictures and fonts can't be loaded from an address. A small picture can be part of the CSS itself: url(\"data:image/png;base64,…\").";

/**
 * Why this CSS can't be used, in plain words, or null when it can. Comments
 * are read too: leaving them out would need a whole CSS parser to be sure of
 * what's really a comment.
 */
export function cssProblem(css: string): string | null {
  if (css.length > CSS_MAX_LENGTH) return `Keep the CSS under ${CSS_MAX_LENGTH.toLocaleString("en-US")} characters.`;
  const read = unescaped(css);
  if (/<\/style/i.test(read) || /<\/style/i.test(css)) return "That isn't CSS: it has a “</style>” in it.";
  if (/@import/i.test(read)) return "The CSS can't bring in other files with @import. Paste what's in them instead.";
  // Every url(…) has to be a picture written into the CSS.
  for (const [, inside] of read.matchAll(/url\(\s*["']?([^"')]{0,40})/gi)) {
    if (!/^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml)[;,]/i.test(inside)) return PICTURES;
  }
  // The other ways to name a picture's address, which don't need url().
  if (/(?:image-set|(?<![\w-])image|(?<![\w-])src)\(/i.test(read)) return PICTURES;
  return null;
}
