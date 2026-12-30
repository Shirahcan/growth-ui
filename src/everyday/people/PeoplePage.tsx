import { useEffect, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Chips, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say } from '../parts';
import { count, number, quoted } from '../words';
import { lineOf, REASON, type Counts, type Person, type WhyStopped } from './types';
import { PersonDots } from './Windows';

interface Found {
  counts: Counts;
  people: Person[];
  /** Only with those who stopped. */
  why?: WhyStopped;
  meta: { current_page: number; last_page: number; total: number };
}

const EVERYBODY = 'everybody';

export interface PeopleFrom {
  /** Who signed up through one page: `landing:<its address>`. */
  source?: string | null;
  /** Who is on one list. */
  list?: string | null;
  /** The name of that page or list. */
  name?: string | null;
}

/**
 * Who gets our emails, and each of them by name. Opened from a sign-up page or a list, only its people. The host gives it
 * a new `key` when that changes.
 */
export function PeoplePage({ from = {} }: { from?: PeopleFrom }) {
  const { words, canEdit } = useGrowth();
  const { href } = useEveryday();
  const [who, setWho] = useState(EVERYBODY);
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [turn, setTurn] = useState(0);
  const narrowed = Boolean(from.source || from.list);
  usePlace('People', undefined);
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), 300);

    return () => clearTimeout(timer);
  }, [typed]);

  const query = new URLSearchParams();
  if (q !== '') query.set('q', q);
  if (from.source) query.set('source', from.source);
  if (from.list) query.set('list', from.list);
  if (who.startsWith('audience:')) query.set('audience', who.slice(9));
  else if (who !== EVERYBODY) query.set('who', who);
  const path = `everyday/people?${query.toString()}`;
  const { data, failed, again } = useRead<Found>(path);
  // The numbers of before stay while the next people are looked for, so the page does not jump.
  const [counts, setCounts] = useState<Counts | null>(null);
  if (data !== null && data.counts !== counts) setCounts(data.counts);
  const changed = () => {
    again();
    setTurn((t) => t + 1);
  };

  if (counts === null) return failed ? <Mid><NotLoaded what="The people" says="They are safe." again={again} /></Mid> : <Bones what="the people" />;

  const nobody = !narrowed && counts.gets + counts.waiting + counts.stopped === 0;
  if (nobody) {
    return (
      <Mid>
        <Card title="Nobody yet" says="People come from the blog, from a sign-up page, or from a list you bring. Each one says yes first.">
          {canEdit ? <Acts><Go look="go" to={href('page_new')}>Make a sign-up page</Go><Go to={href('bring')}>Bring a list</Go></Acts> : null}
        </Card>
      </Mid>
    );
  }

  const chips = [
    { value: EVERYBODY, label: 'Everybody' },
    ...Object.entries(words.audiences).map(([key, label]) => ({ value: `audience:${key}`, label: `${label}, ${number(counts.groups[key] ?? 0)}` })),
    ...(counts.untold > 0 ? [{ value: 'untold', label: `Not told us, ${number(counts.untold)}` }] : []),
    ...(counts.waiting > 0 ? [{ value: 'waiting', label: `Not answered yet, ${number(counts.waiting)}` }] : []),
    ...(counts.stopped > 0 ? [{ value: 'stopped', label: `Stopped, ${number(counts.stopped)}` }] : []),
  ];
  const title = narrowed
    ? `${data === null ? 'People' : count(data.meta.total, 'person', 'people')} ${from.list ? 'on' : 'through'} ${quoted(from.name ?? (from.list ? 'this list' : 'this page'))}`
    : `${count(counts.gets, 'person gets', 'people get')} our emails`;

  return (
    <Card title={title}>
      {narrowed ? <div className="ge-choose"><Go look="text" to={href('people')}>Show everybody</Go></div> : null}
      <Field label="Find somebody">{(id) => <input id={id} type="search" className={FIELD} maxLength={120} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Name or email" />}</Field>
      {/* The host's top bar has no room for this one on a phone. */}
      {narrowed ? null : <div className="ge-on-phone"><Go look="text" to={href('lists')}>Lists and groups</Go></div>}
      {narrowed ? null : <div className="ge-choose"><Chips label="Who" value={who} onChange={setWho} options={chips} /></div>}
      <div aria-live="polite" aria-busy={data === null && !failed}>
        {failed ? <NotLoaded what="These people" says="They are safe." again={again} /> : data === null ? <Bones what="the people" /> : data.people.length === 0 ? (
          <Say>{q !== '' ? `Nobody here is called ${quoted(q)}.` : 'Nobody stands here now.'}</Say>
        ) : <>{data.why ? <WhyTheyStopped why={data.why} /> : null}<Pages key={`${path}#${turn}`} path={path} first={data} onChanged={changed} /></>}
      </div>
    </Card>
  );
}

function WhyTheyStopped({ why }: { why: WhyStopped }) {
  const said = Object.entries(why.said).filter(([key]) => REASON[key]);
  if (said.length === 0) return null;

  return (
    <Say title="Why they stopped, in their own answer">
      <ul className="ge-list">{said.map(([key, n]) => <li key={key}>{REASON[key]}: {number(n)}</li>)}</ul>
      {why.silent > 0 ? `${number(why.silent)} did not say. ` : ''}
      {why.said.never_signed_up ? 'Look where those who never signed up came from: open them below.' : why.said.too_often ? 'Settings holds how many emails somebody gets in a day.' : ''}
    </Say>
  );
}

/** The people, a page at a time under each other. */
function Pages({ path, first, onChanged }: { path: string; first: Found; onChanged: () => void }) {
  const [shown, setShown] = useState(1);

  return (
    <>
      <Rows label="People">
        <Lines people={first.people} onChanged={onChanged} />
        {Array.from({ length: shown - 1 }, (_, i) => <More key={i} path={`${path}&page=${i + 2}`} onChanged={onChanged} />)}
      </Rows>
      {shown < first.meta.last_page ? <Acts><Press look="text" onClick={() => setShown((n) => n + 1)}>Show more</Press></Acts> : null}
    </>
  );
}

function More({ path, onChanged }: { path: string; onChanged: () => void }) {
  const { data, failed, again } = useRead<Found>(path);
  if (data !== null) return <Lines people={data.people} onChanged={onChanged} />;

  return <li className="ge-row">{failed ? <><span className="ge-grow">The next ones did not load.</span><Press onClick={again}>Try again</Press></> : <span className="ge-soft" role="status">Looking for more…</span>}</li>;
}

function Lines({ people, onChanged }: { people: Person[]; onChanged: () => void }) {
  const { words } = useGrowth();
  const { href } = useEveryday();

  return people.map((p) => (
    <Row key={p.uuid} name={p.name ? `${p.name}, ${p.email}` : p.email} says={lineOf(p, words.audiences)}
      pill={p.state === 'waiting' ? <Pill tone="act">Not answered yet</Pill> : p.state === 'stopped' || p.state === 'unreachable' || p.state === 'ended' ? <Pill>Gets nothing</Pill> : null}>
      <Go look="text" to={href('person', p.uuid)}>Open<span className="ge-hidden"> {p.email}</span></Go>
      <PersonDots person={p} onChanged={onChanged} />
    </Row>
  ));
}
