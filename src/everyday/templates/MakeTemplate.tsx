import { useState } from 'react';
import { isChannelKind, type ChannelKind } from '../../blog/share/ShareFrames';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import type { TemplateRow } from '../../templates/useTemplates';
import { useEveryday, usePlace, useRead } from '../host';
import { usePress } from '../people/Windows';
import { Acts, Chips, Field, FIELD, Go, Mid, Picks, Press, Row, Rows, Say } from '../parts';
import { when } from '../words';
import { FOR_WHAT, useShelf } from './pieces';

type What = 'post' | 'email' | 'page' | 'channel';
type From = 'ours' | 'written' | 'nothing';

const WHAT: { value: What; label: string }[] = [
  { value: 'post', label: 'A post' }, { value: 'email', label: 'A newsletter' }, { value: 'page', label: 'A sign-up page' }, { value: 'channel', label: 'LinkedIn or Google' },
];

const CHANNELS: { value: ChannelKind; label: string }[] = [
  { value: 'linkedin_post', label: 'A LinkedIn post' }, { value: 'linkedin_article', label: 'A LinkedIn article' }, { value: 'google_post', label: 'Google' }, { value: 'medium', label: 'Medium' },
];

const whatOf = (kind: TemplateRow['kind']): What => (isChannelKind(kind) ? 'channel' : kind);

interface Piece {
  uuid: string;
  title: string;
  says: string;
}

/** What a new template begins as: a copy of one of ours, something we wrote, or an empty page. */
export interface MakeFrom {
  copy?: string | null;
  post?: string | null;
  newsletter?: string | null;
  title?: string | null;
}

/** One page: for what, from what, and its name. */
export function MakeTemplate({ from }: { from?: MakeFrom }) {
  const { request } = useGrowth();
  const { href, go, templates } = useEveryday();
  const shelf = useShelf();
  const given = from?.post ?? from?.newsletter ?? null;
  const copied = shelf.rows?.find((t) => t.key === from?.copy) ?? null;
  const [picked, setPicked] = useState<{ what?: What; from?: From; channel?: ChannelKind; template?: string; piece?: Piece; name?: string; words: 'guidance' | 'keep' }>({ words: 'guidance' });
  const { busy, refused, press } = usePress();
  usePlace('Make a template', undefined, { label: 'Templates', href: href('templates') });

  const what: What = picked.what ?? (from?.newsletter ? 'email' : copied ? whatOf(copied.kind) : 'post');
  const how: From = picked.from ?? (given ? 'written' : 'ours');
  const written = what === 'post' || what === 'email';
  const ours = (shelf.rows ?? []).filter((t) => whatOf(t.kind) === what);
  const template = ours.find((t) => t.key === (picked.template ?? from?.copy)) ?? null;
  const piece = picked.piece ?? (given && what === (from?.newsletter ? 'email' : 'post') ? { uuid: given, title: from?.title ?? 'The one you came from', says: '' } : null);
  const name = picked.name ?? (how === 'ours' && template ? `${template.name}, a copy` : how === 'written' && piece?.title ? piece.title.slice(0, 120) : '');
  const kind: TemplateRow['kind'] = what === 'channel' ? (how === 'ours' && template ? template.kind : picked.channel ?? 'linkedin_post') : what;
  const ready = name.trim() !== '' && (how === 'nothing' || (how === 'ours' ? template !== null : piece !== null));

  const make = () => press(async () => {
    const body = { name: name.trim() };
    const made = how === 'written' && piece
      ? await request<Envelope<{ layout: TemplateRow }>>('POST', `layouts/${what === 'email' ? 'from-campaign' : 'from-post'}/${encodeURIComponent(piece.uuid)}`, { ...body, words: picked.words })
      : await request<Envelope<{ layout: TemplateRow }>>('POST', 'layouts', { ...body, kind, ...(how === 'ours' && template ? { from: template.key } : {}) });
    go(href('template_edit', unwrap(made).layout.key));
  });

  return (
    <Mid>
      <section className="ge-card">
        <h2 className="ge-h">For what?</h2>
        <div className="ge-choose">
          <Chips label="For what?" value={what} onChange={(v) => setPicked((p) => ({ words: p.words, what: v, from: p.from === 'written' && v !== 'post' && v !== 'email' ? 'ours' : p.from }))} options={WHAT.filter((w) => w.value !== 'channel' || templates?.channels)} />
        </div>
        <h2 className="ge-h" style={{ marginTop: 20 }}>From what?</h2>
        <Picks label="From what?" taken={[how]} onTake={(v) => setPicked((p) => ({ ...p, from: v, name: undefined }))} options={[
          { value: 'ours', label: 'One of ours', says: 'A copy you change' },
          ...(written ? [{ value: 'written' as const, label: 'Something we wrote', says: what === 'email' ? 'A newsletter' : 'A post' }] : []),
          { value: 'nothing', label: 'Nothing', says: 'An empty page' },
        ]} />
        {how === 'ours' ? (
          <Field label="Which one" need>
            {(id) => (
              <select id={id} className={FIELD} value={template?.key ?? ''} onChange={(e) => setPicked((p) => ({ ...p, template: e.target.value }))}>
                <option value="">{shelf.rows === null ? (shelf.failed ? 'They did not load' : 'One moment…') : 'Choose one'}</option>
                {ours.map((t) => <option key={t.key} value={t.key}>{isChannelKind(t.kind) ? `${t.name} (${FOR_WHAT[t.kind]})` : t.name}</option>)}
              </select>
            )}
          </Field>
        ) : null}
        {how === 'written' && written ? (
          <>
            {piece ? (
              <Rows label="From"><Row name={piece.title} says={piece.says || undefined}><Press look="text" onClick={() => setPicked((p) => ({ ...p, piece: undefined, name: undefined }))} hidden={picked.piece === undefined}>Another one</Press></Row></Rows>
            ) : <FindPiece what={what as 'post' | 'email'} onTake={(p) => setPicked((was) => ({ ...was, piece: p }))} />}
            <div className="ge-label">Its words</div>
            <Chips label="Its words" value={picked.words} onChange={(words) => setPicked((p) => ({ ...p, words }))} options={[{ value: 'guidance', label: 'Say what goes there' }, { value: 'keep', label: 'Leave them as an example' }]} />
          </>
        ) : null}
        {what === 'channel' && how === 'nothing' ? (
          <>
            <div className="ge-label">Where</div>
            <Chips label="Where" value={picked.channel ?? 'linkedin_post'} onChange={(channel) => setPicked((p) => ({ ...p, channel }))} options={CHANNELS} />
          </>
        ) : null}
        <Field label="Its name" need refused={refused}>
          {(id) => <input id={id} className={FIELD} maxLength={120} value={name} onChange={(e) => setPicked((p) => ({ ...p, name: e.target.value }))} />}
        </Field>
        <Acts>
          <Press look="go" busy={busy} disabled={!ready} onClick={() => void make()}>Make it</Press>
          <Go look="text" to={href('templates')}>Go back</Go>
        </Acts>
      </section>
    </Mid>
  );
}

function FindPiece({ what, onTake }: { what: 'post' | 'email'; onTake: (p: Piece) => void }) {
  const [q, setQ] = useState('');
  const wanted = q.trim();
  const posts = useRead<{ posts: { uuid: string; title: string; live?: boolean; updated_at?: string | null }[] }>(what === 'post' ? `blog/posts${wanted ? `?q=${encodeURIComponent(wanted)}` : ''}` : null);
  const letters = useRead<{ campaigns: { uuid: string; subject: string; status?: string; sent_at?: string | null }[] }>(what === 'email' ? 'campaigns' : null);
  const found: Piece[] | null = what === 'post'
    ? posts.data?.posts.map((p) => ({ uuid: p.uuid, title: p.title || 'Without a title', says: `${p.live ? 'On the blog' : 'Not on the blog'}${p.updated_at ? `. Changed ${when(p.updated_at)}` : ''}` })) ?? null
    : letters.data?.campaigns.filter((c) => (c.subject ?? '').toLowerCase().includes(wanted.toLowerCase())).map((c) => ({ uuid: c.uuid, title: c.subject || 'Without a subject', says: c.sent_at ? `Sent ${when(c.sent_at)}` : 'Not sent' })) ?? null;
  const failed = posts.failed || letters.failed;

  return (
    <>
      <input type="search" className={`${FIELD} ge-choose`} aria-label={what === 'post' ? 'Find a post' : 'Find a newsletter'} placeholder={what === 'post' ? 'Find a post' : 'Find a newsletter'} value={q} onChange={(e) => setQ(e.target.value)} />
      {failed ? <Say>I could not read them. <Press look="text" onClick={what === 'post' ? posts.again : letters.again}>Try again</Press></Say>
        : found === null ? <p className="ge-sub" role="status">One moment…</p>
          : found.length === 0 ? <Say>{wanted ? `Nothing we wrote has “${wanted}” in its name.` : 'Nothing is written yet.'}</Say>
            : <Rows label="What we wrote">{found.slice(0, 6).map((p) => <Row key={p.uuid} name={p.title} says={p.says}><Press look="text" onClick={() => onTake(p)}>Take it<span className="ge-hidden">: {p.title}</span></Press></Row>)}</Rows>}
    </>
  );
}
