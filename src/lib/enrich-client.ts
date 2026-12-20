import {
  useSortingBoardStore,
  type EnrichmentResult,
} from "@/store/sorting-board-store";

const ENRICH_TIMEOUT_MS = 45_000;
const activeControllers = new Map<string, AbortController>();

const NO_MATCH_FACT_RE =
  /does not contain information|cannot be answered from this|no matching|insufficient data|not present in the (?:provided|dataset)/i;

export function abortAllMonidEnrichments(): void {
  for (const controller of activeControllers.values()) {
    controller.abort(new Error("switched"));
  }
  activeControllers.clear();
}

export async function runMonidEnrichment(
  kind: "action" | "ambiguity",
  id: string,
  query: string,
): Promise<boolean> {
  const key = `${kind}:${id}`;
  activeControllers.get(key)?.abort(new Error("superseded"));

  const controller = new AbortController();
  activeControllers.set(key, controller);
  const timeoutId = setTimeout(
    () => controller.abort(new Error("timeout")),
    ENRICH_TIMEOUT_MS,
  );

  const meetingIdAtStart = useSortingBoardStore.getState().activeMeetingId;
  const { setItemEnriching, setItemEnrichment } = useSortingBoardStore.getState();
  setItemEnriching(kind, id, true);

  try {
    const res = await fetch("/api/enrich", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as Partial<EnrichmentResult> & {
      error?: string;
    };

    if (
      controller.signal.aborted ||
      useSortingBoardStore.getState().activeMeetingId !== meetingIdAtStart
    ) {
      return false;
    }

    if (!res.ok || !data.fact) {
      throw new Error(data.error || "Verification failed");
    }

    const isVerified =
      data.verified !== false && !NO_MATCH_FACT_RE.test(data.fact);

    setItemEnrichment(kind, id, {
      fact: data.fact,
      provider: data.provider ?? "monid",
      endpoint: data.endpoint ?? "/v1/run",
      sourceUrl: data.sourceUrl,
      fetchedAt: data.fetchedAt ?? new Date().toISOString(),
      verified: isVerified,
    });
    return isVerified;
  } catch (err) {
    const reason = controller.signal.reason;
    const isSwitchedOrSuperseded =
      reason instanceof Error &&
      (reason.message === "switched" || reason.message === "superseded");
    if (
      isSwitchedOrSuperseded ||
      useSortingBoardStore.getState().activeMeetingId !== meetingIdAtStart
    ) {
      return false;
    }

    const isTimeout =
      reason instanceof Error && reason.message === "timeout";
    const friendlyMessage = isTimeout
      ? "Verification timed out after 45s. Please try again."
      : err instanceof Error
        ? err.message
        : "Verification failed";

    setItemEnriching(kind, id, false, friendlyMessage);
    return false;
  } finally {
    clearTimeout(timeoutId);
    if (activeControllers.get(key) === controller) {
      activeControllers.delete(key);
    }
  }
}
