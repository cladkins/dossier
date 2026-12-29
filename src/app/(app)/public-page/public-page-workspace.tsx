"use client";

import { useRef, useState } from "react";

import { PageHeader } from "@/components/page-header";
import { SavedIndicator } from "@/components/saved-indicator";
import { TrackSaveContext, useSaveTracker } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ActionResult } from "@/lib/action";
import { cn } from "@/lib/cn";
import { copyText } from "@/lib/copy-text";
import type { ProfileData } from "@/lib/profile";
import { pagePath } from "@/lib/public-page/address";
import type { PageDraft } from "@/lib/public-page/draft";
import type { SectionLayout } from "@/lib/resume-sections";
import type { ThemeData } from "@/lib/themes";

import { ProfileSwitcher, type ProfileChoice } from "../profile/profile-switcher";
import { publish, savePage, unpublish } from "./actions";
import { ContentPanel } from "./content-panel";
import { LookPanel } from "./look-panel";
import { PagePreview, type PagePreviewHandle } from "./page-preview";
import type { PageState } from "./page-state";
import { SharingPanel } from "./sharing-panel";

const STATUS = {
  off: { label: "Not published", detail: "Nobody can open it. The preview is what Publish would put out." },
  live: { label: "Live", detail: "The preview is what visitors see." },
  changed: { label: "Live, with changes to publish", detail: "Visitors still see what you published last. The preview has your changes." },
} as const;

/**
 * The public page's screen (1.17): the preview on the left, and what's on
 * the page, how it looks and who can open it on the right. Every choice is
 * saved as it's made and shown in the preview; visitors get none of it
 * until Publish. Who can open the page, and taking it offline, apply at once.
 */
export function PublicPageWorkspace({
  profileId,
  profiles,
  profile,
  hasPhoto,
  titles,
  themes,
  baseThemeId,
  draft: initialDraft,
  state: initialState,
  origin,
  local,
}: {
  profileId: string;
  profiles: ProfileChoice[];
  profile: ProfileData;
  hasPhoto: boolean;
  /** The Base resume's sections, whose headings the page uses. */
  titles: SectionLayout;
  themes: ThemeData[];
  baseThemeId: string;
  draft: PageDraft;
  state: PageState;
  /** This server's address as it was opened: "https://dossier.example.com". */
  origin: string;
  /** That address only opens on this computer or network. */
  local: boolean;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [state, setState] = useState(initialState);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { status, savedAt, track } = useSaveTracker();
  const preview = useRef<PagePreviewHandle>(null);
  // The choices the server has, to go back to if a save fails; and the latest, so an older failure doesn't undo a newer change.
  const saved = useRef(initialDraft);
  const latest = useRef(initialDraft);
  // The saves on their way: Publish puts out what's saved, so it waits for them.
  const saving = useRef<Promise<unknown>>(Promise.resolve());

  const change = (changes: Partial<PageDraft>) => {
    const next = { ...latest.current, ...changes };
    latest.current = next;
    setDraft(next);
    const save = track(savePage({ profileId, draft: next })).then((result) => {
      if (toastResult(result).ok) {
        saved.current = next;
        if (result.ok) setState(result.data);
        preview.current?.changed();
      } else if (latest.current === next) {
        latest.current = saved.current;
        setDraft(saved.current);
      }
    });
    saving.current = save;
  };

  /** Runs something that answers with the page's new state, one at a time. */
  const run = async (what: () => Promise<ActionResult<PageState>>): Promise<ActionResult<PageState> | null> => {
    if (busy) return null;
    setBusy(true);
    await saving.current;
    const result = toastResult(await track(what()));
    if (result.ok) setState(result.data);
    setBusy(false);
    return result;
  };

  const live = state.status !== "off";
  // A page only its private links open has no address to show here: each link has its own.
  const address = state.slug && state.access !== "PRIVATE" ? `${origin}${pagePath(state.slug)}` : null;
  const copy = async (text: string) => toast((await copyText(text)) ? "Link copied." : "Couldn't copy it. Select the address and copy it instead.");

  return (
    <TrackSaveContext value={track}>
      <PageHeader
        breadcrumb={[{ label: "Profile", href: `/profile?profile=${profileId}` }, { label: "Public page" }]}
        title="Public page"
        description="This profile as a web page, for the people you send it to. You choose what's on it, and nothing is public until you publish."
        actions={
          <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            <SavedIndicator status={status} savedAt={savedAt} />
            <ProfileSwitcher profiles={profiles} current={profiles.find((entry) => entry.id === profileId) ?? { id: profileId, name: "" }} path="/public-page" />
            {live && address && (
              <a href={address} target="_blank" rel="noreferrer" className={buttonClassName("secondary")}>
                Open page
              </a>
            )}
            <Button onClick={() => void run(() => publish({ profileId }))} disabled={busy || state.status === "live"}>
              {state.status === "off" ? "Publish" : state.status === "changed" ? "Publish changes" : "Published"}
            </Button>
          </div>
        }
      />
      <div className="@container flex flex-1 flex-wrap border-t border-line">
        <PagePreview ref={preview} profileId={profileId} />
        <aside aria-label="Your page" className="flex min-w-0 flex-[1_1_320px] flex-col gap-6 border-t border-line bg-paper px-7 pt-7 pb-12 @min-[820px]:max-w-[440px] @min-[820px]:border-t-0 @min-[820px]:border-l">
          <section aria-label="Status" className="flex flex-col gap-3 rounded-card border border-line-card bg-card px-4 py-3.5">
            <div className="flex flex-col gap-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", state.status === "live" ? "bg-success" : state.status === "changed" ? "bg-warning" : "bg-toggle-off")} />
                {STATUS[state.status].label}
              </p>
              <p className="text-meta text-pretty text-muted">{STATUS[state.status].detail}</p>
            </div>
            {live &&
              (address ? (
                <div className="flex items-center gap-3">
                  <code aria-label="The page's address" className="min-w-0 flex-1 rounded-control border border-line-input bg-input px-2.5 py-1.5 font-mono text-xs select-all [overflow-wrap:anywhere]">
                    {address}
                  </code>
                  <Button variant="secondary" size="sm" onClick={() => void copy(address)}>
                    Copy
                  </Button>
                </div>
              ) : (
                <p className="text-meta text-pretty text-muted">Only your private links open it. They&apos;re under Sharing.</p>
              ))}
            {local && (
              <p role="note" className="rounded-control bg-track px-3 py-2 text-meta text-pretty">
                You opened Dossier at an address that only works on this computer or your own network, so links to the page would too. To send it to somebody, run Dossier on a server they can reach.
              </p>
            )}
            {live && (
              <Button variant="danger-text" size="sm" className="self-start" disabled={busy} onClick={() => setLeaving(true)}>
                Take it offline
              </Button>
            )}
          </section>
          <Tabs defaultValue="content" className="flex flex-col gap-6">
            <TabsList variant="segmented">
              <TabsTrigger value="content">Content</TabsTrigger>
              <TabsTrigger value="look">Look</TabsTrigger>
              <TabsTrigger value="sharing">Sharing</TabsTrigger>
            </TabsList>
            <TabsContent value="content">
              <ContentPanel profileId={profileId} profile={profile} hasPhoto={hasPhoto} titles={titles} draft={draft} onChange={change} />
            </TabsContent>
            {/* Stays put while another tab is open: CSS that can't be saved yet is still being written. */}
            <TabsContent value="look" forceMount className="data-[state=inactive]:hidden">
              <LookPanel profileName={profiles.find((entry) => entry.id === profileId)?.name ?? ""} draft={draft} themes={themes} baseThemeId={baseThemeId} onChange={change} />
            </TabsContent>
            <TabsContent value="sharing">
              <SharingPanel profileId={profileId} state={state} origin={origin} busy={busy} run={run} copy={copy} />
            </TabsContent>
          </Tabs>
        </aside>
      </div>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Take the page offline?"
        description="Its address and every private link stop working right away. Your choices stay, and the same links work again once you publish."
        confirmLabel="Take it offline"
        onConfirm={() => void run(() => unpublish({ profileId }))}
      />
    </TrackSaveContext>
  );
}
