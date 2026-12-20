import type { ActionItemState, Priority } from "@/store/sorting-board-store";

export interface TimelineDayBucket {
  id: string;
  dayName: string;
  shortDate: string;
  dueDateValue: string;
  isToday: boolean;
  isPast: boolean;
  isWeekStart: boolean;
  date: Date;
}

const WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const WEEKDAY_PATTERNS: Array<{ dayIndex: number; regex: RegExp }> = [
  { dayIndex: 0, regex: /\b(sunday|sun)\b/i },
  { dayIndex: 1, regex: /\b(monday|mon)\b/i },
  { dayIndex: 2, regex: /\b(tuesday|tues|tue)\b/i },
  { dayIndex: 3, regex: /\b(wednesday|wed)\b/i },
  { dayIndex: 4, regex: /\b(thursday|thurs|thur|thu)\b/i },
  { dayIndex: 5, regex: /\b(friday|fri)\b/i },
  { dayIndex: 6, regex: /\b(saturday|sat)\b/i },
];

export const PRIORITY_ORDER: Record<Priority, number> = {
  P0: 0,
  P1: 1,
  P2: 2,
};

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoDateLocal(raw: string): Date | null {
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatShortDate(date: Date, baseYear: number): string {
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(
    date,
  );
  const monthDay = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
  if (date.getFullYear() !== baseYear) {
    return `${weekday} • ${monthDay}, ${date.getFullYear()}`;
  }
  return `${weekday} • ${monthDay}`;
}

export interface TimelineWeekOptions {
  weekOffset?: number;
  weekCount?: number;
  includeSat?: boolean;
  includeSun?: boolean;
  now?: Date;
}

/**
 * Generates `weekCount` consecutive Monday-first weeks (Mon–Fri, plus Sat and/or Sun
 * at the right end of each week when enabled). Supports negative, zero, and positive weekOffset.
 */
export function getTimelineWeek({
  weekOffset = 0,
  weekCount = 4,
  includeSat = false,
  includeSun = false,
  now = new Date(),
}: TimelineWeekOptions = {}): TimelineDayBucket[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const dow = today.getDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  const startMonday = new Date(today);
  startMonday.setDate(today.getDate() + diffToMonday + weekOffset * 7);

  // Offsets from Monday: 0..4 = Mon..Fri, 5 = Sat, 6 = Sun
  const dayOffsets = [0, 1, 2, 3, 4];
  if (includeSat) dayOffsets.push(5);
  if (includeSun) dayOffsets.push(6);

  const buckets: TimelineDayBucket[] = [];
  for (let w = 0; w < weekCount; w += 1) {
    const weekMonday = new Date(startMonday);
    weekMonday.setDate(startMonday.getDate() + w * 7);

    for (let idx = 0; idx < dayOffsets.length; idx += 1) {
      const offset = dayOffsets[idx];
      const cursor = new Date(weekMonday);
      cursor.setDate(weekMonday.getDate() + offset);
      const isToday = isSameCalendarDay(cursor, today);
      const isTomorrow = isSameCalendarDay(cursor, tomorrow);
      const isPast = cursor.getTime() < today.getTime();
      const weekdayName = WEEKDAY_NAMES[cursor.getDay()];
      const dateKey = toDateKey(cursor);

      buckets.push({
        id: dateKey,
        dayName: isToday ? "Today" : isTomorrow ? "Tomorrow" : weekdayName,
        shortDate: formatShortDate(cursor, today.getFullYear()),
        dueDateValue: isToday ? "Today" : isTomorrow ? "Tomorrow" : dateKey,
        isToday,
        isPast,
        isWeekStart: idx === 0 && w > 0,
        date: cursor,
      });
    }
  }

  return buckets;
}

/**
 * Maps an item's dueDate string into a visible bucket ID, "other-window", or "unscheduled".
 */
export function mapDueDateToBucket(
  dueDate: string | undefined,
  buckets: TimelineDayBucket[],
  weekOffset = 0,
  now = new Date(),
): string {
  if (buckets.length === 0) return "unscheduled";
  const raw = (dueDate ?? "").trim();
  const lower = raw.toLowerCase();

  if (
    !lower ||
    lower === "tbd" ||
    lower === "unscheduled" ||
    lower === "none" ||
    lower === "later" ||
    lower === "backlog"
  ) {
    return "unscheduled";
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toDateKey(today);

  if (lower.includes("today") || lower.includes("eod") || lower === "asap") {
    const match = buckets.find((b) => b.id === todayKey);
    return match ? match.id : "other-window";
  }

  if (lower.includes("tomorrow")) {
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowKey = toDateKey(tomorrow);
    const match = buckets.find((b) => b.id === tomorrowKey);
    return match ? match.id : "other-window";
  }

  const isoLocal = parseIsoDateLocal(raw);
  if (isoLocal) {
    const key = toDateKey(isoLocal);
    const match = buckets.find((b) => b.id === key);
    return match ? match.id : "other-window";
  }

  // Match relative weekday names (e.g. "Friday") only within the current calendar week
  const dow = today.getDay();
  const currentMonday = new Date(today);
  currentMonday.setDate(today.getDate() + (dow === 0 ? -6 : 1 - dow));
  const currentSunday = new Date(currentMonday);
  currentSunday.setDate(currentMonday.getDate() + 6);

  for (const { dayIndex, regex } of WEEKDAY_PATTERNS) {
    if (regex.test(lower)) {
      const match = buckets.find(
        (b) =>
          b.date.getDay() === dayIndex &&
          b.date.getTime() >= currentMonday.getTime() &&
          b.date.getTime() <= currentSunday.getTime(),
      );
      if (match) return match.id;
      if (weekOffset !== 0) return "other-window";
      return "unscheduled";
    }
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const parsedKey = toDateKey(new Date(parsed));
    const match = buckets.find((b) => b.id === parsedKey);
    return match ? match.id : "other-window";
  }

  return "unscheduled";
}

export function sortActionItemsByPriority(items: ActionItemState[]): ActionItemState[] {
  return [...items].sort(
    (a, b) => (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9),
  );
}

/**
 * Resolves a dueDate string ("Today", "Tomorrow", "Thursday", "2026-12-18", etc.)
 * into a local YYYY-MM-DD string, or null when TBD/unrecognized.
 */
export function resolveDueDateToIso(
  dueDate: string | undefined,
  now = new Date(),
): string | null {
  const raw = (dueDate ?? "").trim();
  const lower = raw.toLowerCase();
  if (!lower || lower === "tbd" || lower === "unscheduled" || lower === "none") {
    return null;
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (lower.includes("today") || lower.includes("eod") || lower === "asap") {
    return toDateKey(today);
  }
  if (lower.includes("tomorrow")) {
    const tmr = new Date(today);
    tmr.setDate(tmr.getDate() + 1);
    return toDateKey(tmr);
  }

  const isoLocal = parseIsoDateLocal(raw);
  if (isoLocal) {
    return toDateKey(isoLocal);
  }

  for (const { dayIndex, regex } of WEEKDAY_PATTERNS) {
    if (regex.test(lower)) {
      const currentDow = today.getDay();
      const delta = (dayIndex - currentDow + 7) % 7;
      const target = new Date(today);
      target.setDate(today.getDate() + delta);
      return toDateKey(target);
    }
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return toDateKey(new Date(parsed));
  }

  return null;
}

/**
 * Formats any dueDate value into a clean calendar date (e.g. "Dec 18") or "TBD",
 * stripping day-name / time-of-day clutter ("Thursday", "Friday afternoon").
 */
export function formatDueDateLabel(dueDate: string | undefined): string {
  const iso = resolveDueDateToIso(dueDate);
  if (!iso) return "TBD";
  const isoLocal = parseIsoDateLocal(iso);
  if (!isoLocal) return "TBD";
  const nowYear = new Date().getFullYear();
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(isoLocal.getFullYear() !== nowYear ? { year: "numeric" } : {}),
  }).format(isoLocal);
}
