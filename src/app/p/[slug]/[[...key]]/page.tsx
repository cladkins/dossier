import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { PublicPage } from "@/components/public-page/public-page";
import { requestOrigin } from "@/lib/settings-views";
import { pagePath } from "@/lib/public-page/address";
import { openPage } from "@/lib/public-page/data";

type Params = PageProps<"/p/[slug]/[[...key]]">["params"];

/** The page at this address, for this request: read once, for the page, its metadata and its viewport. */
const opened = cache(async (slug: string, token: string | null) => openPage(slug, token));

async function openAt(params: Params) {
  const { slug, key = [] } = await params;
  const page = key.length > 1 ? null : await opened(slug, key[0] ?? null);
  return page && { ...page, path: pagePath(slug, key[0]), photo: page.hasPhoto ? `${pagePath(slug)}/photo?v=${page.publishedAt.getTime()}${key[0] ? `&key=${encodeURIComponent(key[0])}` : ""}` : null };
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]/[[...key]]">): Promise<Metadata> {
  const page = await openAt(params);
  // Not "Dossier", nor why: the visitor only learns that there's nothing to see.
  if (!page) return { title: { absolute: "Not available" }, description: null, robots: { index: false, follow: false } };
  const { basics } = page.copy.profile;
  const title = [basics.name.trim(), basics.headline.trim()].filter(Boolean).join(" – ");
  const summary = basics.summary.replace(/\s+/g, " ").trim();
  const description = summary.length > 200 ? `${summary.slice(0, 199).trimEnd()}…` : summary || basics.headline.trim() || basics.name.trim();
  const origin = await requestOrigin();
  return {
    metadataBase: new URL(origin),
    title: { absolute: title },
    description,
    robots: page.searchable ? { index: true, follow: true } : { index: false, follow: false, noarchive: true },
    ...(page.searchable ? { alternates: { canonical: page.path } } : {}),
    // How the link looks when it's pasted into a chat or an email.
    openGraph: { type: "profile", title, description, url: page.path, ...(page.photo ? { images: [{ url: page.photo }] } : {}) },
  };
}

/** The resume keeps its sheet's width, so a phone shows all of it and zooms in, as it does with a PDF. */
export async function generateViewport({ params }: PageProps<"/p/[slug]/[[...key]]">): Promise<Viewport> {
  const page = await openAt(params);
  return page?.copy.show === "RESUME" ? { width: 860 } : { width: "device-width", initialScale: 1 };
}

/** A profile's public page (1.17): the published copy, for whoever may open this address. */
export default async function PublicProfilePage({ params }: PageProps<"/p/[slug]/[[...key]]">) {
  const page = await openAt(params);
  if (!page) notFound();
  return <PublicPage copy={page.copy} photo={page.photo} />;
}
