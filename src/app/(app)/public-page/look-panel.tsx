"use client";

import { RadioGroup } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";

import { AccentChoice, Choices, Group } from "@/components/choices";
import { toast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ThemeFont } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import { cssProblem } from "@/lib/public-page/css";
import type { PageDraft } from "@/lib/public-page/draft";
import { PAGE_DESIGNS, PAGE_PHOTO_SHAPES, PAGE_SCHEMES, PAGE_SKILL_STYLES, PAGE_SPACINGS, type PageDesign, type PageLook } from "@/lib/public-page/look";
import { PAGE_THEME_FILE_MAX, PAGE_THEME_NAME_MAX, pageThemeFile, pageThemeFileName, parsePageThemeFile } from "@/lib/public-page/theme-file";
import { saveFile } from "@/lib/save-file";
import { BUILT_IN_THEMES, THEME_FONTS, type ThemeData } from "@/lib/themes";

const options = <T extends string>(labels: Record<T, { label: string }>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value].label }));

/** The Look tab: a page of its own or the resume in its theme, the design and its options, the user's own CSS, and theme files. */
export function LookPanel({
  profileName,
  draft,
  themes,
  baseThemeId,
  onChange,
}: {
  profileName: string;
  draft: PageDraft;
  themes: ThemeData[];
  baseThemeId: string;
  onChange: (changes: Partial<PageDraft>) => void;
}) {
  const { look } = draft;
  const base = themes.find((theme) => theme.id === baseThemeId) ?? BUILT_IN_THEMES[0];
  const theme = themes.find((entry) => entry.id === draft.themeId) ?? base;
  const set = (changes: Partial<PageLook>) => onChange({ look: { ...look, ...changes } });
  const own = look.accent !== null || look.headFont !== null || look.bodyFont !== null;

  return (
    <div className="flex flex-col gap-[22px]">
      <Choices
        label="Show"
        value={draft.show}
        options={[
          { value: "PAGE", label: "A web page" },
          { value: "RESUME", label: "The resume in its theme" },
        ]}
        onChange={(show) => onChange({ show })}
        hint={draft.show === "PAGE" ? "Fits any screen, from a phone up." : "The sheet your PDF has. On a phone, visitors see all of it and zoom in."}
      />
      <Select
        label="Resume theme"
        hint={draft.show === "PAGE" ? "The page takes its color and fonts from it." : undefined}
        value={draft.themeId !== null && themes.some((entry) => entry.id === draft.themeId) ? draft.themeId : ""}
        onChange={(event) => onChange({ themeId: event.target.value || null })}
      >
        <option value="">The Base resume&apos;s ({base.name})</option>
        {themes.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.name}
          </option>
        ))}
      </Select>
      {draft.show === "PAGE" && (
        <>
          <DesignChoice value={look.design} onChange={(design) => set({ design })} />
          <Choices label="Light or dark" value={look.scheme} options={options(PAGE_SCHEMES)} onChange={(scheme) => set({ scheme })} hint={look.scheme === "AUTO" ? "Light or dark, whichever the visitor's device is set to. The preview follows yours." : undefined} />
          <Choices
            label="Color and fonts"
            value={own ? "OWN" : "THEME"}
            options={[
              { value: "THEME", label: "From the resume theme" },
              { value: "OWN", label: "The page's own" },
            ]}
            onChange={(choice) => set(choice === "OWN" ? { accent: theme.accent, headFont: theme.headFont, bodyFont: theme.bodyFont } : { accent: null, headFont: null, bodyFont: null })}
          />
          {own && (
            <>
              <AccentChoice value={look.accent ?? theme.accent} onChange={(accent) => set({ accent })} />
              <FontSelect label="Heading font" value={look.headFont ?? theme.headFont} onChange={(headFont) => set({ headFont })} />
              <FontSelect label="Body font" value={look.bodyFont ?? theme.bodyFont} onChange={(bodyFont) => set({ bodyFont })} />
            </>
          )}
          <Choices label="Photo" value={look.photoShape} options={options(PAGE_PHOTO_SHAPES)} onChange={(photoShape) => set({ photoShape })} />
          <Choices label="Skills" value={look.skills} options={options(PAGE_SKILL_STYLES)} onChange={(skills) => set({ skills })} />
          <Choices label="Spacing" value={look.spacing} options={options(PAGE_SPACINGS)} onChange={(spacing) => set({ spacing })} />
        </>
      )}
      <OwnCss value={draft.css} onChange={(css) => onChange({ css })} />
      <ThemeFiles
        startName={profileName}
        hasCss={draft.css.trim() !== ""}
        onSave={(name) => saveFile(new Blob([JSON.stringify(pageThemeFile(name, look, draft.css, theme), null, 2)], { type: "application/json" }), pageThemeFileName(name))}
        onOpen={(opened) => {
          const before = { show: draft.show, look: draft.look, css: draft.css };
          onChange({ show: "PAGE", look: opened.look, css: opened.css });
          toast(`“${opened.name}” is on the page.`, { action: { label: "Undo", onClick: () => onChange(before) } });
        }}
      />
    </div>
  );
}

function DesignChoice({ value, onChange }: { value: PageDesign; onChange: (design: PageDesign) => void }) {
  return (
    <Group label="Design">
      {(labelId) => (
        <RadioGroup.Root aria-labelledby={labelId} value={value} onValueChange={(design) => onChange(design as PageDesign)} className="grid grid-cols-2 gap-2">
          {(Object.keys(PAGE_DESIGNS) as PageDesign[]).map((design) => (
            <RadioGroup.Item
              key={design}
              value={design}
              className="flex flex-col gap-2 rounded-card border border-line-field bg-card p-2.5 text-left hover:border-line-strong data-[state=checked]:border-primary data-[state=checked]:shadow-[inset_0_0_0_1px_var(--color-primary)]"
            >
              <DesignSketch design={design} />
              <span className="flex flex-col gap-0.5">
                <span className="text-control font-medium">{PAGE_DESIGNS[design].label}</span>
                <span className="text-label text-pretty text-muted">{PAGE_DESIGNS[design].hint}</span>
              </span>
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      )}
    </Group>
  );
}

const line = (width: string, strong = false) => <span className={cn("block h-[3px] rounded-full", strong ? "bg-ink/70" : "bg-ink/25")} style={{ width }} />;

/** The outline of a design: where the name, the sections and the text go. */
function DesignSketch({ design }: { design: PageDesign }) {
  const block = (
    <span className="flex flex-col gap-1">
      {line("40%", true)}
      {line("100%")}
      {line("80%")}
    </span>
  );
  return (
    <span aria-hidden="true" className="flex h-[74px] overflow-hidden rounded-[6px] border border-line-card bg-input">
      {design === "SIDEBAR" ? (
        <span className="grid flex-1 grid-cols-[1fr_2fr] gap-3 p-2.5">
          <span className="flex flex-col gap-1.5">
            <span className="size-3.5 rounded-full bg-ink/40" />
            {line("90%", true)}
            {line("60%")}
          </span>
          <span className="flex flex-col gap-2.5">
            {block}
            {block}
          </span>
        </span>
      ) : design === "BANNER" ? (
        <span className="flex flex-1 flex-col">
          <span className="flex h-6 items-center bg-ink/70 px-2.5">
            <span className="block h-[3px] w-1/3 rounded-full bg-card" />
          </span>
          <span className="grid flex-1 grid-cols-[1fr_3fr] gap-2 p-2.5">
            {line("90%", true)}
            <span className="flex flex-col gap-1">
              {line("100%")}
              {line("80%")}
              {line("90%")}
            </span>
          </span>
        </span>
      ) : design === "CARDS" ? (
        <span className="flex flex-1 flex-col gap-1.5 bg-track p-2">
          {[0, 1].map((card) => (
            <span key={card} className="flex-1 rounded-[4px] bg-card p-1.5">
              {block}
            </span>
          ))}
        </span>
      ) : (
        <span className="mx-auto flex w-3/5 flex-col gap-2.5 py-2.5">
          {line("60%", true)}
          {block}
          {block}
        </span>
      )}
    </span>
  );
}

function FontSelect({ label, value, onChange }: { label: string; value: ThemeFont; onChange: (font: ThemeFont) => void }) {
  return (
    <Select label={label} value={value} onChange={(event) => onChange(event.target.value as ThemeFont)}>
      {Object.values(ThemeFont).map((font) => (
        <option key={font} value={font}>
          {THEME_FONTS[font].label}
        </option>
      ))}
    </Select>
  );
}

/** How long after the last key the CSS is saved and shown. */
const TYPING_PAUSE = 600;

/** The user's own CSS: saved once typing pauses, if it can be used. What's wrong is said below it, and the page keeps what worked last. */
function OwnCss({ value, onChange }: { value: string; onChange: (css: string) => void }) {
  const [typed, setTyped] = useState(value);
  const [known, setKnown] = useState(value);
  // A theme file opened, or undone, while nothing here waits to be saved.
  if (value !== known) {
    setKnown(value);
    setTyped(value);
  }
  const problem = cssProblem(typed);
  const save = () => {
    if (typed === value || problem) return;
    setKnown(typed);
    onChange(typed);
  };
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  useEffect(() => {
    const timer = setTimeout(() => latest.current(), TYPING_PAUSE);
    return () => clearTimeout(timer);
  }, [typed]);

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        label="Your own CSS"
        hint="On top of everything above. It can't load pictures, fonts or files from other sites, so nobody else learns who visits."
        error={problem ?? undefined}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        // Going on to Publish or another tab doesn't wait for the pause.
        onBlur={save}
        rows={8}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        placeholder={".page-name {\n  letter-spacing: -0.03em;\n}"}
        textareaClassName="font-mono text-[12.5px] leading-[1.55]"
      />
      <details className="text-meta">
        <summary className="w-fit cursor-pointer text-muted hover:text-ink">What you can style</summary>
        <dl className="mt-2 flex flex-col gap-2">
          {CSS_NAMES.map(({ names, what }) => (
            <div key={what} className="flex flex-col">
              <dt className="font-mono text-xs [overflow-wrap:anywhere]">{names}</dt>
              <dd className="text-muted">{what}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

/** The names the page keeps, as src/components/public-page/README.md lists them in full. */
const CSS_NAMES = [
  { names: "--page-accent, --page-accent-text, --page-on-accent", what: "The color, the same for small text, and text on top of it. Set these on :root." },
  { names: "--page-background, --page-ink, --page-muted, --page-line, --page-tint", what: "The page, its text, quieter text, lines and chips." },
  { names: "--page-head-font, --page-body-font", what: "The fonts." },
  { names: "--page-width, --page-gap, --page-entry-gap, --page-radius", what: "Sizes. Set these on .page." },
  { names: ".page, .page-header, .page-photo, .page-name, .page-headline, .page-contacts", what: "The page, and who it's about." },
  { names: ".page-section, .page-section-title, [data-section=\"experience\"]", what: "Every section, its title, and one section by its name." },
  { names: ".page-entry, .page-entry-title, .page-entry-place, .page-entry-dates, .page-entry-points, .page-entry-skills", what: "A role, a project, a degree." },
  { names: ".page-chip, .page-skill-group-title, .page-language, .page-line", what: "Skills, languages and lines." },
] as const;

/** Page themes as files: this one to share, or somebody else's to use. */
function ThemeFiles({ startName, hasCss, onSave, onOpen }: { startName: string; hasCss: boolean; onSave: (name: string) => void; onOpen: (theme: { name: string; look: PageLook; css: string }) => void }) {
  const [name, setName] = useState("");
  const [waiting, setWaiting] = useState<{ name: string; look: PageLook; css: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const headingId = useId();

  const open = async (file: File) => {
    if (file.size > PAGE_THEME_FILE_MAX) return toast("That file is too big to be a Dossier page theme.");
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      return toast("That file isn't a Dossier page theme.");
    }
    // Checked again on the server when it's saved with the page.
    const read = parsePageThemeFile(json);
    if (!read.ok) return toast(read.error);
    // It takes the place of the CSS that's there: ask first.
    if (hasCss) setWaiting(read);
    else onOpen(read);
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 border-t border-line pt-5">
      <div className="flex flex-col gap-1">
        <h2 id={headingId} className="text-control font-medium">
          Share this look
        </h2>
        <p className="text-meta text-pretty text-muted">A theme file holds the design, its options, the color and fonts, and your CSS. Nothing from your profile is in it.</p>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(name.trim() || startName);
        }}
      >
        <Input label="Theme name" value={name} maxLength={PAGE_THEME_NAME_MAX} placeholder={startName || "Page theme"} onChange={(event) => setName(event.target.value)} className="min-w-[160px] flex-1" />
        <Button type="submit" variant="secondary" className="min-h-10">
          Save as a file
        </Button>
      </form>
      <Button variant="secondary" size="sm" className="self-start" onClick={() => picker.current?.click()}>
        Open a theme file
      </Button>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void open(file);
        }}
      />
      <ConfirmDialog
        open={waiting !== null}
        onOpenChange={(next) => !next && setWaiting(null)}
        title={`Use “${waiting?.name ?? ""}”?`}
        description="It takes the place of the design, the options and your own CSS on this page. Save yours as a file first if you want to keep it."
        confirmLabel="Use this theme"
        onConfirm={() => waiting && onOpen(waiting)}
      />
    </section>
  );
}
