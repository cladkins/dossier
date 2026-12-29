import "server-only";

import { z } from "zod";

import { GoogleError } from "@/lib/google/errors";
import { checkInboxNow } from "@/lib/google/sync";

import { defineJob } from "./runner";

/** The key of a check under way: a second "Check now" follows it. */
export const CHECK_INBOX_KEY = "check-inbox";

/** What a check found, in words. */
function news(result: Awaited<ReturnType<typeof checkInboxNow>>): string {
  // The scheduled check got there first.
  if (!result) return "Already checking. It'll be done in a moment.";
  const kept = result.kept === 0 ? "Nothing new about your applications." : `${result.kept} new ${result.kept === 1 ? "email" : "emails"} about your applications.`;
  return result.unread ? `${kept} ${result.unread} couldn't be read from Gmail; the next check tries again.` : kept;
}

/**
 * "Check now" in the inbox and Settings, in the background: the check has the
 * AI read each new mail, and awaited in the button's Action it held every
 * page change until the last one was read (public issue 191). It runs beside
 * the other jobs, as the scheduled check does, so a letter being written
 * doesn't wait for a mailbox, nor the check for the letter.
 */
export const checkInboxJob = defineJob({
  type: "check-inbox",
  input: z.object({}),
  result: z.object({ message: z.string() }),
  beside: true,
  async run(_, { step }) {
    await step("Checking your Gmail");
    try {
      return { message: news(await checkInboxNow()) };
    } catch (error) {
      // Google's own trouble says what to do; the check has logged it and Settings shows it.
      if (error instanceof GoogleError) return { message: error.message };
      throw error;
    }
  },
});

export type CheckInboxResult = z.infer<typeof checkInboxJob.result>;
