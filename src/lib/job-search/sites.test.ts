import { describe, expect, it } from "vitest";

import { excludedSite, SITES_MOST, sitesFromText } from "./sites";

const from = (via: string, url = "") => ({ via, url });

describe("job sites to leave out (public issue 187)", () => {
  it("matches a name to what the portal calls the site, by whole words", () => {
    const list = ["JobLeads", "Be Bee"];
    expect(excludedSite(from("JobLeads"), list)).toBe("JobLeads");
    expect(excludedSite(from("jobleads.com"), list)).toBe("JobLeads");
    expect(excludedSite(from("JobLeads GmbH"), list)).toBe("JobLeads");
    expect(excludedSite(from("BeBee"), list)).toBeNull();
    expect(excludedSite(from("Jobs"), list)).toBeNull();
    expect(excludedSite(from("LinkedIn"), list)).toBeNull();
  });

  it("matches a name to the site a posting links to, in any country", () => {
    const list = ["Indeed", "Be Bee"];
    expect(excludedSite(from("", "https://de.indeed.com/viewjob?jk=1"), list)).toBe("Indeed");
    expect(excludedSite(from("", "https://www.indeed.co.uk/viewjob"), list)).toBe("Indeed");
    expect(excludedSite(from("", "https://bebee.com/de/jobs/1"), list)).toBe("Be Bee");
    // Only the site itself: not a word in the path, a subdomain or a longer name.
    expect(excludedSite(from("", "https://jobs.example/indeed"), list)).toBeNull();
    expect(excludedSite(from("", "https://indeed.example.com/1"), list)).toBeNull();
    expect(excludedSite(from("", "https://indeedjobs.com/1"), list)).toBeNull();
  });

  it("matches a web address to its links, its subdomains and its name", () => {
    const list = ["jobleads.com", "jobs.ch"];
    expect(excludedSite(from("", "https://www.jobleads.com/de/job/1"), list)).toBe("jobleads.com");
    expect(excludedSite(from("", "https://apply.jobleads.com/1"), list)).toBe("jobleads.com");
    expect(excludedSite(from("JobLeads", "https://careers.northwind.example/1"), list)).toBe("jobleads.com");
    expect(excludedSite(from("Jobs.ch"), list)).toBe("jobs.ch");
    expect(excludedSite(from("", "https://notjobleads.com/1"), list)).toBeNull();
    expect(excludedSite(from("", "https://jobs.smartrecruiters.com/1"), list)).toBeNull();
    expect(excludedSite(from("Good Jobs"), list)).toBeNull();
  });

  it("matches nothing without a site, or without a list", () => {
    expect(excludedSite(from(""), ["JobLeads", "jobs.ch"])).toBeNull();
    expect(excludedSite(from("JobLeads", "https://jobleads.com/1"), [])).toBeNull();
    expect(excludedSite(from("", "not a link"), ["Indeed"])).toBeNull();
    expect(excludedSite(from("JobLeads"), ["", " ", "&"])).toBeNull();
  });

  it("reads the list as typed: a link becomes its address, each once, at most a hundred", () => {
    expect(sitesFromText("JobLeads\n  Be   Bee \n\njobleads\nhttps://www.jooble.org/desc/123?x=1\nJooble.org\n")).toEqual(["JobLeads", "Be Bee", "jooble.org"]);
    expect(sitesFromText(" \n\t\n-")).toEqual([]);
    expect(sitesFromText(Array.from({ length: 150 }, (_, index) => `Site ${index}`).join("\n"))).toHaveLength(SITES_MOST);
    expect(sitesFromText("x".repeat(300))[0]).toHaveLength(100);
  });
});
