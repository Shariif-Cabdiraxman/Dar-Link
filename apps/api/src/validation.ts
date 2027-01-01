import { failure } from './errors';

type TextOpts = { min?: number; max?: number; optional?: boolean; allowEmpty?: boolean };

function invalid(message: string): never {
  throw failure(400, 'VALIDATION_ERROR', message);
}

export function text(value: unknown, field: string, opts: TextOpts = {}): string | undefined {
  if (value === undefined || value === null) {
    if (opts.optional) return undefined;
    invalid(`${field} is required`);
  }
  if (typeof value !== 'string') invalid(`${field} is not valid`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (opts.optional) return opts.allowEmpty ? '' : null as unknown as undefined;
    invalid(`${field} is required`);
  }
  if (trimmed.length < (opts.min ?? 1)) invalid(`${field} is too short`);
  if (trimmed.length > (opts.max ?? 500)) invalid(`${field} is too long`);
  return trimmed;
}

export function nullableText(value: unknown, field: string, opts: TextOpts = {}): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  const result = text(value, field, opts);
  return result ?? null;
}

export function email(value: unknown, field = 'Email'): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') invalid(`${field} is not valid`);
  const trimmed = value.trim().toLowerCase();
  if (trimmed.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) invalid(`${field} must be a valid email address`);
  return trimmed;
}

export function requiredEmail(value: unknown, field = 'Email'): string {
  const result = email(value, field);
  if (!result) invalid(`${field} is required`);
  return result;
}

export function password(value: unknown, field = 'Password'): string {
  if (typeof value !== 'string') invalid(`${field} is required`);
  if (value.length < 8 || value.length > 128) invalid(`${field} must have at least 8 characters, with letters and numbers`);
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) invalid(`${field} must have at least 8 characters, with letters and numbers`);
  return value;
}

export function oneOf<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) invalid(`${field} is not valid`);
  return value as T;
}

export function bool(value: unknown, field: string, optional = false): boolean | undefined {
  if (value === undefined) {
    if (optional) return undefined;
    invalid(`${field} is required`);
  }
  if (typeof value !== 'boolean') invalid(`${field} is not valid`);
  return value;
}

export function num(value: unknown, field: string, opts: { optional?: boolean; min?: number; max?: number; integer?: boolean } = {}): number | null | undefined {
  if (value === undefined) return opts.optional ? undefined : (invalid(`${field} is required`) as never);
  if (value === null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) invalid(`${field} must be a number`);
  if (opts.integer && !Number.isInteger(n)) invalid(`${field} must be a whole number`);
  if (opts.min !== undefined && n < opts.min) invalid(`${field} is too low`);
  if (opts.max !== undefined && n > opts.max) invalid(`${field} is too high`);
  return n;
}

export function dateOnly(value: unknown, field: string, optional = false): Date | null | undefined {
  if (value === undefined || value === null || value === '') {
    if (optional) return value === null || value === '' ? null : undefined;
    invalid(`${field} is required`);
  }
  if (typeof value !== 'string') invalid(`${field} is not valid`);
  const raw = value.length > 10 ? value.slice(0, 10) : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) invalid(`${field} must be a date`);
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) invalid(`${field} is not a valid date`);
  return date;
}

export function dateTime(value: unknown, field: string): Date {
  if (typeof value !== 'string' || !value.trim()) invalid(`${field} is required`);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) invalid(`${field} is not a valid date and time`);
  return date;
}

export function uuidList(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) invalid(`${field} must be a list`);
  return value.map((v) => text(v, field, { max: 80 })) as string[];
}
