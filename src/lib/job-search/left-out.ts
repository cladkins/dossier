import { excludedEmployer } from "./employers";
import { excludedSite } from "./sites";

// What the two lists in Settings → Job search leave out: employers (#236)
// and job sites (public issue 187). A search drops these before anything is
// kept or scored, and Positions hides the ones it already has.

/** The lists, as the settings hold them. */
export type LeaveOutLists = { excludedEmployers: readonly string[]; excludedSites: readonly string[] };

/** How many postings each list left out. One that's on both counts as the employer's. */
export type LeftOut = { employers: number; sites: number };

/** The postings neither list leaves out, and how many each did; one that `stays` is kept whatever they say. */
export function leaveOut<P extends { company: string; via: string; url: string }>(
  postings: readonly P[],
  { excludedEmployers, excludedSites }: LeaveOutLists,
  stays: (posting: P) => boolean = () => false,
): LeftOut & { postings: P[] } {
  const left = { employers: 0, sites: 0 };
  const kept = postings.filter((posting) => {
    if (stays(posting)) return true;
    const by = excludedEmployer(posting.company, excludedEmployers) ? "employers" : excludedSite(posting, excludedSites) ? "sites" : null;
    if (by) left[by] += 1;
    return !by;
  });
  return { ...left, postings: kept };
}

/** What several portals or searches left out together; each has only the counts that aren't 0. */
export const sumLeftOut = (parts: readonly Partial<LeftOut>[]): LeftOut =>
  parts.reduce<LeftOut>((sum, { employers = 0, sites = 0 }) => ({ employers: sum.employers + employers, sites: sum.sites + sites }), { employers: 0, sites: 0 });

/** The counts to keep with a search: only those that aren't 0. */
export const someLeftOut = ({ employers, sites }: LeftOut): Partial<LeftOut> => ({ ...(employers > 0 ? { employers } : {}), ...(sites > 0 ? { sites } : {}) });

/** "3 left out by your employer list, 2 by your job site list", for a line or a message; empty for none. */
export function leftOutLine({ employers, sites }: LeftOut): string {
  if (employers === 0) return sites > 0 ? `${sites} left out by your job site list` : "";
  return `${employers} left out by your employer list${sites > 0 ? `, ${sites} by your job site list` : ""}`;
}
