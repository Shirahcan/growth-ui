import { day, quoted } from '../words';

/** People and their lists, exactly as growth-service's `everyday/people` and `everyday/lists` answer them. */

export type State = 'gets' | 'waiting' | 'stopped' | 'unreachable' | 'ended' | 'paused';

export interface Came {
  source: string | null;
  kind: 'post' | 'page' | 'list' | 'other';
  title: string | null;
}

export interface Person {
  uuid: string;
  email: string;
  name: string | null;
  audience: string | null;
  state: State;
  basis: string | null;
  at: string | null;
  came: Came | null;
}

export interface Sent {
  what: 'newsletter' | 'welcome' | 'asked' | 'asked_again';
  title: string | null;
  ref: string | null;
  at: string | null;
  opened: boolean;
  pressed: boolean;
}

export interface WholePerson extends Person {
  why: { basis: string | null; may: boolean; since: string | null; until: string | null; words: string | null };
  stopped: { reason: string; at: string | null; detail: string | null; everywhere: boolean; /** Their own answer to "why?". */ said?: string | null; note?: string | null } | null;
  changes: { at: string | null; event: string; basis: string | null; source: string | null }[];
  chose: { often: string | null; topics: string[]; paused_until: string | null };
  lists: { uuid: string; name: string }[];
  sent: Sent[];
}

export interface Counts {
  gets: number;
  groups: Record<string, number>;
  untold: number;
  waiting: number;
  stopped: number;
}

/** What people answered to "why?" when they stopped our emails, and how many said nothing. */
export interface WhyStopped {
  said: Record<string, number>;
  silent: number;
}

/** The answers one can choose, as somebody says them. */
export const REASON: Record<string, string> = {
  too_often: 'The emails came too often',
  not_relevant: 'They were not about them',
  never_signed_up: 'They never signed up',
  other: 'Another reason',
};

export interface AList {
  uuid: string;
  name: string;
  note: string | null;
  came: 'brought' | 'page' | 'made';
  at: string | null;
  people: number;
  gets: number;
  asking_now: boolean;
}

export interface WholeList extends AList {
  said_yes: number;
  waiting: number;
  said_no: number;
  ask_again: { people: number; first: string | null };
  asked_again: number;
  page: { uuid: string; title: string } | null;
  asking: {
    ref: string;
    state: 'not_started' | 'going' | 'held' | 'done' | 'stopped';
    held: string | null;
    asked: number;
    left: number;
    a_day: number | null;
    began: string | null;
    deletes_after_days: number | null;
    deletes_on: string | null;
    deleted: number;
  } | null;
}

/** Where they asked for our emails, by its name. */
export function where(came: Came | null): string {
  if (came === null) return 'on our website';
  if (came.kind === 'post') return came.title ? `on our blog, under ${quoted(came.title)}` : 'on our blog';
  if (came.kind === 'page') return came.title ? `with ${quoted(came.title)}` : 'on a sign-up page';
  if (came.kind === 'list') return came.title ? `from the list ${quoted(came.title)}` : 'from a list somebody brought';

  return 'on our website';
}

/** One line about one person: who they are, and why they do or do not get our emails. */
export function lineOf(p: Person, audiences: Record<string, string>): string {
  const who = p.audience ? `${audiences[p.audience] ?? p.audience}. ` : '';
  const at = p.at ? `, ${day(p.at)}` : '';
  switch (p.state) {
    case 'waiting': return `${who}Has not answered our email yet. Nothing is sent until then`;
    case 'stopped': return `${who}Stopped our emails${at}`;
    case 'unreachable': return `${who}This address does not work, or our emails were not wanted`;
    case 'ended': return `${who}Their permission has ended. Only a new yes counts`;
    case 'paused': return `${who}Asked for a pause`;
    default: return `${who}${p.basis === 'express_written' ? 'Said yes in writing' : p.basis?.startsWith('implied') ? 'Paid or asked us something' : p.came?.kind === 'list' ? 'Said yes to our question' : `Asked ${where(p.came)}`}${at}`;
  }
}

/** Why we may write to them, in one sentence. */
export function permission(basis: string | null): string {
  switch (basis) {
    case 'implied_purchase': return 'They paid for something. That lasts two years';
    case 'implied_inquiry': return 'They asked us something. That lasts six months';
    case 'express_written': return 'They said yes in writing';
    default: return 'They said yes';
  }
}

export const EVENTS: Record<string, string> = {
  given: 'Gave their address',
  confirmed: 'Pressed “Yes, it is me” in the email',
  withdrawn: 'Stopped our emails',
  lapsed: 'Their permission ended',
};

/** Where a change was made, as a person says it. */
export function placeOf(source: string | null): string | null {
  if (source === null) return null;
  if (source === 'admin') return 'By our team';
  if (source === 'import') return 'With a list somebody brought';
  if (source === 'schedule') return 'By the day it ended';
  if (source === 'double_opt_in') return null;
  if (source.startsWith('unsubscribe')) return 'With the link in an email';
  if (source.startsWith('landing:')) return 'On a sign-up page';

  return 'On our website';
}

export const cameWords = (l: Pick<AList, 'came'>): string => (l.came === 'brought' ? 'You brought it' : l.came === 'page' ? 'From a sign-up page' : 'You made it');
