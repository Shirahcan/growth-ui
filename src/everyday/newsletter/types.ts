import type { Pick, Target } from '../../audience/TargetPicker';
import { count, day } from '../words';

export interface Newsletter {
  uuid: string;
  kind: 'regular' | 'alert';
  subject: string;
  subject_b: string | null;
  subject_test: { phase?: 'testing' | 'waiting' | 'decided'; winner?: 'a' | 'b'; test_sent_at?: string; wait_hours?: number } | null;
  preheader: string | null;
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
  designed: boolean;
  audience: string | null;
  topic: string | null;
  target: Partial<Target> | null;
  at: string | null;
  sent_at: string | null;
  held: string | null;
  stopped: boolean;
  sent: number;
  failed: number;
  of: number;
  left: number | null;
  a_day: number;
  subjects: { each: number; hours: number; least: number };
  ended_at: string | null;
  read: { by: string | null; at: string; still: boolean } | null;
}

export type Why =
  | 'had_theirs' | 'paused' | 'not_answered' | 'permission_ended' | 'no_address' | 'said_no' | 'other_subjects' | 'not_every_update'
  | 'not_subscribed' | 'no_email' | 'other';

export interface Who {
  reach: number;
  everybody: number;
  groups: Record<string, number>;
  left: { why: Why; people: number; day: string | null }[];
}

export interface Letter {
  html: string;
  text: string;
  subject: string;
  preheader?: string | null;
  from: string;
}

/** Everybody, one audience, or picks somebody made; and who is left out of them. */
export interface Choice {
  audience: string | null;
  picks: Pick[];
  out: Pick[];
}

export const choiceOf = (c: { audience: string | null; target: Partial<Target> | null }): Choice => {
  const include = c.target?.include ?? [];
  const out = c.target?.exclude ?? [];
  const only = include.length === 1 ? include[0] : null;
  if (only?.type === 'audience') return { audience: only.audience, picks: [], out };

  return { audience: c.target ? null : c.audience, picks: include, out };
};

/** How the service keeps it. An audience with somebody left out is a pick too: the two are never kept side by side. */
export function kept(c: Choice): { audience: string | null; target: Target | null } {
  if (c.picks.length > 0) return { audience: null, target: { mode: 'specific', include: c.picks, exclude: c.out } };
  if (c.out.length === 0) return { audience: c.audience, target: null };

  return { audience: null, target: c.audience === null ? { mode: 'all', include: [], exclude: c.out } : { mode: 'specific', include: [{ type: 'audience', audience: c.audience }], exclude: c.out } };
}

export const samePick = (a: Pick, b: Pick): boolean => JSON.stringify({ ...a, label: undefined }) === JSON.stringify({ ...b, label: undefined });

/** Why some of them do not get it: how many, and what that means. */
export function whyNot(l: Who['left'][number]): { name: string; says: string } {
  const n = l.people;
  const one = n === 1;
  switch (l.why) {
    case 'had_theirs': return { name: count(n, 'asked for few emails', 'asked for few emails'), says: l.day ? `They had theirs on ${day(l.day)}` : 'They had theirs not long ago' };
    case 'paused': return { name: count(n, 'asked for a pause', 'asked for a pause'), says: 'Until the day they chose' };
    case 'not_answered': return { name: count(n, 'has not said yes', 'have not said yes'), says: `We asked ${one ? 'this person' : 'them'}, and nobody pressed yes` };
    case 'permission_ended': return { name: count(n, 'permission has ended', 'permissions have ended'), says: 'The law asks for a new yes' };
    case 'no_address': return { name: count(n, 'address is not written to', 'addresses are not written to'), says: 'It does not work, or somebody said it was unwanted' };
    case 'said_no': return { name: count(n, 'stopped our emails', 'stopped our emails'), says: `${one ? 'This person is' : 'They are'} not written to again` };
    case 'other_subjects': return { name: count(n, 'chose other subjects', 'chose other subjects'), says: 'This one is not about what they follow' };
    case 'not_every_update': return { name: count(n, 'did not ask for every update', 'did not ask for every update'), says: 'A quick update goes only to those who did' };
    case 'not_subscribed': return { name: count(n, 'never said yes to emails', 'never said yes to emails'), says: `${one ? 'This person has' : 'They have'} an account, and that is not a yes` };
    case 'no_email': return { name: count(n, 'has no email address here', 'have no email address here'), says: 'Nothing can be sent to them' };
    default: return { name: count(n, 'cannot get it now', 'cannot get it now'), says: 'Another rule of ours keeps it back' };
  }
}
