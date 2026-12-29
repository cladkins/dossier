import { wordsOf } from "./employers";

// Job sites the user never wants to see (public issue 187): an aggregator
// that reposts other sites' jobs, or one known for collecting resumes. One
// list, in Settings → Job search, next to the employers'. A portal such as
// JSearch searches many sites at once and names the one each posting is from.
//
// A site is on the list by its name or its web address, and is matched to
// both the name the portal gives and the posting's link: "JobLeads" and
// "jobleads.com" each leave out what's "via JobLeads" and what links to
// www.jobleads.com. Names match by whole words, as employers' do.

/** The most sites the list holds, and the longest one. */
export const SITES_MOST = 100;
const SITE_MOST = 100;

/** Endings with two parts, as in "example.co.uk". */
const SECOND_LEVEL = new Set(["ac", "co", "com", "gov", "net", "org"]);

/** The host of a web address, with or without https:// and a path, without "www."; null for a plain name. */
function hostOf(text: string): string | null {
  const address = text.trim();
  if (!address || /\s/.test(address)) return null;
  const url = URL.parse(/^https?:\/\//i.test(address) ? address : `https://${address}`);
  // A dot with an ending of letters: "jobs.ch", not "JobLeads" or "24.7".
  return url && /\.[a-z][a-z0-9-]+$/.test(url.hostname) ? url.hostname.replace(/^www\./, "") : null;
}

/** A name without its spaces and punctuation, as a web address has it: "Be Bee" → "bebee". */
const squeezed = (name: string) => wordsOf(name).join("");

/** The site's own part of a host: "de.indeed.com" → "indeed", "jobs.example.co.uk" → "example". */
function nameOfHost(host: string): string {
  const parts = host.split(".").slice(0, -1);
  if (parts.length > 1 && SECOND_LEVEL.has(parts.at(-1)!)) parts.pop();
  return squeezed(parts.at(-1) ?? "");
}

/** Whether `wanted` comes in a row somewhere in `words`. */
const inARow = (wanted: readonly string[], words: readonly string[]) =>
  wanted.length > 0 && words.some((_, start) => wanted.every((word, index) => words[start + index] === word));

/** The list as typed in Settings, one site a line: a link becomes its address, each once, at most SITES_MOST. */
export function sitesFromText(text: string): string[] {
  const seen = new Set<string>();
  const sites: string[] = [];
  for (const line of text.split("\n")) {
    const site = (hostOf(line) ?? line.trim().replace(/\s+/g, " ")).slice(0, SITE_MOST);
    const key = wordsOf(site).join(" ");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    sites.push(site);
    if (sites.length === SITES_MOST) break;
  }
  return sites;
}

/** The site on the list that a posting is from, as the user wrote it; null when it's from none. */
export function excludedSite(posting: { via: string; url: string }, list: readonly string[]): string | null {
  const host = hostOf(posting.url);
  for (const site of list) {
    const address = hostOf(site);
    if (address) {
      if (host === address || host?.endsWith(`.${address}`)) return site;
      // The portal may give the address as its name ("Jobs.ch"), or only the name ("JobLeads").
      if (hostOf(posting.via) === address || (squeezed(posting.via) !== "" && squeezed(posting.via) === nameOfHost(address))) return site;
    } else {
      if (inARow(wordsOf(site), wordsOf(posting.via))) return site;
      if (host && squeezed(site) !== "" && squeezed(site) === nameOfHost(host)) return site;
    }
  }
  return null;
}
