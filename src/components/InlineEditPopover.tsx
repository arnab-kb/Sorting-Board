"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface InlineEditPopoverProps {
  anchorEl: HTMLElement | null;
  label: string;
  initialValue: string;
  placeholder?: string;
  onCommit: (nextValue: string) => void;
  onCancel: () => void;
}

export function InlineEditPopover({
  anchorEl,
  label,
  initialValue,
  placeholder,
  onCommit,
  onCancel,
}: InlineEditPopoverProps) {
  const [draft, setDraft] = useState(initialValue);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(520, vw - 24);
      const rect = anchorEl?.getBoundingClientRect();

      const left = rect
        ? Math.max(12, Math.min(rect.left, vw - width - 12))
        : Math.max(12, (vw - width) / 2);
      const top = rect
        ? Math.max(12, Math.min(rect.top - 12, vh - 190))
        : Math.max(12, vh * 0.28);

      setCoords({ top, left, width });
    });
    return () => cancelAnimationFrame(id);
  }, [anchorEl]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, [coords]);

  const commitOrRevert = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      onCancel();
      return;
    }
    onCommit(trimmed);
  };

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        if (!draft.trim()) {
          onCancel();
        } else {
          onCommit(draft.trim());
        }
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [draft, onCancel, onCommit]);

  if (typeof document === "undefined" || !coords) return null;

  return createPortal(
    <div
      ref={popoverRef}
      className="sb-edit-popover"
      role="dialog"
      aria-label={label}
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: `${coords.width}px`,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="sb-edit-popover-head">
        <span className="sb-edit-popover-label">{label}</span>
        <span className="sb-edit-popover-hint">
          Enter to save • Esc to cancel
        </span>
      </div>

      <textarea
        ref={textareaRef}
        rows={2}
        className="sb-edit-popover-textarea"
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            commitOrRevert();
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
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
          onClick={commitOrRevert}
        >
          <Check size={13} strokeWidth={1.6} />
          <span>Save</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
