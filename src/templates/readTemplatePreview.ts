import { isChannelKind } from '../blog/share/ShareFrames';
import type { TemplatePreview } from '../blog/useCreatePostFlow';
import { unwrap, type Envelope } from '../plan/types';
import type { TemplateRow } from './useTemplates';

type Request = <T>(method: 'GET', path: string) => Promise<T>;

/**
 * A template as its reader gets it: a post or a sign-up page as the product's own page (`framePreview`), a newsletter as
 * the email, a LinkedIn or Google piece in its own frame. Null when it cannot be drawn: the picture is then its shape.
 */
export async function readTemplatePreview(request: Request, t: Pick<TemplateRow, 'key' | 'kind'>, framePreview?: (key: string) => Promise<string | null>): Promise<TemplatePreview | null> {
  try {
    if ((t.kind === 'post' || t.kind === 'page') && framePreview) {
      const frame = await framePreview(t.key);

      return frame ? { nodes: [], tree: null, frame } : null;
    }
    const p = unwrap(await request<Envelope<{ preview: { kind: string; html?: string; channel?: Record<string, unknown> } }>>('GET', `layouts/${encodeURIComponent(t.key)}/reader-preview`)).preview;

    return p?.channel && isChannelKind(p.kind) ? { nodes: [], tree: null, channel: { kind: p.kind, fields: p.channel } } : { nodes: [], tree: null, html: p?.html ?? null };
  } catch {
    return null;
  }
}
