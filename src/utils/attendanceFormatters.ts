export const ATTENDANCE_TIMING = {
  SHIFT_START_MINUTES: 600, // 10:00 AM
  GRACE_PERIOD_END_MINUTES: 620, // 10:20 AM
  LATE_BUFFER_CUTOFF_MINUTES: 630, // 10:30 AM
  MAX_MONTHLY_LATE_BUFFER: 5,
} as const;

/**
 * Converts detailed backend attendance verdicts into short, scannable labels
 * while keeping the full wording available on hover tooltips.
 */
export function formatShortVerdict(verdict?: string | null): string {
  if (!verdict) return "";
  const raw = verdict.trim();
  const autoClosed = /auto closed/i.test(raw) ? " • Auto-closed 6 PM" : "";

  if (/^on time/i.test(raw)) {
    return /grace/i.test(raw) ? `On time (grace)${autoClosed}` : `On time${autoClosed}`;
  }

  const quotaMatch = raw.match(/(\d+\s*\/\s*\d+)/);
  if (/exceeded/i.test(raw) || /late quota exceeded/i.test(raw)) {
    return `Late quota exceeded${quotaMatch ? ` (${quotaMatch[1]})` : ""}${autoClosed}`;
  }

  if (/late arrival|late buffer/i.test(raw) && !/regularized|approved|after 10:30/i.test(raw)) {
    return `Late buffer${quotaMatch ? ` (${quotaMatch[1]} used)` : ""}${autoClosed}`;
  }

  if (/after 10:30/i.test(raw)) {
    return `Clocked in after 10:30 AM${autoClosed}`;
  }

  if (/regularized\s*&\s*approved|regularized by/i.test(raw)) {
    const byMatch = raw.match(/Approved by ([^:–-]+?)(?:\s*[-:]|\s*\(|$)/i);
    const reviewer = byMatch?.[1]?.trim() || "Admin";
    const isLate = /late/i.test(raw) ? " (Late)" : "";
    return `Regularized by ${reviewer}${isLate}${autoClosed}`;
  }

  if (/regularized via approved/i.test(raw) || /^approved (sick|casual) leave/i.test(raw)) {
    const leaveType = /sick/i.test(raw) ? "Sick Leave" : /casual/i.test(raw) ? "Casual Leave" : "Leave";
    const isLate = /late/i.test(raw) ? " (Late)" : "";
    return `Approved ${leaveType}${isLate}`;
  }

  if (/leave application pending/i.test(raw) || /leave pending/i.test(raw)) {
    const leaveType = /sick/i.test(raw) ? "Sick Leave" : /casual/i.test(raw) ? "Casual Leave" : "Leave";
    return `${leaveType} pending`;
  }

  if (/attendance correction pending|correction pending/i.test(raw)) {
    return "Correction pending";
  }

  if (/leave application rejected|leave rejected/i.test(raw)) {
    return "Leave rejected — LWP / Correction";
  }

  if (/no check-in|no punches logged/i.test(raw)) {
    return "No punch recorded";
  }

  // Generic cleanup: strip long instructional follow-ups after sentence period
  const firstSentence = raw.split(/\.\s+/)[0]?.trim() || raw;
  return firstSentence.length > 48 ? `${firstSentence.slice(0, 45).trim()}…` : firstSentence;
}

export interface WorkingHoursRecordLike {
  workingHours?: number | null;
  checkIn?: string | null;
  checkOut?: string | null;
  dayType?: string | null;
}

export interface DayTypeDisplay {
  label: string;
  className: string;
}

/**
 * Formats recorded or ongoing working hours as `Xh Ym`.
 */
export function getWorkingHoursDisplay(record: WorkingHoursRecordLike): string {
  if (record.workingHours != null) {
    if (record.workingHours > 24 || record.workingHours < 0) return "—";
    const hrs = Math.floor(record.workingHours);
    const mins = Math.round((record.workingHours - hrs) * 60);
    return `${hrs}h ${mins}m`;
  }

  if (record.checkIn && !record.checkOut) {
    const checkInTime = new Date(record.checkIn).getTime();
    if (Number.isNaN(checkInTime) || checkInTime <= 0) return "—";
    const diffMs = Math.max(0, Date.now() - checkInTime);
    const diffHours = Math.min(24, diffMs / (1000 * 60 * 60));
    const hrs = Math.floor(diffHours);
    const mins = Math.round((diffHours - hrs) * 60);
    return `${hrs}h ${mins}m (ongoing)`;
  }

  return "—";
}

const DAY_TYPE_BADGE_CLASSES: Record<string, string> = {
  "Full Day": "badge-success",
  "Half Day": "badge-warning",
};

/**
 * Maps normalized attendance day types to display label and badge styling.
 */
export function getDayTypeDisplay(record: WorkingHoursRecordLike): DayTypeDisplay {
  if (record.dayType && record.dayType !== "Absent") {
    let normalized = record.dayType;
    if (normalized === "Three Quarter Day") normalized = "Full Day";
    if (normalized === "Short Day") normalized = "Half Day";

    return {
      label: normalized,
      className: DAY_TYPE_BADGE_CLASSES[normalized] || "badge-warning",
    };
  }

  if (record.checkIn && !record.checkOut) {
    return { label: "In Progress", className: "bg-indigo-100 text-indigo-700" };
  }

  return { label: "—", className: "" };
}
