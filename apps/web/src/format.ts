import type { LabRow, VisitRow } from './api';

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  // Date-only strings are calendar dates, not UTC timestamps.
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function fmtDate(value: string | Date | null | undefined, fallback = '–'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtTime(value: string | Date | null | undefined, fallback = '–'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function fmtDateTime(value: string | Date | null | undefined, fallback = '–'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return `${fmtDate(d)}, ${fmtTime(d)}`;
}

export function fmtShortDateTime(value: string | Date | null | undefined, fallback = '–'): string {
  const d = toDate(value);
  if (!d) return fallback;
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS_SHORT[d.getMonth()]}, ${fmtTime(d)}`;
}

export function fmtLongDate(value: Date | string): string {
  const d = toDate(value);
  if (!d) return '';
  return `${WEEKDAYS_LONG[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isoDateToLocal(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** YYYY-MM-DDTHH:mm in local time, for <input type="datetime-local">. */
export function toLocalInput(value: Date | string | null | undefined): string {
  const d = value ? toDate(value) : new Date();
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function initials(name: string): string {
  const skip = new Set(['dr', 'dr.', 'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'prof', 'prof.']);
  const parts = name.trim().split(/\s+/).filter((p) => p && !skip.has(p.toLowerCase()));
  const source = parts.length ? parts : [name.trim()];
  const first = source[0]?.[0] ?? '';
  const last = source.length > 1 ? source[source.length - 1][0] : '';
  return (first + last).toUpperCase() || '?';
}

export function genderLabel(value: string): string {
  return value === 'MALE' ? 'Male' : value === 'FEMALE' ? 'Female' : value;
}

export function planLabel(plan: string): string {
  return plan === 'TRIAL' ? 'Trial' : plan === 'BASIC' ? 'Basic' : plan === 'PREMIUM' ? 'Premium' : plan;
}

export function statusLabel(status: string): string {
  return status === 'SCHEDULED' ? 'Scheduled' : status === 'ARRIVED' ? 'Arrived' : status === 'NO_SHOW' ? 'No-show' : status === 'CANCELLED' ? 'Cancelled' : status;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function genderAndAge(gender: string, age: number): string {
  return `${genderLabel(gender)}, ${age} ${age === 1 ? 'year' : 'years'}`;
}

export function vitalsText(v: VisitRow['vitals']): string {
  const parts: string[] = [];
  if (v.temperature !== null && v.temperature !== undefined) parts.push(`Temperature ${v.temperature} °C`);
  if (v.systolic !== null && v.diastolic !== null) parts.push(`Blood pressure ${v.systolic}/${v.diastolic} mmHg`);
  if (v.pulse !== null) parts.push(`Pulse ${v.pulse} bpm`);
  if (v.oxygen !== null) parts.push(`Oxygen ${v.oxygen}%`);
  if (v.weight !== null) parts.push(`Weight ${v.weight} kg`);
  if (v.height !== null) parts.push(`Height ${v.height} cm`);
  return parts.join(', ');
}

export function labSummary(lab: LabRow): string {
  if (lab.status === 'ORDERED') return `${lab.name}: waiting for result`;
  const result = `${lab.result ?? ''}${lab.unit ? ` ${lab.unit}` : ''}`;
  const normal = lab.normalRange ? ` (normal: ${lab.normalRange})` : '';
  return `${lab.name}: ${result}${normal}${lab.abnormal ? ', abnormal' : ''}`;
}

export function visitCardSummary(visit: VisitRow): string {
  if (!visit.labTests.length) return 'None ordered.';
  return visit.labTests.map(labSummary).join('; ');
}

export function prescriptionLine(rx: { medicine: string; dose: string; frequency: string; days?: number | null }): string {
  return `${rx.medicine}, ${rx.dose}, ${rx.frequency}${rx.days ? `, for ${rx.days} ${rx.days === 1 ? 'day' : 'days'}` : ''}`;
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return count === 1 ? singular : pluralForm || `${singular}s`;
}
