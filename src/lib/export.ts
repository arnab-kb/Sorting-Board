import type { ActionItemState } from "@/store/sorting-board-store";

function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "sorting-board"
  );
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function openInMail(meetingTitle: string, bodyText: string) {
  const subject = encodeURIComponent(`${meetingTitle || "Meeting Summary"} — Action Items`);
  const body = encodeURIComponent(bodyText);
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
}

export function downloadMarkdown(meetingTitle: string, markdownContent: string) {
  const slug = slugifyTitle(meetingTitle);
  triggerDownload(`${slug}-triage.md`, markdownContent, "text/markdown;charset=utf-8");
}

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r?\n/g, " ");
  if (/[",]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function downloadCsv(meetingTitle: string, actionItems: ActionItemState[]) {
  const headers = ["Priority", "Task", "Owner", "Due Date", "Column", "Verified Fact"];
  const rows = actionItems.map((item) => [
    item.priority,
    item.task,
    item.owner,
    item.dueDate || "TBD",
    item.column,
    item.enrichment?.fact ?? "",
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(","))
    .join("\r\n");

  const slug = slugifyTitle(meetingTitle);
  triggerDownload(`${slug}-tasks.csv`, csv, "text/csv;charset=utf-8");
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function parseRelativeDueDate(dueDate: string, now = new Date()): Date {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0, 0);
  const lower = dueDate.toLowerCase().trim();

  if (!lower || lower === "tbd" || lower === "asap") {
    base.setDate(base.getDate() + 1);
    return base;
  }

  if (lower.includes("today") || lower.includes("eod")) {
    return base;
  }

  if (lower.includes("tomorrow")) {
    base.setDate(base.getDate() + 1);
    return base;
  }

  for (const [name, targetDay] of Object.entries(WEEKDAYS)) {
    if (new RegExp(`\\b${name}\\b`, "i").test(lower)) {
      const currentDay = base.getDay();
      let delta = (targetDay - currentDay + 7) % 7;
      if (delta === 0) delta = 7;
      base.setDate(base.getDate() + delta);
      return base;
    }
  }

  const isoMatch = dueDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
      9,
      0,
      0,
      0,
    );
  }

  const parsed = Date.parse(dueDate);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0, 0, 0);
  }

  base.setDate(base.getDate() + 1);
  return base;
}

function formatIcsLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}00`
  );
}

function formatIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function downloadIcs(
  meetingTitle: string,
  actionItems: ActionItemState[],
): number {
  const active = actionItems.filter((item) => !item.dismissed);
  if (active.length === 0) return 0;

  const now = new Date();
  const dtStamp = formatIcsUtcStamp(now);

  const events = active.map((item, idx) => {
    const start = parseRelativeDueDate(item.dueDate, now);
    const end = new Date(start.getTime() + 30 * 60 * 1000);
    const descriptionParts = [
      `Owner: ${item.owner}`,
      `Priority: ${item.priority}`,
      meetingTitle ? `Meeting: ${meetingTitle}` : "",
      item.enrichment?.fact ? `Verified: ${item.enrichment.fact}` : "",
      item.sourceQuote ? `Quote: "${item.sourceQuote}"` : "",
    ].filter(Boolean);

    return [
      "BEGIN:VEVENT",
      `UID:${item.id}-${idx}-${now.getTime()}@sorting-board`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsLocal(start)}`,
      `DTEND:${formatIcsLocal(end)}`,
      `SUMMARY:${escapeIcsText(`[${item.priority}] ${item.task}`)}`,
      `DESCRIPTION:${escapeIcsText(descriptionParts.join("\n"))}`,
      "END:VEVENT",
    ].join("\r\n");
  });

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sorting Board//Post-Meeting Triage//EN",
    "CALSCALE:GREGORIAN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");

  const slug = slugifyTitle(meetingTitle);
  triggerDownload(`${slug}-reminders.ics`, ics, "text/calendar;charset=utf-8");
  return active.length;
}
