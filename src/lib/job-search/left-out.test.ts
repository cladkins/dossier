import { describe, expect, it } from "vitest";

import { leaveOut, leftOutLine, someLeftOut, sumLeftOut } from "./left-out";

const posting = (id: string, company: string, via = "", url = "") => ({ id, company, via, url });

describe("what the lists leave out (#236, public issue 187)", () => {
  const lists = { excludedEmployers: ["Deloitte"], excludedSites: ["JobLeads"] };
  const postings = [posting("a", "Deloitte"), posting("b", "Northwind", "JobLeads"), posting("c", "Deloitte", "JobLeads"), posting("d", "Northwind", "LinkedIn")];

  it("counts each list's, one that's on both once", () => {
    expect(leaveOut(postings, lists)).toEqual({ postings: [postings[3]], employers: 2, sites: 1 });
    expect(leaveOut(postings, { excludedEmployers: [], excludedSites: [] })).toEqual({ postings, employers: 0, sites: 0 });
  });

  it("keeps what the user keeps, whatever the lists say", () => {
    expect(leaveOut(postings, lists, ({ id }) => id === "b").postings.map(({ id }) => id)).toEqual(["b", "d"]);
  });

  it("adds up portals, and keeps only counts that aren't 0", () => {
    expect(sumLeftOut([{ employers: 2 }, {}, { sites: 1 }, { employers: 1, sites: 4 }])).toEqual({ employers: 3, sites: 5 });
    expect(someLeftOut({ employers: 0, sites: 0 })).toEqual({});
    expect(someLeftOut({ employers: 0, sites: 2 })).toEqual({ sites: 2 });
  });

  it("says how many were left out and by which list, and nothing for none", () => {
    expect(leftOutLine({ employers: 3, sites: 0 })).toBe("3 left out by your employer list");
    expect(leftOutLine({ employers: 0, sites: 1 })).toBe("1 left out by your job site list");
    expect(leftOutLine({ employers: 3, sites: 2 })).toBe("3 left out by your employer list, 2 by your job site list");
    expect(leftOutLine({ employers: 0, sites: 0 })).toBe("");
  });
});
