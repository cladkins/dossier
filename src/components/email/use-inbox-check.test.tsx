import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/toast";
import { startInboxCheck } from "@/lib/google/actions";

import { useInboxCheck } from "./use-inbox-check";

// "Check now" in the background (public issue 191): the Action ends once the check has started, so page changes go on.

vi.mock("@/lib/google/actions", () => ({ startInboxCheck: vi.fn() }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/toast", () => ({ toast: vi.fn() }));
const jobs = vi.hoisted(() => ({ listener: undefined as ((job: unknown) => void) | undefined }));
vi.mock("@/hooks/use-job", () => ({
  useJob: (id: string | null, _revision: number, onChange?: (job: unknown) => void) => {
    jobs.listener = id ? onChange : undefined;
    return null;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(startInboxCheck).mockResolvedValue({ ok: true, data: "check-1" });
});

const started = async () => {
  const { result } = renderHook(() => useInboxCheck());
  expect(result.current.checking).toBe(false);
  act(() => result.current.check());
  await waitFor(() => expect(jobs.listener).toBeDefined());
  return result;
};

describe("useInboxCheck", () => {
  it("is checking until the job is done, then says what it found and refreshes", async () => {
    const result = await started();
    expect(result.current.checking).toBe(true);
    act(() => jobs.listener?.({ status: "RUNNING", step: "Checking your Gmail", error: null, result: null }));
    expect(toast).not.toHaveBeenCalled();
    act(() => jobs.listener?.({ status: "DONE", step: null, error: null, result: { message: "2 new emails about your applications." } }));
    expect(toast).toHaveBeenCalledWith("2 new emails about your applications.");
    await waitFor(() => expect(result.current.checking).toBe(false));
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("says when the check failed, or couldn't start", async () => {
    const result = await started();
    act(() => jobs.listener?.({ status: "FAILED", step: null, error: "Dossier restarted before this finished. Try again.", result: null }));
    expect(toast).toHaveBeenCalledWith("Dossier restarted before this finished. Try again.");
    await waitFor(() => expect(result.current.checking).toBe(false));

    vi.mocked(startInboxCheck).mockResolvedValue({ ok: false, error: "Sign in again." });
    act(() => result.current.check());
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Sign in again."));
    await waitFor(() => expect(result.current.checking).toBe(false));
  });
});
