import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { demoProfile } from "@/lib/demo-profile";
import { entryKey, newPageDraft, type PageDraft } from "@/lib/public-page/draft";
import { DEFAULT_PAGE_LOOK } from "@/lib/public-page/look";
import { pageThemeFile } from "@/lib/public-page/theme-file";
import { DEFAULT_SECTION_LAYOUT } from "@/lib/resume-sections";
import { BUILT_IN_THEMES } from "@/lib/themes";

import { addLink, publish, removeLink, savePage, setAccess, setAddress, unpublish } from "./actions";
import type { PageState } from "./page-state";
import { PublicPageWorkspace } from "./public-page-workspace";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/public-page", useSearchParams: () => new URLSearchParams() }));
vi.mock("next/link", () => ({ default: ({ href, ...props }: ComponentProps<"a">) => <a href={href} {...props} /> }));
vi.mock("../profile/profiles-actions", () => ({ newProfile: vi.fn(), renameProfileAction: vi.fn(), deleteProfileAction: vi.fn() }));
vi.mock("./actions", () => ({ savePage: vi.fn(), publish: vi.fn(), unpublish: vi.fn(), setAccess: vi.fn(), setAddress: vi.fn(), addLink: vi.fn(), removeLink: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/components/toast", async (original) => ({ ...(await original<typeof import("@/components/toast")>()), toast, toastResult: (result: { ok: boolean; error?: string }) => (result.ok || toast(result.error), result) }));
const saveFile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/save-file", () => ({ saveFile }));
const copied = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>(async () => true));
vi.mock("@/lib/copy-text", () => ({ copyText: copied }));

const profile = demoProfile();
const draft = newPageDraft(DEFAULT_SECTION_LAYOUT, { entrySkills: true, photo: true });
const off: PageState = { status: "off", slug: null, access: "LINK", links: [] };
const live: PageState = { status: "live", slug: "jane-doe-k3m9", access: "LINK", links: [] };
const link = { id: "l1", name: "Northwind", token: "secrettoken", expires: "Expires 29 Mar 2027", expired: false };

function open(state: PageState = off, choices: Partial<PageDraft> = {}, extra: Partial<ComponentProps<typeof PublicPageWorkspace>> = {}) {
  render(
    <PublicPageWorkspace
      profileId="p1"
      profiles={[{ id: "p1", name: "Product design" }]}
      profile={{ ...profile, photo: null }}
      hasPhoto
      titles={DEFAULT_SECTION_LAYOUT}
      themes={BUILT_IN_THEMES}
      baseThemeId={BUILT_IN_THEMES[0].id}
      draft={{ ...draft, ...choices }}
      state={state}
      origin="https://dossier.example.com"
      local={false}
      {...extra}
    />,
  );
}
const saved = () => vi.mocked(savePage).mock.lastCall![0].draft;
const tab = (name: string) => userEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(savePage).mockResolvedValue({ ok: true, data: { ...off, slug: "jane-doe-k3m9" } });
  vi.mocked(publish).mockResolvedValue({ ok: true, data: live });
  vi.mocked(unpublish).mockResolvedValue({ ok: true, data: { ...live, status: "off" } });
});

describe("the public page's screen (1.17)", () => {
  it("shows no contact detail until it's ticked, and names what's never on it", async () => {
    open();
    const contacts = screen.getByRole("group", { name: "Contact details" });
    for (const box of within(contacts).getAllByRole("checkbox")) expect(box).not.toBeChecked();
    expect(contacts).toHaveTextContent("Your phone number, street address, date of birth, references and facts are never on a public page.");
    await userEvent.click(within(contacts).getByRole("checkbox", { name: /^Email/ }));
    expect(saved().contacts).toEqual(["email"]);
  });

  it("takes a section off the page and puts it back, and hides one entry", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: /Remove.*Education|Education.*Remove/ }));
    expect(saved().off).toContain("education");
    await userEvent.click(screen.getByRole("button", { name: "Put back Education" }));
    expect(saved().off).not.toContain("education");

    await userEvent.click(screen.getByRole("button", { name: "Choose entries in Experience" }));
    const [first] = within(screen.getByRole("list", { name: "Shown in Experience" })).getAllByRole("checkbox");
    expect(first).toBeChecked();
    await userEvent.click(first);
    expect(saved().hidden).toEqual([entryKey.role(profile.experience[0].id)]);
    expect(screen.getByText(`1 of ${profile.experience.filter((role) => !role.volunteering).length} hidden`)).toBeInTheDocument();
  });

  it("puts a choice back when it couldn't be saved", async () => {
    vi.mocked(savePage).mockResolvedValue({ ok: false, error: "Dossier can't reach the database." });
    open();
    await userEvent.click(screen.getByRole("checkbox", { name: /^Email/ }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /^Email/ })).not.toBeChecked());
    expect(toast).toHaveBeenCalledWith("Dossier can't reach the database.");
  });

  it("publishes what's saved: it waits for a choice on its way", async () => {
    let finish = () => {};
    vi.mocked(savePage).mockImplementation(() => new Promise((resolve) => (finish = () => resolve({ ok: true, data: { ...off, slug: "jane-doe-k3m9" } }))));
    open();
    await userEvent.click(screen.getByRole("switch", { name: "Photo" }));
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(publish).not.toHaveBeenCalled();
    await act(async () => finish());
    await waitFor(() => expect(publish).toHaveBeenCalledWith({ profileId: "p1" }));
    expect(await screen.findByRole("button", { name: "Published" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Open page" })).toHaveAttribute("href", "https://dossier.example.com/p/jane-doe-k3m9");
    await userEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(copied).toHaveBeenCalledWith("https://dossier.example.com/p/jane-doe-k3m9");
  });

  it("asks before it takes the page offline", async () => {
    open({ ...live, status: "changed" });
    expect(screen.getByRole("button", { name: "Publish changes" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Take it offline" }));
    expect(unpublish).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Take it offline" }));
    await waitFor(() => expect(screen.getByText("Not published")).toBeInTheDocument());
  });

  it("says when the address only works on this network", () => {
    open(off, {}, { local: true, origin: "http://localhost:3000" });
    expect(screen.getByRole("note")).toHaveTextContent("only works on this computer or your own network");
  });
});

describe("the Look tab (1.17)", () => {
  it("offers the designs, and hides what a resume in its theme doesn't use", async () => {
    open();
    await tab("Look");
    await userEvent.click(within(screen.getByRole("radiogroup", { name: "Design" })).getByRole("radio", { name: /^Banner/ }));
    expect(saved().look.design).toBe("BANNER");
    await userEvent.click(screen.getByRole("radio", { name: "The page's own" }));
    expect(saved().look).toMatchObject({ accent: BUILT_IN_THEMES[0].accent, headFont: BUILT_IN_THEMES[0].headFont });
    await userEvent.click(screen.getByRole("radio", { name: "The resume in its theme" }));
    expect(saved().show).toBe("RESUME");
    expect(screen.queryByRole("radiogroup", { name: "Design" })).not.toBeInTheDocument();
  });

  it("saves CSS once it can be used, and says what's wrong with it until then", async () => {
    open();
    await tab("Look");
    const field = screen.getByLabelText("Your own CSS");
    fireEvent.change(field, { target: { value: ".page { background: url(https://example.com/a.png); }" } });
    fireEvent.blur(field);
    expect(screen.getByText(/can't be loaded from an address/)).toBeInTheDocument();
    expect(savePage).not.toHaveBeenCalled();
    // Another tab and back: it's still there to fix.
    await tab("Content");
    await tab("Look");
    expect(screen.getByLabelText("Your own CSS")).toHaveValue(".page { background: url(https://example.com/a.png); }");
    fireEvent.change(field, { target: { value: ".page { background: teal; }" } });
    fireEvent.blur(field);
    expect(saved().css).toBe(".page { background: teal; }");
  });

  it("saves the look as a file, and opens one, asking first when it replaces CSS", async () => {
    open(off, { css: ".page-name { color: teal; }" });
    await tab("Look");
    await userEvent.type(screen.getByLabelText("Theme name"), "Teal");
    await userEvent.click(screen.getByRole("button", { name: "Save as a file" }));
    const [blob, name] = saveFile.mock.lastCall!;
    expect(name).toBe("Teal.dossier-page-theme.json");
    const file = JSON.parse(await (blob as Blob).text());
    expect(file).toMatchObject({ name: "Teal", css: ".page-name { color: teal; }", look: { design: "COLUMN" } });
    expect(JSON.stringify(file)).not.toContain(profile.basics.name);

    const theirs = pageThemeFile("Theirs", { ...DEFAULT_PAGE_LOOK, design: "CARDS" }, ".page { color: plum; }", BUILT_IN_THEMES[1]);
    const picker = document.querySelector<HTMLInputElement>("input[type=file]")!;
    fireEvent.change(picker, { target: { files: [new File([JSON.stringify(theirs)], "theirs.json")] } });
    const dialog = await screen.findByRole("alertdialog", { name: "Use “Theirs”?" });
    expect(savePage).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Use this theme" }));
    expect(saved()).toMatchObject({ css: ".page { color: plum; }", look: { design: "CARDS", accent: BUILT_IN_THEMES[1].accent } });
    expect(screen.getByLabelText("Your own CSS")).toHaveValue(".page { color: plum; }");

    // One that loads something from elsewhere doesn't get that far.
    fireEvent.change(picker, { target: { files: [new File([JSON.stringify({ ...theirs, css: "@import 'https://example.com/a.css';" })], "bad.json")] } });
    await waitFor(() => expect(toast).toHaveBeenLastCalledWith(expect.stringContaining("That theme's CSS can't be used.")));
    expect(savePage).toHaveBeenCalledTimes(1);
  });
});

describe("the Sharing tab (1.17)", () => {
  it("changes who can open the page right away, and shows its private links instead of an address", async () => {
    vi.mocked(setAccess).mockResolvedValue({ ok: true, data: { ...live, access: "PRIVATE" } });
    open(live);
    await tab("Sharing");
    await userEvent.click(screen.getByRole("radio", { name: /^Only private links/ }));
    expect(setAccess).toHaveBeenCalledWith({ profileId: "p1", access: "PRIVATE" });
    expect(await screen.findByRole("region", { name: "Private links" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open page" })).not.toBeInTheDocument();
    expect(screen.getByText(/Only your private links open it/)).toBeInTheDocument();
  });

  it("makes, copies and revokes a private link", async () => {
    vi.mocked(addLink).mockResolvedValue({ ok: true, data: { ...live, access: "PRIVATE", links: [link] } });
    vi.mocked(removeLink).mockResolvedValue({ ok: true, data: { ...live, access: "PRIVATE" } });
    open({ ...live, access: "PRIVATE" });
    await tab("Sharing");
    await userEvent.click(screen.getByRole("button", { name: "Make a link" }));
    expect(screen.getByText("Say who it's for.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Who it's for"), "Northwind");
    await userEvent.selectOptions(screen.getByLabelText("Stops working after"), "2 weeks");
    await userEvent.click(screen.getByRole("button", { name: "Make a link" }));
    expect(addLink).toHaveBeenCalledWith({ profileId: "p1", name: "Northwind", expiry: 14 });
    await userEvent.click(await screen.findByRole("button", { name: "Copy the link for Northwind" }));
    expect(copied).toHaveBeenLastCalledWith("https://dossier.example.com/p/jane-doe-k3m9/secrettoken");
    await userEvent.click(screen.getByRole("button", { name: "Revoke the link for Northwind" }));
    await userEvent.click(screen.getByRole("button", { name: "Revoke link" }));
    expect(removeLink).toHaveBeenCalledWith({ profileId: "p1", id: "l1" });
    await waitFor(() => expect(screen.queryByRole("list", { name: "Private links" })).not.toBeInTheDocument());
  });

  it("offers to remove an expired link, not to copy it", async () => {
    open({ ...live, access: "PRIVATE", links: [{ ...link, expired: true, expires: "Expired 3 Jan" }] });
    await tab("Sharing");
    expect(screen.queryByRole("button", { name: "Copy the link for Northwind" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove the link for Northwind" })).toBeInTheDocument();
  });

  it("checks an address, and asks before a live page moves", async () => {
    vi.mocked(setAddress).mockResolvedValue({ ok: true, data: { ...live, slug: "jane-doe" } });
    open(live);
    await tab("Sharing");
    const field = screen.getByLabelText("Address");
    await userEvent.clear(field);
    await userEvent.type(field, "Jane Doe!");
    await userEvent.click(screen.getByRole("button", { name: "Use this address" }));
    expect(screen.getByText("Use letters from a to z, numbers, and dashes between them.")).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, "Jane-Doe");
    await userEvent.click(screen.getByRole("button", { name: "Use this address" }));
    expect(setAddress).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Change the address" }));
    expect(setAddress).toHaveBeenCalledWith({ profileId: "p1", slug: "jane-doe" });
    await waitFor(() => expect(screen.getByLabelText("Address")).toHaveValue("jane-doe"));
  });
});
