import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { useEveryday, useRead, type Writing } from './host';
import { Acts, Bones, Card, Go, NotLoaded, Row, Rows } from './parts';
import { clock, count, day, daysFromNow, moment, number, quoted, when } from './words';

/** Where Growth opens: what is still worth telling, what waits for somebody, what goes out next. */

export interface News {
  id: number;
  title: string;
  detail: string;
  audience: string | null;
  source_name: string | null;
  source_url: string | null;
  seen_at: string | null;
  best_by: string | null;
  people: number | null;
}

export type Waiting =
  | { kind: 'old_fact' | 'page_not_read'; ref: string; title: string; detail?: string | null }
  | { kind: 'asking'; ref: string; title: string; list?: string | null }
  | { kind: 'permission_ends'; people: number; at: string }
  | { kind: 'not_sent' | 'stopped'; ref: string; title: string; detail: string | null; what: string }
  | { kind: 'kept_back'; ref: string; title: string; detail: string | null }
  | { kind: 'draft'; what: 'post' | 'newsletter'; ref: string; title: string; at: string | null; by: string | null };

export interface Next {
  what: 'post' | 'newsletter' | 'notice';
  ref: string;
  title: string;
  at: string;
}

export interface Week {
  news: News[];
  more_news: boolean;
  older: number;
  pages: { reading: boolean; count: number; read_at: string | null };
  waits: Waiting[];
  next: Next[];
  people: { total: number; added: number };
  first: boolean;
}

export const KIND_NAMES = { post: 'Post', newsletter: 'Newsletter', notice: 'Notice', page: 'Sign-up page' } as const;

/** "28 December, canada.ca. Best told within 5 days" */
export function aboutNews(n: News, whom: string | null): string {
  const left = n.best_by ? daysFromNow(n.best_by) : null;

  return [
    [n.seen_at ? day(n.seen_at) : null, n.source_name].filter(Boolean).join(', '),
    left === null ? null : left <= 0 ? 'Best told today' : left === 1 ? 'Best told by tomorrow' : `Best told within ${left} days`,
    whom && n.people ? `${count(n.people, 'reader', 'readers')} of ours: ${whom}` : null,
  ].filter(Boolean).join('. ');
}

export function ThisWeek() {
  const { data: week, failed, again } = useRead<Week>('everyday/week');
  const { writer } = useEveryday();
  const [writings, setWritings] = useState<Writing[]>([]);

  useEffect(() => {
    let live = true;
    writer?.waiting().then((w) => live && setWritings(w)).catch(() => undefined); // The host says a failed read itself; the page stands without them.

    return () => {
      live = false;
    };
  }, [writer]);

  if (week === null) return failed ? <div className="ge-mid"><NotLoaded what="This week" again={again} /></div> : <div className="ge-two"><Bones what="this week" cards={3} /><Bones what="what comes next" /></div>;
  if (week.first && writings.length === 0) return <First week={week} />;

  const waits = <Waits week={week} writings={writings} />;
  const nothing = week.news.length === 0 && week.waits.length === 0 && writings.length === 0;

  return (
    <div className="ge-two">
      <div className="ge-stack">{nothing ? <Calm week={week} /> : <><NewNews week={week} />{waits}</>}</div>
      <div className="ge-stack"><ComesNext next={week.next} /><LastDays week={week} /></div>
    </div>
  );
}

function readingPages(week: Week): string {
  if (!week.pages.reading) return 'I do not read the official pages now: it is switched off.';

  return `I read ${count(week.pages.count, 'official page', 'official pages')}${week.pages.read_at ? `, last ${when(week.pages.read_at)} at ${clock(week.pages.read_at)}` : ''}.`;
}

function Calm({ week }: { week: Week }) {
  const { href } = useEveryday();

  return (
    <Card title="Nothing waits for you" says={`Nothing new that is still worth telling. ${readingPages(week)}`}>
      <Acts>
        <Go look="go" to={href('make')}>Write something</Go>
        <Go to={href('plan')}>See ideas</Go>
        {week.older > 0 ? <Go look="text" to={href('older')}>Older news, {number(week.older)}</Go> : null}
      </Acts>
    </Card>
  );
}

function NewNews({ week }: { week: Week }) {
  const { href } = useEveryday();
  const { words, canEdit } = useGrowth();

  return (
    <Card title="New from the government" says={week.news.length > 0 ? 'Read from official pages. Only what is still worth telling stands here.' : `Nothing new that is still worth telling. ${readingPages(week)}`}>
      {week.news.length > 0 ? (
        <Rows label="New from the government">
          {week.news.map((n, i) => (
            <Row key={n.id} wide name={n.title} says={aboutNews(n, n.audience ? words.audiences[n.audience] ?? null : null)}>
              <Go look={i === 0 && canEdit ? 'go' : 'line'} to={href('news', String(n.id))}>{canEdit ? 'Tell people' : 'Open'}</Go>
            </Row>
          ))}
        </Rows>
      ) : null}
      {week.older > 0 || week.more_news ? <Go look="text" to={href('older')}>{week.older > 0 ? `Older news, ${number(week.older)}` : 'All news'}</Go> : null}
    </Card>
  );
}

const MADE = { post: 'A post', email: 'An email', part: 'A part of the next newsletter', words: 'Words for LinkedIn and Google' } as const;

function Waits({ week, writings }: { week: Week; writings: Writing[] }) {
  const { href } = useEveryday();
  // What the assistant wrote says more about itself than "a draft".
  const told = new Set(writings.flatMap((w) => w.made.map((m) => m.ref)));
  const waits = week.waits.filter((w) => !(w.kind === 'draft' && told.has(w.ref)));
  if (waits.length === 0 && writings.length === 0) return null;

  return (
    <Card title="Waits for you">
      <Rows label="Waits for you">
        {writings.flatMap((w) => {
          if (w.state === 'writing') return [<Row key={w.id} wide name={`I am writing about ${quoted(w.title)}`} says="You can go on with something else"><Go to={href('writing', w.id)}>Look</Go></Row>];
          if (w.state === 'failed') return [<Row key={w.id} wide name={`I could not finish ${quoted(w.title)}`} says={w.why ?? 'What you told me is kept.'}><Go to={href('writing', w.id)}>Open</Go></Row>];

          return w.made.filter((m) => !m.read).map((m, i) => (
            <Row key={`${w.id}-${m.what}`} wide name={`${quoted(m.title)} is written`} says={`${MADE[m.what]}, by me. Nobody has read it yet`}><Go look={i === 0 && week.news.length === 0 ? 'go' : 'line'} to={href('writing', w.id)}>Read it</Go></Row>
          ));
        })}
        {waits.map((w) => <OneWait key={`${w.kind}-${'ref' in w ? w.ref : w.at}`} wait={w} />)}
      </Rows>
    </Card>
  );
}

function OneWait({ wait: w }: { wait: Waiting }) {
  const { href } = useEveryday();
  switch (w.kind) {
    case 'old_fact':
      return <Row wide name={`${quoted(w.title)} says something old`} says={`On the blog. ${w.detail ?? ''}`}><Go to={href('post_old', w.ref)}>Look at it</Go></Row>;
    case 'permission_ends':
      return <Row wide name={`${count(w.people, 'person’s permission ends', 'people’s permission ends')}, the first ${when(w.at)}`} says="After that day the law lets us write only to those who said yes"><Go to={href('permission_ends')}>Look at it</Go></Row>;
    case 'page_not_read':
      return <Row wide name={`I cannot read ${quoted(w.title)}`} says="News from this page may be missing here"><Go to={href('sources')}>Look at it</Go></Row>;
    case 'not_sent':
      return <Row wide name={`${quoted(w.title)} did not go out`} says={w.detail ?? 'Something stopped it'}><Go to={href(w.what === 'announcement' ? 'notice' : 'newsletter_send', w.ref)}>Look at it</Go></Row>;
    case 'stopped':
      return <Row wide name={`${quoted(w.title)} stopped half way`} says={w.detail ?? 'Something keeps it back'}><Go to={href('newsletter_send', w.ref)}>Look at it</Go></Row>;
    case 'kept_back':
      return <Row wide name={`${quoted(w.title)} did not go on the blog`} says={w.detail ?? 'Something stopped it on its day'}><Go to={href('post', w.ref)}>Look at it</Go></Row>;
    case 'asking':
      return <Row wide name={`We are asking the people of ${quoted(w.title)}`} says="Whoever says yes comes to our list"><Go to={w.list ? href('list', w.list) : href('lists')}>Open</Go></Row>;
    case 'draft':
      return <Row wide name={`${quoted(w.title)} is not finished`} says={`${w.what === 'post' ? 'A post' : 'A newsletter'}${w.at ? `, changed ${when(w.at)}` : ''}${w.by ? ` by ${w.by}` : ''}`}><Go to={href(w.what, w.ref)}>Go on</Go></Row>;
  }
}

export function ComesNext({ next }: { next: Next[] }) {
  const { href } = useEveryday();

  return (
    <Card title="Goes out next" says={next.length === 0 ? 'Nothing has a day in the next 30 days.' : undefined}>
      {next.length > 0 ? (
        <Rows label="Goes out next">
          {next.map((n) => <Row key={n.ref} name={n.title || 'Without a title'} says={`${KIND_NAMES[n.what]}, ${moment(n.at)}`}><Go look="text" to={href(n.what === 'newsletter' ? 'newsletter_send' : n.what, n.ref)}>Open</Go></Row>)}
        </Rows>
      ) : null}
      <Go look="text" to={href('plan')}>What comes next, and ideas</Go>
    </Card>
  );
}

function LastDays({ week }: { week: Week }) {
  const { href } = useEveryday();
  const { data } = useRead<{ known: boolean; credited: number }>('results/attribution?period=30d');
  const clients = data?.known ? data.credited : null;

  return (
    <Card title="Last 30 days">
      <Rows label="Last 30 days">
        <Row name={number(week.people.total)} says={`${week.people.total === 1 ? 'person gets' : 'people get'} our emails, ${number(week.people.added)} more`}><Go look="text" to={href('people')}>People</Go></Row>
        {/* Counted by the product. Until it has answered nothing stands here: never a 0 that nobody counted. */}
        {typeof clients === 'number' ? <Row name={number(clients)} says={`became ${clients === 1 ? 'a client' : 'clients'} after reading us`}><Go look="text" to={href('results')}>Results</Go></Row> : null}
      </Rows>
    </Card>
  );
}

function First({ week }: { week: Week }) {
  const { href } = useEveryday();

  return (
    <div className="ge-mid">
      <Card title="Tell people what changed" says="I read the official pages each day. When something changes, it stands here, and you decide whether to tell people.">
        <Acts><Go look="go" to={href('make')}>Write the first post</Go><Go to={href('bring')}>Bring a list of people</Go></Acts>
      </Card>
      {week.news.length > 0 ? <NewNews week={week} /> : null}
      <Card title="Three things to set first">
        <Rows label="Three things to set first">
          <Row wide name="Who our emails come from" says="A name, an address and our postal address: the law asks for them"><Go to={href('sender')}>Set it</Go></Row>
          <Row wide name="Which official pages I read" says={`${number(week.pages.count)} ${week.pages.count === 1 ? 'is' : 'are'} chosen`}><Go to={href('sources')}>Open</Go></Row>
          <Row wide name="How our posts look" says="Our colours and our logo"><Go to={href('brand')}>Open</Go></Row>
        </Rows>
      </Card>
    </div>
  );
}
