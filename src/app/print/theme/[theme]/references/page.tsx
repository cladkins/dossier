import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ResumeDocument } from "@/components/documents/resume-document";
import { demoProfile } from "@/lib/demo-profile";
import { verifyPrintAccess } from "@/lib/pdf/print-access";
import { printThemePath } from "@/lib/pdf/pages";
import { loadProfileSettings } from "@/lib/profiles";
import { loadSettings } from "@/lib/settings-data";
import { BUILT_IN_THEMES, printCss } from "@/lib/themes";

export const metadata: Metadata = { title: "Theme references sample", robots: { index: false } };

/**
 * One built-in theme's demo base resume with references forced on, so the
 * sample matrix can print the Chromium reference for a Word resume whose main
 * column ends in a nested references table. Development only.
 */
export default async function PrintThemeReferencesPage({ params, searchParams }: PageProps<"/print/theme/[theme]/references">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { theme: id } = await params;
  const { profile: asked } = await searchParams;
  const selected = typeof asked === "string" && asked ? asked : undefined;
  await verifyPrintAccess(printThemePath(id, "references", selected));
  const theme = BUILT_IN_THEMES.find((entry) => entry.id === id);
  if (!theme) notFound();
  const [globalSettings, own] = await Promise.all([loadSettings(), loadProfileSettings(selected)]);
  const settings = { ...globalSettings, ...own };

  return (
    <>
      <style>{printCss(theme, settings.paper)}</style>
      <ResumeDocument
        theme={theme}
        profile={demoProfile()}
        paper={settings.paper}
        includeReferences
        entrySkills={settings.entrySkills}
        language={settings.resumeLanguage}
      />
    </>
  );
}
