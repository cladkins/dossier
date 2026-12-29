import type { IImageOptions } from "docx";

import { twipsToPixels } from "./geometry";
import { INK } from "./runs";

/** Older saved themes may have unvalidated accents; SVG only receives hex colours. */
export const artworkColor = (color: string) => /^#[0-9a-f]{6}$/i.test(color) ? color : INK;

/**
 * Draw decorative shapes as PNGs so Word can render and print
 * them without an installed font or SVG support. Width and height are twips.
 */
export async function artwork(
  width: number,
  height: number,
  shapes: string,
): Promise<IImageOptions> {
  const px = { width: twipsToPixels(width), height: twipsToPixels(height) };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(px.width * 2)}" height="${Math.ceil(px.height * 2)}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${shapes}</svg>`;
  const { default: sharp } = await import("sharp");
  const data = await sharp(Buffer.from(svg)).png().toBuffer();
  return { type: "png", data, transformation: px };
}
