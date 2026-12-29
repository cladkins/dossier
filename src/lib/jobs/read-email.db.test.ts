import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { MockProvider } from "@/lib/ai/providers/mock";
import { createTestClient, resetDatabase } from "@/test/db";

import { readEmailJob, readEmailJobKey } from "./read-email";

// "Read it now" in the background (public issue 191): the job reads the mail as the inbox check does.

const db = vi.hoisted(() => ({ client: undefined as ReturnType<typeof createTestClient> | undefined }));
vi.mock("@/lib/prisma", async () => {
  const { createTestClient } = await import("@/test/db");
  db.client = createTestClient();
  return { prisma: db.client };
});
const provider = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock("@/lib/ai", () => ({ getAiProvider: async () => provider.current }));
vi.mock("@/lib/ai/task-options", () => ({ loadTaskOptions: async () => ({ creativity: "BALANCED", strict: true, language: null }) }));
vi.mock("@/lib/time-zone", () => ({ lastKnownTimeZone: async () => "Europe/Berlin" }));
vi.mock("./runner", () => ({ defineJob: <T,>(definition: T) => definition }));

const prisma = () => db.client!;
const steps: string[] = [];
const context = { id: "test-job", step: async (name: string) => void steps.push(name), signal: new AbortController().signal };

beforeEach(async () => {
  steps.length = 0;
  await resetDatabase(prisma());
  await prisma().application.create({ data: { id: "nw", company: "Northwind", role: "Product Designer", status: "SENT" } });
  await prisma().emailMessage.create({
    data: {
      id: "e1",
      gmailId: "g1",
      threadId: "t1",
      applicationId: "nw",
      direction: "INCOMING",
      fromName: "Anna",
      fromAddress: "anna@northwind.example",
      subject: "Re: Application",
      body: "Could we talk next week? What's your notice period?",
      sentAt: new Date("2026-10-17T13:00:00Z"),
    },
  });
  provider.current = new MockProvider({
    reply: () => ({ kind: "INTERVIEW", summary: "Invites you to a call.", questions: ["What is your notice period?"], confirmedTime: null, unrelated: false }),
  });
});

afterAll(async () => prisma().$disconnect());

describe("readEmailJob", () => {
  it("has the AI read the mail, and keeps what it read", async () => {
    expect(await readEmailJob.run({ emailId: "e1" }, context)).toBeNull();
    expect(steps).toEqual(["Reading the email"]);
    expect(await prisma().emailMessage.findUniqueOrThrow({ where: { id: "e1" } })).toMatchObject({
      kind: "INTERVIEW",
      summary: "Invites you to a call.",
      questions: ["What is your notice period?"],
      suggestedStatus: "INTERVIEW",
      classifiedWith: expect.any(String),
    });
  });

  it("is found again by the mail's own key", () => {
    expect(readEmailJobKey("e1")).toBe("read-email:e1");
  });
});
