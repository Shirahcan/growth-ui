import { asPick, wholeTarget, type Pick, type Target } from '../../audience/TargetPicker';
import type { Announcement } from '../../announcements/AnnouncementsView';
import { bodyHtml, draftFromAnnouncement } from '../../announcements/useAnnouncementFlow';
import { dayHourOf, momentOf } from '../newsletter/WhenStep';

export type Where = 'top' | 'messages' | 'must';

/** A notice being written. No picks: everybody with an account. */
export interface Draft {
  picks: Pick[];
  out: Pick[];
  title: string;
  words: string;
  button: string;
  link: string;
  where: Where | null;
  /** Y-m-d, or empty: it shows until somebody stops it. */
  until: string;
}

const twoWeeks = (now = new Date()) => dayHourOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14).toISOString()).date;

export const blank = (): Draft => ({ picks: [], out: [], title: '', words: '', button: '', link: '', where: null, until: twoWeeks() });

export function whereOf(presentation: Record<string, unknown> | null | undefined): Where | null {
  const p = presentation ?? {};
  if (p.requires_ack === true) return 'must';
  const channels = (p.channels ?? {}) as Record<string, unknown>;
  if (Array.isArray(p.surfaces) && p.surfaces.length > 0) return 'top';

  return channels.inbox === true || channels.email === true ? 'messages' : null;
}

const groupsOf = (picks: Pick[]) => picks.flatMap((p) => (p.type === 'segment' ? [p.segment] : []));

export function draftOf(a: Announcement, groups: { key: string }[]): Draft {
  const d = draftFromAnnouncement(a);
  const target = wholeTarget(a.target as Partial<Target> | null | undefined);
  const inside = groupsOf(target.include);
  const everybody = target.mode === 'all' || (groups.length > 0 && target.include.length === groups.length && groups.every((g) => inside.includes(g.key)));

  return {
    picks: everybody ? [] : target.include.map((p) => ({ ...p, label: p.label ?? asPick(p)?.label })), out: target.exclude, title: d.subject ?? '', words: d.body ?? '', button: d.ctaLabel ?? '', link: d.ctaUrl ?? '',
    where: whereOf(a.presentation), until: a.expires_at ? dayHourOf(a.expires_at).date : '',
  };
}

/** Everybody is every group together, so who works for the product is not told what its people are told. */
export function targetOf(d: { picks: Pick[]; out: Pick[] }, groups: { key: string; label: string }[]): Target {
  if (d.picks.length > 0) return { mode: 'specific', include: d.picks, exclude: d.out };
  if (groups.length === 0) return { mode: 'all', include: [], exclude: d.out };

  return { mode: 'specific', include: groups.map((g) => ({ type: 'segment', segment: g.key, label: g.label })), exclude: d.out };
}

/** The last minute of that day, by the clock of whoever reads this page. */
export const endOf = (until: string): string | null => momentOf(until, '23:59')?.toISOString() ?? null;

export const wordsOf = (d: Draft) => ({ subject: d.title.trim(), body_html: bodyHtml(d.words), cta_label: d.button.trim() || null, cta_url: d.button.trim() ? d.link.trim() : null });

/** `was`: how it was kept before, so what these three choices do not name is not lost. */
export function bodyOf(d: Draft, groups: { key: string; label: string }[], was: Record<string, unknown> | null) {
  const { subject, body_html, cta_label, cta_url } = wordsOf(d);
  const same = was !== null && whereOf(was) === d.where;
  const shows = d.where === 'messages'
    ? { surfaces: [], requires_ack: false, channels: { inbox: true, email: true } }
    : { surfaces: ['banner'], requires_ack: d.where === 'must', channels: { inbox: false, email: false } };

  return { subject, body_html, target: targetOf(d, groups), presentation: { theme: 'info', ...(was ?? {}), ...(same ? {} : shows), cta_label, cta_url }, expires_at: d.where === 'messages' ? null : endOf(d.until) };
}

/** What is missing, in the order the page asks for it. */
export function missing(d: Draft): Partial<Record<'title' | 'words' | 'link' | 'where', string>> {
  return {
    ...(d.title.trim() === '' ? { title: 'Write a title.' } : {}),
    ...(d.words.trim() === '' ? { words: 'Write the message.' } : {}),
    ...(d.button.trim() !== '' && !/^(https:\/\/\S+|\/(?!\/)\S*)$/.test(d.link.trim()) ? { link: 'Write a page here (starting with /) or a whole address (starting with https://).' } : {}),
    ...(d.where === null ? { where: 'Choose where it shows.' } : {}),
  };
}
