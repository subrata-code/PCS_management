import { APP_CURRENCY, APP_LOCALE, APP_TIMEZONE } from './constants.js';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function toValidDate(input: Date | string | number): Date {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid date value: ${String(input)}`);
  }
  return date;
}

function getIstDateParts(date: Date): {
  day: string;
  monthIndex: number;
  year: string;
  hour: string;
  minute: string;
  second: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const read = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  const monthNum = Number.parseInt(read('month'), 10);
  const rawHour = read('hour');
  return {
    day: read('day'),
    monthIndex: Number.isNaN(monthNum) ? 0 : Math.min(Math.max(monthNum - 1, 0), 11),
    year: read('year'),
    hour: rawHour === '24' ? '00' : rawHour,
    minute: read('minute'),
    second: read('second'),
  };
}

/**
 * Formats a UTC date/timestamp as "DD MMM YYYY" in IST (e.g., "28 Dec 2026").
 */
export function formatDateIst(input: Date | string | number): string {
  const date = toValidDate(input);
  const { day, monthIndex, year } = getIstDateParts(date);
  return `${day} ${MONTHS_SHORT[monthIndex]} ${year}`;
}

/**
 * Formats a UTC date/timestamp as 24-hour IST clock text (e.g., "14:52 IST").
 */
export function formatTimeIst(input: Date | string | number, includeSeconds = false): string {
  const date = toValidDate(input);
  const { hour, minute, second } = getIstDateParts(date);
  return includeSeconds ? `${hour}:${minute}:${second} IST` : `${hour}:${minute} IST`;
}

/**
 * Formats a UTC date/timestamp as "DD MMM YYYY, HH:mm IST".
 */
export function formatDateTimeIst(input: Date | string | number): string {
  return `${formatDateIst(input)}, ${formatTimeIst(input)}`;
}

/**
 * Returns a time-of-day greeting based on IST hour.
 */
export function getGreetingIst(input: Date | string | number): string {
  const date = toValidDate(input);
  const hour = Number.parseInt(getIstDateParts(date).hour, 10);
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 21) return 'Good evening';
  return 'Good night';
}

/**
 * Formats an amount in INR using Indian numbering (lakhs/crores).
 */
export function formatInr(amount: number, showDecimals = false): string {
  return new Intl.NumberFormat(APP_LOCALE, {
    style: 'currency',
    currency: APP_CURRENCY,
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(amount);
}
