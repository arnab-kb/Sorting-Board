"use client";

import { DueDatePopover } from "@/components/DueDatePopover";
import { InlineEditPopover } from "@/components/InlineEditPopover";
import { PriorityTimeline } from "@/components/PriorityTimeline";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { formatDueDateLabel } from "@/lib/timeline";
import { runMonidEnrichment } from "@/lib/enrich-client";
import {
  downloadCsv,
  downloadIcs,
  downloadMarkdown,
  openInMail,
} from "@/lib/export";
import {
  useSortingBoardStore,
  type ActionItemInput,
  type ActionItemState,
  type AmbiguityInput,
  type BoardColumn,
  type DecisionInput,
  type DispatchFormat,
  type EnrichmentResult,
} from "@/store/sorting-board-store";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Flame,
  Globe,
  GripVertical,
  Lock,
  Mail,
  MessageSquareQuote,
  Plus,
  Unlock,
  X,
} from "lucide-react";
import { SwiftDealTable } from "./SwiftDealTable";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import "./sorting-board.css";

const WARM_AVATARS = [
  { bg: "#FDF3EF", text: "#C85A32" },
  { bg: "#EEF5F1", text: "#2D6A4F" },
  { bg: "#F4EFE6", text: "#7A5B2B" },
  { bg: "#EFECE6", text: "#4F4D47" },
];

function getAvatarTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return WARM_AVATARS[Math.abs(hash) % WARM_AVATARS.length];
}

function formatSourceLabel(sourceUrl?: string): string | null {
  if (!sourceUrl) return null;
  try {
    return new URL(sourceUrl).hostname.replace(/^www\./, "");
  } catch {
    return sourceUrl;
  }
}

const RADAR_SCAN_LINES = [
  "Scanning live documentation…",
  "Fact-checking competitor pricing…",
  "Cross-checking live sources…",
];

function fireVerifyBurst() {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  confetti({
    particleCount: 20,
    spread: 45,
    startVelocity: 20,
    scalar: 0.7,
    origin: { y: 0.6 },
    colors: ["#C85A32", "#2D6A4F", "#D97706"],
    disableForReducedMotion: true,
  });
}

function MonidFactBlock({ enrichment }: { enrichment: EnrichmentResult }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = enrichment.fact.length > 180;
  const sourceLabel = formatSourceLabel(enrichment.sourceUrl);
  const isVerified = enrichment.verified !== false;

  return (
    <div
      className={`sb-monid-inset ${
        isVerified ? "sb-monid-inset-golden" : "sb-monid-inset-unverified"
      }`}
    >
      <div
        className={`sb-wax-seal ${
          isVerified ? "" : "sb-wax-seal-unverified"
        }`}
      >
        {isVerified ? (
          <>
            <AnimatedCheckmark />
            <span>Verified{sourceLabel ? ` · ${sourceLabel}` : ""}</span>
          </>
        ) : (
          <>
            <AlertCircle size={12} strokeWidth={1.7} />
            <span>Unverified · No matching live source</span>
          </>
        )}
      </div>
      <span className={isLong && !expanded ? "sb-fact-clamped" : "sb-fact-text"}>
        {enrichment.fact}
      </span>
      {isLong ? (
        <button
          type="button"
          className="sb-fact-toggle"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      ) : null}
    </div>
  );
}

function useFloatingPopoverStyle(
  open: boolean,
  triggerRef: React.RefObject<HTMLElement | null>,
  align: "left" | "right" = "left",
): CSSProperties | null {
  const [style, setStyle] = useState<CSSProperties | null>(null);

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const flipUp = spaceBelow < 180 && rect.top > 180;

      const next: CSSProperties = {
        position: "fixed",
        zIndex: 70,
        ...(align === "right"
          ? { right: Math.max(8, window.innerWidth - rect.right) }
          : { left: Math.max(8, rect.left) }),
        ...(flipUp
          ? { bottom: window.innerHeight - rect.top + 6 }
          : { top: rect.bottom + 6 }),
      };
      setStyle(next);
    }

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, triggerRef, align]);

  return open ? style : null;
}

function MoveToColumnMenu({
  kind,
  id,
  currentColumn,
}: {
  kind: "action" | "ambiguity";
  id: string;
  currentColumn: BoardColumn;
}) {
  const moveCardToColumn = useSortingBoardStore((s) => s.moveCardToColumn);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const popoverStyle = useFloatingPopoverStyle(open, triggerRef, "right");

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const targets: Array<{ id: BoardColumn; label: string }> = [
    { id: "clarify", label: "Needs Clarification" },
    { id: "urgent", label: "Do Now (P0)" },
    { id: "scheduled", label: "Scheduled (P1/P2)" },
  ];

  return (
    <div className="sb-move-wrap">
      <motion.button
        ref={triggerRef}
        type="button"
        whileTap={{ scale: 0.95 }}
        className="sb-icon-btn"
        onClick={() => setOpen((v) => !v)}
        data-tooltip="Move to column"
        data-tooltip-pos="top-right"
        aria-label="Move card to column"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <ArrowLeftRight size={13} />
      </motion.button>
      {open && popoverStyle && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              className="sb-move-popover"
              style={popoverStyle}
              role="menu"
            >
              {targets.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  role="menuitem"
                  disabled={col.id === currentColumn}
                  className={`sb-owner-option ${
                    col.id === currentColumn ? "sb-owner-option-selected" : ""
                  }`}
                  onClick={() => {
                    moveCardToColumn(kind, id, col.id);
                    setOpen(false);
                  }}
                >
                  <span className="sb-owner-option-name">{col.label}</span>
                  {col.id === currentColumn ? <Check size={12} /> : null}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function AnimatedCheckmark() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="sb-check-svg"
    >
      <motion.path
        d="M3.2 8.5L6.5 11.8L12.8 4.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      />
    </svg>
  );
}

export function TriageHeaderView(props: {
  meetingTitle: string;
  participants: string[];
  noiseFilteredCount: number;
}) {
  const participants = useSortingBoardStore((s) =>
    s.isHydrated ? s.participants : props.participants,
  );
  const meetingTitle = useSortingBoardStore((s) =>
    s.isHydrated ? s.meetingTitle : props.meetingTitle,
  );
  const participantFilter = useSortingBoardStore((s) => s.participantFilter);
  const setParticipantFilter = useSortingBoardStore((s) => s.setParticipantFilter);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    function updateScrollChevrons() {
      if (!el) return;
      setCanScrollLeft(el.scrollLeft > 2);
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    }

    updateScrollChevrons();
    el.addEventListener("scroll", updateScrollChevrons, { passive: true });
    window.addEventListener("resize", updateScrollChevrons);
    return () => {
      el.removeEventListener("scroll", updateScrollChevrons);
      window.removeEventListener("resize", updateScrollChevrons);
    };
  }, [participants.length]);

  function scrollByAmount(delta: number) {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  }

  return (
    <header className="sb-header">
      <div className="sb-title-stack">
        <h1 className="sb-title">{meetingTitle || "Meeting Triage"}</h1>
      </div>

      <div className="sb-segmented-shell">
        {canScrollLeft ? (
          <button
            type="button"
            className="sb-scroll-chevron"
            aria-label="Scroll speakers left"
            onClick={() => scrollByAmount(-160)}
          >
            <ChevronLeft size={14} />
          </button>
        ) : null}

        <div
          ref={scrollRef}
          className="sb-segmented"
          role="group"
          aria-label="Filter by participant"
        >
          <button
            type="button"
            className={`sb-seg-btn ${participantFilter === null ? "sb-seg-btn-active" : ""}`}
            onClick={() => setParticipantFilter(null)}
          >
            All
          </button>
          {participants.map((person) => (
            <button
              key={person}
              type="button"
              className={`sb-seg-btn ${participantFilter === person ? "sb-seg-btn-active" : ""}`}
              onClick={() => setParticipantFilter(person)}
            >
              {person}
            </button>
          ))}
        </div>

        {canScrollRight ? (
          <button
            type="button"
            className="sb-scroll-chevron"
            aria-label="Scroll speakers right"
            onClick={() => scrollByAmount(160)}
          >
            <ChevronRight size={14} />
          </button>
        ) : null}
      </div>
    </header>
  );
}

export function ActionItemCardView(
  props: ActionItemInput & { fromAmbiguityId?: string },
) {
  const item = useSortingBoardStore((s) =>
    s.actionItems.find((a) => a.id === props.id),
  );
  const participants = useSortingBoardStore((s) => s.participants);
  const participantFilter = useSortingBoardStore((s) => s.participantFilter);
  const reassignOwner = useSortingBoardStore((s) => s.reassignOwner);
  const cyclePriority = useSortingBoardStore((s) => s.cyclePriority);
  const updateActionItem = useSortingBoardStore((s) => s.updateActionItem);
  const dismissActionItem = useSortingBoardStore((s) => s.dismissActionItem);
  const openTranscript = useSortingBoardStore((s) => s.openTranscript);
  const meetingTitle = useSortingBoardStore((s) => s.meetingTitle);

  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [editingField, setEditingField] = useState<"task" | "dueDate" | null>(null);
  const [editAnchor, setEditAnchor] = useState<HTMLElement | null>(null);
  const [customOwner, setCustomOwner] = useState("");
  const ownerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const ownerMenuRef = useRef<HTMLDivElement | null>(null);
  const ownerPopoverStyle = useFloatingPopoverStyle(
    ownerMenuOpen,
    ownerTriggerRef,
    "left",
  );

  useEffect(() => {
    if (!ownerMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        ownerTriggerRef.current?.contains(target) ||
        ownerMenuRef.current?.contains(target)
      ) {
        return;
      }
      setOwnerMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [ownerMenuOpen]);

  const current: ActionItemState = item ?? {
    ...props,
    column: props.priority === "P0" ? "urgent" : "scheduled",
    dismissed: false,
  };

  if (current.dismissed) return null;
  if (participantFilter && current.owner !== participantFilter) return null;

  const ownerChoices = Array.from(new Set([...participants, current.owner].filter(Boolean)));
  const avatarTone = getAvatarTone(current.owner || "?");
  const initial = (current.owner || "?").charAt(0).toUpperCase();
  const isEditing = editingField !== null;

  function handleDragStart(e: DragEvent<HTMLDivElement>) {
    if (isEditing) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData(
      "application/x-sorting-card",
      JSON.stringify({ kind: "action", id: current.id }),
    );
    e.dataTransfer.effectAllowed = "move";
    setDragging(true);
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={
        dragging
          ? { scale: 1.02, rotate: 1.5, opacity: 0.92 }
          : { scale: 1, rotate: 0, opacity: 1, y: 0 }
      }
      exit={{ x: 24, opacity: 0 }}
      transition={{ type: "spring", stiffness: 360, damping: 28 }}
      className={dragging ? "sb-card-drag-shell" : undefined}
      draggable={!isEditing && !ownerMenuOpen}
      onDragStartCapture={handleDragStart}
      onDragEndCapture={() => setDragging(false)}
    >
      <article className={`sb-card ${dragging ? "sb-card-dragging" : ""}`}>
        {current.enriching ? (
          <div className="sb-radar-overlay" aria-live="polite">
            <div className="sb-radar-scanline" />
            <span className="sb-radar-badge">{RADAR_SCAN_LINES[0]}</span>
          </div>
        ) : null}
        <div className="sb-card-header">
          <div className="sb-card-lead">
            <span className="sb-drag-handle" data-tooltip="Drag to sort" aria-hidden="true">
              <GripVertical size={14} />
            </span>
            <div className="sb-card-title-wrap">
              <div
                className="sb-card-title sb-editable-text"
                data-tooltip="Edit task"
                onClick={(e) => {
                  setEditAnchor(e.currentTarget);
                  setEditingField("task");
                }}
              >
                {current.task}
              </div>
              {editingField === "task" ? (
                <InlineEditPopover
                  anchorEl={editAnchor}
                  label="Edit task"
                  initialValue={current.task}
                  onCommit={(val) => {
                    const trimmed = val.trim();
                    if (trimmed && trimmed !== current.task) {
                      updateActionItem(current.id, { task: trimmed });
                    }
                    setEditAnchor(null);
                    setEditingField(null);
                  }}
                  onCancel={() => {
                    setEditAnchor(null);
                    setEditingField(null);
                  }}
                />
              ) : null}
              {current.fromAmbiguityId ? (
                <span className="sb-resolved-tag">Resolved</span>
              ) : null}
            </div>
          </div>

          <div className="sb-card-controls sb-card-utility-fade">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              className="sb-priority-toggle"
              onClick={() => cyclePriority(current.id)}
              data-tooltip="Cycle priority"
              aria-label={`Priority ${current.priority}, cycle priority`}
            >
              <span className={`sb-priority-dot sb-dot-${current.priority}`} />
              <span>{current.priority}</span>
            </motion.button>
            <MoveToColumnMenu
              kind="action"
              id={current.id}
              currentColumn={current.column}
            />
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              className="sb-icon-btn"
              onClick={() => openTranscript(current.sourceQuote)}
              data-tooltip="View in transcript"
              data-tooltip-pos="top-right"
              aria-label="View in transcript"
            >
              <MessageSquareQuote size={14} strokeWidth={1.5} />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              className="sb-icon-btn sb-icon-btn-dismiss"
              onClick={() => dismissActionItem(current.id)}
              data-tooltip="Dismiss action item"
              data-tooltip-pos="top-right"
              aria-label="Dismiss action item"
            >
              <X size={14} strokeWidth={1.5} />
            </motion.button>
          </div>
        </div>

        <AnimatePresence>
          {current.enrichment ? (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.18 }}
            >
              <MonidFactBlock enrichment={current.enrichment} />
            </motion.div>
          ) : null}
        </AnimatePresence>

        {current.enrichError ? (
          <div className="sb-enrich-error">
            <span>{current.enrichError}</span>
            {current.suggestedQuery ? (
              <button
                type="button"
                className="sb-enrich-retry"
                onClick={async () => {
                  const ok = await runMonidEnrichment(
                    "action",
                    current.id,
                    current.suggestedQuery!,
                  );
                  if (ok) fireVerifyBurst();
                }}
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="sb-card-footer">
          <div className="sb-footer-left">
            <div className="sb-owner-popover-wrap">
              <motion.button
                ref={ownerTriggerRef}
                type="button"
                whileTap={{ scale: 0.95 }}
                className="sb-owner-trigger"
                onClick={() => setOwnerMenuOpen((v) => !v)}
                data-tooltip="Reassign owner"
                aria-haspopup="menu"
                aria-expanded={ownerMenuOpen}
                aria-label={`Owner ${current.owner}, click to reassign`}
              >
                <span
                  className="sb-avatar"
                  style={{ backgroundColor: avatarTone.bg, color: avatarTone.text }}
                >
                  {initial}
                </span>
                <span>{current.owner}</span>
                <ChevronDown size={12} className="sb-chevron" />
              </motion.button>

              {ownerMenuOpen && ownerPopoverStyle && typeof document !== "undefined"
                ? createPortal(
                    <div
                      ref={ownerMenuRef}
                      className="sb-owner-popover"
                      style={ownerPopoverStyle}
                      role="menu"
                    >
                      {ownerChoices.map((person) => {
                        const tone = getAvatarTone(person);
                        const selected = person === current.owner;
                        return (
                          <button
                            key={person}
                            type="button"
                            role="menuitem"
                            className={`sb-owner-option ${selected ? "sb-owner-option-selected" : ""}`}
                            onClick={() => {
                              reassignOwner(current.id, person);
                              setOwnerMenuOpen(false);
                            }}
                          >
                            <span
                              className="sb-avatar"
                              style={{ backgroundColor: tone.bg, color: tone.text }}
                            >
                              {person.charAt(0).toUpperCase()}
                            </span>
                            <span className="sb-owner-option-name">{person}</span>
                            {selected ? <Check size={13} /> : null}
                          </button>
                        );
                      })}
                      <form
                        className="sb-owner-add-row"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const trimmed = customOwner.trim();
                          if (!trimmed) return;
                          reassignOwner(current.id, trimmed);
                          setCustomOwner("");
                          setOwnerMenuOpen(false);
                        }}
                      >
                        <input
                          type="text"
                          className="sb-owner-add-input"
                          placeholder="Custom owner…"
                          aria-label="Add custom owner"
                          value={customOwner}
                          onChange={(e) => setCustomOwner(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              e.stopPropagation();
                              setCustomOwner("");
                              setOwnerMenuOpen(false);
                            }
                          }}
                        />
                        <button
                          type="submit"
                          className="sb-owner-add-btn"
                          disabled={!customOwner.trim()}
                          aria-label="Assign custom owner"
                        >
                          <Plus size={12} />
                        </button>
                      </form>
                    </div>,
                    document.body,
                  )
                : null}
            </div>

              <span className="sb-due-group">
                <button
                  type="button"
                  className="sb-due-meta sb-due-editable"
                  data-tooltip="Edit due date"
                  onClick={(e) => {
                    setEditAnchor(e.currentTarget);
                    setEditingField("dueDate");
                  }}
                >
                  Due {formatDueDateLabel(current.dueDate)}
                </button>
                <button
                  type="button"
                  className="sb-due-cal-btn"
                  data-tooltip="Download .ics reminder"
                  aria-label="Download calendar reminder"
                  onClick={() => downloadIcs(meetingTitle, [current])}
                >
                  <CalendarPlus size={12} />
                </button>
              </span>
              {editingField === "dueDate" ? (
                <DueDatePopover
                  anchorEl={editAnchor}
                  initialDueDate={current.dueDate || "TBD"}
                  onCommit={(nextDue) => {
                    if (nextDue !== current.dueDate) {
                      updateActionItem(current.id, { dueDate: nextDue });
                    }
                    setEditAnchor(null);
                    setEditingField(null);
                  }}
                  onCancel={() => {
                    setEditAnchor(null);
                    setEditingField(null);
                  }}
                />
              ) : null}
          </div>

          {current.canEnrich && current.suggestedQuery && !current.enrichment ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              className={`sb-enrich-btn ${current.enriching ? "sb-enrich-btn-radar" : ""}`}
              disabled={Boolean(current.enriching)}
              onClick={async () => {
                const ok = await runMonidEnrichment(
                  "action",
                  current.id,
                  current.suggestedQuery!,
                );
                if (ok) fireVerifyBurst();
              }}
            >
              <span className="sb-radar-icon">
                <Globe size={12} />
                {current.enriching ? <span className="sb-radar-ring" /> : null}
              </span>
              <span>{current.enriching ? "Checking live sources…" : "Verify fact"}</span>
            </motion.button>
          ) : null}
        </div>
      </article>
    </motion.div>
  );
}

export function AmbiguityResolverView(props: AmbiguityInput) {
  const item = useSortingBoardStore((s) =>
    s.ambiguities.find((a) => a.id === props.id),
  );
  const resolveAmbiguity = useSortingBoardStore((s) => s.resolveAmbiguity);
  const openTranscript = useSortingBoardStore((s) => s.openTranscript);
  const [dragging, setDragging] = useState(false);

  const current = item ?? props;
  if (item?.resolvedOption) return null;

  function handleDragStart(e: DragEvent<HTMLDivElement>) {
    e.dataTransfer.setData(
      "application/x-sorting-card",
      JSON.stringify({ kind: "ambiguity", id: current.id }),
    );
    e.dataTransfer.effectAllowed = "move";
    setDragging(true);
  }

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={
        dragging
          ? { scale: 1.02, rotate: 1.5, opacity: 0.92 }
          : { scale: 1, rotate: 0, opacity: 1, y: 0 }
      }
      exit={{ x: 24, opacity: 0 }}
      transition={{ type: "spring", stiffness: 360, damping: 28 }}
      draggable
      onDragStartCapture={handleDragStart}
      onDragEndCapture={() => setDragging(false)}
    >
      <article className={`sb-card sb-card-amber ${dragging ? "sb-card-dragging" : ""}`}>
        {item?.enriching ? (
          <div className="sb-radar-overlay" aria-live="polite">
            <div className="sb-radar-scanline" />
            <span className="sb-radar-badge">{RADAR_SCAN_LINES[1]}</span>
          </div>
        ) : null}
        <div className="sb-card-header">
          <div className="sb-card-lead">
            <span className="sb-drag-handle" data-tooltip="Drag to sort" aria-hidden="true">
              <GripVertical size={14} />
            </span>
            <div className="sb-card-title">{current.question}</div>
          </div>
          <div className="sb-card-controls sb-card-utility-fade">
            <MoveToColumnMenu
              kind="ambiguity"
              id={current.id}
              currentColumn="clarify"
            />
            {current.contextQuote ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                className="sb-icon-btn"
                onClick={() => openTranscript(current.contextQuote)}
                data-tooltip="View in transcript"
              data-tooltip-pos="top-right"
                aria-label="View in transcript"
              >
                <MessageSquareQuote size={14} strokeWidth={1.5} />
              </motion.button>
            ) : null}
          </div>
        </div>

        {current.contextQuote ? (
          <div className="sb-quote-box">&ldquo;{current.contextQuote}&rdquo;</div>
        ) : null}

        {current.canEnrich && current.suggestedQuery ? (
          <div className="sb-enrich-row">
            {!item?.enrichment ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                className={`sb-enrich-btn ${item?.enriching ? "sb-enrich-btn-radar" : ""}`}
                disabled={Boolean(item?.enriching)}
                onClick={async () => {
                  const ok = await runMonidEnrichment(
                    "ambiguity",
                    current.id,
                    current.suggestedQuery!,
                  );
                  if (ok) fireVerifyBurst();
                }}
              >
                <span className="sb-radar-icon">
                  <Globe size={12} />
                  {item?.enriching ? <span className="sb-radar-ring" /> : null}
                </span>
                <span>{item?.enriching ? "Checking live sources…" : "Verify fact"}</span>
              </motion.button>
            ) : null}
            {item?.enrichError ? (
              <span className="sb-enrich-error">
                <span>{item.enrichError}</span>
                {current.suggestedQuery ? (
                  <button
                    type="button"
                    className="sb-enrich-retry"
                    onClick={async () => {
                      const ok = await runMonidEnrichment(
                        "ambiguity",
                        current.id,
                        current.suggestedQuery!,
                      );
                      if (ok) fireVerifyBurst();
                    }}
                  >
                    Retry
                  </button>
                ) : null}
              </span>
            ) : null}
          </div>
        ) : null}

        <AnimatePresence>
          {item?.enrichment ? (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.18 }}
            >
              <MonidFactBlock enrichment={item.enrichment} />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="sb-options-col">
          {current.suggestedOptions.map((option) => (
            <motion.button
              key={option}
              type="button"
              whileTap={{ scale: 0.98 }}
              className="sb-choice-tile"
              onClick={() => resolveAmbiguity(current.id, option, "scheduled")}
            >
              <span className="sb-choice-left">
                <span className="sb-choice-circle" aria-hidden="true" />
                <span>{option}</span>
              </span>
              <ArrowRight size={14} className="sb-choice-arrow" />
            </motion.button>
          ))}
        </div>
      </article>
    </motion.div>
  );
}

export function DecisionChipView(props: DecisionInput) {
  const decision = useSortingBoardStore((s) =>
    s.decisions.find((d) => d.id === props.id),
  );
  const toggleDecision = useSortingBoardStore((s) => s.toggleDecision);
  const updateDecision = useSortingBoardStore((s) => s.updateDecision);
  const removeDecision = useSortingBoardStore((s) => s.removeDecision);

  const [editingField, setEditingField] = useState<"decision" | "rationale" | null>(null);
  const [editAnchor, setEditAnchor] = useState<HTMLElement | null>(null);

  const current = decision ?? props;
  const isLocked = current.status === "locked";

  return (
    <motion.div
      whileTap={editingField ? undefined : { scale: 0.95 }}
      className="sb-decision-pill"
      data-status={current.status}
      onClick={() => {
        if (!editingField) toggleDecision(current.id);
      }}
      data-tooltip={isLocked ? "Reopen decision" : "Lock decision"}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (!editingField && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          toggleDecision(current.id);
        }
      }}
    >
      <span className="sb-decision-top">
        <span className="sb-decision-icon">
          {isLocked ? (
            <Lock size={13} strokeWidth={1.5} />
          ) : (
            <Unlock size={13} strokeWidth={1.5} />
          )}
        </span>
        <span
          className="sb-editable-text"
          data-tooltip="Edit decision"
          onClick={(e) => {
            e.stopPropagation();
            setEditAnchor(e.currentTarget);
            setEditingField("decision");
          }}
        >
          {current.decision}
        </span>
        {editingField === "decision" ? (
          <InlineEditPopover
            anchorEl={editAnchor}
            label="Edit decision"
            initialValue={current.decision}
            onCommit={(val) => {
              const trimmed = val.trim();
              if (trimmed && trimmed !== current.decision) {
                updateDecision(current.id, { decision: trimmed });
              }
              setEditAnchor(null);
              setEditingField(null);
            }}
            onCancel={() => {
              setEditAnchor(null);
              setEditingField(null);
            }}
          />
        ) : null}
        <span className="sb-decision-status" style={{ display: "none" }}>
          {isLocked ? "Locked" : "Reopened"}
        </span>
        <button
          type="button"
          className="sb-decision-remove"
          aria-label="Remove decision"
          data-tooltip="Remove decision"
          onClick={(e) => {
            e.stopPropagation();
            removeDecision(current.id);
          }}
        >
          <X size={13} strokeWidth={1.5} />
        </button>
      </span>
      {current.rationale ? (
        <>
          <span
            className="sb-decision-rationale sb-editable-text"
            data-tooltip="Edit rationale"
            onClick={(e) => {
              e.stopPropagation();
              setEditAnchor(e.currentTarget);
              setEditingField("rationale");
            }}
          >
            {current.rationale}
          </span>
          {editingField === "rationale" ? (
            <InlineEditPopover
              anchorEl={editAnchor}
              label="Edit rationale"
              initialValue={current.rationale}
              onCommit={(val) => {
                const trimmed = val.trim();
                if (trimmed !== current.rationale) {
                  updateDecision(current.id, { rationale: trimmed });
                }
                setEditAnchor(null);
                setEditingField(null);
              }}
              onCancel={() => {
                setEditAnchor(null);
                setEditingField(null);
              }}
            />
          ) : null}
        </>
      ) : null}
    </motion.div>
  );
}

export function LiveDispatchPanelView({
  defaultFormat = "slack",
}: {
  defaultFormat?: DispatchFormat;
}) {
  const meetingTitle = useSortingBoardStore((s) => s.meetingTitle);
  const actionItems = useSortingBoardStore((s) => s.actionItems);
  const decisions = useSortingBoardStore((s) => s.decisions);
  const ambiguities = useSortingBoardStore((s) => s.ambiguities);
  const dispatchFormat = useSortingBoardStore((s) =>
    s.isHydrated ? s.dispatchFormat : defaultFormat,
  );
  const setDispatchFormat = useSortingBoardStore((s) => s.setDispatchFormat);
  const userProfile = useSortingBoardStore((s) => s.userProfile);
  const [copied, setCopied] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(e.target as Node)
      ) {
        setDownloadMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [downloadMenuOpen]);

  const keptActions = useMemo(
    () => actionItems.filter((item) => !item.dismissed),
    [actionItems],
  );
  const lockedDecisions = useMemo(
    () => decisions.filter((d) => d.status === "locked"),
    [decisions],
  );
  const reopenedDecisions = useMemo(
    () => decisions.filter((d) => d.status === "reopened"),
    [decisions],
  );

  const emailText = useMemo(() => {
    const title = meetingTitle || "Meeting Summary";
    const lines: string[] = [
      `Subject: ${title} — Action Items & Decisions`,
      "",
      "Hi team,",
      "",
      `Here is the triaged summary from ${title}:`,
      "",
    ];
    if (lockedDecisions.length > 0) {
      lines.push("Decisions:");
      for (const d of lockedDecisions) {
        lines.push(`- [LOCKED] ${d.decision} (${d.rationale})`);
      }
      lines.push("");
    }
    if (reopenedDecisions.length > 0) {
      lines.push("Reopened Items:");
      for (const d of reopenedDecisions) {
        lines.push(`- [REOPENED] ${d.decision} (${d.rationale})`);
      }
      lines.push("");
    }
    lines.push("Action Items:");
    if (keptActions.length === 0) {
      lines.push("- No action items remaining.");
    } else {
      for (const a of keptActions) {
        lines.push(`- [${a.priority}] ${a.task} — Owner: ${a.owner}, Due: ${formatDueDateLabel(a.dueDate)}`);
        if (a.enrichment) {
          lines.push(`  Verified: ${a.enrichment.fact}`);
        }
      }
    }
    const senderName = userProfile.name.trim();
    const senderRole = userProfile.role.trim();
    lines.push("", "Best,", senderName || "Sorting Board");
    if (senderName && senderRole) {
      lines.push(senderRole);
    }
    return lines.join("\n");
  }, [
    meetingTitle,
    keptActions,
    lockedDecisions,
    reopenedDecisions,
    userProfile.name,
    userProfile.role,
  ]);

  const markdownText = useMemo(() => {
    const title = meetingTitle || "Meeting Summary";
    const lines: string[] = [`# ${title}`, ""];
    if (decisions.length > 0) {
      lines.push("## Decisions");
      for (const d of decisions) {
        lines.push(`- **${d.status.toUpperCase()}**: ${d.decision} — ${d.rationale}`);
      }
      lines.push("");
    }
    lines.push("## Action Items");
    if (keptActions.length === 0) {
      lines.push("- _No action items remaining._");
    } else {
      for (const a of keptActions) {
        lines.push(`- [ ] **[${a.priority}]** ${a.task} (@${a.owner}, due ${formatDueDateLabel(a.dueDate)})`);
        if (a.enrichment) {
          lines.push(`  > **Verified:** ${a.enrichment.fact}`);
        }
      }
    }
    if (userProfile.name.trim()) {
      const roleSuffix = userProfile.role.trim() ? ` (${userProfile.role.trim()})` : "";
      lines.push("", `_Prepared by ${userProfile.name.trim()}${roleSuffix}_`);
    }
    return lines.join("\n");
  }, [meetingTitle, keptActions, decisions, userProfile.name, userProfile.role]);

  const compiledText = useMemo(() => {
    const title = meetingTitle || "Meeting Summary";
    if (dispatchFormat === "email") return emailText;
    if (dispatchFormat === "markdown") return markdownText;

    const lines: string[] = [`*${title} — Triage Dispatch*`, ""];
    if (lockedDecisions.length > 0) {
      lines.push("*Locked Decisions:*");
      for (const d of lockedDecisions) {
        lines.push(`• *${d.decision}* — ${d.rationale}`);
      }
      lines.push("");
    }
    if (reopenedDecisions.length > 0) {
      lines.push("*Reopened for Follow-up:*");
      for (const d of reopenedDecisions) {
        lines.push(`• ${d.decision} (${d.rationale})`);
      }
      lines.push("");
    }
    lines.push("*Action Items:*");
    if (keptActions.length === 0) {
      lines.push("• _None remaining_");
    } else {
      for (const a of keptActions) {
        lines.push(`• \`[${a.priority}]\` *${a.owner}*: ${a.task} _(Due: ${formatDueDateLabel(a.dueDate)})_`);
        if (a.enrichment) {
          lines.push(`  ↳ _Verified:_ ${a.enrichment.fact}`);
        }
      }
    }
    if (userProfile.name.trim()) {
      const roleSuffix = userProfile.role.trim() ? ` (${userProfile.role.trim()})` : "";
      lines.push("", `_Shared by ${userProfile.name.trim()}${roleSuffix}_`);
    }
    return lines.join("\n");
  }, [
    meetingTitle,
    dispatchFormat,
    keptActions,
    lockedDecisions,
    reopenedDecisions,
    emailText,
    markdownText,
    userProfile.name,
    userProfile.role,
  ]);

  const activeTabLabel =
    dispatchFormat === "slack"
      ? "Slack"
      : dispatchFormat === "email"
        ? "Email"
        : "Markdown";

  const unresolvedAmbiguityCount = ambiguities.filter(
    (a) => !a.resolvedOption,
  ).length;

  const handleCopy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(compiledText);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok && typeof document !== "undefined") {
      try {
        const ta = document.createElement("textarea");
        ta.value = compiledText;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      setExportNotice("Clipboard access blocked — select and copy from the preview above.");
      setTimeout(() => setExportNotice(null), 3200);
    }
  };

  const handleCalendarDownload = () => {
    const count = downloadIcs(meetingTitle, keptActions);
    setExportNotice(
      count > 0
        ? `Downloaded ${count} calendar ${count === 1 ? "reminder" : "reminders"}`
        : "No active tasks to export",
    );
    setTimeout(() => setExportNotice(null), 2600);
  };

  return (
    <div className="sb-dispatch-inner">
      <div className="sb-dispatch-top">
        <div className="sb-segmented" role="tablist">
          {(["slack", "email", "markdown"] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              role="tab"
              aria-selected={dispatchFormat === fmt}
              className={`sb-seg-btn ${dispatchFormat === fmt ? "sb-seg-btn-active" : ""}`}
              onClick={() => setDispatchFormat(fmt)}
            >
              {fmt === "slack" ? "Slack" : fmt === "email" ? "Email" : "Markdown"}
            </button>
          ))}
        </div>
      </div>

      {unresolvedAmbiguityCount > 0 ? (
        <div className="sb-dispatch-warn" role="status">
          <AlertCircle size={13} strokeWidth={1.6} />
          <span>
            {unresolvedAmbiguityCount} open{" "}
            {unresolvedAmbiguityCount === 1 ? "question" : "questions"} still
            unresolved — you can still dispatch or resolve in Organize.
          </span>
        </div>
      ) : null}

      <pre className="sb-dispatch-preview">{compiledText}</pre>

      <div className="sb-dispatch-footer">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          className="sb-copy-primary-btn"
          onClick={() => void handleCopy()}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? "Copied" : `Copy for ${activeTabLabel}`}</span>
        </motion.button>

        <div className="sb-export-grid">
          <button
            type="button"
            className="sb-export-btn"
            onClick={() => openInMail(meetingTitle, emailText)}
          >
            <Mail size={13} />
            <span>Open Mail</span>
          </button>

          <button
            type="button"
            className="sb-export-btn"
            onClick={handleCalendarDownload}
          >
            <CalendarPlus size={13} />
            <span>Calendar (.ics)</span>
          </button>

          <div className="sb-download-wrap" ref={downloadMenuRef}>
            <button
              type="button"
              className="sb-export-btn sb-export-btn-full"
              aria-haspopup="menu"
              aria-expanded={downloadMenuOpen}
              onClick={() => setDownloadMenuOpen((v) => !v)}
            >
              <Download size={13} />
              <span>Download</span>
              <ChevronDown size={12} />
            </button>

            {downloadMenuOpen ? (
              <div className="sb-download-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="sb-download-item"
                  onClick={() => {
                    downloadMarkdown(meetingTitle, markdownText);
                    setDownloadMenuOpen(false);
                  }}
                >
                  Export .md
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="sb-download-item"
                  onClick={() => {
                    downloadCsv(meetingTitle, keptActions);
                    setDownloadMenuOpen(false);
                  }}
                >
                  Export .csv
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {exportNotice ? (
          <div className="sb-export-notice" role="status">
            {exportNotice}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const KANBAN_COLUMNS: Array<{
  id: BoardColumn;
  title: string;
  dotColor: string;
  pillBg: string;
  pillText: string;
  emptyText: string;
}> = [
  {
    id: "clarify",
    title: "Needs Clarification",
    dotColor: "#D97706",
    pillBg: "#FEF3C7",
    pillText: "#B45309",
    emptyText: "Drop vague or unassigned items here",
  },
  {
    id: "urgent",
    title: "Do Now (P0)",
    dotColor: "#DC2626",
    pillBg: "#FEE2E2",
    pillText: "#B91C1C",
    emptyText: "All quiet — drop urgent P0s here",
  },
  {
    id: "scheduled",
    title: "Scheduled (P1/P2)",
    dotColor: "#4A7C9B",
    pillBg: "#EBF3F8",
    pillText: "#355C74",
    emptyText: "Drag standard P1/P2 tasks here",
  },
];

export interface SortingBoardProps {
  headerData?: {
    meetingTitle: string;
    participants: string[];
    noiseFilteredCount: number;
  };
  actionItemsData: ActionItemInput[];
  ambiguitiesData: AmbiguityInput[];
  decisionsData: DecisionInput[];
  defaultFormat?: DispatchFormat;
  headerNode: ReactNode;
  actionItemNodes: ReactNode;
  ambiguityNodes: ReactNode;
  decisionNodes: ReactNode;
  dispatchNode: ReactNode;
}

export function SortingBoardView({
  headerData,
  actionItemsData,
  ambiguitiesData,
  decisionsData,
  defaultFormat,
  headerNode,
  decisionNodes,
  dispatchNode,
}: SortingBoardProps) {
  const hydrateBoard = useSortingBoardStore((s) => s.hydrateBoard);
  const storeActions = useSortingBoardStore((s) => s.actionItems);
  const storeAmbiguities = useSortingBoardStore((s) => s.ambiguities);
  const storeDecisions = useSortingBoardStore((s) => s.decisions);
  const participantFilter = useSortingBoardStore((s) => s.participantFilter);
  const moveCardToColumn = useSortingBoardStore((s) => s.moveCardToColumn);
  const addActionItem = useSortingBoardStore((s) => s.addActionItem);
  const addDecision = useSortingBoardStore((s) => s.addDecision);
  const workspaceMode = useSortingBoardStore((s) => s.workspaceMode);
  const setWorkspaceMode = useSortingBoardStore((s) => s.setWorkspaceMode);
  const dispatchOpen = useSortingBoardStore((s) => s.dispatchOpen);
  const setDispatchOpen = useSortingBoardStore((s) => s.setDispatchOpen);
  const lastDismissed = useSortingBoardStore((s) => s.lastDismissed);
  const undoDismiss = useSortingBoardStore((s) => s.undoDismiss);
  const clearUndoToast = useSortingBoardStore((s) => s.clearUndoToast);

  const [dragOverColumn, setDragOverColumn] = useState<BoardColumn | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    column: BoardColumn;
    targetId: string;
    position: "before" | "after";
  } | null>(null);
  const [addingColumn, setAddingColumn] = useState<BoardColumn | null>(null);
  const [newCardText, setNewCardText] = useState("");
  const [addingDecision, setAddingDecision] = useState(false);
  const [newDecisionText, setNewDecisionText] = useState("");
  const [showAllDecisions, setShowAllDecisions] = useState(false);
  const dispatchDrawerRef = useRef<HTMLElement | null>(null);

  useFocusTrap(dispatchOpen, dispatchDrawerRef);

  useEffect(() => {
    if (!headerData) return;
    hydrateBoard({
      meetingTitle: headerData.meetingTitle,
      participants: headerData.participants,
      noiseFilteredCount: headerData.noiseFilteredCount,
      actionItems: actionItemsData,
      ambiguities: ambiguitiesData,
      decisions: decisionsData,
      defaultFormat,
    });
  }, [
    headerData,
    actionItemsData,
    ambiguitiesData,
    decisionsData,
    defaultFormat,
    hydrateBoard,
  ]);

  const activeDecisionsCount = storeDecisions.length || decisionsData.length;

  function handleColumnDrop(
    e: DragEvent<HTMLElement>,
    column: BoardColumn,
    targetId?: string,
    position?: "before" | "after",
  ) {
    e.preventDefault();
    setDragOverColumn(null);
    setDropTarget(null);
    const raw = e.dataTransfer.getData("application/x-sorting-card");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { kind: "action" | "ambiguity"; id: string };
      if (parsed.id && (parsed.kind === "action" || parsed.kind === "ambiguity")) {
        moveCardToColumn(parsed.kind, parsed.id, column, targetId, position);
      }
    } catch {
      // Ignore malformed drag payload.
    }
  }

  return (
    <div className="sb-board">
      {headerNode}

      <AnimatePresence mode="wait">
        {workspaceMode === "swift-deal" ? (
          <motion.div
            key="swift-deal-view"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.2 }}
          >
            <SwiftDealTable />
          </motion.div>
        ) : workspaceMode === "schedule" ? (
          <motion.div
            key="schedule-view"
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.2 }}
          >
            <PriorityTimeline />
          </motion.div>
        ) : (
          <motion.div
            key="kanban-view"
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 18 }}
            transition={{ duration: 0.2 }}
            className="sb-kanban-stack"
          >
            <section className="sb-decisions-strip" aria-label="Decisions">
        <div className="sb-section-head">
          <h2 className="sb-section-title">Decisions</h2>
          <span className="sb-count-badge">{activeDecisionsCount}</span>
          {storeDecisions.length > 4 ? (
            <button
              type="button"
              className="sb-decisions-toggle"
              onClick={() => setShowAllDecisions((v) => !v)}
            >
              {showAllDecisions
                ? "Show less"
                : `Show all (${storeDecisions.length})`}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setWorkspaceMode("schedule")}
            className="sb-schedule-handoff"
          >
            <span>Schedule week</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
        <div className="sb-decisions-row">
          {storeDecisions.length > 0
            ? (showAllDecisions ? storeDecisions : storeDecisions.slice(0, 4)).map((d) => (
                <DecisionChipView
                  key={d.id}
                  id={d.id}
                  decision={d.decision}
                  rationale={d.rationale}
                  status={d.status}
                />
              ))
            : decisionNodes}

          {addingDecision ? (
            <div className="sb-decision-add-form">
              <input
                type="text"
                autoFocus
                className="sb-inline-input sb-inline-decision-add"
                placeholder="Lock a decision…"
                value={newDecisionText}
                onChange={(e) => setNewDecisionText(e.target.value)}
                onBlur={() => {
                  if (newDecisionText.trim()) addDecision(newDecisionText);
                  setNewDecisionText("");
                  setAddingDecision(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (newDecisionText.trim()) addDecision(newDecisionText);
                    setNewDecisionText("");
                    setAddingDecision(false);
                  } else if (e.key === "Escape") {
                    setNewDecisionText("");
                    setAddingDecision(false);
                  }
                }}
              />
            </div>
          ) : (
            <button
              type="button"
              className="sb-add-decision-pill"
              onClick={() => setAddingDecision(true)}
            >
              <Plus size={12} />
              <span>Add decision</span>
            </button>
          )}
        </div>
      </section>

      <div className="sb-kanban-grid">
        {KANBAN_COLUMNS.map((col) => {
          const colAmbiguities =
            col.id === "clarify"
              ? storeAmbiguities.filter((a) => !a.resolvedOption)
              : [];
          const colActions = storeActions.filter(
            (a) =>
              !a.dismissed &&
              a.column === col.id &&
              (!participantFilter || a.owner === participantFilter),
          );
          const count = colAmbiguities.length + colActions.length;
          const isOver = dragOverColumn === col.id;
          const clarifyCleared =
            col.id === "clarify" &&
            storeAmbiguities.length > 0 &&
            count === 0;

          return (
            <section
              key={col.id}
              className={`sb-kanban-col ${isOver ? "sb-kanban-col-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverColumn !== col.id) setDragOverColumn(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  if (dragOverColumn === col.id) setDragOverColumn(null);
                  if (dropTarget?.column === col.id) setDropTarget(null);
                }
              }}
              onDrop={(e) => handleColumnDrop(e, col.id)}
            >
              <div className="sb-kanban-col-head">
                <h2 className="sb-kanban-col-title">
                  <span>{col.title}</span>
                  <span className="sb-count-badge">{count}</span>
                </h2>
              </div>

              <div className="sb-kanban-col-body">
                {clarifyCleared ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="sb-resolved-banner"
                    role="status"
                  >
                    <Check size={14} />
                    <span>All ambiguities cleared</span>
                  </motion.div>
                ) : (
                  <>
                    <AnimatePresence mode="popLayout">
                      {colAmbiguities.map((amb) => {
                        const isBefore =
                          dropTarget?.column === col.id &&
                          dropTarget.targetId === amb.id &&
                          dropTarget.position === "before";
                        const isAfter =
                          dropTarget?.column === col.id &&
                          dropTarget.targetId === amb.id &&
                          dropTarget.position === "after";
                        return (
                          <div
                            key={amb.id}
                            className={`sb-reorder-slot ${
                              isBefore ? "sb-drop-line-before" : ""
                            } ${isAfter ? "sb-drop-line-after" : ""}`}
                            onDragOver={(e) => {
                              e.preventDefault();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const pos =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              if (dragOverColumn !== col.id) {
                                setDragOverColumn(col.id);
                              }
                              if (
                                dropTarget?.column !== col.id ||
                                dropTarget?.targetId !== amb.id ||
                                dropTarget?.position !== pos
                              ) {
                                setDropTarget({
                                  column: col.id,
                                  targetId: amb.id,
                                  position: pos,
                                });
                              }
                            }}
                            onDrop={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const pos =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              handleColumnDrop(e, col.id, amb.id, pos);
                            }}
                          >
                            <AmbiguityResolverView
                              id={amb.id}
                              question={amb.question}
                              contextQuote={amb.contextQuote}
                              suggestedOptions={amb.suggestedOptions}
                              canEnrich={amb.canEnrich}
                              suggestedQuery={amb.suggestedQuery}
                            />
                          </div>
                        );
                      })}

                      {colActions.map((act) => {
                        const isBefore =
                          dropTarget?.column === col.id &&
                          dropTarget.targetId === act.id &&
                          dropTarget.position === "before";
                        const isAfter =
                          dropTarget?.column === col.id &&
                          dropTarget.targetId === act.id &&
                          dropTarget.position === "after";
                        return (
                          <div
                            key={act.id}
                            className={`sb-reorder-slot ${
                              isBefore ? "sb-drop-line-before" : ""
                            } ${isAfter ? "sb-drop-line-after" : ""}`}
                            onDragOver={(e) => {
                              e.preventDefault();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const pos =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              if (dragOverColumn !== col.id) {
                                setDragOverColumn(col.id);
                              }
                              if (
                                dropTarget?.column !== col.id ||
                                dropTarget?.targetId !== act.id ||
                                dropTarget?.position !== pos
                              ) {
                                setDropTarget({
                                  column: col.id,
                                  targetId: act.id,
                                  position: pos,
                                });
                              }
                            }}
                            onDrop={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const pos =
                                e.clientY < rect.top + rect.height / 2
                                  ? "before"
                                  : "after";
                              handleColumnDrop(e, col.id, act.id, pos);
                            }}
                          >
                            <ActionItemCardView
                              id={act.id}
                              task={act.task}
                              owner={act.owner}
                              dueDate={act.dueDate}
                              priority={act.priority}
                              sourceQuote={act.sourceQuote}
                              canEnrich={act.canEnrich}
                              suggestedQuery={act.suggestedQuery}
                              fromAmbiguityId={act.fromAmbiguityId}
                            />
                          </div>
                        );
                      })}
                    </AnimatePresence>

                    {count === 0 && addingColumn !== col.id ? (
                      col.id === "urgent" ? (
                        <div className="sb-col-empty-urgent">
                          <span className="sb-empty-flame-badge">
                            <Flame size={16} />
                          </span>
                          <span>{col.emptyText}</span>
                        </div>
                      ) : (
                        <div className="sb-col-empty">{col.emptyText}</div>
                      )
                    ) : null}

                    {addingColumn === col.id ? (
                      <div className="sb-add-card-box">
                        <textarea
                          autoFocus
                          rows={2}
                          className="sb-inline-input sb-inline-textarea"
                          placeholder="Describe the task… (Enter to add)"
                          value={newCardText}
                          onChange={(e) => setNewCardText(e.target.value)}
                          onBlur={() => {
                            if (newCardText.trim()) addActionItem(col.id, newCardText);
                            setNewCardText("");
                            setAddingColumn(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              if (newCardText.trim()) addActionItem(col.id, newCardText);
                              setNewCardText("");
                              setAddingColumn(null);
                            } else if (e.key === "Escape") {
                              setNewCardText("");
                              setAddingColumn(null);
                            }
                          }}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="sb-add-card-btn"
                        onClick={() => {
                          setNewCardText("");
                          setAddingColumn(col.id);
                        }}
                      >
                        <Plus size={13} />
                        <span>Add card</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dispatchOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="sb-drawer-backdrop"
            onClick={() => setDispatchOpen(false)}
            role="presentation"
          >
            <motion.aside
              ref={dispatchDrawerRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              className="sb-drawer"
              onClick={(e) => e.stopPropagation()}
              aria-label="Live Dispatch Drawer"
            >
              <div className="sb-drawer-header">
                <span className="sb-drawer-title">Live Dispatch</span>
                <button
                  type="button"
                  className="sb-icon-btn"
                  onClick={() => setDispatchOpen(false)}
                  aria-label="Close dispatch drawer"
                >
                  <X size={16} />
                </button>
              </div>
              {dispatchNode}
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {lastDismissed ? (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 400, damping: 26 }}
            className="sb-undo-toast"
            role="status"
          >
            <span className="sb-undo-toast-text">
              Dismissed &ldquo;{lastDismissed.task}&rdquo;
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              className="sb-undo-btn"
              onClick={() => undoDismiss(lastDismissed.id)}
            >
              Undo
            </motion.button>
            <button
              type="button"
              className="sb-toast-close"
              onClick={clearUndoToast}
              aria-label="Close toast"
            >
              <X size={14} />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
