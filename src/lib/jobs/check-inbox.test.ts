import { beforeEach, describe, expect, it, vi } from "vitest";

import { GoogleError } from "@/lib/google/errors";
import { checkInboxNow } from "@/lib/google/sync";

import { checkInboxJob } from "./check-inbox";

// "Check now" as a job (public issue 191): the check itself is tested in google.db.test.ts.

vi.mock("@/lib/google/sync", () => ({ checkInboxNow: vi.fn() }));
vi.mock("./runner", () => ({ defineJob: <T,>(definition: T) => definition }));

const run = () => checkInboxJob.run({}, { id: "job", step: async () => {}, signal: new AbortController().signal });
const found = (kept: number, unread = 0) => vi.mocked(checkInboxNow).mockResolvedValue({ fetched: kept + unread, kept, read: kept, unread });

beforeEach(() => {
  vi.mocked(checkInboxNow).mockReset();
});

describe("checkInboxJob", () => {
  it("runs beside the other jobs, so neither waits for the other", () => {
    expect(checkInboxJob.beside).toBe(true);
  });

  it("says what the check found", async () => {
    found(0);
    expect(await run()).toEqual({ message: "Nothing new about your applications." });
    found(1);
    expect(await run()).toEqual({ message: "1 new email about your applications." });
    found(2, 1);
    expect(await run()).toEqual({ message: "2 new emails about your applications. 1 couldn't be read from Gmail; the next check tries again." });
  });

  it("says when the scheduled check is already at it", async () => {
    vi.mocked(checkInboxNow).mockResolvedValue(null);
    expect(await run()).toEqual({ message: "Already checking. It'll be done in a moment." });
  });

  it("passes on what Google said, and leaves any other failure to the runner", async () => {
    vi.mocked(checkInboxNow).mockRejectedValue(new GoogleError("not-connected", "Connect your Google account in Settings → Google first."));
    expect(await run()).toEqual({ message: "Connect your Google account in Settings → Google first." });
    vi.mocked(checkInboxNow).mockRejectedValue(new Error("database gone"));
    await expect(run()).rejects.toThrow("database gone");
  });
});
