import {
  AlignmentType,
  ExternalHyperlink,
  LineRuleType,
  Paragraph,
  Tab,
  Table,
  TableRow,
  TextRun,
  VerticalAlign,
  type FileChild,
} from "docx";

import { PhotoPosition } from "@/generated/prisma/enums";
import { citationSpans } from "@/lib/citation";
import type { ResumeContent } from "@/lib/resume-content";
import { customKey, inSidebar, sectionHeading as resumeSectionHeading, shownSections } from "@/lib/resume-sections";
import { skillLine } from "@/lib/skill-groups";
import { largeNameSize, PAGE_WIDTH, PANEL_LIGHT } from "@/lib/themes";
import { unitsToPoints, unitsToTwips } from "./geometry";

import { cell, columnTable, fixedTable, sideHeadingTable, type SideHeadingRow } from "./layout";
import { languageBlocks } from "./languages";
import { BULLET_REFERENCE, bulletIndent } from "./numbering";
import { photoBox, photoImage, photoParagraph } from "./photo";
import type { PreparedResume } from "./prepare";
import {
  bidi,
  contactRuns,
  INK,
  lineBox,
  MUTED,
  runsFor,
  sidebarGap,
  sidebarPadding,
  sidebarWidth,
  textWidth,
  twipsIn,
  type DocContext,
  type RunStyle,
} from "./runs";
import { sectionHeading, sectionTitle } from "./styles";

// A resume laid out from the prepared content and the resolved theme: header,
// sections, a real sidebar table or side-heading tables, and timeline or
// inline dates. Nothing here knows a built-in theme by name.

type Block = Paragraph | Table;

/**
 * A section's content as items: one item is one entry, one skill line or one
 * contact. In a column layout the items are flattened into the column's cell,
 * so each column keeps its own flow across pages.
 */
type Section = { title: string; items: Block[][] };

/** A section's blocks in order: its heading, then every item. */
const flat = (section: Section): Block[] => section.items.flat();

/** The body size in page units, scaled by `factor`. */
const BODY = (ctx: DocContext, factor = 1) => ctx.resolved.density.fontSize * factor;

/** Text width inside the main column, accounting for a sidebar or side headings. */
function bodyWidth(ctx: DocContext): number {
  if (ctx.resolved.split) return textWidth(ctx) - sidebarWidth(ctx) - sidebarGap(ctx);
  if (ctx.resolved.sideHeadings) return textWidth(ctx) - unitsToTwips(112, ctx.paper);
  return textWidth(ctx);
}

const muted = (ctx: DocContext, factor = 0.9): RunStyle => ({ units: BODY(ctx, factor), color: ctx.resolved.muted ?? MUTED });

/**
 * The gap between a section's children (`.section` in document.module.css), in
 * page units. The heading carries it as its space after; every item after the
 * first carries it too, on top of its own margin (`.entry + .entry` and the
 * like), which is how the print layout stacks a section.
 */
const sectionGap = (ctx: DocContext) => twipsIn(ctx.paper, 6);

/**
 * The gap above a section's first item, which the heading no longer carries.
 * The side-heading layout puts the title beside the content, so its first item
 * starts on the title's top rather than below it.
 */
const firstItemGap = (ctx: DocContext) => (ctx.resolved.sideHeadings ? 0 : sectionGap(ctx));

function headerText(ctx: DocContext, prepared: PreparedResume, color: { name: string; headline: string; contact: string }, nameRoom: number): Paragraph[] {
  const { content, resolved } = prepared;
  const alignment = resolved.centered ? AlignmentType.CENTER : undefined;
  const { large, uppercase } = resolved.nameStyle;
  const nameSize = large ? largeNameSize(content.name, nameRoom, uppercase) : resolved.name.size;
  const words = content.name.split(/\s+/);
  const name = large && words.length <= 3 ? words.join("\n") : content.name;
  const tracking = large ? (uppercase ? -0.02 : -0.035) : -0.01;
  // The space below the headline. With a contact line in the header it is the
  // header's 4-unit flex gap plus the contact line's 4-unit margin. In a
  // sidebar layout the columns table follows the header's last line directly
  // and a table has no margin, so that line carries `.header`'s own
  // margin-bottom, the theme's gap. Otherwise the first section's gap
  // paragraph is that margin (see `renderSections`) and the headline none.
  const headlineAfter = !resolved.split && content.contacts.length > 0
    ? twipsIn(ctx.paper, 8)
    : resolved.split
      ? twipsIn(ctx.paper, resolved.density.gap)
      : 0;
  const paragraphs: Paragraph[] = [
    new Paragraph({
      alignment,
      bidirectional: bidi(ctx),
      spacing: { before: 0, after: twipsIn(ctx.paper, large && content.headline ? 10 : 4), ...lineBox(ctx, nameSize, large ? 0.94 : 1.1) },
      children: runsFor(ctx, name, {
        role: "head",
        weight: large ? 800 : resolved.name.weight,
        units: nameSize,
        color: color.name,
        allCaps: large && uppercase,
        characterSpacing: Math.round(tracking * unitsToPoints(nameSize, ctx.paper) * 20),
      }),
    }),
  ];
  if (content.headline) {
    paragraphs.push(
      new Paragraph({
        alignment,
        bidirectional: bidi(ctx),
        spacing: { before: 0, after: headlineAfter, ...lineBox(ctx, BODY(ctx, 1.15)) },
        children: runsFor(ctx, content.headline, { units: BODY(ctx, 1.15), color: color.headline }),
      }),
    );
  }
  // A sidebar layout prints the contacts in its Contact section instead.
  if (content.contacts.length > 0 && !resolved.split) {
    paragraphs.push(
      new Paragraph({
        alignment,
        bidirectional: bidi(ctx),
        spacing: { before: 0, after: 0, ...lineBox(ctx, BODY(ctx, 0.9)) },
        children: contactRuns(ctx, content.contacts, { units: BODY(ctx, 0.9), color: color.contact }),
      }),
    );
  }
  return paragraphs;
}

/**
 * The header, with the photo above the name or in a two-column row beside it.
 * In a banner theme the whole header sits in a shaded one-cell table.
 */
async function headerBlocks(ctx: DocContext, prepared: PreparedResume): Promise<Block[]> {
  const { content, resolved } = prepared;
  const banner = resolved.banner;
  const colors = banner
    ? { name: resolved.onAccent, headline: resolved.onAccent, contact: resolved.onAccent }
    : { name: INK, headline: resolved.accent, contact: resolved.muted ?? MUTED };
  const bannerPadding = banner ? 24 : 0;
  const width = textWidth(ctx) - 2 * twipsIn(ctx.paper, bannerPadding);
  const position = resolved.photo.position;
  const image = position === PhotoPosition.SIDEBAR ? null : await photoImage(ctx, content.photo, content.name, "header");
  const beside = image !== null && (position === PhotoPosition.HEADER_START || position === PhotoPosition.HEADER_END);
  const photo = photoBox(ctx, "header");
  const headerGap = 20;
  const nameRoom = PAGE_WIDTH - resolved.paddingStart - resolved.density.paddingX - 2 * bannerPadding - (beside ? photo.width + headerGap : 0);
  const text = headerText(ctx, prepared, colors, nameRoom);

  let blocks: Block[];
  if (image && position === PhotoPosition.ABOVE_NAME) {
    blocks = [photoParagraph(ctx, image), ...text];
  } else if (image && beside) {
    const gap = unitsToTwips(headerGap, ctx.paper);
    const photoWidth = unitsToTwips(photo.width, ctx.paper);
    const photoCell = cell(photoWidth, [new Paragraph({ spacing: { before: 0, after: 0 }, children: [image] })], {
      verticalAlign: VerticalAlign.CENTER,
    });
    const textCell = cell(width - photoWidth - gap, text, { verticalAlign: VerticalAlign.CENTER });
    const gapCell = cell(gap, [new Paragraph({})]);
    const cells = position === PhotoPosition.HEADER_START ? [photoCell, gapCell, textCell] : [textCell, gapCell, photoCell];
    const widths = position === PhotoPosition.HEADER_START ? [photoWidth, gap, width - photoWidth - gap] : [width - photoWidth - gap, gap, photoWidth];
    blocks = [fixedTable(ctx, [new TableRow({ children: cells })], widths)];
  } else {
    blocks = text;
  }

  if (!banner) return blocks;
  return [
    fixedTable(
      ctx,
      [
        new TableRow({
          children: [
            cell(textWidth(ctx), blocks, {
              shading: resolved.accent,
              margins: {
                top: twipsIn(ctx.paper, 22),
                bottom: twipsIn(ctx.paper, 22),
                left: twipsIn(ctx.paper, 24),
                right: twipsIn(ctx.paper, 24),
              },
            }),
          ],
        }),
      ],
      [textWidth(ctx)],
    ),
  ];
}

type EntryHeadInput = { title: string; at?: string; href?: string | null; dates: string };

/** The date column's width in a timeline. */
const dateColumn = (ctx: DocContext) => twipsIn(ctx.paper, ctx.resolved.split ? 78 : 108);

/** The left inset every part of a timeline entry starts at. */
const timelineIndent = (ctx: DocContext) =>
  ctx.resolved.timeline ? (ctx.dir === "rtl" ? { start: dateColumn(ctx) } : { left: dateColumn(ctx) }) : undefined;

/** An entry's title and dates, followed by its details. */
function entryBlocks(ctx: DocContext, input: EntryHeadInput, width: number, before: number, details: Block[]): Block[] {
  const { title, at, href, dates } = input;
  const dateWidth = dateColumn(ctx);
  const titleRuns = runsFor(ctx, title, { weight: 600, color: INK });
  const atRuns = at ? [
    ...runsFor(ctx, title ? ", " : ""),
    ...(href ? documentLink(ctx, at, href) : runsFor(ctx, at)),
  ] : [];
  const dateRuns = dates ? runsFor(ctx, dates, muted(ctx)) : [];
  const tab = new TextRun({ children: [new Tab()] });
  // In side-heading tables keep the title with details in its own row only.
  // Keeping a stand-alone title with the next row can drag entire sections
  // to page two.
  const pagination = {
    keepNext: !ctx.resolved.sideHeadings || details.length > 0 || undefined,
    keepLines: ctx.resolved.sideHeadings || undefined,
  };

  if (ctx.resolved.timeline) {
    const indent = ctx.dir === "rtl" ? { start: dateWidth, hanging: dateWidth } : { left: dateWidth, hanging: dateWidth };
    return [new Paragraph({
      ...pagination,
      bidirectional: bidi(ctx),
      indent,
      tabStops: [{ type: ctx.dir === "rtl" ? "start" : "left", position: dateWidth }],
      spacing: { before, after: 0 },
      children: [...dateRuns, tab, ...titleRuns, ...atRuns],
    }), ...details];
  }
  return [new Paragraph({
    ...pagination,
    bidirectional: bidi(ctx),
    tabStops: [{ type: ctx.dir === "rtl" ? "end" : "right", position: width }],
    spacing: { before, after: 0 },
    children: [...titleRuns, ...atRuns, ...(dates ? [tab, ...dateRuns] : [])],
  }), ...details];
}

function descriptor(ctx: DocContext, text: string): Paragraph {
  return new Paragraph({
    bidirectional: bidi(ctx),
    indent: timelineIndent(ctx),
    spacing: { before: twipsIn(ctx.paper, 2), after: 0, ...lineBox(ctx, BODY(ctx, 0.9)) },
    children: runsFor(ctx, text, { ...muted(ctx), italic: true }),
  });
}

function bullets(ctx: DocContext, items: readonly string[]): Paragraph[] {
  const { inset, hanging } = bulletIndent(ctx);
  const offset = ctx.resolved.timeline ? dateColumn(ctx) : 0;
  const indent =
    ctx.dir === "rtl" ? { start: offset + inset, hanging } : { left: offset + inset, hanging };
  return items.map(
    (item, index) =>
      new Paragraph({
        // A real Word list, so the bullets stay bullets when edited. `custom`
        // keeps docx from adding its built-in ListParagraph style, which is not
        // part of the theme.
        numbering: { reference: BULLET_REFERENCE, level: 0, custom: true },
        keepLines: true,
        bidirectional: bidi(ctx),
        indent,
        spacing: { before: index === 0 ? twipsIn(ctx.paper, 3) : 0, after: 0 },
        children: citationRuns(ctx, item),
      }),
  );
}

function entrySkills(ctx: DocContext, skills: readonly string[], label: string): Paragraph {
  return new Paragraph({
    bidirectional: bidi(ctx),
    indent: timelineIndent(ctx),
    spacing: { before: twipsIn(ctx.paper, 3), after: 0, ...lineBox(ctx, BODY(ctx, 0.9)) },
    children: [
      ...runsFor(ctx, `${label} · `, { ...muted(ctx), color: ctx.resolved.accent }),
      ...runsFor(ctx, skills.join(", "), muted(ctx)),
    ],
  });
}

function experienceSections(ctx: DocContext, prepared: PreparedResume, width: number, key: "experience" | "volunteering" = "experience"): Section[] {
  const { content, labels, resolved } = prepared;
  if (content[key].length === 0) return [];
  const itemGap = twipsIn(ctx.paper, resolved.density.itemGap) + sectionGap(ctx);
  const roles = content[key].map((role, index) => {
    const details = role.descriptor ? [descriptor(ctx, role.descriptor), ...bullets(ctx, role.bullets)] : bullets(ctx, role.bullets);
    if (role.skills.length > 0) details.push(entrySkills(ctx, role.skills, labels.skills));
    return entryBlocks(ctx, { title: role.role, at: role.company, dates: role.dates }, width, index === 0 ? firstItemGap(ctx) : itemGap, details);
  });
  return [{ title: labels[key], items: roles }];
}

/** A verified credential, keeping its details and web link editable. */
function certificationSections(ctx: DocContext, prepared: PreparedResume, width: number): Section[] {
  const { content, labels, resolved } = prepared;
  if (content.certifications.length === 0) return [];
  const itemGap = twipsIn(ctx.paper, resolved.density.itemGap) + sectionGap(ctx);
  return [{ title: labels.certifications, items: content.certifications.map((entry, index) => {
    const details: Paragraph[] = [];
    if (entry.details.length > 0 || entry.link) {
      details.push(new Paragraph({
        bidirectional: bidi(ctx),
        indent: timelineIndent(ctx),
        spacing: { before: 0, after: 0 },
        children: [
          ...runsFor(ctx, entry.details.join(" · "), muted(ctx, 1)),
          ...(entry.link ? [...runsFor(ctx, entry.details.length ? " · " : "", muted(ctx, 1)), ...documentLink(ctx, entry.link, entry.href)] : []),
        ],
      }));
    }
    return entryBlocks(ctx, { title: entry.name, at: entry.issuer, dates: entry.date }, width, index === 0 ? firstItemGap(ctx) : itemGap, details);
  }) }];
}

function documentLink(ctx: DocContext, text: string, href: string | null): (TextRun | ExternalHyperlink)[] {
  const children = runsFor(ctx, text, muted(ctx));
  return href ? [new ExternalHyperlink({ link: href, children })] : children;
}

function citationRuns(ctx: DocContext, text: string): TextRun[] {
  return citationSpans(text).flatMap((span) => runsFor(ctx, span.text, { weight: span.bold ? 700 : 400, italic: span.italic }));
}

/** Custom sections use the same three formats as the preview. */
function customSection(ctx: DocContext, section: ResumeContent["customSections"][number], width: number): Section {
  if (section.format === "INLINE") {
    return { title: section.title, items: [[new Paragraph({
      bidirectional: bidi(ctx),
      spacing: { before: firstItemGap(ctx), after: 0 },
      children: runsFor(ctx, section.items.map((item) => item.title).join(" · ")),
    })]] };
  }
  return { title: section.title, items: section.items.map((item, index) => {
    const before = index === 0 ? firstItemGap(ctx) : sectionGap(ctx) + twipsIn(ctx.paper, section.format === "LINES" ? 5 : ctx.resolved.density.itemGap);
    if (section.format === "LINES") {
      return [new Paragraph({
        bidirectional: bidi(ctx),
        spacing: { before, after: 0 },
        children: [
          ...citationRuns(ctx, item.title),
          ...(item.link ? [...runsFor(ctx, " "), ...documentLink(ctx, item.link, item.href)] : []),
        ],
      })];
    }
    const details = bullets(ctx, item.bullets);
    if (item.link) details.push(new Paragraph({
      bidirectional: bidi(ctx),
      indent: timelineIndent(ctx),
      spacing: { before: 0, after: 0 },
      children: documentLink(ctx, item.link, item.href),
    }));
    return entryBlocks(ctx, { title: item.title, at: item.subtitle, dates: item.dates }, width, before, details);
  }) };
}

function projectSections(ctx: DocContext, prepared: PreparedResume, width: number): Section[] {
  const { content, labels, resolved } = prepared;
  if (content.projects.length === 0) return [];
  const itemGap = twipsIn(ctx.paper, resolved.density.itemGap) + sectionGap(ctx);
  const projects = content.projects.map((project, index) => {
    const details = bullets(ctx, project.bullets);
    if (project.skills.length > 0) details.push(entrySkills(ctx, project.skills, labels.skills));
    return entryBlocks(ctx, { title: project.name, at: project.link, href: project.href, dates: project.dates }, width, index === 0 ? firstItemGap(ctx) : itemGap, details);
  });
  return [{ title: labels.projects, items: projects }];
}

function educationSections(ctx: DocContext, prepared: PreparedResume, width: number): Section[] {
  const { content, labels, resolved } = prepared;
  if (content.education.length === 0) return [];
  const itemGap = twipsIn(ctx.paper, resolved.density.itemGap) + sectionGap(ctx);
  const entries = content.education.map((entry, index) => {
    const details = entry.notes ? [new Paragraph({
      bidirectional: bidi(ctx),
      indent: timelineIndent(ctx),
      spacing: { before: 0, after: 0 },
      children: runsFor(ctx, entry.notes, { ...muted(ctx), units: BODY(ctx) }),
    })] : [];
    return entryBlocks(ctx, { title: entry.degree, at: entry.school, dates: entry.dates }, width, index === 0 ? firstItemGap(ctx) : itemGap, details);
  });
  return [{ title: labels.education, items: entries }];
}

function publicationSections(ctx: DocContext, prepared: PreparedResume): Section[] {
  const { content, labels } = prepared;
  if (content.publications.length === 0) return [];
  const paragraphs = content.publications.map((entry, index) => {
    const children: (TextRun | ExternalHyperlink)[] = citationRuns(ctx, entry.citation);
    if (entry.link) {
      children.push(...runsFor(ctx, " ", muted(ctx)));
      const linkStyle: RunStyle = { ...muted(ctx), italic: false };
      if (entry.href) children.push(new ExternalHyperlink({ link: entry.href, children: runsFor(ctx, entry.link, linkStyle) }));
      else children.push(...runsFor(ctx, entry.link, linkStyle));
    }
    return new Paragraph({
      bidirectional: bidi(ctx),
      spacing: { before: index === 0 ? firstItemGap(ctx) : twipsIn(ctx.paper, 5) + sectionGap(ctx), after: 0 },
      children,
    });
  });
  return [{ title: labels.publications, items: paragraphs.map((paragraph) => [paragraph]) }];
}

function referenceSections(ctx: DocContext, prepared: PreparedResume, width: number): Section[] {
  const { content, labels } = prepared;
  if (content.references.length === 0) return [];
  const gap = twipsIn(ctx.paper, 10);
  const column = Math.floor((width - gap) / 2);
  const rows: TableRow[] = [];
  for (let index = 0; index < content.references.length; index += 2) {
    const pair = content.references.slice(index, index + 2);
    const margin = index === 0 ? firstItemGap(ctx) : twipsIn(ctx.paper, 10);
    const referenceCell = (reference: (typeof content.references)[number] | undefined) => {
      const children: Paragraph[] = reference
        ? [
            new Paragraph({ bidirectional: bidi(ctx), spacing: { before: 0, after: 0 }, children: runsFor(ctx, reference.name, { weight: 600, color: INK }) }),
            ...(reference.role
              ? [
                  new Paragraph({
                    bidirectional: bidi(ctx),
                    spacing: { before: 0, after: 0, ...lineBox(ctx, BODY(ctx, 0.9)) },
                    children: runsFor(ctx, reference.role, muted(ctx)),
                  }),
                ]
              : []),
            ...(reference.contact
              ? [new Paragraph({ bidirectional: bidi(ctx), spacing: { before: 0, after: 0 }, children: runsFor(ctx, reference.contact, { units: BODY(ctx) }) })]
              : []),
          ]
        : [new Paragraph({})];
      return cell(column, children, { margins: { top: margin, bottom: 0, left: 0, right: 0 } });
    };
    rows.push(new TableRow({ children: [referenceCell(pair[0]), cell(gap, [new Paragraph({})]), referenceCell(pair[1])] }));
  }
  return [{ title: labels.references, items: [[fixedTable(ctx, rows, [column, gap, column])]] }];
}

function skillsSection(ctx: DocContext, prepared: PreparedResume): Section[] {
  const { content, labels } = prepared;
  if (!content.skills) return [];
  const lines = content.skills
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const paragraphs = lines.map((line, index) => {
    const { label, text } = skillLine(line);
    return new Paragraph({
      bidirectional: bidi(ctx),
      spacing: { before: index === 0 ? firstItemGap(ctx) : twipsIn(ctx.paper, 3), after: 0 },
      children: [
        ...(label ? runsFor(ctx, `${label}: `, { weight: 600, color: ctx.textColor ?? INK }) : []),
        ...runsFor(ctx, text, { units: BODY(ctx) }),
      ],
    });
  });
  return [{ title: labels.skills, items: paragraphs.map((paragraph) => [paragraph]) }];
}

function contactSection(ctx: DocContext, prepared: PreparedResume): Section[] {
  if (prepared.content.contacts.length === 0) return [];
  return [
    {
      title: prepared.labels.contact,
      items: prepared.content.contacts.map((item, index) => [
        new Paragraph({
          bidirectional: bidi(ctx),
          spacing: { before: index === 0 ? firstItemGap(ctx) : twipsIn(ctx.paper, 2), after: 0, ...lineBox(ctx, BODY(ctx, 0.92)) },
          children: contactRuns(ctx, [item], { units: BODY(ctx, 0.92) }),
        }),
      ]),
    },
  ];
}

function summarySections(ctx: DocContext, prepared: PreparedResume): Section[] {
  if (!prepared.content.summary) return [];
  return [
    {
      title: prepared.labels.profile,
      items: [[new Paragraph({ bidirectional: bidi(ctx), spacing: { before: firstItemGap(ctx), after: 0 }, children: runsFor(ctx, prepared.content.summary, { units: BODY(ctx) }) })]],
    },
  ];
}

/** Section headings at the theme's gap, each followed by its content. */
function renderSections(ctx: DocContext, sections: readonly Section[]): Block[] {
  return sections.flatMap((section) => [...sectionTitle(ctx, section.title, twipsIn(ctx.paper, ctx.resolved.density.gap)), ...flat(section)]);
}

/** One group per entry, with its section heading on the first. */
function sectionRows(ctx: DocContext, sections: readonly Section[], gap: number, firstGap: number): Block[][] {
  return sections.flatMap((section, sectionIndex) =>
    section.items.map((item, index) => [
      ...(index === 0 ? sectionTitle(ctx, section.title, sectionIndex === 0 ? firstGap : gap) : []),
      ...item,
    ]),
  );
}

/**
 * One group per section, all its items together: a sidebar's few short
 * sections read as one continuous column. `firstGap` is 0 unless something
 * (the photo) sits above the column's first section: a column's first section
 * starts at its top, the flex gap only separates siblings.
 */
function sectionGroupRows(ctx: DocContext, sections: readonly Section[], gap: number, firstGap: number): Block[][] {
  return sections.map((section, index) => [...sectionTitle(ctx, section.title, index === 0 ? firstGap : gap), ...flat(section)]);
}

/**
 * Word keeps a paragraph after a table at the end of the body. If the table
 * reaches the bottom margin, that paragraph lands on a page of its own. Give
 * it one explicitly, with no height, so a full page does not gain a blank one.
 */
function tableEnd(ctx: DocContext): Paragraph {
  return new Paragraph({
    bidirectional: bidi(ctx),
    spacing: { before: 0, after: 0, line: 1, lineRule: LineRuleType.EXACT },
  });
}

/** Side-heading rows: a heading beside each section's first entry, then its entries. */
function sideHeadingRows(ctx: DocContext, sections: readonly Section[], gap: number): SideHeadingRow[] {
  return sections.flatMap((section) =>
    section.items.map((item, index) => ({
      heading: index === 0 ? sectionHeading(ctx, section.title) : undefined,
      content: item,
      before: index === 0 ? gap : 0,
    })),
  );
}

/** A resume's body: header, then sidebar/main or side-heading sections. */
export async function resumeChildren(ctx: DocContext, prepared: PreparedResume): Promise<FileChild[]> {
  const { content, resolved } = prepared;
  const width = bodyWidth(ctx);
  const sidebarCtx = resolved.darkSidebar
    ? { ...ctx, resolved: { ...resolved, accent: resolved.panelAccent }, textColor: PANEL_LIGHT }
    : ctx;
  const sideWidth = sidebarWidth(ctx) - 2 * twipsIn(ctx.paper, sidebarPadding(ctx));
  // Render only visible sections: constructing runs also registers fonts for embedding.
  const builders: Record<string, () => Section | undefined | Promise<Section>> = {
    summary: () => summarySections(ctx, prepared)[0],
    experience: () => experienceSections(ctx, prepared, width)[0],
    volunteering: () => experienceSections(ctx, prepared, width, "volunteering")[0],
    projects: () => projectSections(ctx, prepared, width)[0],
    education: () => educationSections(ctx, prepared, width)[0],
    certifications: () => certificationSections(ctx, prepared, width)[0],
    publications: () => publicationSections(ctx, prepared)[0],
    references: () => referenceSections(ctx, prepared, width)[0],
    skills: () => skillsSection(sidebarCtx, prepared)[0],
    languages: () => content.languages ? languageBlocks(sidebarCtx, content, resolved.split ? sideWidth : width, firstItemGap(ctx))
      .then((blocks) => ({ title: prepared.labels.languages, items: [blocks] }))
      : undefined,
  };
  for (const section of content.customSections) {
    const sectionCtx = section.format === "INLINE" ? sidebarCtx : ctx;
    builders[customKey(section.id)] = () => customSection(sectionCtx, section, width);
  }
  const ordered = shownSections(prepared.sections, Object.keys(builders));
  const built = await Promise.all(ordered.map((key) => builders[key]()));
  const sections = ordered.flatMap((key, index) => {
    const section = built[index];
    return section ? [{ ...section, key, title: resumeSectionHeading(prepared.sections, key, section.title) }] : [];
  });

  const header = await headerBlocks(ctx, prepared);

  if (resolved.split) {
    const main = sections.filter((section) => !inSidebar(section.key, content.customSections));
    const sidebar = [...contactSection(sidebarCtx, prepared), ...sections.filter((section) => inSidebar(section.key, content.customSections))];
    const gap = twipsIn(ctx.paper, resolved.density.gap);
    const photo = resolved.photo.position === PhotoPosition.SIDEBAR ? await photoImage(ctx, content.photo, content.name, "sidebar") : null;
    // A column's first section starts at the table top, where the photo and
    // the main column's first heading sit too; only a photo above the first
    // sidebar section keeps the gap between them.
    const sidebarRows = sectionGroupRows(sidebarCtx, sidebar, gap, photo ? gap : 0);
    if (photo) {
      if (sidebarRows.length > 0) sidebarRows[0] = [photoParagraph(ctx, photo, 0), ...sidebarRows[0]];
      else sidebarRows.push([photoParagraph(ctx, photo, 0)]);
    }
    return [
      ...header,
      await columnTable(ctx, {
        sidebar: sidebarRows,
        main: sectionRows(ctx, main, gap, 0),
        sidebarEnd: resolved.sidebarEnd,
      }),
      tableEnd(ctx),
    ];
  }

  if (resolved.sideHeadings) {
    // Every side-heading row, the first included, carries the gap after the
    // header; the header itself is not a table and has no margin of its own.
    const gap = twipsIn(ctx.paper, resolved.density.gap);
    return [...header, sideHeadingTable(ctx, sideHeadingRows(ctx, sections, gap)), tableEnd(ctx)];
  }

  return [...header, ...renderSections(ctx, sections)];
}
