import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/page-header";
import { buttonClassName } from "@/components/ui/button";
import { verifySession } from "@/lib/auth/session";
import { isDesktopApp } from "@/lib/desktop";
import { listProfiles, loadProfileSettings, openProfileId } from "@/lib/profiles";
import { isLocalAddress } from "@/lib/public-page/address";
import { loadPublicPage } from "@/lib/public-page/data";
import { requestOrigin } from "@/lib/settings-views";
import { loadThemes } from "@/lib/theme-data";

import { settingsSectionHref } from "../settings/sections";
import { pageState } from "./page-state";
import { PublicPageWorkspace } from "./public-page-workspace";

export const metadata: Metadata = { title: "Public page" };

/** A profile's public page (1.17): what's on it, how it looks and who can open it, next to a preview. */
export default async function PublicPageScreen({ searchParams }: PageProps<"/public-page">) {
  await verifySession();
  const { profile: asked } = await searchParams;
  // Each profile has a page of its own: the one asked for, or the one last opened.
  const profileId = await openProfileId(typeof asked === "string" ? asked : null);

  if (isDesktopApp()) {
    return (
      <>
        <PageHeader breadcrumb={[{ label: "Profile", href: `/profile?profile=${profileId}` }, { label: "Public page" }]} title="Public page" />
        <div className="flex max-w-[620px] flex-col items-start gap-4 px-10 pb-12">
          <p className="text-lead text-pretty text-muted">
            A public page shows a profile on the web, to people you send it to. That needs Dossier on a server they can reach: this app only answers on your own computer, so nobody else could open the page.
          </p>
          <p className="text-sm text-pretty text-muted">
            To have one, run Dossier on a server and bring your data along: export it here in Settings → Data and backups, and import it there.
          </p>
          <Link href={settingsSectionHref("data")} className={buttonClassName("secondary")}>
            Export your data
          </Link>
        </div>
      </>
    );
  }

  const [profiles, view, own, themes, origin] = await Promise.all([listProfiles(), loadPublicPage(profileId), loadProfileSettings(profileId), loadThemes(), requestOrigin()]);
  const { profile } = view.source;
  return (
    <PublicPageWorkspace
      key={profileId}
      profileId={profileId}
      profiles={profiles}
      // Without the photo itself, which the preview loads: the panel only says whether there is one.
      profile={{ ...profile, photo: null }}
      hasPhoto={profile.photo !== null}
      titles={view.source.sections}
      themes={themes}
      baseThemeId={own.baseThemeId}
      draft={view.draft}
      state={pageState(view)}
      origin={origin}
      local={isLocalAddress(origin)}
    />
  );
}
