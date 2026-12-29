"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function PublicPageError(props: ErrorPageProps) {
  return <ScreenError {...props} title="Your public page didn't load" />;
}
