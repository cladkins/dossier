import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PublicPage } from "@/components/public-page/public-page";
import { verifySession } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { loadPublicPage } from "@/lib/public-page/data";

import { FollowEditor } from "./follow-editor";

export const metadata: Metadata = { title: { absolute: "Preview" }, robots: { index: false } };

/**
 * What a public page would look like if it were published now (1.17), for the
 * frame on its screen. It's the same page visitors get, made from the same
 * copy, so the preview can't show less, or more, than Publish puts out.
 */
export default async function PagePreview({ params }: PageProps<"/page-preview/[profileId]">) {
  await verifySession();
  const { profileId } = await params;
  if (!(await prisma.profile.count({ where: { id: profileId } }))) notFound();
  const { copy, photo } = await loadPublicPage(profileId);
  return (
    <>
      <PublicPage copy={copy} photo={photo} />
      <FollowEditor />
    </>
  );
}
