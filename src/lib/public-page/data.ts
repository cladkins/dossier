import "server-only";

import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { PublicAccess } from "@/generated/prisma/enums";
import { ActionError } from "@/lib/action";
import { isPhotoDataUrl } from "@/lib/photo";
import { prisma } from "@/lib/prisma";
import type { ProfileData } from "@/lib/profile";
import { loadProfile } from "@/lib/profile-data";
import { loadProfileSettings } from "@/lib/profiles";
import type { SectionLayout } from "@/lib/resume-sections";
import { loadSettings } from "@/lib/settings-data";
import { currentTenant, runWithTenant } from "@/lib/tenant";
import { listTenants } from "@/lib/tenants";
import { loadTheme } from "@/lib/theme-data";
import { BUILT_IN_THEMES, type ThemeData } from "@/lib/themes";

import { newLinkToken, newSlug } from "./address";
import { pageCopy, readPageCopy, samePageCopy, type PageCopy, type PageSource } from "./copy";
import { newPageDraft, readPageDraft, type PageDraft } from "./draft";

// A profile's public page in the database: the choices, the copy that's out,
// and its private links. A page has a row from the first time something on it
// is changed; until Publish, and after "Take it offline", there's no copy in
// it, and its address opens nothing.

type Db = PrismaClient | Prisma.TransactionClient;

const GONE = "That profile no longer exists. Reload the page.";
export const MAX_PUBLIC_LINKS = 100;

const asJson = (value: unknown) => value as Prisma.InputJsonValue;

/** The photo a page with these choices shows: the profile's, whether or not resumes have it. */
const photoOf = (profile: ProfileData, draft: PageDraft) => (draft.photo ? (profile.photo?.src ?? null) : null);

type Loaded = PageSource & { fresh: PageDraft; themeOf: (draft: PageDraft) => Promise<ThemeData> };

/** The profile and what its Base resume says, which a page starts from. */
async function loadSource(profileId: string, db: Db): Promise<Loaded> {
  const [profile, own, settings] = await Promise.all([loadProfile(profileId, db), loadProfileSettings(profileId, db), loadSettings(db)]);
  const sections: SectionLayout = own.resumeSections;
  const base = async () => (await loadTheme(own.baseThemeId, db)) ?? BUILT_IN_THEMES[0];
  return {
    profile,
    sections,
    language: own.resumeLanguage,
    theme: await base(),
    fresh: newPageDraft(sections, { entrySkills: settings.entrySkills, photo: profile.photo?.onResumes ?? false }),
    // A theme deleted since gives way to the Base resume's.
    themeOf: async (draft) => (draft.themeId ? await loadTheme(draft.themeId, db) : null) ?? base(),
  };
}

/** Whether a page is out, and whether publishing now would change it. */
export type PageStatus = "off" | "live" | "changed";

export type PublicPageView = {
  /** Null until something on the page was changed: it has no address yet. */
  slug: string | null;
  access: PublicAccess;
  draft: PageDraft;
  status: PageStatus;
  publishedAt: Date | null;
  links: { id: string; name: string; token: string; expiresAt: Date | null }[];
  source: PageSource;
  /** The copy Publish would make now, for the preview. */
  copy: PageCopy;
  photo: string | null;
};

/** A profile's public page as its screen shows it. */
export async function loadPublicPage(profileId: string, db: Db = prisma): Promise<PublicPageView> {
  const [row, { fresh, themeOf, ...source }] = await Promise.all([
    db.publicPage.findUnique({ where: { profileId }, include: { links: { select: { id: true, name: true, token: true, expiresAt: true }, orderBy: { createdAt: "asc" } } } }),
    loadSource(profileId, db),
  ]);
  const draft = (row && readPageDraft(row.draft, fresh)) ?? fresh;
  const copy = pageCopy({ ...source, theme: await themeOf(draft) }, draft);
  const photo = photoOf(source.profile, draft);
  return {
    slug: row?.slug ?? null,
    access: row?.access ?? PublicAccess.LINK,
    draft,
    status: row ? statusOf(row, copy, photo) : "off",
    publishedAt: row?.publishedAt ?? null,
    links: row?.links ?? [],
    source,
    copy,
    photo,
  };
}

function statusOf(row: { published: unknown; publishedPhoto: string | null; publishedAt: Date | null }, copy: PageCopy, photo: string | null): PageStatus {
  if (!row.publishedAt) return "off";
  const out = readPageCopy(row.published);
  return out && samePageCopy(out, copy) && row.publishedPhoto === photo ? "live" : "changed";
}

/** Each profile's page that's out, for the sidebar's marks: by profile, whether publishing would change it. */
export async function livePages(db: Db = prisma): Promise<Map<string, Exclude<PageStatus, "off">>> {
  const live = await db.publicPage.findMany({ where: { publishedAt: { not: null } }, select: { profileId: true } });
  const pages = await Promise.all(live.map(async ({ profileId }) => [profileId, (await loadPublicPage(profileId, db)).status] as const));
  return new Map(pages.flatMap(([profileId, status]) => (status === "off" ? [] : [[profileId, status] as const])));
}

/** The page's row, made with an address of its own when there's none yet. */
async function ownRow(profileId: string, db: Db): Promise<{ id: string; slug: string; draft: unknown }> {
  const row = await db.publicPage.findUnique({ where: { profileId }, select: { id: true, slug: true, draft: true } });
  if (row) return row;
  if (!(await db.profile.count({ where: { id: profileId } }))) throw new ActionError(GONE);
  const name = await db.profileField.findUnique({ where: { key: "name" } });
  const { fresh } = await loadSource(profileId, db);
  // Two tabs may get here at once: whoever is second finds the first one's.
  return db.publicPage.upsert({ where: { profileId }, create: { profileId, slug: newSlug(name?.value ?? ""), draft: asJson(fresh) }, update: {}, select: { id: true, slug: true, draft: true } });
}

/** Saves the choices. Visitors see nothing of them until Publish. */
export async function savePageDraft(profileId: string, draft: PageDraft, db: Db = prisma): Promise<void> {
  const { id } = await ownRow(profileId, db);
  await db.publicPage.update({ where: { id }, data: { draft: asJson(draft) } });
}

/** Makes the copy visitors get from the saved choices and the profile as it is now, and puts it out. */
export async function publishPage(profileId: string, now = new Date(), db: PrismaClient = prisma): Promise<void> {
  await db.$transaction(async (tx) => {
    const row = await ownRow(profileId, tx);
    const { fresh, themeOf, ...source } = await loadSource(profileId, tx);
    const draft = readPageDraft(row.draft, fresh);
    if (!draft) throw new ActionError("What you chose for this page couldn't be read. Go over it once more, then publish.");
    if (!source.profile.basics.name.trim()) throw new ActionError("Add your name to your profile first: it's the page's title.");
    const copy = pageCopy({ ...source, theme: await themeOf(draft) }, draft);
    await tx.publicPage.update({ where: { id: row.id }, data: { published: asJson(copy), publishedPhoto: photoOf(source.profile, draft), publishedAt: now } });
  });
}

/** Takes a page offline, and its copy out of the database. Its address and links stay, and work again after Publish. */
export async function unpublishPage(profileId: string, db: Db = prisma): Promise<void> {
  await db.publicPage.updateMany({ where: { profileId }, data: { published: Prisma.DbNull, publishedPhoto: null, publishedAt: null } });
}

/** Who can open it, from now on. */
export async function setPageAccess(profileId: string, access: PublicAccess, db: Db = prisma): Promise<void> {
  const { id } = await ownRow(profileId, db);
  await db.publicPage.update({ where: { id }, data: { access } });
}

/** Another address; the old one stops working. Null picks a new one nobody can guess. */
export async function setPageAddress(profileId: string, slug: string | null, db: Db = prisma): Promise<string> {
  const { id } = await ownRow(profileId, db);
  const name = await db.profileField.findUnique({ where: { key: "name" } });
  const next = slug ?? newSlug(name?.value ?? "");
  if (await db.publicPage.count({ where: { slug: next, id: { not: id } } })) throw new ActionError("Another of your profiles has that address. Pick a different one.");
  // Addresses are shared by everyone on this server, whose pages are in databases of their own.
  if (await takenByOthers(next)) throw new ActionError("That address is taken. Pick a different one.");
  await db.publicPage.update({ where: { id }, data: { slug: next } });
  return next;
}

export async function addPageLink(profileId: string, name: string, expiresAt: Date | null, db: Db = prisma): Promise<{ slug: string; token: string }> {
  const { id, slug } = await ownRow(profileId, db);
  if ((await db.publicLink.count({ where: { pageId: id } })) >= MAX_PUBLIC_LINKS) throw new ActionError(`That's ${MAX_PUBLIC_LINKS} private links. Revoke one you no longer need first.`);
  const token = newLinkToken();
  await db.publicLink.create({ data: { pageId: id, name, token, expiresAt } });
  return { slug, token };
}

export async function removePageLink(id: string, db: Db = prisma): Promise<void> {
  await db.publicLink.deleteMany({ where: { id } });
}

/** Whether somebody else on this server has this address. */
async function takenByOthers(slug: string): Promise<boolean> {
  const mine = currentTenant();
  for (const tenant of await listTenants()) {
    if (tenant !== mine && (await runWithTenant(tenant, () => prisma.publicPage.count({ where: { slug } })))) return true;
  }
  return false;
}

/** A page as a visitor's address opens it. */
export type OpenPage = { copy: PageCopy; hasPhoto: boolean; publishedAt: Date; searchable: boolean };

/**
 * What a visitor gets at /p/{slug}, or /p/{slug}/{token}: the published copy,
 * or null. It doesn't say why there's none, so a wrong address, a page that's
 * off and a link that was revoked or has expired all look the same.
 */
export async function openPage(slug: string, token: string | null, now = new Date()): Promise<OpenPage | null> {
  const row = await openRow(slug, token, now);
  if (!row) return null;
  const copy = readPageCopy(row.published);
  return copy && { copy, hasPhoto: row.publishedPhoto !== null, publishedAt: row.publishedAt!, searchable: row.access === PublicAccess.SEARCH && token === null };
}

/** The published photo, for the same visitors. */
export async function openPagePhoto(slug: string, token: string | null, now = new Date()): Promise<{ type: string; bytes: Buffer } | null> {
  const photo = (await openRow(slug, token, now))?.publishedPhoto;
  if (!photo || !isPhotoDataUrl(photo)) return null;
  const [head, base64] = photo.split(",");
  return { type: head.slice("data:".length, head.indexOf(";")), bytes: Buffer.from(base64, "base64") };
}

/**
 * The row at an address, if this visitor may open it. A visitor isn't signed
 * in, so the address says whose page it is: each person's database is asked
 * in turn, and only for this.
 */
async function openRow(slug: string, token: string | null, now: Date) {
  for (const tenant of await listTenants()) {
    const row = await runWithTenant(tenant, () => openRowOf(slug, token, now));
    if (row) return row;
  }
  return null;
}

async function openRowOf(slug: string, token: string | null, now: Date) {
  const row = await prisma.publicPage.findUnique({ where: { slug }, select: { id: true, access: true, published: true, publishedPhoto: true, publishedAt: true } });
  if (!row?.publishedAt) return null;
  if (token === null) return row.access === PublicAccess.PRIVATE ? null : row;
  const link = await prisma.publicLink.findUnique({ where: { token }, select: { pageId: true, expiresAt: true } });
  return link && link.pageId === row.id && (!link.expiresAt || link.expiresAt > now) ? row : null;
}
