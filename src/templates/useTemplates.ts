import { useCallback, useEffect, useRef, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import type { TemplatePreview } from '../blog/useCreatePostFlow';
import { unwrap, type Envelope } from '../plan/types';
import { isChannelKind, type ChannelKind } from '../blog/share/ShareFrames';

/** One template as the Templates page lists it (growth-service `GET layouts`). */
export interface TemplateRow {
  key: string;
  kind: 'post' | 'email' | 'page' | ChannelKind;
  name: string;
  version: number;
  status: 'active' | 'retired';
  parts: number;
  edited?: boolean;
  updated_at?: string;
  /** What it was made from, when an admin made it from a post or a newsletter. */
  source?: { kind: 'post' | 'newsletter'; uuid: string; title: string; words: 'keep' | 'guidance' } | null;
  /** A finished template's shelf details (pml `library`): its category, who it is for, one line, and the date its figures were true. */
  library?: TemplateLibrary | null;
}

export interface TemplateLibrary {
  category?: string;
  audience?: string;
  description?: string;
  /** YYYY-MM-DD: the date the template's own figures and examples were checked. */
  examples_as_of?: string;
  subject?: string;
  preheader?: string;
}

/** "2026-11-22" as "22 November 2026"; anything else as given. */
export function asOfDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  return `${Number(m[3])} ${months[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** The categories the listed templates carry, in the order they first appear, with how many each holds. */
export function categoriesOf(rows: TemplateRow[]): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  rows.forEach((r) => {
    const c = r.library?.category?.trim();
    if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  });

  return [...counts].map(([name, count]) => ({ name, count }));
}

/** `channels`: the LinkedIn, Google Business and Medium templates together (mirror F3). */
export type TemplateFilter = 'all' | 'post' | 'email' | 'page' | 'channels' | 'retired';

export interface TemplatesOptions {
  /** The address of a page that draws a blog template as a reader sees it (the host's preview link). */
  framePreview?: (key: string) => Promise<string | null>;
  /** False: the channel templates (LinkedIn, Google Business, Medium) are left out of the list. Default true. */
  channels?: boolean;
}

/**
 * The Templates page's data (growth templates D1, owner 2026-11-20: "admins should be able to manage (CRUD) templates";
 * "retire, never erase"): the list by kind or retired, a name search, each template's reader thumbnail, and the actions
 * (copy, retire, restore). Every change goes to growth-service; a refusal comes back in its own words.
 */
export function useTemplates(options: TemplatesOptions = {}) {
  const { request, onError } = useGrowth();
  const { framePreview, channels = true } = options;
  const [filter, setFilter] = useState<TemplateFilter>('all');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<TemplateRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, TemplatePreview | null>>({});
  const [reloadKey, setReloadKey] = useState(0);
  // Each thumbnail is asked for once per template version; an answer arriving never cancels another in flight.
  const asked = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let live = true;
    const params = new URLSearchParams();
    if (filter === 'post' || filter === 'email' || filter === 'page') params.set('kind', filter);
    if (filter === 'retired') params.set('status', 'retired');
    if (q.trim() !== '') params.set('q', q.trim());
    const query = params.toString();
    request<Envelope<{ layouts: TemplateRow[] }>>('GET', `layouts${query ? `?${query}` : ''}`)
      .then((res) => {
        if (!live) return;
        const layouts = unwrap(res).layouts;
        // The service filters one kind at a time; the channel kinds are shown together, so they are picked out here.
        setRows(filter === 'channels' ? layouts.filter((l) => isChannelKind(l.kind)) : channels ? layouts : layouts.filter((l) => !isChannelKind(l.kind)));
        setFailed(null);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(e instanceof Error ? e.message : 'The templates could not be loaded.');
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [request, onError, filter, q, reloadKey, channels]);

  // Each template's thumbnail, once: a blog template as its reader page, a landing page template as the page a visitor
  // gets (the product's frame for both), a newsletter as the email an inbox shows.
  useEffect(() => {
    if (!rows) return;
    rows.forEach((t) => {
      const id = `${t.key}@${t.version}`;
      if (asked.current.has(id)) return;
      asked.current.add(id);
      const done = (p: TemplatePreview | null) => {
        if (mounted.current) setPreviews((all) => ({ ...all, [id]: p }));
      };
      if ((t.kind === 'post' || t.kind === 'page') && framePreview) {
        framePreview(t.key).then((frame) => done(frame ? { nodes: [], tree: null, frame } : null)).catch(() => done(null));
      } else {
        request<Envelope<{ preview: { kind: string; html?: string; channel?: Record<string, unknown> } }>>('GET', `layouts/${encodeURIComponent(t.key)}/reader-preview`)
          .then((res) => {
            const p = unwrap(res).preview;
            done(p?.channel && isChannelKind(p.kind) ? { nodes: [], tree: null, channel: { kind: p.kind, fields: p.channel } } : { nodes: [], tree: null, html: p?.html ?? null });
          })
          .catch(() => done(null));
      }
    });
  }, [rows, framePreview, request]);

  const act = useCallback(async (method: 'POST', path: string, body?: Record<string, unknown>) => {
    const res = await request<Envelope<{ layout: TemplateRow }>>(method, path, body);
    reload();

    return unwrap(res).layout;
  }, [request, reload]);

  return {
    filter, setFilter, q, setQ, rows, failed, reload,
    previewOf: (t: TemplateRow) => previews[`${t.key}@${t.version}`],
    duplicate: (t: TemplateRow, name: string) => act('POST', 'layouts', { kind: t.kind, name, from: t.key }),
    retire: (t: TemplateRow) => act('POST', `layouts/${encodeURIComponent(t.key)}/retire`),
    restore: (t: TemplateRow) => act('POST', `layouts/${encodeURIComponent(t.key)}/restore`),
  };
}
