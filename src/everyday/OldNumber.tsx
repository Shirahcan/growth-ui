import { useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { refusalOf, useEveryday, usePlace, useRead } from './host';
import { Acts, Bones, Card, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from './parts';
import type { PostOnTheBlog } from './PostPage';
import { count, day } from './words';

interface OldNumber {
  number: number;
  text: string;
  state: 'changed' | 'gone' | 'unchecked' | 'date';
  label: string | null;
  was: string | null;
  now: string | null;
  as_of: string | null;
  look_by: string | null;
  source: { label: string; url: string } | null;
  places: { where: string; before: string; after: string }[];
}

interface Old {
  asked: boolean;
  unfinished: boolean;
  numbers: OldNumber[];
}

interface SaidToo { uuid: string; title: string; at: string | null; opened: number }

/** What is old in a post: what stands there, what is true now, and one press to put it right. */
export function OldNumberPage({ uuid }: { uuid: string }) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const at = `everyday/posts/${encodeURIComponent(uuid)}`;
  const post = useRead<{ post: PostOnTheBlog }>(at);
  const { data, failed, again } = useRead<Old>(`${at}/old`);
  const [done, setDone] = useState<{ title: string; saidToo: SaidToo[] } | null>(null);
  const p = post.data?.post ?? null;
  usePlace(p?.title || 'An old number', p && !done ? `On the blog${p.since ? ` since ${day(p.since)}` : ''}${p.did.people > 0 ? `, read by ${count(p.did.people, 'person', 'people')}` : ''}` : undefined, { label: 'This week', href: href('week') });

  if (data === null) return <Mid>{failed ? <NotLoaded what="The official numbers" says="The post is as it was." again={again} /> : <Bones what="the official numbers" />}</Mid>;

  return (
    <Mid>
      {done ? (
        <Card title="The blog has the new number" says="The words of before are kept.">
          {done.saidToo.length > 0 ? (
            <Rows>
              {done.saidToo.map((s) => <Row key={s.uuid} name={`“${s.title}” said the old one too`} says={`An email${s.at ? ` of ${day(s.at)}` : ''}${s.opened > 0 ? `, opened by ${count(s.opened, 'person', 'people')}` : ''}`}><Go look="text" to={href('newsletter_results', s.uuid)}>See who</Go></Row>)}
            </Rows>
          ) : null}
          <Acts><Go look="go" to={href('week')}>Back to this week</Go><Go look="text" to={href('post_live', uuid)}>See the post</Go></Acts>
        </Card>
      ) : null}
      {!data.asked ? <Card title="The official numbers could not be read just now" says="So I cannot say whether this post is old. Readers see it as before."><Acts><Press look="go" onClick={again}>Try again</Press></Acts></Card> : null}
      {data.asked && data.numbers.length === 0 && !done ? <Card title="Nothing is old in it" says="Every number is as on its official page."><Acts><Go look="go" to={href('post_live', uuid)}>See the post</Go></Acts></Card> : null}
      {data.numbers.map((n) => (
        <One key={`${n.number}-${n.now}`} uuid={uuid} n={n} unfinished={data.unfinished} canEdit={canEdit} onFixed={(saidToo) => { setDone((d) => ({ title: n.text, saidToo: [...(d?.saidToo ?? []), ...saidToo] })); again(); }} onLeft={again} />
      ))}
    </Mid>
  );
}

const TITLES: Record<OldNumber['state'], string> = { changed: 'One number is old', gone: 'One number is on no official page now', unchecked: 'One number was never compared', date: 'The day to look at this again has passed' };

function One({ uuid, n, unfinished, canEdit, onFixed, onLeft }: { uuid: string; n: OldNumber; unfinished: boolean; canEdit: boolean; onFixed: (saidToo: SaidToo[]) => void; onLeft: () => void }) {
  const { request, notify, onError } = useGrowth();
  const { href } = useEveryday();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const can = n.state === 'changed' && n.places.length > 0 && !unfinished;

  async function useIt() {
    setBusy(true);
    setRefused(null);
    try {
      const res = await request<{ data: { said_too: SaidToo[] } }>('POST', `everyday/posts/${uuid}/old/use`, { number: n.number, now: n.now });
      notify('The blog has the new number.');
      onFixed(res.data.said_too);
    } catch (e) {
      const why = refusalOf(e);
      if (why) setRefused(why);
      else onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={TITLES[n.state]} says={n.state === 'date' ? `Somebody asked to look at it again by ${n.look_by ? day(n.look_by) : 'a day that has passed'}.` : n.label ?? undefined}>
      <Rows>
        <Row name={n.was ?? n.text} says="Stands in our post" pill={<Pill tone="act">{n.state === 'changed' ? 'Old' : 'To look at'}</Pill>} />
        {n.now !== null ? (
          <Row name={n.now} pill={<Pill tone="good">Now</Pill>} says={<>{n.source ? <>On <a className="ge-any ge-link" href={n.source.url} target="_blank" rel="noopener noreferrer">{n.source.label || n.source.url}</a></> : 'On its official page'}{n.as_of ? `, as of ${day(n.as_of)}` : ''}</>} />
        ) : null}
      </Rows>
      {can ? (
        <Say title={n.places.length === 1 ? 'I would change this one place' : `I would change these ${n.places.length} places`}>
          <ul className="ge-list">{n.places.map((pl, i) => <li key={i}><span className="ge-soft">{pl.where}</span>{marked(pl.after, n.now!)}</li>)}</ul>
        </Say>
      ) : null}
      {n.state === 'changed' && unfinished ? <Say tone="warn" title="The post has other changes that readers do not see yet">They would go on the blog with the new number. Change the number in the post, and put both on the blog when you are ready.</Say> : null}
      {n.state === 'changed' && !unfinished && n.places.length === 0 ? <Say>I did not find “{n.was}” in the words of the post, so it says it in another way. Change it there yourself.</Say> : null}
      {n.state === 'unchecked' ? <Say>The official page could not be read when this post went on the blog. Compare the two yourself.</Say> : null}
      {refused ? <Say tone="warn">{refused}</Say> : null}
      {canEdit ? (
        <Acts>
          {can ? <Press look="go" busy={busy} onClick={() => void useIt()}>Use the new number</Press> : null}
          <Go look={can ? 'line' : 'go'} to={href('post', uuid)}>I change it myself</Go>
          <Press look="text" onClick={() => setLeaving(true)}>It is right as it is</Press>
        </Acts>
      ) : null}
      {leaving ? <Leave uuid={uuid} n={n} onClose={() => setLeaving(false)} onDone={() => { setLeaving(false); onLeft(); }} /> : null}
    </Card>
  );
}

/** The new number stands out in the sentence it goes into. */
function marked(text: string, now: string) {
  const at = text.indexOf(now);

  return at < 0 ? text : <>{text.slice(0, at)}<b className="ge-in">{now}</b>{text.slice(at + now.length)}</>;
}

function Leave({ uuid, n, onClose, onDone }: { uuid: string; n: OldNumber; onClose: () => void; onDone: () => void }) {
  const { request, notify, onError } = useGrowth();
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function leave() {
    setBusy(true);
    setRefused(null);
    try {
      await request('POST', `everyday/posts/${uuid}/old/leave`, { number: n.number, why: why.trim() });
      notify('Left as it is.');
      onDone();
    } catch (e) {
      const said = refusalOf(e);
      if (said) setRefused(said);
      else onError(e);
      setBusy(false);
    }
  }

  return (
    <Win title="It is right as it is?" says={n.state === 'date' ? 'Then I stop saying so for this day.' : `Then I stop saying so ${n.now ? 'for this number, until it changes again' : 'until an official page has it again'}.`} onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={why.trim() === ''} onClick={() => void leave()}>Leave it</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="Why" need refused={refused} hint="Only we see it.">{(id) => <textarea id={id} className={FIELD} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example: the post speaks about 2026 on purpose" />}</Field>
    </Win>
  );
}
