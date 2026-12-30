import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say } from '../parts';
import type { BeforeTheBlog } from './types';

interface Details {
  values: Record<string, unknown>;
  revision: number;
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const manyOf = (v: unknown): string[] => text(v).split(/[,\n;]+/).map((x) => x.trim()).filter((x) => x !== '');

/** The post as somebody sees it among Google's answers, and the two lines one can write for it. */
export function PostGoogle({ uuid }: { uuid: string }) {
  const { href } = useEveryday();
  const at = encodeURIComponent(uuid);
  const before = useRead<{ before: BeforeTheBlog }>(`everyday/posts/${at}/before`);
  const details = useRead<Details>(`blog/posts/${at}/document/fields`);
  const title = text(details.data?.values.title);
  usePlace('How Google shows it', title || undefined, { label: 'The post', href: href('post', uuid) });
  const again = () => { before.again(); details.again(); };

  if (before.data === null || details.data === null) return <Mid>{before.failed || details.failed ? <NotLoaded what="How Google shows it" says="The post is safe." again={again} /> : <Bones what="how Google shows it" cards={2} />}</Mid>;

  return <Lines key={details.data.revision} uuid={uuid} google={before.data.before.google} details={details.data} onKept={again} />;
}

function Lines({ uuid, google, details, onKept }: { uuid: string; google: BeforeTheBlog['google']; details: Details; onKept: () => void }) {
  const { request, onError, notify, canEdit, words } = useGrowth();
  const { href } = useEveryday();
  const was = { title: text(details.values.meta_title), line: text(details.values.meta_description) };
  const [title, setTitle] = useState(was.title || google.title);
  const [line, setLine] = useState(was.line || google.line);
  const [adding, setAdding] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { title_max, meta_min, meta_max } = google.limits;
  const changed = title.trim() !== (was.title || google.title) || line.trim() !== (was.line || google.line);

  /** One after the other: each answers the number the next one needs. */
  async function keep(fields: [string, unknown][], done: string) {
    setBusy(true);
    setRefused(null);
    try {
      let revision = details.revision;
      for (const [name, value] of fields) {
        revision = unwrap(await request<Envelope<{ revision: number }>>('PUT', `blog/posts/${uuid}/document/fields/${name}`, { value, revision })).revision;
      }
      notify(done);
      onKept();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
    } finally {
      setBusy(false);
    }
  }

  const focus = text(details.values.focus_keyword).trim();
  const more = manyOf(details.values.secondary_keywords);
  const asked = adding.trim();
  function add() {
    if (asked === '') return;
    if (focus === '') void keep([['focus_keyword', asked]], 'Kept.');
    else void keep([['secondary_keywords', [...more, asked].join(', ')]], 'Kept.');
  }

  return (
    <Mid>
      <Card>
        <div className="ge-found" aria-label="As Google shows it">
          <span className="ge-soft">{google.address ? google.address.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/[^/]*$/, '').replace(/\//g, ', ') : 'Our blog'}</span>
          <b>{cut(title, title_max) || 'Without a title'}</b>
          <p>{cut(line, meta_max) || 'Google takes a sentence from the post, one it chooses itself.'}</p>
        </div>
        <Field label="Title in Google" need hint={`${title.trim().length} of about ${title_max} letters${title.trim().length > title_max ? '. Google cuts the rest' : ''}`}>
          {(id) => <input id={id} className={FIELD} value={title} maxLength={200} disabled={!canEdit} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field label="The line under it" need hint={`${line.trim().length} of about ${meta_max} letters${line.trim().length < meta_min ? `. At least ${meta_min}` : line.trim().length > meta_max ? '. Google cuts the rest' : ''}`}>
          {(id) => <textarea id={id} rows={3} className={FIELD} value={line} maxLength={500} disabled={!canEdit} onChange={(e) => setLine(e.target.value)} />}
        </Field>
        {refused ? <Say tone="warn">{refused}</Say> : null}
        {canEdit ? (
          <Acts>
            <Press look="go" busy={busy} disabled={!changed || title.trim() === ''} onClick={() => void keep([['meta_title', title.trim()], ['meta_description', line.trim() || null]], 'Kept. Readers see it once the post is on the blog.')}>Keep it</Press>
            <Go to={href('post_ask', `${uuid}|Write the title and the line Google shows for this post. The title has at most ${title_max} letters, the line ${meta_min} to ${meta_max}.`)}>Write it for me</Go>
          </Acts>
        ) : null}
      </Card>
      <Card title="What people type to find it" says={google.asked.length === 0 ? 'Say it in their words, not in ours. The first one matters most.' : undefined}>
        <Rows label="What people type to find it">
          {google.asked.map((a) => (
            <Row key={a.words} name={a.words} pill={a.title || a.text ? <Pill tone="good">Good</Pill> : <Pill tone="act">To add</Pill>}
              says={a.title && a.start ? 'Stands in the title and in the first lines' : a.title ? 'Stands in the title' : a.start ? 'Stands in the first lines' : a.text ? 'Stands further down in the post' : 'Not in the words yet'}>
              {canEdit && !a.title && !a.text ? <Go look="text" to={href('post_ask', `${uuid}|Say “${a.words}” in the post where it fits, in a sentence a person would write.`)}>Add it<span className="ge-hidden"> {a.words}</span></Go> : null}
            </Row>
          ))}
        </Rows>
        {canEdit && google.asked.length < 12 ? (
          <>
            <Field label={google.asked.length === 0 ? 'What would somebody type?' : 'Something else they type'}>{(id) => <input id={id} className={FIELD} value={adding} maxLength={120} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder="For example: how long does a work permit take" />}</Field>
            <Acts><Press busy={busy} disabled={asked === ''} onClick={add}>Keep these words</Press></Acts>
          </>
        ) : null}
        <Say>{words.assistant} writes only when you ask, and nothing changes on the blog until you put it there.</Say>
      </Card>
    </Mid>
  );
}

/** Google ends a long title or line at a word. */
function cut(t: string, most: number): string {
  const s = t.trim();
  if (s.length <= most) return s;
  const short = s.slice(0, most);

  return `${short.slice(0, Math.max(short.lastIndexOf(' '), most - 20))}…`;
}
