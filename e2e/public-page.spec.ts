import { readFile } from "node:fs/promises";

import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";

import { contrastRatio } from "../src/lib/themes";

import { APP_PORT, drawnColor, FIRST_PROFILE, portraitPng, resetData, SERVER_PORT, sql } from "./support";

// A profile's public page (1.17): what's chosen on its screen is what a
// visitor who isn't signed in gets, and nothing else is.

const SIGNED_OUT = { storageState: { cookies: [], origins: [] } };
/** What the demo profile has that a page should never show, and an employer this one hides. */
const PRIVATE = { phone: "+31 6 5550 1234", address: "12 Example Street" };

test.beforeEach(async () => {
  await resetData();
  for (const [key, value] of Object.entries({ ...PRIVATE, photo: `data:image/png;base64,${portraitPng(360, 480).toString("base64")}` })) {
    await sql(`INSERT INTO "ProfileField" (key, value, "updatedAt") VALUES ($1, $2, now()) ON CONFLICT (key) DO UPDATE SET value = $2`, [key, value]);
  }
});

const preview = (page: Page) => page.frameLocator('iframe[title="Preview of your public page"]');
const publish = async (page: Page, button = "Publish") => {
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(page.getByRole("button", { name: "Published", exact: true })).toBeVisible();
};
const address = async (page: Page) => (await page.getByLabel("The page's address").textContent())!;
const visitor = async (browser: Browser) => (await browser.newContext(SIGNED_OUT)).newPage();

test("shows a visitor what was chosen when it was published, and nothing else", async ({ page, browser }) => {
  await page.goto("/profile");
  await page.getByRole("link", { name: "Public page" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Public page" })).toBeVisible();
  await expect(page.getByText("Not published")).toBeVisible();
  await expect(preview(page).getByRole("heading", { level: 1, name: "Jane Doe" })).toBeVisible();
  await expect(preview(page).getByText("jane.doe@example.com")).toHaveCount(0);

  await page.getByRole("checkbox", { name: /^Email/ }).check();
  await expect(preview(page).getByRole("link", { name: "jane.doe@example.com" })).toBeVisible();
  await page.getByRole("button", { name: "Choose entries in Experience" }).click();
  await page.getByRole("list", { name: "Shown in Experience" }).getByRole("checkbox", { name: /Fieldnote/ }).uncheck();
  await expect(preview(page).getByText("Fieldnote")).toHaveCount(0);
  await page.getByRole("button", { name: /Remove.*Education|Education.*Remove/ }).click();
  await expect(preview(page).getByRole("heading", { name: "Education" })).toHaveCount(0);
  await publish(page);
  await expect(page.getByRole("link", { name: /^Public page\s*Live$/ })).toBeVisible();

  const seen = await visitor(browser);
  const errors: string[] = [];
  seen.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  // What a sign-in in front of Dossier has to let through (SECURITY.md); a tab's icon isn't missed.
  const others: string[] = [];
  seen.on("request", (request) => !/^http:\/\/localhost:3100\/(p|_next\/static)\//.test(request.url()) && !/\/(favicon\.ico|apple-icon\.png)/.test(request.url()) && others.push(request.url()));
  const url = await address(page);
  expect((await seen.goto(url))?.status()).toBe(200);
  await expect(seen).toHaveTitle("Jane Doe – Senior Product Designer");
  await expect(seen.getByRole("link", { name: "jane.doe@example.com" })).toBeVisible();
  await expect(seen.getByText("Northwind Logistics")).toBeVisible();
  // The photo is there, and really a picture.
  await expect.poll(() => seen.getByRole("img", { name: "Jane Doe" }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(360);
  // What's hidden isn't in what the server sends either.
  const html = await (await seen.request.get(url)).text();
  expect(html).toContain("Northwind Logistics");
  for (const hidden of [...Object.values(PRIVATE), "Fieldnote", "TU Delft", "Rotterdam"]) expect(html, hidden).not.toContain(hidden);
  expect(errors).toEqual([]);
  await seen.waitForLoadState("networkidle");
  expect(others).toEqual([]);
  expect(await seen.context().cookies()).toEqual([]);
  // The same without Authentik in front, which signs every request in here.
  expect((await seen.request.get(url.replace(`:${APP_PORT}`, `:${SERVER_PORT}`))).status()).toBe(200);
  // Somebody's own page, not Dossier's: its tab has another icon.
  expect(html).toMatch(/<link rel="icon" href="\/p\/icon[^"]*\.svg/);
  expect(html).not.toContain('href="/icon.svg');

  // A change to the profile waits for the user, and the sidebar says so.
  await sql(`UPDATE "Profile" SET headline = 'Head of Design' WHERE id = ${FIRST_PROFILE}`);
  await page.reload();
  await expect(page.getByRole("link", { name: /^Public page\s*Live, changes to publish$/ })).toBeVisible();
  await expect(preview(page).getByText("Head of Design")).toBeVisible();
  await seen.reload();
  await expect(seen.getByText("Senior Product Designer").first()).toBeVisible();
  await publish(page, "Publish changes");
  await seen.reload();
  await expect(seen.getByText("Head of Design")).toBeVisible();

  // Offline is offline, at once, for the photo too.
  const photo = (await seen.getByRole("img", { name: "Jane Doe" }).getAttribute("src"))!;
  expect((await seen.request.get(photo)).status()).toBe(200);
  await page.getByRole("button", { name: "Take it offline" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take it offline" }).click();
  await expect(page.getByText("Not published")).toBeVisible();
  expect((await seen.goto(url))?.status()).toBe(404);
  await expect(seen.getByRole("heading", { name: "This page isn't available" })).toBeVisible();
  await expect(seen).toHaveTitle("Not available");
  expect((await seen.request.get(photo)).status()).toBe(404);
  // The rest of Dossier was never open to them.
  await seen.goto(`http://localhost:${SERVER_PORT}/public-page`);
  await expect(seen).toHaveURL(/\/login/);
});

test("asks search engines to stay away, unless it's for everyone", async ({ page, browser }) => {
  await page.goto("/public-page");
  await publish(page);
  const url = await address(page);
  const seen = await visitor(browser);
  // The head as it's sent: a search engine may not run the page's scripts.
  const head = async (at = url) => (await (await seen.request.get(at)).text()).split("</head>")[0];
  expect(await head()).toMatch(/<meta name="robots" content="noindex, nofollow[^"]*"/);
  expect(await head()).toContain("<title>Jane Doe – Senior Product Designer</title>");
  expect(await head()).toMatch(/<meta property="og:image" content="http:\/\/localhost:3100\/p\/[^"]+\/photo/);

  await page.getByRole("tab", { name: "Sharing" }).click();
  await page.getByRole("radio", { name: /^Everyone/ }).click();
  await expect(page.getByRole("radio", { name: /^Everyone/ })).toBeChecked();
  await expect.poll(head).toMatch(/<meta name="robots" content="index, follow"/);
  expect(await head()).toContain(`<link rel="canonical" href="${url}"`);
  // A page that isn't there has nothing to list.
  expect(await head(`${url}x`)).toMatch(/<meta name="robots" content="noindex/);
});

test("opens only through a private link, until that's revoked", async ({ page, browser, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/public-page");
  await publish(page);
  const url = await address(page);
  await page.getByRole("tab", { name: "Sharing" }).click();
  await page.getByRole("radio", { name: /^Only private links/ }).click();
  await expect(page.getByText(/Only your private links open it/)).toBeVisible();
  for (const name of ["Northwind", "Fieldnote"]) {
    await page.getByLabel("Who it's for").fill(name);
    await page.getByRole("button", { name: "Make a link" }).click();
    await expect(page.getByRole("list", { name: "Private links" }).getByText(name, { exact: true })).toBeVisible();
  }
  const linkFor = async (name: string) => {
    await page.getByRole("button", { name: `Copy the link for ${name}` }).click();
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const [northwind, fieldnote] = [await linkFor("Northwind"), await linkFor("Fieldnote")];
  expect(northwind).toMatch(new RegExp(`^${url}/[a-z2-9]{26}$`));

  const seen = await visitor(browser);
  expect((await seen.goto(url))?.status()).toBe(404);
  expect((await seen.goto(northwind))?.status()).toBe(200);
  await expect.poll(() => seen.getByRole("img", { name: "Jane Doe" }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(360);
  expect((await seen.request.get(`${url}/photo`)).status()).toBe(404);

  await page.getByRole("button", { name: "Revoke the link for Northwind" }).click();
  await page.getByRole("button", { name: "Revoke link" }).click();
  await expect(page.getByRole("list", { name: "Private links" }).getByText("Northwind", { exact: true })).toHaveCount(0);
  expect((await seen.goto(northwind))?.status()).toBe(404);
  expect((await seen.goto(fieldnote))?.status()).toBe(200);
  // Expired is the same as revoked.
  await sql(`UPDATE "PublicLink" SET "expiresAt" = now() - interval '1 minute'`);
  expect((await seen.goto(fieldnote))?.status()).toBe(404);
});

test("wears the user's own CSS, which can't load anything from elsewhere, and shares it as a file", async ({ page, browser }) => {
  await page.goto("/public-page");
  await page.getByRole("tab", { name: "Look" }).click();
  await page.getByRole("radio", { name: /^Cards/ }).click();
  await expect(preview(page).locator('.page[data-design="cards"]')).toBeVisible();
  const css = page.getByLabel("Your own CSS");
  await css.fill(".page-name { color: rgb(1, 2, 3); }");
  await expect(preview(page).locator(".page-name")).toHaveCSS("color", "rgb(1, 2, 3)");
  await css.fill('.page { background: url("https://example.com/spy.png"); }');
  await expect(page.getByText(/can't be loaded from an address/)).toBeVisible();
  await css.fill(".page-name { color: rgb(1, 2, 3); }");
  await publish(page);

  const seen = await visitor(browser);
  await seen.goto(await address(page));
  await expect(seen.locator(".page-name")).toHaveCSS("color", "rgb(1, 2, 3)");
  // Even CSS that got past the check: the browser won't load it.
  const blocked = seen.evaluate(() => new Promise<string>((resolve) => document.addEventListener("securitypolicyviolation", (event) => resolve(`${event.effectiveDirective} ${event.blockedURI}`))));
  await seen.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = '.page { background-image: url("https://example.com/spy.png"); }';
    document.head.append(style);
  });
  expect(await blocked).toMatch(/^img-src https:\/\/example\.com/);

  await page.getByLabel("Theme name").fill("Ink");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save as a file" }).click()]);
  expect(download.suggestedFilename()).toBe("Ink.dossier-page-theme.json");
  const file = await readFile((await download.path())!, "utf8");
  expect(file).not.toContain("Jane");
  // On another Dossier: the look comes along, asked for first if there's CSS already.
  await resetData();
  await page.goto("/public-page");
  await page.getByRole("tab", { name: "Look" }).click();
  await page.locator("input[type=file]").setInputFiles({ name: download.suggestedFilename(), mimeType: "application/json", buffer: Buffer.from(file) });
  await expect(preview(page).locator('.page[data-design="cards"] .page-name')).toHaveCSS("color", "rgb(1, 2, 3)");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(preview(page).locator('.page[data-design="column"]')).toBeVisible();
  await expect(css).toHaveValue("");
});

test("is light or dark as chosen, whatever the visitor's device and Dossier itself are", async ({ page, browser, context, baseURL }) => {
  // Dossier in dark: its own scheme shouldn't reach the preview.
  await context.addCookies([{ name: "dossier_theme", value: "dark", url: baseURL! }]);
  await page.goto("/public-page");
  await page.getByRole("tab", { name: "Look" }).click();
  const seen = await visitor(browser);
  const colors = async (locator: Locator) => [await drawnColor(locator, "background-color"), await drawnColor(locator.locator(".page-entry-skills-label").first(), "color")] as const;
  const readable = ([background, text]: readonly [string, string]) => contrastRatio(background, text) >= 4.5;
  const LIGHT = "#ffffff";
  const DARK = "#171614";
  let url = "";
  for (const [choice, onLight, onDark] of [["Dark", DARK, DARK], ["Light", LIGHT, LIGHT], ["The visitor's", LIGHT, DARK]] as const) {
    await page.getByRole("radio", { name: choice, exact: true }).click();
    await publish(page, url ? "Publish changes" : "Publish");
    url ||= await address(page);
    if (choice !== "The visitor's") await expect.poll(async () => (await colors(preview(page).locator(".page")))[0], choice).toBe(onLight);
    expect(readable(await colors(preview(page).locator(".page"))), `${choice}, preview`).toBe(true);
    for (const [colorScheme, expected] of [["light", onLight], ["dark", onDark]] as const) {
      await seen.emulateMedia({ colorScheme });
      await seen.goto(url);
      const drawn = await colors(seen.locator(".page"));
      expect(drawn[0], `${choice} on a ${colorScheme} device`).toBe(expected);
      expect(readable(drawn), `${choice} on a ${colorScheme} device`).toBe(true);
    }
  }
});

test("fits a phone in every design, and shows the resume in its theme", async ({ page, browser }) => {
  await page.goto("/public-page");
  await publish(page);
  const url = await address(page);
  const seen = await visitor(browser);
  await seen.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("tab", { name: "Look" }).click();
  for (const design of ["Sidebar", "Banner", "Cards", "Column"]) {
    await page.getByRole("radio", { name: new RegExp(`^${design}`) }).click();
    await expect(preview(page).locator(`.page[data-design="${design.toLowerCase()}"]`)).toBeVisible();
    await publish(page, "Publish changes");
    await seen.goto(url);
    expect(await seen.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), design).toBeLessThanOrEqual(0);
  }
  await page.getByRole("radio", { name: "The resume in its theme" }).click();
  await expect(preview(page).locator(".page-sheet")).toBeVisible();
  await publish(page, "Publish changes");
  await seen.goto(url);
  await expect(seen.locator(".page-sheet").getByText("Jane Doe").first()).toBeVisible();
});
