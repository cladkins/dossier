"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { PREVIEW_CHANGED } from "@/lib/public-page/preview-message";

/** Draws the preview again when its screen says something was saved, without losing the place it's scrolled to. */
export function FollowEditor() {
  const router = useRouter();
  useEffect(() => {
    const changed = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data === PREVIEW_CHANGED) router.refresh();
    };
    window.addEventListener("message", changed);
    return () => window.removeEventListener("message", changed);
  }, [router]);
  // Links on the preview would lead away from it; a section's own still jump.
  useEffect(() => {
    const stay = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.getAttribute("href")?.startsWith("#")) return;
      event.preventDefault();
      if (/^https?:/.test(link.href)) window.open(link.href, "_blank", "noopener,noreferrer");
    };
    document.addEventListener("click", stay);
    return () => document.removeEventListener("click", stay);
  }, []);
  return null;
}
