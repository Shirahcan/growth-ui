import { useEffect, useState } from 'react';
import { isChannelKind } from '../../blog/share/ShareFrames';
import type { TemplatePreview } from '../../blog/useCreatePostFlow';
import { useGrowth } from '../../GrowthProvider';
import { readTemplatePreview } from '../../templates/readTemplatePreview';
import type { TemplateRow } from '../../templates/useTemplates';
import { useEveryday, useRead } from '../host';
import { usePress } from '../people/Windows';
import { Dots, Go, Press, Win } from '../parts';
import { useCopy } from '../people/Windows';
import { count } from '../words';

/** What a template is for, in the words the pages use. */
export const FOR_WHAT: Record<TemplateRow['kind'], string> = {
  post: 'posts', email: 'newsletters', page: 'sign-up pages', linkedin_post: 'LinkedIn', linkedin_article: 'LinkedIn articles', google_post: 'Google', medium: 'Medium',
};

/** The button that begins something with it. A LinkedIn or Google one is taken where a post is shared, so it has none. */
const WRITE_WITH: Partial<Record<TemplateRow['kind'], string>> = { post: 'Write with it', email: 'Start a newsletter with it', page: 'Make a sign-up page with it' };

/** "31 posts", or nothing while nobody began with it or nobody counts. */
export const usedBy = (t: TemplateRow): string | null => (t.used ? count(t.used, t.kind === 'email' ? 'newsletter' : 'post', t.kind === 'email' ? 'newsletters' : 'posts') : null);

/** The templates in use, or those put away; the LinkedIn and Google ones only where they are used. */
export function useShelf(away = false) {
  const channels = useEveryday().templates?.channels ?? false;
  const read = useRead<{ layouts: TemplateRow[] }>(away ? 'layouts?status=retired' : 'layouts');

  return { ...read, rows: read.data?.layouts.filter((t) => channels || !isChannelKind(t.kind)) ?? null };
}

/** Undefined while it is drawn; null when it cannot be. */
export function usePicture(t: Pick<TemplateRow, 'key' | 'kind' | 'version'>): TemplatePreview | null | undefined {
  const { request } = useGrowth();
  const frame = useEveryday().templates?.frame;
  const id = `${t.key}@${t.version}`;
  const { key, kind } = t;
  const [got, setGot] = useState<{ id: string; picture: TemplatePreview | null } | null>(null);
  useEffect(() => {
    let live = true;
    void readTemplatePreview(request, { key, kind }, frame).then((picture) => live && setGot({ id, picture }));

    return () => {
      live = false;
    };
  }, [request, frame, id, key, kind]);

  return got?.id === id ? got.picture : undefined;
}

/** Begins something with it. A post opens at once; a newsletter and a sign-up page ask their first question. */
export function WriteWith({ template: t, look = 'go' }: { template: TemplateRow; look?: 'go' | 'line' }) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const start = useStartPost();
  const words = WRITE_WITH[t.kind];
  if (!canEdit || words === undefined || t.status === 'retired') return null;
  if (t.kind !== 'post') return <Go look={look} to={href('template_write', `${t.kind}|${t.key}`)}>{words}</Go>;

  return <Press look={look} busy={start.busy} onClick={() => void start.press({ layout_key: t.key })}>{words}<span className="ge-hidden">: {t.name}</span></Press>;
}

export function useStartPost(): { busy: boolean; refused: string | null; press: (from: { layout_key: string } | { empty: true }) => Promise<void> } {
  const { request } = useGrowth();
  const { href, go } = useEveryday();
  const { busy, refused, press } = usePress();

  return {
    busy,
    refused,
    press: (from) => press(async () => {
      const made = await request<{ data: { post: { uuid: string } } }>('POST', 'blog/posts', from);
      go(href('post', made.data.post.uuid));
    }),
  };
}

/** What can be done with one template, the same on the shelf and on its page. */
export function TemplateDots({ template: t, onAway, open = true }: { template: TemplateRow; onAway: () => void; /** Leads to its page: not on that page. */ open?: boolean }) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const copy = useCopy();
  const start = useStartPost();
  const [asking, setAsking] = useState(false);
  const words = WRITE_WITH[t.kind];

  return (
    <>
      <Dots about={t.name} items={[
        { label: 'See it as a reader', hidden: !open, to: href('template', t.key) },
        { label: words ?? '', hidden: !canEdit || !open || words === undefined, ...(t.kind === 'post' ? { act: () => void start.press({ layout_key: t.key }) } : { to: href('template_write', `${t.kind}|${t.key}`) }) },
        { label: 'Change it', hidden: !canEdit || !open, to: href('template_edit', t.key) },
        { label: 'Make a copy', hidden: !canEdit, to: href('template_new', `copy:${t.key}`) },
        { label: 'Copy its name', act: () => void copy(t.name, 'Its name is copied.') },
        { label: 'Put it away', red: true, hidden: !canEdit, act: () => setAsking(true) },
      ]} />
      {asking ? <PutAway template={t} onClose={() => setAsking(false)} onDone={() => { setAsking(false); onAway(); }} /> : null}
    </>
  );
}

function PutAway({ template: t, onClose, onDone }: { template: TemplateRow; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();
  const used = usedBy(t);

  return (
    <Win
      title="Put it away?"
      says={`Nobody can start with it any more. ${used ? `The ${used} ${t.used === 1 ? 'stays' : 'stay'}, and you` : 'You'} can bring it back.`}
      onClose={onClose}
      acts={
        <>
          <Press look="go" busy={busy} onClick={() => void press(async () => {
            await request('POST', `layouts/${encodeURIComponent(t.key)}/retire`);
            notify('It is put away.');
            onDone();
          })}>Put it away</Press>
          <Press look="text" onClick={onClose}>Leave it</Press>
        </>
      }
    >
      {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
    </Win>
  );
}
