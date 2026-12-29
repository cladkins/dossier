import { Header, HorizontalPositionRelativeFrom, ImageRun, LineRuleType, Paragraph, VerticalPositionRelativeFrom } from "docx";

import { EDGE_BAR, PAPER_SIZES, sheetFill } from "@/lib/themes";

import { artwork, artworkColor } from "./artwork";
import { mmToTwips } from "./geometry";
import { twipsIn, type DocContext } from "./runs";

/**
 * A picture behind the body in the repeating header prints on every sheet.
 * Word's own page background depends on the viewer's print settings.
 */
export async function pageArtwork(ctx: DocContext, resume: boolean) {
  const { page, highlight, glowColor, ornaments, accent } = ctx.resolved;
  const fill = sheetFill(page, highlight);
  const glow = resume && ornaments.glow ? glowColor : null;
  if (!fill && !ornaments.edgeBar && !glow) return undefined;

  const { widthMm, heightMm } = PAPER_SIZES[ctx.paper];
  const width = mmToTwips(widthMm);
  const height = mmToTwips(heightMm);
  const units = (value: number) => twipsIn(ctx.paper, value);
  const rtl = ctx.dir === "rtl";
  let base = "";
  if (fill && "color" in fill) {
    base = `<rect width="${width}" height="${height}" fill="${fill.color}"/>`;
  } else if (fill) {
    // Project the sheet's corners onto the CSS gradient direction. This keeps
    // the 100° fade the same on both paper sizes.
    const radians = fill.angle * Math.PI / 180;
    const dx = Math.sin(radians);
    const dy = -Math.cos(radians);
    const half = (Math.abs(dx) * width + Math.abs(dy) * height) / 2;
    const stops = fill.stops.map(({ offset, color }) => `<stop offset="${offset}%" stop-color="${color}"/>`).join("");
    base = `<defs>
      <linearGradient id="sheet" gradientUnits="userSpaceOnUse"
        x1="${width / 2 - half * dx}" y1="${height / 2 - half * dy}"
        x2="${width / 2 + half * dx}" y2="${height / 2 + half * dy}">${stops}</linearGradient>
    </defs><rect width="${width}" height="${height}" fill="url(#sheet)"/>`;
  }

  const edgeWidth = units(EDGE_BAR.width);
  const inset = units(EDGE_BAR.inset);
  const bar = ornaments.edgeBar
    ? `<rect x="${rtl ? width - edgeWidth : 0}" y="${inset}" width="${edgeWidth}" height="${height - 2 * inset}" fill="${artworkColor(accent)}"/>`
    : "";
  const mirror = rtl ? ` transform="translate(${width} 0) scale(-1 1)"` : "";
  const firstSheetGlow = glow
    ? `<defs>
        <radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${units(108)}" cy="${units(116)}" r="${units(190)}">
          <stop offset="0%" stop-color="${glow}"/>
          <stop offset="38%" stop-color="${glow}" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="${glow}" stop-opacity="0"/>
        </radialGradient>
      </defs><rect width="${units(300)}" height="${units(290)}" fill="url(#glow)"${mirror}/>`
    : "";

  const header = async (shapes: string) => new Header({
    children: [new Paragraph({
      spacing: { before: 0, after: 0, line: 1, lineRule: LineRuleType.EXACT },
      children: [new ImageRun({
        ...await artwork(width, height, shapes),
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
          behindDocument: true,
          allowOverlap: true,
        },
      })],
    })],
  });
  const [normal, first] = await Promise.all([
    base || bar ? header(base + bar) : undefined,
    glow ? header(base + firstSheetGlow + bar) : undefined,
  ]);
  return { default: normal, first };
}
