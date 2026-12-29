import "server-only";

import { z } from "zod";

import { readReply } from "@/lib/google/sync";

import { defineJob } from "./runner";

/** The key of a mail being read, to find it again after a reload. */
export const readEmailJobKey = (emailId: string) => `read-email:${emailId}`;

/**
 * "Read it now" (E15-4): the AI reads a mail it hasn't yet, in the
 * background. Awaited in the button's Action instead, the read held every
 * other Transition in the app, page changes included, until the AI answered
 * (public issue 191).
 */
export const readEmailJob = defineJob({
  type: "read-email",
  input: z.object({ emailId: z.string().min(1) }),
  result: z.null(),
  async run({ emailId }, { step, signal }) {
    await step("Reading the email");
    // It writes what it read in one transaction, so a Retry reads it again cleanly.
    await readReply(emailId, signal);
    return null;
  },
});
