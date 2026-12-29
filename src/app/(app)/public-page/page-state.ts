import "server-only";

import type { PublicAccess } from "@/generated/prisma/enums";
import { formatShortDate } from "@/lib/dates";
import type { PageStatus, PublicPageView } from "@/lib/public-page/data";

/** What the screen shows of a page besides the choices themselves: whether it's out, and how it's reached. */
export type PageState = {
  status: PageStatus;
  /** Null until something on the page was changed. */
  slug: string | null;
  access: PublicAccess;
  links: PageLinkView[];
};

export type PageLinkView = {
  id: string;
  name: string;
  token: string;
  /** "Expires 13 Mar 2027", "Expired 3 Jan" or "Doesn't expire". */
  expires: string;
  expired: boolean;
};

export function pageState(view: PublicPageView, now = new Date()): PageState {
  return {
    status: view.status,
    slug: view.slug,
    access: view.access,
    links: view.links.map(({ id, name, token, expiresAt }) => {
      const expired = expiresAt !== null && expiresAt <= now;
      return { id, name, token, expired, expires: expiresAt ? `${expired ? "Expired" : "Expires"} ${formatShortDate(expiresAt, now)}` : "Doesn't expire" };
    }),
  };
}
