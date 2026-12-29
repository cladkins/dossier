import { strFromU8, unzipSync } from "fflate";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getSession } from "@/lib/auth/session";
import { renderLetterDocx, renderResumeDocx } from "@/lib/docx/render";
import { renderPdf } from "@/lib/pdf/render";
import { loadProfile } from "@/lib/profile-data";
import { loadProfileSettings, profileIdOr } from "@/lib/profiles";
import { profileSettingsFrom } from "@/lib/profile-settings";
import { loadSettings } from "@/lib/settings-data";
import { DEFAULT_SECTION_LAYOUT } from "@/lib/resume-sections";
import { settingsFromRows } from "@/lib/settings";
import { BUILT_IN_THEMES } from "@/lib/themes";

import { GET } from "./route";

vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/docx/render", () => ({
  renderResumeDocx: vi.fn(async () => new Uint8Array([80, 75, 3, 4])),
  renderLetterDocx: vi.fn(async () => new Uint8Array([80, 75, 3, 4, 76])),
}));
vi.mock("@/lib/pdf/render", () => ({ renderPdf: vi.fn(async () => new Uint8Array([37, 80, 68, 70])) }));
vi.mock("@/lib/profile-data", () => ({ loadProfile: vi.fn() }));
vi.mock("@/lib/profiles", () => ({ loadProfileSettings: vi.fn(), profileIdOr: vi.fn() }));
vi.mock("@/lib/settings-data", () => ({ loadSettings: vi.fn() }));

const profile = {
  basics: {
    name: "Jane Doe",
    headline: "",
    email: "",
    phone: "",
    dob: "",
    links: [],
    address: "",
    city: "",
    country: "",
    summary: "",
    showAge: false,
  },
  photo: null,
  skills: [],
  languages: [],
  experience: [],
  projects: [],
  education: [],
  certifications: [],
  customSections: [],
  publications: [],
  references: [],
  facts: [],
};

const get = (query = "") => GET(new NextRequest(`http://localhost:3000/api/dev/word-samples${query}`), undefined);

describe("GET /api/dev/word-samples", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSession).mockResolvedValue({ tenant: "default" });
    vi.mocked(loadProfile).mockResolvedValue(profile);
    vi.mocked(profileIdOr).mockImplementation(async (id) => id || "profile1");
    vi.mocked(loadProfileSettings).mockResolvedValue(profileSettingsFrom({
      resumeLanguage: "English",
      resumeSections: JSON.stringify({ ...DEFAULT_SECTION_LAYOUT, off: ["skills"], titles: { summary: "About me" } }),
    }));
    vi.mocked(loadSettings).mockResolvedValue(settingsFromRows([{ key: "entrySkills", value: "false" }]));
  });

  it("zips a Word file and a Chromium PDF for every built-in theme", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toContain(".zip");

    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    for (const theme of BUILT_IN_THEMES) {
      expect(files[`docx/${theme.id}.docx`], theme.id).toEqual(new Uint8Array([80, 75, 3, 4]));
      expect(files[`chromium/${theme.id}.pdf`], theme.id).toEqual(new Uint8Array([37, 80, 68, 70]));
    }
    // Demo stress fixtures: two letters and a references-enabled resume.
    for (const name of ["letter-editorial", "letter-signal"]) {
      expect(files[`docx/${name}.docx`], name).toEqual(new Uint8Array([80, 75, 3, 4, 76]));
      expect(files[`chromium/${name}.pdf`], name).toEqual(new Uint8Array([37, 80, 68, 70]));
    }
    expect(files["docx/references-studio.docx"]).toEqual(new Uint8Array([80, 75, 3, 4]));
    expect(files["chromium/references-studio.pdf"]).toEqual(new Uint8Array([37, 80, 68, 70]));
    // The Windows converter and a manifest that explains the folders.
    expect(strFromU8(files["docx-to-pdf.ps1"])).toContain("ExportAsFixedFormat");
    const manifest = JSON.parse(strFromU8(files["manifest.json"]));
    expect(manifest.paper).toBe("A4");
    expect(manifest.entrySkills).toBe(false);
    expect(manifest.documents.map((entry: { theme: string }) => entry.theme)).toEqual(BUILT_IN_THEMES.map((theme) => theme.id));
    expect(manifest.extras.map((entry: { docx: string }) => entry.docx)).toEqual([
      "docx/letter-editorial.docx",
      "docx/letter-signal.docx",
      "docx/references-studio.docx",
    ]);

    expect(renderLetterDocx).toHaveBeenCalledTimes(2);
    expect(renderResumeDocx).toHaveBeenNthCalledWith(1, expect.objectContaining({
      sections: expect.objectContaining({ off: ["skills"], titles: { summary: "About me" } }),
    }));
    const references = vi.mocked(renderResumeDocx).mock.lastCall?.[0].content;
    expect(references?.experience.every(({ skills }) => skills.length === 0)).toBe(true);
    expect(renderPdf).toHaveBeenCalledTimes(BUILT_IN_THEMES.length + 3);
    expect(vi.mocked(renderPdf).mock.calls[0][0]).toMatch(/^\/print\/theme\//);
    expect(vi.mocked(renderPdf).mock.calls.map(([url]) => url)).toEqual(
      expect.arrayContaining(["/print/theme/editorial/letter?profile=profile1", "/print/theme/signal/letter?profile=profile1", "/print/theme/studio/references?profile=profile1"]),
    );
  });

  it("uses the same explicit profile for Word and every Chromium reference", async () => {
    const response = await get("?profile=second-profile");
    expect(response.status).toBe(200);
    expect(profileIdOr).toHaveBeenCalledWith("second-profile");
    expect(loadProfile).toHaveBeenCalledWith("second-profile");
    expect(loadProfileSettings).toHaveBeenCalledWith("second-profile");
    expect(vi.mocked(renderPdf).mock.calls.every(([url]) => url.endsWith("?profile=second-profile"))).toBe(true);
    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    expect(JSON.parse(strFromU8(files["manifest.json"])).profileId).toBe("second-profile");
  });

  it("needs a session", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await get()).status).toBe(401);
  });

  it("is unavailable in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      expect((await get()).status).toBe(404);
      expect(renderResumeDocx).not.toHaveBeenCalled();
      expect(loadProfile).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
