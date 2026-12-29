import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestClient, resetDatabase, TEST_PROFILE_ID } from "@/test/db";

const db = vi.hoisted(() => ({ client: undefined as ReturnType<typeof createTestClient> | undefined }));
vi.mock("@/lib/prisma", async () => {
  const { createTestClient } = await import("@/test/db");
  db.client = createTestClient();
  return { prisma: db.client };
});
// One person's database: whose is whose is tested in src/lib/tenants.test.ts.
vi.mock("@/lib/tenants", () => ({ listTenants: async () => ["default"] }));

const { addPageLink, livePages, loadPublicPage, MAX_PUBLIC_LINKS, openPage, openPagePhoto, publishPage, removePageLink, savePageDraft, setPageAccess, setPageAddress, unpublishPage } = await import("./data");
const { copyProfile, deleteProfile } = await import("@/lib/profiles");
const { entryKey } = await import("./draft");

const prisma = () => db.client!;
const PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PHOTO = `data:image/png;base64,${PIXEL}`;
const now = new Date(2026, 11, 29, 12);

const setBasic = (key: string, value: string) => prisma().profileField.upsert({ where: { key }, create: { key, value }, update: { value } });
const slugOf = async (profileId = TEST_PROFILE_ID) => (await prisma().publicPage.findUniqueOrThrow({ where: { profileId } })).slug;
const statusOf = async (profileId = TEST_PROFILE_ID) => (await loadPublicPage(profileId)).status;
const draftOf = async (profileId = TEST_PROFILE_ID) => (await loadPublicPage(profileId)).draft;

beforeEach(async () => {
  await resetDatabase(prisma());
  await setBasic("name", "Jane Doe");
  await setBasic("email", "jane.doe@example.com");
  await setBasic("phone", "+31 6 5550 1234");
  await setBasic("photo", PHOTO);
  await prisma().profile.update({ where: { id: TEST_PROFILE_ID }, data: { headline: "Product Designer", summary: "Calm tools." } });
  await prisma().experience.create({ data: { id: "role-1", profileId: TEST_PROFILE_ID, role: "Designer", company: "Northwind", bullets: "Led the redesign" } });
  await prisma().experience.create({ data: { id: "role-2", profileId: TEST_PROFILE_ID, role: "Intern", company: "Secret Client", sort: 1 } });
});
afterAll(() => prisma().$disconnect());

describe("a profile's public page (1.17)", () => {
  it("has nothing in the database, and no address, until something on it is changed", async () => {
    expect(await loadPublicPage(TEST_PROFILE_ID)).toMatchObject({ slug: null, access: "LINK", status: "off", links: [], publishedAt: null });
    expect(await prisma().publicPage.count()).toBe(0);
    await savePageDraft(TEST_PROFILE_ID, await draftOf());
    expect(await slugOf()).toMatch(/^jane-doe-[a-z2-9]{10}$/);
    // Saving isn't publishing.
    expect(await statusOf()).toBe("off");
    expect(await openPage(await slugOf(), null)).toBeNull();
  });

  it("gives visitors what was published, and not what's changed since", async () => {
    await savePageDraft(TEST_PROFILE_ID, { ...(await draftOf()), hidden: [entryKey.role("role-2")] });
    await publishPage(TEST_PROFILE_ID, now);
    expect(await statusOf()).toBe("live");
    const slug = await slugOf();
    const page = await openPage(slug, null);
    expect(page).toMatchObject({ hasPhoto: true, publishedAt: now, searchable: false });
    expect(page?.copy.profile.experience.map((role) => role.company)).toEqual(["Northwind"]);
    expect(page?.copy.profile.basics).toMatchObject({ name: "Jane Doe", email: "", phone: "" });
    // What's hidden isn't stored with the page at all.
    expect(JSON.stringify((await prisma().publicPage.findUniqueOrThrow({ where: { slug } })).published)).not.toMatch(/Secret Client|example\.com|5550/);

    // The profile and the choices move on; visitors stay with the copy.
    await prisma().experience.update({ where: { id: "role-1" }, data: { company: "Fieldnote" } });
    expect(await statusOf()).toBe("changed");
    await savePageDraft(TEST_PROFILE_ID, { ...(await draftOf()), contacts: ["email"], hidden: [] });
    expect((await openPage(slug, null))?.copy).toEqual(page?.copy);

    await publishPage(TEST_PROFILE_ID, now);
    expect(await statusOf()).toBe("live");
    const next = (await openPage(slug, null))?.copy.profile;
    expect(next?.experience.map((role) => role.company)).toEqual(["Fieldnote", "Secret Client"]);
    expect(next?.basics.email).toBe("jane.doe@example.com");
  });

  it("counts a new photo, a new theme and switching either as a change", async () => {
    await prisma().theme.create({ data: { id: "mine", name: "Mine", headFont: "GEIST", bodyFont: "GEIST", accent: "#224466" } });
    await savePageDraft(TEST_PROFILE_ID, { ...(await draftOf()), themeId: "mine" });
    await publishPage(TEST_PROFILE_ID, now);
    expect((await openPage(await slugOf(), null))?.copy.theme.accent).toBe("#224466");

    await prisma().theme.update({ where: { id: "mine" }, data: { accent: "#663322" } });
    expect(await statusOf()).toBe("changed");
    await publishPage(TEST_PROFILE_ID, now);
    await setBasic("photo", `${PHOTO.slice(0, -4)}AAAA`);
    expect(await statusOf()).toBe("changed");
    await savePageDraft(TEST_PROFILE_ID, { ...(await draftOf()), photo: false });
    await publishPage(TEST_PROFILE_ID, now);
    expect(await statusOf()).toBe("live");
    expect(await openPage(await slugOf(), null)).toMatchObject({ hasPhoto: false });
    // Deleting the theme gives way to the Base resume's.
    await prisma().theme.delete({ where: { id: "mine" } });
    expect(await statusOf()).toBe("changed");
  });

  it("won't publish without a name, or when what's hidden can't be read", async () => {
    await setBasic("name", " ");
    await expect(publishPage(TEST_PROFILE_ID)).rejects.toThrow("Add your name to your profile first");
    await setBasic("name", "Jane Doe");
    await savePageDraft(TEST_PROFILE_ID, await draftOf());
    await prisma().publicPage.update({ where: { profileId: TEST_PROFILE_ID }, data: { draft: { hidden: "everything" } } });
    await expect(publishPage(TEST_PROFILE_ID)).rejects.toThrow("couldn't be read");
    expect(await statusOf()).toBe("off");
    await expect(publishPage("gone")).rejects.toThrow();
  });

  it("goes offline at once, with its copy and photo, and comes back at the same address", async () => {
    await publishPage(TEST_PROFILE_ID, now);
    const slug = await slugOf();
    const { token } = await addPageLink(TEST_PROFILE_ID, "Northwind", null);
    await unpublishPage(TEST_PROFILE_ID);
    expect(await statusOf()).toBe("off");
    expect(await openPage(slug, null)).toBeNull();
    expect(await openPage(slug, token)).toBeNull();
    expect(await openPagePhoto(slug, null)).toBeNull();
    expect(await prisma().publicPage.findUniqueOrThrow({ where: { slug } })).toMatchObject({ published: null, publishedPhoto: null, publishedAt: null });
    await publishPage(TEST_PROFILE_ID, now);
    expect(await openPage(slug, token)).not.toBeNull();
  });
});

describe("who can open a public page (1.17)", () => {
  beforeEach(() => publishPage(TEST_PROFILE_ID, now));

  it("lets search engines list it only when it's for everyone, and never through a private link", async () => {
    const slug = await slugOf();
    const { token } = await addPageLink(TEST_PROFILE_ID, "Northwind", null);
    expect((await openPage(slug, null))?.searchable).toBe(false);
    await setPageAccess(TEST_PROFILE_ID, "SEARCH");
    expect((await openPage(slug, null))?.searchable).toBe(true);
    expect((await openPage(slug, token))?.searchable).toBe(false);
  });

  it("opens only through its private links once that's chosen, right away", async () => {
    const slug = await slugOf();
    const { token } = await addPageLink(TEST_PROFILE_ID, "Northwind", null);
    await setPageAccess(TEST_PROFILE_ID, "PRIVATE");
    expect(await openPage(slug, null)).toBeNull();
    expect(await openPagePhoto(slug, null)).toBeNull();
    expect(await openPage(slug, token)).not.toBeNull();
    expect(await openPagePhoto(slug, token)).toEqual({ type: "image/png", bytes: Buffer.from(PIXEL, "base64") });
    for (const wrong of ["", "nope", token.slice(1), `${token}x`, token.toUpperCase()]) expect(await openPage(slug, wrong), wrong).toBeNull();
  });

  it("ends a private link when it expires or is revoked, and no other", async () => {
    const slug = await slugOf();
    await setPageAccess(TEST_PROFILE_ID, "PRIVATE");
    const soon = await addPageLink(TEST_PROFILE_ID, "Northwind", new Date(now.getTime() + 1000));
    const kept = await addPageLink(TEST_PROFILE_ID, "Fieldnote", null);
    expect(await openPage(slug, soon.token, now)).not.toBeNull();
    expect(await openPage(slug, soon.token, new Date(now.getTime() + 1000))).toBeNull();
    const [first] = (await loadPublicPage(TEST_PROFILE_ID)).links;
    expect(first).toMatchObject({ name: "Northwind", token: soon.token });
    await removePageLink(first.id);
    expect(await openPage(slug, soon.token, now)).toBeNull();
    expect(await openPage(slug, kept.token, now)).not.toBeNull();
  });

  it("doesn't open one profile's page with another's private link", async () => {
    const other = await copyProfile(TEST_PROFILE_ID, "Service design");
    await publishPage(other, now);
    await setPageAccess(TEST_PROFILE_ID, "PRIVATE");
    await setPageAccess(other, "PRIVATE");
    const mine = await addPageLink(TEST_PROFILE_ID, "Northwind", null);
    expect(await openPage(await slugOf(other), mine.token)).toBeNull();
    expect(await openPagePhoto(await slugOf(other), mine.token)).toBeNull();
  });

  it("moves to another address, one no other profile has", async () => {
    const old = await slugOf();
    const { token } = await addPageLink(TEST_PROFILE_ID, "Northwind", null);
    expect(await setPageAddress(TEST_PROFILE_ID, "jane-doe")).toBe("jane-doe");
    expect(await openPage(old, null)).toBeNull();
    expect(await openPage(old, token)).toBeNull();
    expect(await openPage("jane-doe", token)).not.toBeNull();
    // The same one again is fine.
    await setPageAddress(TEST_PROFILE_ID, "jane-doe");
    const other = await copyProfile(TEST_PROFILE_ID, "Service design");
    await expect(setPageAddress(other, "jane-doe")).rejects.toThrow("Another of your profiles has that address");
    expect(await setPageAddress(TEST_PROFILE_ID, null)).toMatch(/^jane-doe-[a-z2-9]{10}$/);
  });

  it("stops at a hundred private links", async () => {
    const { id: pageId } = await prisma().publicPage.findUniqueOrThrow({ where: { profileId: TEST_PROFILE_ID } });
    await prisma().publicLink.createMany({ data: Array.from({ length: MAX_PUBLIC_LINKS }, (_, index) => ({ pageId, name: `Employer ${index}`, token: `token-${index}` })) });
    await expect(addPageLink(TEST_PROFILE_ID, "One more", null)).rejects.toThrow("Revoke one you no longer need first");
  });
});

describe("public pages next to profiles (1.17)", () => {
  it("are marked per profile, only while they're live", async () => {
    const other = await copyProfile(TEST_PROFILE_ID, "Service design");
    await savePageDraft(other, await draftOf(other));
    expect(await livePages()).toEqual(new Map());
    await publishPage(TEST_PROFILE_ID, now);
    await publishPage(other, now);
    await prisma().profile.update({ where: { id: other }, data: { headline: "Service Designer" } });
    expect(await livePages()).toEqual(new Map([[TEST_PROFILE_ID, "live"], [other, "changed"]]));
  });

  it("aren't copied with a profile, and go with it when it's deleted", async () => {
    await publishPage(TEST_PROFILE_ID, now);
    await addPageLink(TEST_PROFILE_ID, "Northwind", null);
    const slug = await slugOf();
    const other = await copyProfile(TEST_PROFILE_ID, "Service design");
    expect(await loadPublicPage(other)).toMatchObject({ slug: null, status: "off" });
    await deleteProfile(TEST_PROFILE_ID);
    expect(await openPage(slug, null)).toBeNull();
    expect([await prisma().publicPage.count(), await prisma().publicLink.count()]).toEqual([0, 0]);
  });
});
