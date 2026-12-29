import { useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { refusalOf, useEveryday, usePlace, useRead, type Way } from './host';
import { Acts, Bones, Card, Chips, Field, FIELD, Go, Mid, NotLoaded, Picks, Pill, Press, Row, Rows, Say, Win } from './parts';
import { clock, count, day, daysFromNow, quoted, when } from './words';
import type { News } from './ThisWeek';

interface OneNews extends News {
  open: boolean;
  post_uuid: string | null;
  campaign_uuid: string | null;
  read_at: string | null;
  /** How many asked for every update, so an email today may reach them. */
  every_update: number;
  next_letter: { uuid: string; subject: string } | null;
}

/** One piece of news: what happened, whom of ours it is about, and in which ways to tell it. */
export function NewsPage({ id }: { id: string }) {
  const { request, words, notify, onError, canEdit } = useGrowth();
  const { href, go, writer } = useEveryday();
  const { data, failed, again } = useRead<{ news: OneNews }>(`everyday/news/${encodeURIComponent(id)}`);
  const [ways, setWays] = useState<Way[]>(['post']);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const n = data?.news ?? null;
  usePlace(n?.title ?? 'News', 'New from the government', { label: 'This week', href: href('week') });

  if (n === null) return <Mid>{failed ? <NotLoaded what="This piece of news" again={again} /> : <Bones what="the news" cards={2} />}</Mid>;

  const whom = n.audience ? words.audiences[n.audience] ?? null : null;
  const left = n.best_by ? daysFromNow(n.best_by) : null;
  // The words for LinkedIn and Google are made from the post, so they bring it along.
  const take = (way: Way) => setWays((had) => {
    const now = had.includes(way) ? had.filter((w) => w !== way) : [...had, way];
    if (way === 'words' && now.includes('words') && !now.includes('post')) return ['post', ...now];

    return way === 'post' && !now.includes('post') ? now.filter((w) => w !== 'words') : now;
  });

  async function write() {
    if (writer === null || n === null) return;
    setBusy(true);
    setRefused(null);
    try {
      const writing = await writer.start({ news: n.id, ways, words: note.trim() || undefined });
      go(href('writing', writing.id));
    } catch (e) {
      const why = refusalOf(e);
      if (why !== null) setRefused(why);
      else onError(e);
      setBusy(false);
    }
  }

  return (
    <Mid>
      <section className="ge-card">
        {n.open && left !== null ? <Pill tone={left < 0 ? 'plain' : 'act'}>{left < 0 ? `Best told by ${day(n.best_by!)}` : left === 0 ? 'Best told today' : `Best told by ${day(n.best_by!)}`}</Pill> : null}
        <h2 className="ge-h" style={{ marginTop: 8 }}>{n.title}</h2>
        <p className="ge-sub">{n.detail}</p>
        {n.people ? <Say title="Who of ours it is about">{`${count(n.people, 'person who gets our emails', 'people who get our emails')}${whom ? `: ${whom}` : ''}.`}</Say> : null}
        <p className="ge-source">
          Where it stands: {n.source_url ? <a href={n.source_url} target="_blank" rel="noopener noreferrer">{n.source_name ?? 'the official page'}</a> : n.source_name ?? 'an official page'}
          {n.read_at ? `, read ${when(n.read_at)} at ${clock(n.read_at)}` : null}
        </p>
      </section>

      {!n.open ? (
        <Card title="This is told already, or was left out">
          <Acts>
            {n.post_uuid ? <Go look="go" to={href('post', n.post_uuid)}>Open the post</Go> : null}
            {n.campaign_uuid ? <Go to={href('newsletter', n.campaign_uuid)}>Open the email</Go> : null}
            <Go look="text" to={href('older')}>Older news</Go>
          </Acts>
        </Card>
      ) : canEdit ? (
        <Card title="How do you want to tell it?" says="Take one, or more. I write each one, and nothing goes out before you have read it.">
          <Picks many label="How do you want to tell it?" taken={ways} onTake={take} options={[
            { value: 'post', label: 'A post on the blog', says: 'People find it for years' },
            { value: 'email', label: 'An email today', says: n.every_update > 0 ? `To ${n.every_update === 1 ? 'the 1 person' : `the ${n.every_update.toLocaleString('en-US')} people`} who asked for every update` : 'Nobody has asked for every update yet', off: n.every_update === 0 },
            { value: 'part', label: 'A part of the next newsletter', says: n.next_letter ? quoted(n.next_letter.subject) : 'I start one with it' },
            { value: 'words', label: 'For LinkedIn and Google', says: 'Short words you copy, made from the post' },
          ]} />
          <Field label="What should I not forget?">{(at) => <textarea id={at} className={FIELD} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: most of our readers wait for the general rounds" />}</Field>
          {refused ? <Say tone="warn">{refused}</Say> : null}
          <Acts>
            {writer !== null ? <Press look="go" busy={busy} disabled={ways.length === 0} onClick={() => void write()}>{busy ? 'One moment' : 'Write it for me'}</Press> : null}
            <Go to={href('from_template')}>I write it myself</Go>
            <Press look="text" onClick={() => setLeaving(true)}>Not for our people</Press>
          </Acts>
        </Card>
      ) : null}

      {leaving ? <LeaveOut onClose={() => setLeaving(false)} onLeave={async (why) => {
        await request('POST', `plan/radar/${n.id}/dismiss`, { reason: why });
        notify('Left out. You find it under Older news.');
        go(href('week'));
      }} /> : null}
    </Mid>
  );
}

const WHYS = ['We told it already', 'Too few of our people', 'Too late', 'Something else'].map((label) => ({ value: label, label }));

function LeaveOut({ onClose, onLeave }: { onClose: () => void; onLeave: (why: string) => Promise<void> }) {
  const { onError } = useGrowth();
  const [why, setWhy] = useState<string | null>(null);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const said = why === 'Something else' ? other.trim() : why;

  return (
    <Win title="Not for our people?" says="It leaves this page. You find it under Older news." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={!said} onClick={() => {
        setBusy(true);
        onLeave(said!).catch((e) => { onError(e); setBusy(false); });
      }}>Leave it out</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <p className="ge-label">Why<span className="ge-star" title="Needed"> *</span></p>
      <Chips label="Why" value={why} options={WHYS} onChange={setWhy} />
      {why === 'Something else' ? <Field label="What is it?" need>{(at) => <input id={at} className={FIELD} maxLength={280} value={other} onChange={(e) => setOther(e.target.value)} />}</Field> : null}
    </Win>
  );
}

interface OldNews extends News {
  state: 'late' | 'told' | 'left_out';
  why: string | null;
  post: { uuid: string; title: string } | null;
}

/** News past its best day, told already, or left out. */
export function OlderNews() {
  const { request, notify, onError, canEdit } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ news: OldNews[] }>('everyday/older-news');
  const [busy, setBusy] = useState<number | null>(null);
  usePlace('Older news', 'The best day to tell it has passed, or you left it out', { label: 'This week', href: href('week') });

  if (data === null) return <Mid>{failed ? <NotLoaded what="The older news" again={again} /> : <Bones what="the older news" />}</Mid>;
  if (data.news.length === 0) return <Mid><Card title="No older news" says="News stands here once its best day has passed, once it is told, or when you leave it out."><Acts><Go to={href('week')}>Back to this week</Go></Acts></Card></Mid>;

  async function bringBack(n: OldNews) {
    setBusy(n.id);
    try {
      const body = await request<{ data: { news: { in_time: boolean } } }>('POST', `everyday/news/${n.id}/bring-back`, {});
      notify(body.data.news.in_time ? 'It stands under This week again.' : 'It is back. Its best day has passed, so it stays here.');
      again();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(null);
    }
  }

  const says = (n: OldNews) => [
    n.seen_at ? day(n.seen_at) : null,
    n.state === 'late' && n.best_by ? `Best told by ${day(n.best_by)}` : null,
    n.state === 'told' && n.post ? `Told in ${quoted(n.post.title)}` : null,
    n.state === 'left_out' ? `Left out${n.why ? `: ${n.why.charAt(0).toLowerCase()}${n.why.slice(1)}` : ''}` : null,
  ].filter(Boolean).join('. ');

  return (
    <Mid>
      <Card>
        <Rows label="Older news">
          {data.news.map((n) => (
            <Row key={n.id} name={n.title} says={says(n)} pill={<Pill tone={n.state === 'told' ? 'good' : 'plain'}>{n.state === 'told' ? 'Told' : n.state === 'late' ? 'Too late' : 'Left out'}</Pill>}>
              {n.state === 'late' ? <Go look="text" to={href('news', String(n.id))}>{canEdit ? 'Tell people anyway' : 'Open'}</Go>
                : n.state === 'told' ? (n.post ? <Go look="text" to={href('post', n.post.uuid)}>Open the post</Go> : null)
                  : canEdit ? <Press look="text" busy={busy === n.id} onClick={() => void bringBack(n)}>Bring it back</Press> : null}
            </Row>
          ))}
        </Rows>
      </Card>
    </Mid>
  );
}
