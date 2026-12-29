import "server-only";

import { JobStatus, type ApplicationStatus, type EmailDirection, type ReplyKind } from "@/generated/prisma/enums";
import { readEmailJobKey } from "@/lib/jobs/read-email";
import { prisma } from "@/lib/prisma";

import { worthSuggesting } from "./matching";
import { questionsSchema } from "./sync";

// What the inbox and an application's Conversation tab show (E15-3).

export type EmailView = {
  id: string;
  threadId: string;
  direction: EmailDirection;
  fromName: string;
  fromAddress: string;
  subject: string;
  body: string;
  sentAt: Date;
  kind: ReplyKind | null;
  summary: string;
  questions: string[];
  suggestedStatus: ApplicationStatus | null;
  confirmedAt: Date | null;
  replyDraft: string;
  replyGaps: string[];
  handled: boolean;
  read: boolean;
  /** The job reading it now ("Read it now"), to follow again after a reload; null when none is. */
  readingJob: string | null;
  application: { id: string; company: string; role: string; status: ApplicationStatus } | null;
};

const SELECT = {
  id: true,
  threadId: true,
  direction: true,
  fromName: true,
  fromAddress: true,
  subject: true,
  body: true,
  sentAt: true,
  kind: true,
  summary: true,
  questions: true,
  suggestedStatus: true,
  confirmedAt: true,
  replyDraft: true,
  replyGaps: true,
  handledAt: true,
  classifiedWith: true,
  application: { select: { id: true, company: true, role: true, title: true, status: true } },
} as const;

type Row = Awaited<ReturnType<typeof prisma.emailMessage.findFirstOrThrow<{ select: typeof SELECT }>>>;

const list = (value: unknown) => {
  const parsed = questionsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
};

function view({ handledAt, classifiedWith, application, questions, replyGaps, suggestedStatus, ...row }: Row, reading: Map<string, string>): EmailView {
  return {
    ...row,
    // Only while it still moves the application forward: an older reply's
    // "Move to Screening?" isn't offered once it has reached Interview (#141).
    suggestedStatus: application && worthSuggesting(application.status, suggestedStatus) ? suggestedStatus : null,
    questions: list(questions),
    replyGaps: list(replyGaps),
    handled: handledAt !== null,
    read: classifiedWith !== null,
    readingJob: reading.get(row.id) ?? null,
    application: application
      ? { id: application.id, company: application.company, role: application.role || application.title, status: application.status }
      : null,
  };
}

/** The mails among `rows` that a job is reading now, with that job's id. */
async function readingJobs(rows: { id: string; classifiedWith: string | null }[]): Promise<Map<string, string>> {
  const unread = rows.filter((row) => row.classifiedWith === null);
  if (unread.length === 0) return new Map();
  const jobs = await prisma.job.findMany({
    where: { key: { in: unread.map((row) => readEmailJobKey(row.id)) }, status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] } },
    orderBy: { createdAt: "asc" },
    select: { id: true, key: true },
  });
  // The oldest, as "Read it now" follows that one too.
  const byKey = new Map<string, string>();
  for (const job of jobs) if (job.key && !byKey.has(job.key)) byKey.set(job.key, job.id);
  const reading = new Map<string, string>();
  for (const row of unread) {
    const job = byKey.get(readEmailJobKey(row.id));
    if (job) reading.set(row.id, job);
  }
  return reading;
}

/** An application's mail, oldest first. */
export async function loadConversation(applicationId: string): Promise<EmailView[]> {
  const rows = await prisma.emailMessage.findMany({ where: { applicationId, dismissedAt: null }, orderBy: { sentAt: "asc" }, select: SELECT });
  const reading = await readingJobs(rows);
  return rows.map((row) => view(row, reading));
}

export type Inbox = {
  /** Linked replies still waiting for an answer, newest first. */
  waiting: EmailView[];
  /** Mail not linked to an application yet. */
  unmatched: EmailView[];
  /** The latest replies that need nothing, for the record. */
  updates: EmailView[];
};

export async function loadInbox(): Promise<Inbox> {
  const [waiting, unmatched, updates] = await Promise.all([
    prisma.emailMessage.findMany({
      where: { direction: "INCOMING", applicationId: { not: null }, handledAt: null, dismissedAt: null },
      orderBy: { sentAt: "desc" },
      select: SELECT,
    }),
    prisma.emailMessage.findMany({
      where: { direction: "INCOMING", applicationId: null, dismissedAt: null },
      orderBy: { sentAt: "desc" },
      take: 50,
      select: SELECT,
    }),
    prisma.emailMessage.findMany({
      where: { direction: "INCOMING", applicationId: { not: null }, handledAt: { not: null }, dismissedAt: null },
      orderBy: { sentAt: "desc" },
      take: 20,
      select: SELECT,
    }),
  ]);
  const reading = await readingJobs([...waiting, ...unmatched, ...updates]);
  return { waiting: waiting.map((row) => view(row, reading)), unmatched: unmatched.map((row) => view(row, reading)), updates: updates.map((row) => view(row, reading)) };
}

/** How many replies wait for an answer or a link: the sidebar's count. */
export async function inboxCount(): Promise<number> {
  return prisma.emailMessage.count({ where: { direction: "INCOMING", handledAt: null, dismissedAt: null } });
}

/** Applications a mail can be linked to, the latest changed first, as "Company, Role"; `except` leaves one out. */
export async function applicationChoices(except?: string): Promise<{ id: string; label: string }[]> {
  const rows = await prisma.application.findMany({
    where: { archivedAt: null, awaitingReview: false, ...(except ? { id: { not: except } } : {}) },
    orderBy: { updatedAt: "desc" },
    select: { id: true, company: true, role: true, title: true },
  });
  return rows.map((row) => ({ id: row.id, label: [row.company, row.role || row.title].filter(Boolean).join(", ") || "Untitled application" }));
}

/** Per application: replies waiting for an answer, for the dashboard. */
export async function waitingByApplication(): Promise<Map<string, { count: number; summary: string }>> {
  const rows = await prisma.emailMessage.findMany({
    where: { direction: "INCOMING", applicationId: { not: null }, handledAt: null, dismissedAt: null },
    orderBy: { sentAt: "desc" },
    select: { applicationId: true, summary: true, fromName: true },
  });
  const map = new Map<string, { count: number; summary: string }>();
  for (const row of rows) {
    const entry = map.get(row.applicationId!);
    if (entry) entry.count++;
    else map.set(row.applicationId!, { count: 1, summary: row.summary || `${row.fromName || "They"} wrote back.` });
  }
  return map;
}
