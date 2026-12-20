"use client";

import { InlineEditPopover } from "@/components/InlineEditPopover";
import { downloadIcs } from "@/lib/export";
import {
  getTimelineWeek,
  mapDueDateToBucket,
  sortActionItemsByPriority,
  toDateKey,
  type TimelineDayBucket,
} from "@/lib/timeline";
import {
  useSortingBoardStore,
  type ActionItemState,
  type Priority,
} from "@/store/sorting-board-store";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Lock,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from "react";

const AVATAR_TONES = [
  { bg: "#FDF3EF", text: "#C85A32" },
  { bg: "#EEF5F1", text: "#2D6A4F" },
  { bg: "#F4EFE6", text: "#7A5B2B" },
  { bg: "#EFECE6", text: "#4F4D47" },
];

function getAvatarTone(owner: string) {
  let hash = 0;
  for (let i = 0; i < owner.length; i += 1) {
    hash = (hash * 31 + owner.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getPriorityStripeColor(priority: Priority): string {
  if (priority === "P0") return "#DC2626";
  if (priority === "P1") return "#EAB308";
  return "#D6D3CD";
}

function formatRangeLabel(buckets: TimelineDayBucket[]): string {
  if (buckets.length === 0) return "";
  const first = buckets[0].date;
  const last = buckets[buckets.length - 1].date;
  const fmt = (d: Date, withYear: boolean) =>
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      ...(withYear ? { year: "numeric" } : {}),
    }).format(d);
  const currentYear = new Date().getFullYear();
  const showYear =
    first.getFullYear() !== currentYear || last.getFullYear() !== currentYear;
  return `${fmt(first, first.getFullYear() !== last.getFullYear())} – ${fmt(last, showYear)}`;
}

interface TimelineCardProps {
  item: ActionItemState;
  currentBucketId: string;
  buckets: TimelineDayBucket[];
  isReadOnly?: boolean;
  onCyclePriority: (id: string) => void;
  onSchedule: (id: string, dueDate: string) => void;
  onUpdateTask: (id: string, task: string) => void;
}

function TimelineCard({
  item,
  currentBucketId,
  buckets,
  isReadOnly = false,
  onCyclePriority,
  onSchedule,
  onUpdateTask,
}: TimelineCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [editAnchor, setEditAnchor] = useState<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  const ownerName = item.owner?.trim() || "Unassigned";
  const tone = getAvatarTone(ownerName);
  const initial = ownerName.charAt(0).toUpperCase();
  const todayIso = useMemo(() => toDateKey(new Date()), []);

  function handleDragStart(e: DragEvent<HTMLDivElement>) {
    if (isReadOnly) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData(
      "application/x-timeline-card",
      JSON.stringify({ id: item.id }),
    );
    e.dataTransfer.effectAllowed = "move";
    setIsDragging(true);
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: isDragging ? 0.55 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.18 }}
    >
      <div
        draggable={!editAnchor && !isReadOnly}
        onDragStart={handleDragStart}
        onDragEnd={() => setIsDragging(false)}
        className={`sb-tl-card ${isReadOnly ? "sb-tl-card-readonly" : ""}`}
        style={{
          borderLeftWidth: "3px",
          borderLeftColor: getPriorityStripeColor(item.priority),
        }}
      >
        <div className="sb-tl-card-top">
          {isReadOnly ? (
            <Lock
              size={11}
              strokeWidth={1.6}
              aria-hidden="true"
              className="sb-tl-readonly-lock"
            />
          ) : (
            <GripVertical
              size={13}
              strokeWidth={1.5}
              aria-hidden="true"
              className="sb-tl-grip"
            />
          )}

          <p
            className={`sb-tl-card-task ${
              isReadOnly ? "" : "sb-editable-text"
            }`}
            data-tooltip={
              isReadOnly ? "Past tasks are read-only" : "Click to edit task"
            }
            onClick={(e) => {
              if (isReadOnly) return;
              setEditAnchor(e.currentTarget);
            }}
          >
            {item.task}
          </p>
          {editAnchor && !isReadOnly ? (
            <InlineEditPopover
              anchorEl={editAnchor}
              label="Edit task"
              initialValue={item.task}
              onCommit={(val) => {
                const trimmed = val.trim();
                if (trimmed && trimmed !== item.task) {
                  onUpdateTask(item.id, trimmed);
                }
                setEditAnchor(null);
              }}
              onCancel={() => setEditAnchor(null)}
            />
          ) : null}
        </div>

        <div className="sb-tl-card-foot">
          <div className="sb-tl-owner">
            <span
              aria-hidden="true"
              className="sb-tl-avatar"
              style={{ backgroundColor: tone.bg, color: tone.text }}
            >
              {initial}
            </span>
            <span className="sb-tl-owner-name">{ownerName}</span>
          </div>

          <div className="sb-tl-card-actions">
            <motion.button
              type="button"
              disabled={isReadOnly}
              whileTap={isReadOnly ? undefined : { scale: 0.92 }}
              onClick={() => {
                if (!isReadOnly) onCyclePriority(item.id);
              }}
              data-tooltip={
                isReadOnly
                  ? "Past tasks are read-only"
                  : "Cycle priority"
              }
              aria-label={`Priority ${item.priority}`}
              className="sb-priority-toggle"
            >
              <span className={`sb-priority-dot sb-dot-${item.priority}`} />
              <span>{item.priority}</span>
            </motion.button>

            {!isReadOnly ? (
              <div className="sb-tl-menu-wrap" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label="Move to day"
                  aria-expanded={menuOpen}
                  data-tooltip="Move to day"
                  className="sb-tl-move-btn"
                >
                  <Calendar size={13} strokeWidth={1.5} />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    aria-label="Schedule for day"
                    className="sb-tl-menu"
                  >
                    <div className="sb-tl-menu-label">Move to day</div>
                    {buckets.map((bucket) => {
                      const active = currentBucketId === bucket.id;
                      return (
                        <button
                          key={bucket.id}
                          type="button"
                          role="menuitem"
                          disabled={bucket.isPast}
                          onClick={() => {
                            if (bucket.isPast) return;
                            onSchedule(item.id, bucket.dueDateValue);
                            setMenuOpen(false);
                          }}
                          className={`sb-tl-menu-item ${
                            active ? "sb-tl-menu-item-active" : ""
                          } ${bucket.isPast ? "sb-tl-menu-item-disabled" : ""}`}
                        >
                          <span>{bucket.dayName}</span>
                          <span className="sb-tl-menu-date">
                            {bucket.isPast
                              ? "Past"
                              : bucket.shortDate.split(" • ")[1]}
                          </span>
                        </button>
                      );
                    })}
                    <div className="sb-tl-menu-divider" />
                    <label className="sb-tl-date-picker-label">
                      <span>Pick any future date</span>
                      <input
                        type="date"
                        min={todayIso}
                        className="sb-tl-date-input"
                        onChange={(e) => {
                          if (e.target.value && e.target.value >= todayIso) {
                            onSchedule(item.id, e.target.value);
                            setMenuOpen(false);
                          }
                        }}
                      />
                    </label>
                    <div className="sb-tl-menu-divider" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSchedule(item.id, "TBD");
                        setMenuOpen(false);
                      }}
                      className={`sb-tl-menu-item ${
                        currentBucketId === "unscheduled"
                          ? "sb-tl-menu-item-active"
                          : ""
                      }`}
                    >
                      <span>Unscheduled (TBD)</span>
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function PriorityTimeline() {
  const actionItems = useSortingBoardStore((s) => s.actionItems);
  const meetingTitle = useSortingBoardStore((s) => s.meetingTitle);
  const participantFilter = useSortingBoardStore((s) => s.participantFilter);
  const updateActionItem = useSortingBoardStore((s) => s.updateActionItem);
  const cyclePriority = useSortingBoardStore((s) => s.cyclePriority);
  const timelineIncludeSat = useSortingBoardStore((s) => s.timelineIncludeSat);
  const timelineIncludeSun = useSortingBoardStore((s) => s.timelineIncludeSun);
  const setTimelineWeekend = useSortingBoardStore((s) => s.setTimelineWeekend);

  const [weekWindow, setWeekWindow] = useState({ start: -2, end: 3 });
  const [visibleWeekOffset, setVisibleWeekOffset] = useState(0);
  const [colWidth, setColWidth] = useState(210);
  const [dragOverBucket, setDragOverBucket] = useState<string | null>(null);
  const [icsDownloaded, setIcsDownloaded] = useState(false);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const initialScrolledRef = useRef(false);
  const pendingPrependPxRef = useRef(0);
  const prevColWidthRef = useRef(210);

  const daysPerWeek =
    5 + (timelineIncludeSat ? 1 : 0) + (timelineIncludeSun ? 1 : 0);

  const buckets = useMemo(
    () =>
      getTimelineWeek({
        weekOffset: weekWindow.start,
        weekCount: weekWindow.end - weekWindow.start + 1,
        includeSat: timelineIncludeSat,
        includeSun: timelineIncludeSun,
      }),
    [weekWindow.start, weekWindow.end, timelineIncludeSat, timelineIncludeSun],
  );

  // Compute column width from container width so an exact integer number of full days fit (zero half-cut days)
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;

    const updateColWidth = () => {
      const w = el.clientWidth;
      if (w <= 0) return;
      const visibleCols = Math.max(1, Math.floor(w / 200));
      const nextColWidth = w / visibleCols;
      setColWidth((prev) =>
        Math.abs(prev - nextColWidth) > 0.5 ? nextColWidth : prev,
      );
    };

    updateColWidth();
    const ro = new ResizeObserver(updateColWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Scroll to current week (offset 0) on initial mount
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el || initialScrolledRef.current || colWidth <= 0) return;
    const zeroWeekIdx = (0 - weekWindow.start) * daysPerWeek;
    el.scrollLeft = zeroWeekIdx * colWidth;
    initialScrolledRef.current = true;
    prevColWidthRef.current = colWidth;
  }, [colWidth, daysPerWeek, weekWindow.start]);

  // Preserve snapped day alignment when column width changes on resize
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el || !initialScrolledRef.current) return;
    const prevW = prevColWidthRef.current;
    if (prevW > 0 && Math.abs(prevW - colWidth) > 0.5) {
      const snappedDayIdx = Math.round(el.scrollLeft / prevW);
      el.scrollLeft = snappedDayIdx * colWidth;
    }
    prevColWidthRef.current = colWidth;
  }, [colWidth]);

  // Compensate scrollLeft seamlessly when prepending weeks on the left
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el || pendingPrependPxRef.current === 0) return;
    el.scrollLeft += pendingPrependPxRef.current;
    pendingPrependPxRef.current = 0;
  }, [weekWindow.start]);

  const visibleWeekBuckets = useMemo(() => {
    const startIdx = (visibleWeekOffset - weekWindow.start) * daysPerWeek;
    if (startIdx < 0 || startIdx >= buckets.length) {
      return buckets.slice(0, daysPerWeek);
    }
    return buckets.slice(startIdx, startIdx + daysPerWeek);
  }, [buckets, visibleWeekOffset, weekWindow.start, daysPerWeek]);

  const rangeLabel = useMemo(
    () => formatRangeLabel(visibleWeekBuckets),
    [visibleWeekBuckets],
  );

  const activeItems = useMemo(
    () =>
      actionItems.filter((item) => {
        if (item.dismissed) return false;
        if (
          participantFilter &&
          participantFilter !== "All" &&
          item.owner.toLowerCase() !== participantFilter.toLowerCase()
        ) {
          return false;
        }
        return true;
      }),
    [actionItems, participantFilter],
  );

  const groupedItems = useMemo(() => {
    const map: Record<string, ActionItemState[]> = { unscheduled: [] };
    for (const bucket of buckets) {
      map[bucket.id] = [];
    }

    for (const item of activeItems) {
      const targetId = mapDueDateToBucket(
        item.dueDate,
        buckets,
        visibleWeekOffset,
      );
      if (targetId === "other-window") {
        continue;
      }
      if (map[targetId]) {
        map[targetId].push(item);
      } else {
        map.unscheduled.push(item);
      }
    }

    for (const key of Object.keys(map)) {
      map[key] = sortActionItemsByPriority(map[key]);
    }
    return map;
  }, [activeItems, buckets, visibleWeekOffset]);

  const unscheduledItems = groupedItems.unscheduled ?? [];
  const scheduledCount = activeItems.length - unscheduledItems.length;

  function handleDrop(
    e: DragEvent<HTMLElement>,
    dueDateValue: string,
    isPast = false,
  ) {
    e.preventDefault();
    setDragOverBucket(null);
    if (isPast) return;
    const raw = e.dataTransfer.getData("application/x-timeline-card");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { id?: string };
      if (parsed.id) {
        updateActionItem(parsed.id, { dueDate: dueDateValue });
      }
    } catch {
      // Ignore malformed drag payloads.
    }
  }

  function handleExportIcs() {
    downloadIcs(meetingTitle || "Meeting Triage", activeItems);
    setIcsDownloaded(true);
    setTimeout(() => setIcsDownloaded(false), 2200);
  }

  function handleGridScroll() {
    const el = gridRef.current;
    if (!el || colWidth <= 0) return;

    const scrollLeft = el.scrollLeft;
    const maxScroll = el.scrollWidth - el.clientWidth;

    // Determine which week occupies the center of the visible viewport
    const centerDayIdx = Math.min(
      buckets.length - 1,
      Math.max(0, Math.floor((scrollLeft + el.clientWidth / 2) / colWidth)),
    );
    const nextVisibleWeek =
      weekWindow.start + Math.floor(centerDayIdx / daysPerWeek);
    if (nextVisibleWeek !== visibleWeekOffset) {
      setVisibleWeekOffset(nextVisibleWeek);
    }

    // Infinite append on right edge
    if (maxScroll - scrollLeft < daysPerWeek * colWidth) {
      setWeekWindow((prev) => ({ ...prev, end: prev.end + 2 }));
    }

    // Infinite prepend on left edge (compensated in useLayoutEffect)
    if (scrollLeft < daysPerWeek * colWidth && pendingPrependPxRef.current === 0) {
      pendingPrependPxRef.current = 2 * daysPerWeek * colWidth;
      setWeekWindow((prev) => ({ ...prev, start: prev.start - 2 }));
    }
  }

  function scrollByWeeks(delta: number) {
    const el = gridRef.current;
    if (!el || colWidth <= 0) return;
    const targetWeekOffset = visibleWeekOffset + delta;
    const targetDayIdx = (targetWeekOffset - weekWindow.start) * daysPerWeek;
    if (targetDayIdx >= 0 && targetDayIdx < buckets.length) {
      el.scrollTo({
        left: targetDayIdx * colWidth,
        behavior: "smooth",
      });
    } else {
      el.scrollBy({
        left: delta * daysPerWeek * colWidth,
        behavior: "smooth",
      });
    }
  }

  function scrollToThisWeek() {
    const el = gridRef.current;
    if (!el) return;
    if (0 > weekWindow.start && 0 < weekWindow.end) {
      el.scrollTo({
        left: (0 - weekWindow.start) * daysPerWeek * colWidth,
        behavior: "smooth",
      });
    } else {
      initialScrolledRef.current = false;
      setWeekWindow({ start: -2, end: 3 });
      setVisibleWeekOffset(0);
    }
  }

  return (
    <section className="sb-tl-root" aria-label="Weekly Priority Timeline">
      <div className="sb-tl-header">
        <div>
          <h2 className="sb-tl-title">Weekly Priority Timeline</h2>
          <p className="sb-tl-meta">
            {scheduledCount} scheduled • {unscheduledItems.length} unscheduled
          </p>
        </div>

        <div className="sb-tl-header-actions">
          {/* Individual Saturday / Sunday toggles */}
          <div
            className="sb-tl-weekends"
            role="group"
            aria-label="Include weekend days"
          >
            <button
              type="button"
              aria-pressed={timelineIncludeSat}
              onClick={() => setTimelineWeekend("sat", !timelineIncludeSat)}
              data-tooltip={
                timelineIncludeSat ? "Exclude Saturday" : "Include Saturday"
              }
              data-tooltip-pos="bottom"
              className={`sb-tl-weekend-btn ${
                timelineIncludeSat ? "sb-tl-weekend-active" : ""
              }`}
            >
              Sat
            </button>
            <button
              type="button"
              aria-pressed={timelineIncludeSun}
              onClick={() => setTimelineWeekend("sun", !timelineIncludeSun)}
              data-tooltip={
                timelineIncludeSun ? "Exclude Sunday" : "Include Sunday"
              }
              data-tooltip-pos="bottom"
              className={`sb-tl-weekend-btn ${
                timelineIncludeSun ? "sb-tl-weekend-active" : ""
              }`}
            >
              Sun
            </button>
          </div>

          {/* Infinite backward/forward week navigation */}
          <div className="sb-tl-nav" aria-label="Week navigation">
            {visibleWeekOffset !== 0 ? (
              <button
                type="button"
                onClick={scrollToThisWeek}
                data-tooltip="Jump back to this week"
                data-tooltip-pos="bottom"
                className="sb-tl-today-btn"
              >
                This week
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => scrollByWeeks(-1)}
              aria-label="Previous week"
              data-tooltip="Previous week"
              data-tooltip-pos="bottom"
              className="sb-tl-nav-btn"
            >
              <ChevronLeft size={14} strokeWidth={1.6} />
            </button>

            <span className="sb-tl-range">{rangeLabel}</span>

            <button
              type="button"
              onClick={() => scrollByWeeks(1)}
              aria-label="Next week"
              data-tooltip="Next week"
              data-tooltip-pos="bottom"
              className="sb-tl-nav-btn"
            >
              <ChevronRight size={14} strokeWidth={1.6} />
            </button>
          </div>

          <div className="sb-tooltip-wrap">
            <button
              type="button"
              onClick={handleExportIcs}
              disabled={activeItems.length === 0}
              data-tooltip={
                activeItems.length === 0
                  ? undefined
                  : "Download .ics calendar reminders"
              }
              data-tooltip-pos="bottom-right"
              className="sb-tl-ics-btn"
            >
              {icsDownloaded ? (
                <>
                  <Check size={14} strokeWidth={1.6} className="sb-tl-ics-ok" />
                  <span>Exported .ics</span>
                </>
              ) : (
                <>
                  <CalendarPlus size={14} strokeWidth={1.5} />
                  <span>Export .ics</span>
                </>
              )}
            </button>
            {activeItems.length === 0 ? (
              <span
                className="sb-disabled-tip sb-disabled-tip-right"
                role="tooltip"
              >
                Keep or add an action item to export .ics
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Left Unscheduled sidebar + horizontally scrollable multi-week timeline */}
      <div className="sb-tl-layout">
        <aside
          aria-label="Unscheduled tasks"
          onDragOver={(e) => {
            e.preventDefault();
            if (dragOverBucket !== "unscheduled") setDragOverBucket("unscheduled");
          }}
          onDragLeave={(e) => {
            if (
              !e.currentTarget.contains(e.relatedTarget as Node) &&
              dragOverBucket === "unscheduled"
            ) {
              setDragOverBucket(null);
            }
          }}
          onDrop={(e) => handleDrop(e, "TBD", false)}
          className={`sb-tl-sidebar ${
            dragOverBucket === "unscheduled" ? "sb-tl-drop-active" : ""
          }`}
        >
          <div className="sb-tl-col-head">
            <span className="sb-tl-day-name">
              Unscheduled
              <span className="sb-tl-col-count">{unscheduledItems.length}</span>
            </span>
            <span className="sb-tl-tbd-tag">TBD</span>
          </div>

          <div className="sb-tl-card-list">
            <AnimatePresence mode="popLayout">
              {unscheduledItems.length > 0 ? (
                unscheduledItems.map((item) => (
                  <TimelineCard
                    key={item.id}
                    item={item}
                    currentBucketId="unscheduled"
                    buckets={visibleWeekBuckets}
                    onCyclePriority={cyclePriority}
                    onSchedule={(id, dueDate) =>
                      updateActionItem(id, { dueDate })
                    }
                    onUpdateTask={(id, task) => updateActionItem(id, { task })}
                  />
                ))
              ) : (
                <div className="sb-tl-empty">All tasks scheduled</div>
              )}
            </AnimatePresence>
          </div>
        </aside>

        <div
          ref={gridRef}
          onScroll={handleGridScroll}
          style={{ "--sb-tl-col-w": `${colWidth}px` } as CSSProperties}
          className="sb-tl-grid sb-tl-grid-scroll"
        >
          {buckets.map((bucket) => {
            const items = groupedItems[bucket.id] ?? [];
            const isOver = !bucket.isPast && dragOverBucket === bucket.id;

            return (
              <div
                key={bucket.id}
                aria-label={`${bucket.dayName} ${bucket.shortDate}`}
                onDragOver={(e) => {
                  if (bucket.isPast) return;
                  e.preventDefault();
                  if (dragOverBucket !== bucket.id) setDragOverBucket(bucket.id);
                }}
                onDragLeave={(e) => {
                  if (
                    !e.currentTarget.contains(e.relatedTarget as Node) &&
                    dragOverBucket === bucket.id
                  ) {
                    setDragOverBucket(null);
                  }
                }}
                onDrop={(e) => handleDrop(e, bucket.dueDateValue, bucket.isPast)}
                className={`sb-tl-day-col ${
                  bucket.isWeekStart ? "sb-tl-week-start" : ""
                } ${bucket.isPast ? "sb-tl-day-past" : ""} ${
                  isOver ? "sb-tl-drop-active" : ""
                }`}
              >
                <div
                  className={`sb-tl-col-head ${
                    bucket.isToday ? "sb-tl-col-head-today" : ""
                  }`}
                >
                  <div className="sb-tl-day-row">
                    <span
                      className={`sb-tl-day-name ${
                        bucket.isToday ? "sb-tl-day-today" : ""
                      }`}
                    >
                      {bucket.dayName}
                    </span>
                    <span className="sb-tl-col-count">{items.length}</span>
                  </div>
                  <div className="sb-tl-day-date">
                    {bucket.shortDate}
                    {bucket.isPast ? " • Past" : ""}
                  </div>
                </div>

                <div className="sb-tl-card-list">
                  <AnimatePresence mode="popLayout">
                    {items.length > 0 ? (
                      items.map((item) => (
                        <TimelineCard
                          key={item.id}
                          item={item}
                          currentBucketId={bucket.id}
                          buckets={visibleWeekBuckets}
                          isReadOnly={bucket.isPast}
                          onCyclePriority={cyclePriority}
                          onSchedule={(id, dueDate) =>
                            updateActionItem(id, { dueDate })
                          }
                          onUpdateTask={(id, task) =>
                            updateActionItem(id, { task })
                          }
                        />
                      ))
                    ) : (
                      <div
                        className={`sb-tl-empty ${
                          isOver ? "sb-tl-empty-over" : ""
                        }`}
                      >
                        {bucket.isPast
                          ? "Past day"
                          : isOver
                            ? "Drop to schedule"
                            : "Drop task here"}
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
