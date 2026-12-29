import { AlignmentType, BorderStyle, ImageRun, LineRuleType, Paragraph, TableRow, VerticalAlign, type IImageOptions } from "docx";

import { LanguageStyle } from "@/generated/prisma/enums";
import type { ResumeContent } from "@/lib/resume-content";

import { artwork, artworkColor } from "./artwork";
import { cell, fixedTable } from "./layout";
import { bidi, hex, INK, lineBox, mixHex, MUTED, runsFor, twipsIn, type DocContext } from "./runs";

/** Separate the language and level text; only the redundant visual indicators are drawings. */
export async function languageBlocks(
  ctx: DocContext,
  { languages, languageLevels }: Pick<ResumeContent, "languages" | "languageLevels">,
  width: number,
  before: number,
) {
  const { languageStyle: style, darkSidebar, muted, accent, density } = ctx.resolved;
  if (style === LanguageStyle.WORDS || languageLevels.length === 0) {
    // A tailored resume may replace the whole section with a free-form line.
    return [new Paragraph({ bidirectional: bidi(ctx), spacing: { before, after: 0 }, children: runsFor(ctx, languages) })];
  }

  const units = (value: number) => twipsIn(ctx.paper, value);
  const isTable = style === LanguageStyle.TABLE;
  const dots = style === LanguageStyle.DOTS;
  const rtl = ctx.dir === "rtl";
  const ink = darkSidebar ? "#ffffff" : INK;
  const levelColor = darkSidebar ? "#c9c3b9" : muted ?? MUTED;
  const levelSize = density.fontSize * 0.88;
  const markerSize = units(7);
  const radius = markerSize / 2;
  const dotsWidth = units(51);
  const otherWidth = isTable ? Math.floor(width * 0.56) : dots ? dotsWidth + units(8) : 0;
  const graphics = new Map<number, Promise<IImageOptions>>();

  function markers(share: number): Promise<IImageOptions> {
    const circle = (x: number, color: string, opacity = 1) =>
      `<circle cx="${x}" cy="${radius}" r="${radius}" fill="${color}" opacity="${opacity}"/>`;
    if (dots) {
      const positions = [0, 1, 2, 3, 4].map((i) => rtl ? 4 - i : i);
      const color = artworkColor(accent);
      return artwork(dotsWidth, markerSize, positions.map((pos, i) => circle(radius + units(11 * pos), color, i < share ? 1 : 0.25)).join(""));
    }
    const fraction = (share * 2 - 1) / 10;
    const stroke = units(1);
    return artwork(width, markerSize, `<rect width="${width}" height="${stroke}" y="${radius - stroke / 2}" fill="${ink}"/>${circle(width * (rtl ? 1 - fraction : fraction), ink)}`);
  }

  const rows = await Promise.all(languageLevels.map(async ({ name, level, share }, index) => {
    const nameParagraph = new Paragraph({
      bidirectional: bidi(ctx),
      children: runsFor(ctx, name, isTable ? {} : { weight: 600, color: ink }),
    });
    const levelParagraph = new Paragraph({
      bidirectional: bidi(ctx),
      alignment: isTable ? (rtl ? AlignmentType.LEFT : AlignmentType.RIGHT) : undefined,
      spacing: lineBox(ctx, levelSize),
      children: runsFor(ctx, level, { units: levelSize, color: levelColor }),
    });

    const top = (index === 0 ? before : 0) + units(isTable ? 3 : index === 0 ? 0 : 5);
    const bottom = isTable ? units(3) : 0;
    const borders = isTable ? {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: hex(mixHex(ink, 0.22, darkSidebar ? INK : undefined)) },
    } : undefined;
    const margins = { top, bottom, left: 0, right: 0 };
    if (isTable) {
      const gap = units(8);
      return new TableRow({ cantSplit: true, children: [
        cell(width - otherWidth, [nameParagraph], { margins, borders, verticalAlign: VerticalAlign.CENTER }),
        cell(otherWidth, [levelParagraph], {
          margins: { ...margins, left: rtl ? 0 : gap, right: rtl ? gap : 0 }, borders, verticalAlign: VerticalAlign.CENTER,
        }),
      ] });
    }

    let image = graphics.get(share);
    if (!image) {
      image = markers(share);
      graphics.set(share, image);
    }
    const indicator = new Paragraph({
      bidirectional: bidi(ctx),
      spacing: { before: dots ? 0 : units(3), after: dots ? 0 : units(1), line: markerSize, lineRule: LineRuleType.EXACT },
      children: [new ImageRun(await image)],
    });
    return new TableRow({ cantSplit: true, children: dots ? [
      cell(width - otherWidth, [nameParagraph, levelParagraph], { margins }),
      cell(otherWidth, [indicator], {
        margins: { ...margins, left: rtl ? 0 : units(8), right: rtl ? units(8) : 0 },
        verticalAlign: VerticalAlign.CENTER,
      }),
    ] : [
      cell(width, [nameParagraph, levelParagraph, indicator], { margins }),
    ] });
  }));
  return [fixedTable(ctx, rows, otherWidth ? [width - otherWidth, otherWidth] : [width])];
}
