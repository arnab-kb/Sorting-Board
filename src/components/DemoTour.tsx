"use client";

import { useSortingBoardStore } from "@/store/sorting-board-store";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Info, X } from "lucide-react";

interface TourStep {
  title: string;
  body: string;
  ctaLabel: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Step 1: Sort cards on the table",
    body: "Toss each card to Do Now (↑), Scheduled (↓), Clarify (←), or Dismiss (→) via drag, launchpads, or W/A/S/D keys. Click Verify fact to pull live web facts via Monid.",
    ctaLabel: "Next: Organize",
  },
  {
    title: "Step 2: Organize, edit & verify",
    body: "Drag cards across columns or reorder within a column. Click any text to edit in a wide popover, click Due to pick a date, or click the quote icon to jump to that line in the transcript.",
    ctaLabel: "Next: Schedule",
  },
  {
    title: "Step 3: Schedule your week",
    body: "Drag unscheduled tasks onto any day of the week (toggle Sat/Sun or page across weeks). Past days stay read-only. Click Export .ics anytime for calendar reminders.",
    ctaLabel: "Next: Dispatch",
  },
  {
    title: "Step 4: Dispatch your summary",
    body: "Now that you've checked all 3 steps, Dispatch (D) is unlocked! Open it to copy Slack, Email, or Markdown updates—or export to Mail and CSV. Press K anytime for shortcuts.",
    ctaLabel: "Finish Tour",
  },
];

export function DemoTour({ isStreaming }: { isStreaming: boolean }) {
  const demoTourStep = useSortingBoardStore((s) => s.demoTourStep);
  const setDemoTourStep = useSortingBoardStore((s) => s.setDemoTourStep);
  const endDemoTour = useSortingBoardStore((s) => s.endDemoTour);
  const setWorkspaceMode = useSortingBoardStore((s) => s.setWorkspaceMode);
  const isHydrated = useSortingBoardStore((s) => s.isHydrated);

  const isVisible = demoTourStep !== null && isHydrated && !isStreaming;
  const stepIdx = demoTourStep ?? 0;
  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];

  function goToStep(nextIdx: number) {
    if (nextIdx >= TOUR_STEPS.length) {
      endDemoTour();
      return;
    }
    if (nextIdx === 0) setWorkspaceMode("swift-deal");
    if (nextIdx === 1) setWorkspaceMode("kanban");
    if (nextIdx === 2) setWorkspaceMode("schedule");
    setDemoTourStep(nextIdx);
  }

  return (
    <AnimatePresence>
      {isVisible ? (
        <motion.aside
          key={stepIdx}
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.2 }}
          className="sb-tour-card"
          role="dialog"
          aria-label="Interactive Demo Guide"
        >
          <div className="sb-tour-head">
            <span className="sb-tour-badge">
              <Info size={11} strokeWidth={1.7} />
              <span>
                DEMO GUIDE • {stepIdx + 1}/{TOUR_STEPS.length}
              </span>
            </span>
            <button
              type="button"
              className="sb-icon-btn"
              onClick={endDemoTour}
              aria-label="Close demo guide"
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          </div>

          <h3 className="sb-tour-title">{step.title}</h3>
          <p className="sb-tour-body">{step.body}</p>

          <div className="sb-tour-foot">
            <div className="sb-tour-dots" aria-hidden="true">
              {TOUR_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  className={`sb-tour-dot ${
                    idx === stepIdx ? "sb-tour-dot-active" : ""
                  }`}
                />
              ))}
            </div>

            <div className="sb-tour-actions">
              {stepIdx > 0 ? (
                <button
                  type="button"
                  className="sb-tour-back"
                  onClick={() => goToStep(stepIdx - 1)}
                >
                  <ArrowLeft size={12} strokeWidth={1.6} />
                  <span>Back</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="sb-tour-skip"
                  onClick={endDemoTour}
                >
                  Skip tour
                </button>
              )}

              <button
                type="button"
                className="sb-tour-next"
                onClick={() => goToStep(stepIdx + 1)}
              >
                <span>{step.ctaLabel}</span>
                {stepIdx < TOUR_STEPS.length - 1 ? (
                  <ArrowRight size={12} strokeWidth={1.6} />
                ) : null}
              </button>
            </div>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
