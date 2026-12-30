import { number } from '../words';

export type WentPeriod = '7d' | '30d' | '90d' | 'year';

export type CameFrom = 'search' | 'newsletter' | 'social' | 'ai_assistant' | 'direct' | 'other';

export interface Went {
  period: WentPeriod;
  from: string;
  went_out: { posts: number; newsletters: number };
  read: { uuid: string | null; title: string; people: number }[];
  posts: number;
  joined: { total: number; places: { place: 'blog' | 'sign_up_pages' | 'foot' | 'lists' | 'unknown' | 'other'; name: string | null; people: number }[] };
  came_from: { from: CameFrom; people: number }[];
  google: boolean;
}

export interface Touch {
  kind: 'post' | 'landing' | 'campaign';
  ref: string;
  uuid: string | null;
  title: string;
  people: number;
  paid: Record<string, number>;
}

export interface Clients {
  known: boolean;
  first_touch: Touch[];
  last_touch: Touch[];
  credited: number;
  without_reading: number;
  paid: Record<string, number>;
}

/** An address of ours, by the name people know it by. */
export interface OurPage {
  name: string | null;
  kind: 'post' | 'page' | 'front' | 'blog' | 'other';
  uuid: string | null;
  url: string;
  path?: string;
}

export interface GooglePage extends OurPage {
  pressed: number;
  shown: number;
  place: number | null;
  /** Pressed in the time before, as long as this one. */
  before: number;
}

export type GooglePeriod = '7d' | '28d' | '90d';

export interface Google {
  set_up: boolean;
  /** The newest day Google has given us; null while there is none. */
  until: string | null;
  totals: { came: number; shown: number; pressed_of_100: number | null; place: number | null };
  pages: GooglePage[];
}

export type WhyOut = 'not_useful_enough' | 'not_read_yet' | 'gone' | 'looks_empty' | 'leads_on' | 'does_not_open' | 'same_as' | 'kept_out' | 'needs_sign_in';

export interface PageOut extends OurPage {
  why: WhyOut | null;
  /** Google's own words, and ours beside them. */
  reason: string;
  advice: string | null;
  same_as: OurPage | null;
  since: string | null;
  left: boolean;
  ask_google: string | null;
}

export interface Tells {
  set_up: boolean;
  looked_at: string | null;
  pages: number;
  out: PageOut[];
  phone_known: boolean;
  hard_on_a_phone: OurPage[];
  speed_known: boolean;
  slow: (OurPage & { seconds: number; good: number })[];
}

export const CAME: Record<CameFrom, string> = {
  search: 'Google and other searches',
  newsletter: 'Our newsletter',
  social: 'LinkedIn and other networks',
  ai_assistant: 'Assistants such as ChatGPT',
  direct: 'Straight to us',
  other: 'Other websites',
};

/** "$6,420", "$1,285.50 and US$300". Nothing paid: an empty text. */
export function money(paid: Record<string, number>): string {
  return Object.entries(paid)
    .filter(([, n]) => n > 0)
    .map(([currency, n]) => {
      const whole = Number.isInteger(n) ? 0 : 2;
      try {
        return new Intl.NumberFormat('en-CA', { style: 'currency', currency, minimumFractionDigits: whole, maximumFractionDigits: whole }).format(n);
      } catch {
        return `${number(n)} ${currency}`;
      }
    })
    .join(' and ');
}

/** What people call a page: its title, or its address made readable. */
export function calledPage(p: Pick<OurPage, 'name' | 'kind' | 'url'>): string {
  if (p.name) return p.name;
  if (p.kind === 'front') return 'Our front page';
  if (p.kind === 'blog') return 'The blog';
  let last = '';
  try {
    last = decodeURIComponent(new URL(p.url).pathname.split('/').filter(Boolean).pop() ?? '');
  } catch {
    last = p.url;
  }
  const words = last.replace(/[-_]+/g, ' ').trim();

  return words === '' ? p.url : words.charAt(0).toUpperCase() + words.slice(1);
}

/** The address without what every address begins with. */
export function saidAddress(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}
