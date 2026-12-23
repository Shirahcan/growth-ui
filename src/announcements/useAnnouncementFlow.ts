import { useCallback, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { wholeTarget, type Target } from '../audience/TargetPicker';
import { unwrap, type Envelope } from '../plan/types';
import { fieldError } from '../settings/SourceDialog';
import type { Announcement } from './AnnouncementsView';

/**
 * The state of one announcement being written (G5c3d), for `announcementSteps()`. Nothing is saved until the last
 * step's verb: then the draft is created on the service and published or scheduled in the same go, so an admin never
 * leaves a half-made draft behind by walking away from the wizard.
 */
export interface AnnouncementDraft {
  target: Target;
  subject: string;
  /** Plain words; each blank line starts a new paragraph. */
  body: string;
  surfaces: string[];
  inbox: boolean;
  /** Also emailed (2026-12-17): the service sends it to the people the product names, through the product's mail. */
  email: boolean;
  theme: string | null;
  requiresAck: boolean;
  ctaLabel: string;
  ctaUrl: string;
  /** `draft` (2026-12-17): saved for later, nobody sees it until it is published or scheduled. */
  when: 'now' | 'later' | 'draft';
  /** `datetime-local` values, in the admin's own time. */
  at: string;
  ends: string;
}

export interface AnnouncementFlow {
  draft: AnnouncementDraft;
  set: (patch: Partial<AnnouncementDraft>) => void;
  submitting: boolean;
  /** A refusal from the service, said on the review step (never only in a toast). */
  refusal: string | null;
  done: Announcement | null;
  submit: () => Promise<Announcement | null>;
}

const BLANK: AnnouncementDraft = {
  target: { mode: 'all', include: [], exclude: [] }, subject: '', body: '', surfaces: [], inbox: false, email: false, theme: null,
  requiresAck: false, ctaLabel: '', ctaUrl: '', when: 'now', at: '', ends: '',
};

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The words as paragraphs, each escaped: an admin's text is never read as markup. */
export function bodyHtml(body: string): string {
  return body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`).join('');
}

/** A saved announcement back in the wizard's terms, so a draft opens where it was left (2026-12-17). */
export function draftFromAnnouncement(a: Announcement): Partial<AnnouncementDraft> {
  const p = (a.presentation ?? {}) as Record<string, unknown>;
  const channels = (p.channels ?? {}) as Record<string, unknown>;
  // Its own paragraphs back to plain words (the wizard writes only <p> and <br>).
  const body = (a.body_html ?? '').split(/<\/p>\s*/i).map((s) => s.replace(/<p>/gi, '').replace(/<br\s*\/?>/gi, '\n')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim()).filter(Boolean).join('\n\n');
  const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');

  return {
    target: wholeTarget(a.target as Partial<Target> | null | undefined),
    subject: a.subject ?? '',
    body,
    surfaces: Array.isArray(p.surfaces) ? (p.surfaces as string[]) : [],
    inbox: channels.inbox === true,
    email: channels.email === true,
    theme: typeof p.theme === 'string' ? p.theme : null,
    requiresAck: p.requires_ack === true,
    ctaLabel: typeof p.cta_label === 'string' ? p.cta_label : '',
    ctaUrl: typeof p.cta_url === 'string' ? p.cta_url : '',
    when: 'draft',
    ends: local(a.expires_at),
  };
}

/**
 * @param editing a saved draft's uuid: the wizard saves onto it (PUT) and never makes a second one.
 */
export function useAnnouncementFlow(start: Partial<AnnouncementDraft> = {}, editing: string | null = null): AnnouncementFlow {
  const { request, onError } = useGrowth();
  const [draft, setDraft] = useState<AnnouncementDraft>({ ...BLANK, ...start });
  const [submitting, setSubmitting] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [done, setDone] = useState<Announcement | null>(null);
  // Saved but not yet published (a draft being finished, or a refused publish): a retry updates THIS one, never a second.
  const [savedUuid, setSavedUuid] = useState<string | null>(editing);

  const set = useCallback((patch: Partial<AnnouncementDraft>) => {
    setRefusal(null);
    setDraft((d) => ({ ...d, ...patch }));
  }, []);

  const submit = useCallback(async () => {
    setSubmitting(true);
    setRefusal(null);
    try {
      const body = {
        subject: draft.subject.trim(),
        body_html: bodyHtml(draft.body),
        target: draft.target,
        presentation: {
          surfaces: draft.surfaces, theme: draft.theme, requires_ack: draft.requiresAck,
          cta_label: draft.ctaLabel.trim() || null, cta_url: draft.ctaUrl.trim() || null,
          channels: { inbox: draft.inbox, email: draft.email },
        },
        expires_at: draft.ends ? new Date(draft.ends).toISOString() : null,
      };
      let uuid = savedUuid;
      let saved: Announcement;
      if (uuid === null) {
        saved = unwrap(await request<Envelope<{ announcement: Announcement }>>('POST', 'announcements', body)).announcement;
        uuid = saved.uuid;
        setSavedUuid(uuid);
      } else {
        saved = unwrap(await request<Envelope<{ announcement: Announcement }>>('PUT', `announcements/${uuid}`, body)).announcement;
      }
      if (draft.when === 'draft') {
        // Kept as a draft: saved, and nobody sees it until it is published or scheduled.
        setDone(saved);

        return saved;
      }
      const res = draft.when === 'now'
        ? await request<Envelope<{ announcement: Announcement }>>('POST', `announcements/${uuid}/publish`, {})
        : await request<Envelope<{ announcement: Announcement }>>('POST', `announcements/${uuid}/schedule`, { scheduled_at: new Date(draft.at).toISOString() });
      const out = unwrap(res).announcement;
      setDone(out);

      return out;
    } catch (e) {
      const message = fieldError(e);
      if (message) setRefusal(message);
      else onError(e);

      return null;
    } finally {
      setSubmitting(false);
    }
  }, [request, onError, draft, savedUuid]);

  return { draft, set, submitting, refusal, done, submit };
}
