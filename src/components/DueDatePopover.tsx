"use client";

import { resolveDueDateToIso, toDateKey } from "@/lib/timeline";
import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface DueDatePopoverProps {
  anchorEl: HTMLElement | null;
  initialDueDate: string;
  onCommit: (nextDueDate: string) => void;
  onCancel: () => void;
}

export function DueDatePopover({
  anchorEl,
  initialDueDate,
  onCommit,
  onCancel,
}: DueDatePopoverProps) {
  const todayIso = toDateKey(new Date());
  const resolvedIso = resolveDueDateToIso(initialDueDate);

  const [isTbd, setIsTbd] = useState(resolvedIso === null);
  const [dateValue, setDateValue] = useState(resolvedIso ?? todayIso);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(288, vw - 24);
      const rect = anchorEl?.getBoundingClientRect();

      const left = rect
        ? Math.max(12, Math.min(rect.left, vw - width - 12))
        : Math.max(12, (vw - width) / 2);
      const top = rect
        ? Math.max(12, Math.min(rect.bottom + 8, vh - 210))
        : Math.max(12, vh * 0.3);

      setCoords({ top, left, width });
    });
    return () => cancelAnimationFrame(id);
  }, [anchorEl]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        onCommit(isTbd ? "TBD" : dateValue || "TBD");
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isTbd, dateValue, onCommit, onCancel]);

  if (typeof document === "undefined" || !coords) return null;

  return createPortal(
    <div
      ref={popoverRef}
      className="sb-edit-popover sb-due-popover"
      role="dialog"
      aria-label="Edit due date"
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="sb-edit-popover-head">
        <span className="sb-edit-popover-label">Due date</span>
      </div>

      <div className="sb-due-tbd-row">
        <span className="sb-due-tbd-text">TBD (No due date)</span>
        <button
          type="button"
          role="switch"
          aria-checked={isTbd}
          aria-label="Toggle TBD"
          className={`sb-switch ${isTbd ? "sb-switch-on" : ""}`}
          onClick={() => {
            const nextTbd = !isTbd;
            setIsTbd(nextTbd);
            if (!nextTbd && !dateValue) {
              setDateValue(todayIso);
            }
          }}
        >
          <span className="sb-switch-thumb" />
        </button>
      </div>

      <input
        ref={dateInputRef}
        type="date"
        min={todayIso}
        disabled={isTbd}
        value={dateValue}
        onChange={(e) => setDateValue(e.target.value)}
        className="sb-due-date-input"
      />

      <div className="sb-edit-popover-foot">
        <button
          type="button"
          className="sb-edit-popover-cancel"
          onClick={onCancel}
        >
          <X size={13} strokeWidth={1.5} />
          <span>Cancel</span>
        </button>
        <button
          type="button"
          className="sb-edit-popover-save"
          onClick={() => onCommit(isTbd ? "TBD" : dateValue || "TBD")}
        >
          <Check size={13} strokeWidth={1.6} />
          <span>Save</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
