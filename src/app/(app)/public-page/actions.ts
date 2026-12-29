"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PublicAccess } from "@/generated/prisma/enums";
import { action, ActionError } from "@/lib/action";
import { isDesktopApp } from "@/lib/desktop";
import { prisma } from "@/lib/prisma";
import { slugSchema } from "@/lib/public-page/address";
import { addPageLink, loadPublicPage, publishPage, removePageLink, savePageDraft, setPageAccess, setPageAddress, unpublishPage } from "@/lib/public-page/data";
import { pageDraftSchema } from "@/lib/public-page/draft";
import { LINK_NAME_MAX, linkExpirySchema } from "@/lib/public-page/link-options";

import { pageState, type PageState } from "./page-state";

const profileId = z.string().min(1).max(100);

/** The page after a change, for its screen; the sidebar's mark is drawn again too. */
async function changed(id: string): Promise<PageState> {
  const state = pageState(await loadPublicPage(id));
  revalidatePath("/public-page");
  return state;
}

async function ownProfile(id: string): Promise<string> {
  if (!(await prisma.profile.count({ where: { id } }))) throw new ActionError("That profile no longer exists. Reload the page.");
  return id;
}

/** Saves what the user chose. Visitors see nothing of it until Publish. */
export const savePage = action(z.object({ profileId, draft: pageDraftSchema }), async ({ profileId, draft }) => {
  await savePageDraft(await ownProfile(profileId), draft);
  return changed(profileId);
});

/** Puts the page out, or puts out what changed on it. */
export const publish = action(z.object({ profileId }), async ({ profileId }, { toast }) => {
  // The desktop app only answers on its own computer, so nobody could open it.
  if (isDesktopApp()) throw new ActionError("The desktop app can't put a page online. That needs Dossier on a server.");
  const before = await loadPublicPage(await ownProfile(profileId));
  await publishPage(profileId);
  toast(before.status === "off" ? "Your page is live." : "Your changes are live.");
  return changed(profileId);
});

/** Takes it offline at once, for every link to it. */
export const unpublish = action(z.object({ profileId }), async ({ profileId }, { toast }) => {
  await unpublishPage(await ownProfile(profileId));
  toast("Your page is offline.");
  return changed(profileId);
});

/** Who can open the page. This applies right away, without Publish. */
export const setAccess = action(z.object({ profileId, access: z.enum(PublicAccess) }), async ({ profileId, access }) => {
  await setPageAccess(await ownProfile(profileId), access);
  return changed(profileId);
});

/** The page's address, as typed or, with null, a new one nobody can guess. The old one stops working right away. */
export const setAddress = action(z.object({ profileId, slug: slugSchema.nullable() }), async ({ profileId, slug }, { toast }) => {
  await setPageAddress(await ownProfile(profileId), slug);
  toast("Address changed. The old one no longer works.");
  return changed(profileId);
});

/** A private link, for one employer or whoever else. */
export const addLink = action(
  z.object({ profileId, name: z.string().trim().min(1, "Say who it's for.").max(LINK_NAME_MAX), expiry: linkExpirySchema }),
  async ({ profileId, name, expiry }) => {
    await addPageLink(await ownProfile(profileId), name, expiry === null ? null : new Date(Date.now() + expiry * 24 * 60 * 60 * 1000));
    return changed(profileId);
  },
);

/** Revokes a private link: it stops working right away, and can't be brought back. */
export const removeLink = action(z.object({ profileId, id: z.string().min(1) }), async ({ profileId, id }) => {
  await removePageLink(id);
  return changed(await ownProfile(profileId));
});
