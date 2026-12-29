"use client";

import { RadioGroup } from "radix-ui";

import { AccentChoice, Choices, CustomColor, Group } from "@/components/choices";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PhotoPosition, SidebarStyle, ThemeFont } from "@/generated/prisma/enums";
import {
  ALIGNMENTS,
  DATE_STYLES,
  DENSITIES,
  HEADER_STYLES,
  HEADING_STYLES,
  HIGHLIGHTS,
  LANGUAGE_STYLES,
  LAYOUTS,
  NAME_STYLES,
  PAGE_STYLES,
  PHOTO_POSITIONS,
  PHOTO_SHAPES,
  PHOTO_SIZES,
  SIDEBAR_STYLES,
  THEME_FONTS,
  WORD_MAX_LENGTH,
  hasSidebar,
  highlightName,
  needsHighlight,
  pageHeldBack,
  readableOnPage,
  type ThemeData,
} from "@/lib/themes";

/** A theme being customised: a custom theme's id, or null for a new one. */
export type ThemeDraft = Omit<ThemeData, "id" | "builtIn"> & { id: string | null };

/** Where the builder starts: a copy named "My theme" of a built-in, or the custom theme itself. */
export function draftFrom({ builtIn, id, ...theme }: ThemeData): ThemeDraft {
  return builtIn ? { ...theme, id: null, name: "My theme" } : { ...theme, id };
}

const options = <T extends string>(labels: Record<T, { label: string }>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value].label }));

const FONT_OPTIONS = Object.values(ThemeFont).map((font) => ({
  value: font,
  label: THEME_FONTS[font].label,
  font: THEME_FONTS[font].family,
}));

type ThemeBuilderProps = {
  draft: ThemeDraft;
  onChange: (draft: ThemeDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
};

/** The Customize tab (RES-3): every change shows in the preview as you make it. */
export function ThemeBuilder({ draft, onChange, onSave, onCancel, saving }: ThemeBuilderProps) {
  // A page colour, a glow and a disc only exist in a highlight: choosing one without a highlight picks the first.
  const set =
    <K extends keyof ThemeDraft>(key: K) =>
    (value: ThemeDraft[K]) => {
      const next = { ...draft, [key]: value };
      onChange(needsHighlight(next) && !next.highlight ? { ...next, highlight: HIGHLIGHTS[0].value } : next);
    };
  const split = hasSidebar(draft.layout);
  // The highlight is offered where something would draw in it: what needs one, a quote mark, or a dark panel's titles.
  const highlightUsed = needsHighlight(draft) || draft.quoteMark || (split && draft.sidebarStyle === SidebarStyle.DARK);
  const highlights = !draft.highlight || HIGHLIGHTS.some((highlight) => highlight.value === draft.highlight) ? HIGHLIGHTS : [{ value: draft.highlight, name: highlightName(draft.highlight) }, ...HIGHLIGHTS];

  return (
    <form
      className="flex flex-col gap-[22px]"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <Input
        label="Theme name"
        value={draft.name}
        maxLength={60}
        placeholder="My theme"
        onChange={(event) => set("name")(event.target.value)}
      />
      <Choices label="Heading font" value={draft.headFont} options={FONT_OPTIONS} onChange={set("headFont")} />
      <Choices label="Body font" value={draft.bodyFont} options={FONT_OPTIONS} onChange={set("bodyFont")} />
      <AccentChoice
        value={draft.accent}
        onChange={set("accent")}
        hint={readableOnPage(draft.accent, draft) ? undefined : "This color is light, so text in it is hard to read. A darker one works better."}
      />
      <Choices label="Page" value={draft.pageStyle} options={options(PAGE_STYLES)} onChange={set("pageStyle")} />
      {highlightUsed && (
        <Group
          label="Highlight"
          hint={
            pageHeldBack(draft)
              ? "This color is dark, so the page takes less of it and text stays readable."
              : "A second color for shapes: the page, a glow, a disc, a quote mark. Text is never set in it on the page."
          }
        >
          {(labelId) => (
            <>
              <RadioGroup.Root aria-labelledby={labelId} orientation="horizontal" value={draft.highlight} onValueChange={set("highlight")} className="flex flex-wrap gap-1.5">
                {highlights.map((highlight) => (
                  <RadioGroup.Item
                    key={highlight.value}
                    value={highlight.value}
                    aria-label={highlight.name}
                    title={highlight.name}
                    className="size-7 rounded-full border border-line-field data-[state=checked]:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]"
                    style={{ background: highlight.value }}
                  />
                ))}
              </RadioGroup.Root>
              <CustomColor value={draft.highlight || HIGHLIGHTS[0].value} onChange={set("highlight")} label="highlight" />
            </>
          )}
        </Group>
      )}
      <Choices label="Layout" value={draft.layout} options={options(LAYOUTS)} onChange={set("layout")} />
      {split && <Choices label="Sidebar" value={draft.sidebarStyle} options={options(SIDEBAR_STYLES)} onChange={set("sidebarStyle")} />}
      {split && (
        <Checkbox
          label="Keep this layout on tailored resumes"
          hint="Otherwise a tailored resume folds the sidebar into one column, unless you switch it on there."
          checked={draft.keepsLayout}
          onChange={(event) => set("keepsLayout")(event.target.checked)}
        />
      )}
      <Choices
        label="Header"
        value={split ? "LEFT" : draft.align}
        options={options(ALIGNMENTS)}
        onChange={set("align")}
        disabled={split}
        hint={split ? "Sidebar layouts always align the header left." : undefined}
      />
      <Choices label="Header style" value={draft.headerStyle} options={options(HEADER_STYLES)} onChange={set("headerStyle")} />
      <Choices label="Name" value={draft.nameStyle} options={options(NAME_STYLES)} onChange={set("nameStyle")} />
      <Choices
        label="Photo"
        value={draft.photoShape}
        options={options(PHOTO_SHAPES)}
        onChange={set("photoShape")}
        hint="Your photo from Profile → Basics, while it's shown on resumes."
      />
      <Choices label="Photo size" value={draft.photoSize} options={options(PHOTO_SIZES)} onChange={set("photoSize")} />
      <Choices
        label="Photo position"
        // Only sidebar layouts have a sidebar to put it in; the others show it at the end of the header.
        value={!split && draft.photoPosition === PhotoPosition.SIDEBAR ? PhotoPosition.HEADER_END : draft.photoPosition}
        options={options(PHOTO_POSITIONS).filter((option) => split || option.value !== PhotoPosition.SIDEBAR)}
        onChange={set("photoPosition")}
      />
      <Choices label="Section titles" value={draft.headingStyle} options={options(HEADING_STYLES)} onChange={set("headingStyle")} />
      <Choices label="Dates" value={draft.dateStyle} options={options(DATE_STYLES)} onChange={set("dateStyle")} />
      <Choices label="Language levels" value={draft.languageStyle} options={options(LANGUAGE_STYLES)} onChange={set("languageStyle")} />
      <Group label="Ornaments">
        {(labelId) => (
          <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2.5">
            <Checkbox label="A bar down the edge of every page" checked={draft.edgeBar} onChange={(event) => set("edgeBar")(event.target.checked)} />
            <Checkbox label="A glow behind the name" checked={draft.glow} onChange={(event) => set("glow")(event.target.checked)} />
            <Checkbox label="A quote mark on the summary" checked={draft.quoteMark} onChange={(event) => set("quoteMark")(event.target.checked)} />
            <Checkbox label="The headline in handwriting" checked={draft.scriptHeadline} onChange={(event) => set("scriptHeadline")(event.target.checked)} />
            <Checkbox label="A word on its side in the margin" checked={draft.verticalWord} onChange={(event) => set("verticalWord")(event.target.checked)} />
            {draft.verticalWord && (
              <Input
                label="The word"
                value={draft.word}
                maxLength={WORD_MAX_LENGTH}
                placeholder="Resume"
                hint="Left empty, it's what the document is called in its language. Job sites read this word with the rest of your resume."
                onChange={(event) => set("word")(event.target.value)}
              />
            )}
          </div>
        )}
      </Group>
      <Choices label="Spacing" value={draft.density} options={options(DENSITIES)} onChange={set("density")} />
      <div className="flex gap-2 pt-1.5">
        <Button type="submit" className="flex-1" disabled={saving}>
          {saving ? "Saving…" : "Save theme"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
