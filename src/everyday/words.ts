/** Days, hours and numbers as the everyday pages say them. A moment is said in the reader's own time zone. */

const DAY_MS = 86_400_000;

const parts = (date: Date, options: Intl.DateTimeFormatOptions) =>
  Object.fromEntries(new Intl.DateTimeFormat('en-US', options).formatToParts(date).map((p) => [p.type, p.value])) as Record<string, string>;

/** A Y-m-d is a calendar day and is never moved by a time zone. */
const asDate = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value));

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Whole days from today: 0 today, 1 tomorrow, -1 yesterday. */
export function daysFromNow(value: string, now: Date = new Date()): number {
  return Math.round((midnight(asDate(value)) - midnight(now)) / DAY_MS);
}

/** "28 December", and the year when it is another one. */
export function day(value: string, now: Date = new Date()): string {
  const d = asDate(value);
  const p = parts(d, { day: 'numeric', month: 'long', year: 'numeric' });

  return `${p.day} ${p.month}${d.getFullYear() === now.getFullYear() ? '' : ` ${p.year}`}`;
}

/** "Friday, 2 January". */
export function weekday(value: string, now: Date = new Date()): string {
  return `${parts(asDate(value), { weekday: 'long' }).weekday}, ${day(value, now)}`;
}

/** "9:00 AM". */
export function clock(value: string): string {
  const p = parts(new Date(value), { hour: 'numeric', minute: '2-digit', hour12: true });

  return `${p.hour}:${p.minute} ${p.dayPeriod}`;
}

/** "Friday, 2 January, 9:00 AM". */
export function moment(value: string, now: Date = new Date()): string {
  return `${weekday(value, now)}, ${clock(value)}`;
}

/** "today", "yesterday", or "on 12 December". */
export function when(value: string, now: Date = new Date()): string {
  const days = daysFromNow(value, now);

  return days === 0 ? 'today' : days === -1 ? 'yesterday' : days === 1 ? 'tomorrow' : `on ${day(value, now)}`;
}

export const number = (n: number): string => n.toLocaleString('en-US');

/** "1 person", "1,240 people". */
export const count = (n: number, one: string, many: string): string => `${number(n)} ${n === 1 ? one : many}`;

export const quoted = (title: string): string => `“${title.trim() === '' ? 'Without a title' : title.trim()}”`;
