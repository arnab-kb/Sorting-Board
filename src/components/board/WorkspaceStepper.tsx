"use client";

import { useSortingBoardStore, type WorkspaceMode } from "@/store/sorting-board-store";
import { CalendarDays, Check, Layers, LayoutGrid } from "lucide-react";

const STEPS: Array<{
  mode: WorkspaceMode;
  num: string;
  label: string;
  shortcut: string;
  icon: typeof Layers;
}> = [
  { mode: "swift-deal", num: "01", label: "Sort", shortcut: "1", icon: Layers },
  { mode: "kanban", num: "02", label: "Organize", shortcut: "2", icon: LayoutGrid },
  { mode: "schedule", num: "03", label: "Schedule", shortcut: "3", icon: CalendarDays },
];

export function WorkspaceStepper() {
  const workspaceMode = useSortingBoardStore((s) => s.workspaceMode);
  const setWorkspaceMode = useSortingBoardStore((s) => s.setWorkspaceMode);
  const isHydrated = useSortingBoardStore((s) => s.isHydrated);
  const actionItems = useSortingBoardStore((s) => s.actionItems);
  const ambiguities = useSortingBoardStore((s) => s.ambiguities);

  const hasItems = actionItems.length > 0 || ambiguities.length > 0;
  const sortCompleted =
    isHydrated &&
    hasItems &&
    ambiguities.every((a) => Boolean(a.resolvedOption)) &&
    actionItems.every((a) => a.dismissed || a.column !== "clarify");

  const organizeCompleted =
    isHydrated &&
    hasItems &&
    workspaceMode === "schedule" &&
    actionItems.some((a) => !a.dismissed && a.dueDate && a.dueDate !== "TBD");

  return (
    <nav className="sb-stepper" role="tablist" aria-label="Workflow steps">
      {STEPS.map((step, index) => {
        const Icon = step.icon;
        const isActive = workspaceMode === step.mode;
        const isCompleted =
          !isActive &&
          ((step.mode === "swift-deal" && sortCompleted) ||
            (step.mode === "kanban" && organizeCompleted));

        return (
          <div key={step.mode} className="sb-stepper-item">
            {index > 0 ? (
              <span aria-hidden="true" className="sb-stepper-dash" />
            ) : null}

            <button
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setWorkspaceMode(step.mode)}
              className={`sb-stepper-btn ${
                isActive ? "sb-stepper-btn-active" : ""
              }`}
            >
              {isCompleted ? (
                <Check
                  size={12}
                  strokeWidth={2}
                  aria-label="Completed"
                  className="sb-stepper-check"
                />
              ) : (
                <span
                  className={`sb-stepper-num ${
                    isActive ? "sb-stepper-num-active" : ""
                  }`}
                >
                  {step.num}
                </span>
              )}

              <Icon size={13} strokeWidth={1.5} aria-hidden="true" />
              <span>{step.label}</span>

              {isActive ? (
                <span aria-hidden="true" className="sb-stepper-indicator" />
              ) : null}
            </button>
          </div>
        );
      })}
    </nav>
  );
}
