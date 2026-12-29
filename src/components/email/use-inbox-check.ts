"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { toast } from "@/components/toast";
import { useJob } from "@/hooks/use-job";
import { startInboxCheck } from "@/lib/google/actions";
import type { CheckInboxResult } from "@/lib/jobs/check-inbox";

/**
 * "Check now" (E15-3), in the inbox and in Settings: starts the check as a
 * job and follows it, so the app stays usable while the AI reads the new
 * mail (public issue 191). `checking` lasts until what it found is on the page.
 */
export function useInboxCheck(): { checking: boolean; check: () => void } {
  const router = useRouter();
  const [job, setJob] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  useJob<CheckInboxResult>(job, 0, (update) => {
    if (update.status !== "DONE" && update.status !== "FAILED") return;
    setJob(null);
    toast(update.result?.message ?? update.error ?? "The inbox check failed. Try again.");
    startTransition(() => router.refresh());
  });
  const check = () =>
    startTransition(async () => {
      const result = await startInboxCheck({});
      if (result.ok) setJob(result.data);
      else toast(result.error);
    });
  return { checking: pending || job !== null, check };
}
