import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { copyText } from '../../ui/primitives';
import { refusalOf, useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Dots, Field, FIELD, Go, Mid, NotLoaded, Numbers, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { count, day, number } from '../words';

export interface ShortLink {
  uuid: string;
  word: string;
  address: string | null;
  where: string | null;
  /** A link from before, made for an answer to a word somebody writes. */
  keyword: string | null;
  people: number;
}

export interface PageRead {
  uuid: string;
  title: string;
  headline: string;
  status: 'draft' | 'live' | 'paused';
  since: string | null;
  address: string | null;
  slug: string;
  found: 'search' | 'link_only';
  designed: boolean;
  gives: string;
  month: { came: number; left: number; yes: number; clients: number | null };
  waiting: number;
  /** After how many days whoever did not answer is asked once more; null when nobody is. */
  ask_again_days: number | null;
  list: string | null;
  people: number;
  links: ShortLink[];
}

const bare = (address: string) => address.replace(/^https?:\/\//, '');
type Asking = { what: 'close' | 'delete' } | { what: 'link' | 'drop'; link: ShortLink | null } | null;

/** One sign-up page: what it brings this month, the short links that lead to it, and the page itself. */
export function SignUpPage({ uuid }: { uuid: string }) {
  const { request, onError, notify, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const { data, failed, again } = useRead<{ page: PageRead }>(`everyday/pages/${encodeURIComponent(uuid)}`);
  const [asking, setAsking] = useState<Asking>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const p = data?.page ?? null;
  usePlace(p?.title || 'A sign-up page', p === null ? undefined : p.status === 'live' ? `A sign-up page${p.since ? `, open since ${day(p.since)}` : ''}` : p.status === 'paused' ? 'A sign-up page, closed for now' : 'A sign-up page, not open yet', { label: 'Written', href: href('written', 'page') });

  if (p === null) return <Mid>{failed ? <NotLoaded what="The page" says="It is safe, and visitors see it as before." again={again} /> : <Bones what="the page" cards={2} />}</Mid>;

  const live = p.status === 'live';
  const copy = (text: string, done: string) => void copyText(text).then((ok) => (ok ? notify(done) : onError(new Error('This browser did not let me copy it. Mark it and copy it by hand.'))));
  async function press(call: () => Promise<unknown>, done: string, then: () => void = again) {
    setBusy(true);
    setRefused(null);
    try {
      await call();
      notify(done);
      then();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
    } finally {
      setBusy(false);
      setAsking(null);
    }
  }
  const at = `landing-pages/${uuid}`;
  const kept = `${p.people === 1 ? 'The person who signed up stays' : `The ${number(p.people)} people stay`}.`;

  return (
    <>
      <div className="ge-two">
        <div className="ge-stack">
          <Card title="What it brings" says="This month">
            <Numbers items={[{ n: p.month.came, says: 'people came' }, { n: p.month.left, says: 'left an address' }, { n: p.month.yes, says: 'said yes in the email' }, { n: p.month.clients, says: p.month.clients === 1 ? 'became a client' : 'became clients' }]} />
            {p.waiting > 0 ? <Say>{count(p.waiting, 'person has', 'people have')} not pressed “Yes, it is me” yet.{p.ask_again_days !== null ? ` They get one reminder after ${count(p.ask_again_days, 'day', 'days')}.` : ''}</Say> : null}
            {p.people > 0 ? <Acts><Go to={href('signed_up', `${p.slug}|${p.title}`)}>{p.people === 1 ? 'See who signed up' : `See the ${number(p.people)}`}</Go></Acts> : p.status === 'draft' ? null : <Say>Nobody has signed up here yet.</Say>}
          </Card>
          <Card title="Short links to it" says="One for each place, so you see where people come from.">
            {p.links.length > 0 ? (
              <Rows label="Short links">
                {p.links.map((l) => (
                  <Row key={l.uuid} name={l.address ? bare(l.address) : l.word} says={`${l.where ?? `For the word “${l.keyword ?? l.word}”`}, ${l.people === 0 ? 'nobody yet' : count(l.people, 'person', 'people')}`}>
                    <Dots about={l.word} items={[
                      { label: 'Copy its address', hidden: !l.address, act: () => copy(l.address!, 'Its address is copied.') },
                      { label: 'Change it', hidden: !canEdit, act: () => setAsking({ what: 'link', link: l }) },
                      { label: 'Take it away', red: true, hidden: !canEdit, act: () => setAsking({ what: 'drop', link: l }) },
                    ]} />
                  </Row>
                ))}
              </Rows>
            ) : null}
            {canEdit ? <Acts><Press onClick={() => setAsking({ what: 'link', link: null })}>Make a short link</Press></Acts> : null}
          </Card>
        </div>
        <div>
          <Card title="The page">
            {live ? null : <div className="ge-choose"><Pill tone={p.status === 'draft' ? 'act' : 'plain'}>{p.status === 'draft' ? 'Not open yet' : 'Closed for now'}</Pill></div>}
            {refused ? <Say tone="warn">{refused}</Say> : null}
            <Acts>
              {!live && canEdit ? <Press look="go" busy={busy} onClick={() => void press(() => request('POST', `${at}/publish`, {}), 'The page is open.')}>{p.status === 'draft' ? 'Open the page' : 'Open it again'}</Press> : null}
              {live && p.address ? <a className="ge-btn ge-btn-line" href={p.address} target="_blank" rel="noreferrer">See it as a visitor</a> : null}
              {canEdit ? <Go to={p.designed ? href('page_design', uuid) : href('page_edit', uuid)}>Change it</Go> : null}
              {p.address && p.status !== 'draft' ? <Press look="text" onClick={() => copy(p.address!, 'Its address is copied.')}>Copy its address</Press> : null}
              {live && canEdit ? <Press look="text" onClick={() => setAsking({ what: 'close' })}>Close it for now</Press> : null}
              <Dots about="this page" items={[
                { label: 'What somebody gets, and what we ask', to: href('page_edit', uuid), hidden: !canEdit || !p.designed },
                { label: 'Copy its number', act: () => copy(uuid, 'Its number is copied.') },
                { label: 'Delete it', red: true, hidden: !canEdit, act: () => setAsking({ what: 'delete' }) },
              ]} />
            </Acts>
          </Card>
        </div>
      </div>
      {asking?.what === 'close' ? (
        <Win title="Close it for now?" says={`Who opens it reads that it is closed, and is led to the blog. ${p.people > 0 ? kept : ''}`.trim()} onClose={() => setAsking(null)} acts={<>
          <Press look="danger" busy={busy} onClick={() => void press(() => request('POST', `${at}/pause`, {}), 'It is closed.')}>Close it</Press>
          <Press look="text" onClick={() => setAsking(null)}>Leave it open</Press>
        </>} />
      ) : null}
      {asking?.what === 'delete' ? (
        <Win title="Delete it?" says={`Its address and its short links lead nowhere then. ${p.people > 0 ? kept : ''}`.trim()} onClose={() => setAsking(null)} acts={<>
          <Press look="danger" busy={busy} onClick={() => void press(() => request('DELETE', at), 'It is deleted.', () => go(href('written', 'page')))}>Delete it</Press>
          <Press look="text" onClick={() => setAsking(null)}>Leave it</Press>
        </>} />
      ) : null}
      {asking?.what === 'drop' && asking.link ? (
        <Win title="Take it away?" says={`Who opens ${asking.link.address ? bare(asking.link.address) : 'it'} finds nothing then.`} onClose={() => setAsking(null)} acts={<>
          <Press look="danger" busy={busy} onClick={() => void press(() => request('DELETE', `everyday/pages/${uuid}/links/${asking.link!.uuid}`), 'It leads nowhere now.')}>Take it away</Press>
          <Press look="text" onClick={() => setAsking(null)}>Leave it</Press>
        </>} />
      ) : null}
      {asking?.what === 'link' ? <LinkWindow page={p} link={asking.link} onClose={() => setAsking(null)} onDone={() => { setAsking(null); again(); }} /> : null}
    </>
  );
}

function LinkWindow({ page, link, onClose, onDone }: { page: PageRead; link: ShortLink | null; onClose: () => void; onDone: () => void }) {
  const { request, onError, notify } = useGrowth();
  const [word, setWord] = useState(link?.word ?? '');
  const [where, setWhere] = useState(link?.where ?? '');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const base = page.address ? bare(page.address).slice(0, -page.slug.length) : '';
  const moved = link !== null && link.people > 0 && word !== link.word;

  async function keep() {
    setBusy(true);
    setRefused(null);
    try {
      const body = { word: word.trim(), where: where.trim() };
      await (link === null ? request('POST', `everyday/pages/${page.uuid}/links`, body) : request('PUT', `everyday/pages/${page.uuid}/links/${link.uuid}`, body));
      notify(link === null ? 'The short link works.' : 'Kept.');
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <Win title="A short link" onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={word.trim() === '' || where.trim() === ''} onClick={() => void keep()}>Keep it</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="Its word" need refused={refused} hint={moved ? 'The old word leads nowhere then, and its people are counted no more.' : `${base}${word || 'card'}`}>{(id) => <input id={id} className={FIELD} maxLength={40} value={word} onChange={(e) => { setWord(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-')); setRefused(null); }} placeholder="card" />}</Field>
      <Field label="Where you use it" need>{(id) => <input id={id} className={FIELD} maxLength={120} value={where} onChange={(e) => setWhere(e.target.value)} placeholder="On our card" />}</Field>
    </Win>
  );
}
