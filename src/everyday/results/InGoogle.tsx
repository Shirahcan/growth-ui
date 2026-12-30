import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Chips, Dots, FIELD, Field, Go, Mid, NotLoaded, Numbers, Pill, Press, Row, Rows, Win, Say } from '../parts';
import { useCopy, usePress } from '../people/Windows';
import { count, day, number, quoted, when } from '../words';
import { TypedInGoogle, type Typed } from './PostResults';
import { calledPage, saidAddress, type Google, type GooglePage, type GooglePeriod, type OurPage, type PageOut, type Tells, type WhyOut } from './types';

const PERIODS: { value: GooglePeriod; label: string }[] = [{ value: '7d', label: 'Last 7 days' }, { value: '28d', label: 'Last 28 days' }, { value: '90d', label: 'Last 90 days' }];

/** How many pages stand on the page before "Show more". */
const AT_ONCE = 8;

const place = (n: number | null) => (n === null ? '' : `, place ${Math.round(n)}`);

/** Where a page of ours is opened: a post by how it did, anything else by what Google says of it. */
function useOpened(): (p: OurPage) => string {
  const { href } = useEveryday();

  return (p) => (p.kind === 'post' && p.uuid ? href('post_results', p.uuid) : href('google_page', p.url));
}

function NotSetUp() {
  const { href } = useEveryday();

  return <Mid><Card title="Google does not tell us yet" says="It does once it knows that these pages are ours. Somebody sets that up one time."><Acts><Go look="go" to={href('google_setup')}>Set it up</Go></Acts></Card></Mid>;
}

/** How our pages stand in Google, page by page, and what Google tells us about them. */
export function InGooglePage() {
  const { href } = useEveryday();
  const opened = useOpened();
  const [period, setPeriod] = useState<GooglePeriod>('28d');
  const [wanted, setWanted] = useState('');
  const [all, setAll] = useState(false);
  const { data, failed, again } = useRead<{ google: Google & { period?: string } }>(`everyday/google?period=${period}`);
  const g = data?.google.period === period ? data.google : null;
  usePlace('In Google', data?.google.until ? `Google counts two days late: up to ${day(data.google.until)}` : undefined, { label: 'Results', href: href('results') });

  if (g !== null && !g.set_up) return <NotSetUp />;
  const q = wanted.trim().toLowerCase();
  const found = (g?.pages ?? []).filter((p) => q === '' || `${calledPage(p)} ${p.path ?? ''}`.toLowerCase().includes(q));
  const shown = all ? found : found.slice(0, AT_ONCE);

  return (
    <div className="ge-stack">
      <Chips label="Since when" value={period} options={PERIODS} onChange={setPeriod} />
      {g === null ? (failed ? <Mid><NotLoaded what="What Google counted" says="It is kept, and read again each day." again={again} /></Mid> : <Bones what="what Google counted" cards={2} />) : (
        <>
          <Card title={g.until === null ? 'Google has counted nothing yet' : 'How we did'} says={g.until === null ? 'It begins a few days after it is set up, and is read once a day.' : undefined}>
            {g.until !== null ? (
              <Numbers items={[
                { n: g.totals.came, says: 'came from Google' },
                { n: g.totals.shown, says: 'times shown' },
                { n: g.totals.pressed_of_100 === null ? null : `${g.totals.pressed_of_100} of 100`, says: 'pressed' },
                { n: g.totals.place === null ? null : Math.round(g.totals.place), says: 'our place, on average' },
              ]} />
            ) : null}
          </Card>
          <div className="ge-two">
            <Card title="Our pages">
              <Field label="Find a page">{(id) => <input id={id} type="search" className={FIELD} value={wanted} placeholder="Its name or its address" onChange={(e) => { setWanted(e.target.value); setAll(false); }} />}</Field>
              {found.length === 0 ? <p className="ge-sub" role="status">{q === '' ? 'Google showed none of our pages in this time.' : 'No page of ours is called that.'}</p> : (
                <Rows label="Our pages">
                  {shown.map((p) => <PageRow key={p.url} page={p} to={opened(p)} />)}
                </Rows>
              )}
              {found.length > shown.length ? <Acts><Press look="text" onClick={() => setAll(true)}>Show all {number(found.length)}</Press></Acts> : null}
            </Card>
            <GoogleTells />
          </div>
        </>
      )}
    </div>
  );
}

function PageRow({ page: p, to }: { page: GooglePage; to: string }) {
  const more = p.pressed - p.before;
  const name = calledPage(p);

  return (
    <Row
      name={name}
      says={`Pressed ${count(p.pressed, 'time', 'times')}${place(p.place)}`}
      pill={more === 0 || p.before === 0 ? undefined : <Pill tone={more > 0 ? 'good' : 'act'}>{more > 0 ? `${number(more)} more` : `${number(-more)} fewer`}</Pill>}
    >
      <Go look="text" to={to}>Open<span className="ge-hidden"> {name}</span></Go>
    </Row>
  );
}

function GoogleTells() {
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ tells: Tells }>('everyday/google/tells');
  const t = data?.tells ?? null;
  if (t === null) return failed ? <NotLoaded what="What Google tells us" says="The numbers are right." again={again} /> : <Bones what="what Google tells us" />;
  if (t.looked_at === null) return <Card title="What Google tells us" says="Google was not asked about single pages yet. That happens once a day." />;
  const out = t.out.filter((p) => !p.left);
  const worst = t.slow[0];

  return (
    <Card title="What Google tells us" says={`Looked at ${when(t.looked_at)}.`}>
      <Rows label="What Google tells us">
        {out.length > 0
          ? <Row name={`${count(out.length, 'page is', 'pages are')} not in Google`} says={`Out of ${number(t.pages)}`}><Go to={href('google_tells')}>Look<span className="ge-hidden"> at what is not in Google</span></Go></Row>
          : <Row name="All pages that should be are in Google" says={t.out.length > 0 ? `${count(t.out.length, 'page is', 'pages are')} left out, and that is right so` : undefined}><Pill tone="good">Good</Pill></Row>}
        {t.phone_known ? (t.hard_on_a_phone.length > 0
          ? <Row name={`${count(t.hard_on_a_phone.length, 'page is', 'pages are')} hard to read on a phone`}><Go look="text" to={href('google_tells')}>Which<span className="ge-hidden"> pages are hard on a phone</span></Go></Row>
          : <Row name="All pages work on a phone"><Pill tone="good">Good</Pill></Row>) : null}
        {worst
          ? <Row name={`${count(t.slow.length, 'page is', 'pages are')} slow to open`} says={`${worst.seconds} seconds${t.slow.length > 1 ? ' at worst' : ''}. Good is under ${worst.good}`}><Go look="text" to={href('google_tells')}>{t.slow.length === 1 ? 'Which one' : 'Which ones'}<span className="ge-hidden"> open slowly</span></Go></Row>
          : t.speed_known ? <Row name="No page is slow to open"><Pill tone="good">Good</Pill></Row> : null}
        {out.length === 0 && t.out.length > 0 ? <Row name="What we left as it is"><Go look="text" to={href('google_tells')}>Look<span className="ge-hidden"> at what we left as it is</span></Go></Row> : null}
      </Rows>
    </Card>
  );
}

/** Why Google leaves a page out, as one would say it. */
const WHY: Record<WhyOut, string> = {
  not_useful_enough: 'Google read it, and does not find it useful enough yet',
  not_read_yet: 'Google knows of it, and has not read it yet. That comes by itself',
  gone: 'It does not exist any more, and something still leads there',
  looks_empty: 'It looks empty to Google',
  leads_on: 'It leads on to another page. That is right so',
  does_not_open: 'It did not open when Google tried',
  same_as: 'Google thinks it is the same as another page',
  kept_out: 'We ask Google not to show it. Right for a page of links only',
  needs_sign_in: 'One must sign in to see it. Right for what is not for everybody',
};

/** Where leaving it is a good answer, so it is offered first. */
const RIGHT_SO: (WhyOut | null)[] = ['kept_out', 'leads_on', 'needs_sign_in'];

/** The pages Google leaves out, each with what to do, and those that open slowly or are hard on a phone. */
export function GoogleTellsPage() {
  const { request, notify, canEdit } = useGrowth();
  const { href } = useEveryday();
  const copy = useCopy();
  const read = useRead<{ tells: Tells }>('everyday/google/tells');
  const [after, setAfter] = useState<Tells | null>(null);
  const [one, setOne] = useState<PageOut | null>(null);
  const { busy, refused, press } = usePress();
  const t = after ?? read.data?.tells ?? null;
  const out = t?.out.filter((p) => !p.left) ?? [];
  usePlace('What Google tells us', t === null ? undefined : out.length > 0 ? `${count(out.length, 'page is', 'pages are')} not in Google` : 'All pages that should be are in Google', { label: 'In Google', href: href('google') });

  if (t === null) return <Mid>{read.failed ? <NotLoaded what="What Google tells us" says="It is kept, and asked again each day." again={read.again} /> : <Bones what="what Google tells us" cards={2} />}</Mid>;
  if (!t.set_up) return <NotSetUp />;

  const leave = (p: PageOut, left: boolean) => void press(async () => {
    const body = (await request('POST', 'everyday/google/leave', { url: p.url, left })) as { data: { tells: Tells } };
    setAfter(body.data.tells);
    notify(left ? 'Left as it is. It is not counted any more.' : 'It stands under “Not in Google” again.');
  });
  const row = (p: PageOut) => {
    const name = calledPage(p);
    const both = p.why === 'same_as' && p.kind === 'post' && p.uuid !== null && p.same_as?.kind === 'post' && p.same_as.uuid !== null;
    const says = p.why === 'same_as' && p.same_as ? `Google thinks it is the same as ${quoted(calledPage(p.same_as))}` : p.why ? WHY[p.why] : (p.advice ?? `Google says: ${p.reason}`);

    return (
      <Row key={p.url} wide name={name} says={<><span className="ge-any">{saidAddress(p.url)}</span>. {says}.</>}>
        {p.left ? (canEdit ? <Press look="text" disabled={busy} onClick={() => leave(p, false)}>Look at it again<span className="ge-hidden"> {name}</span></Press> : null)
          : canEdit && both ? <Press disabled={busy} onClick={() => setOne(p)}>Make them one post</Press>
            : canEdit && RIGHT_SO.includes(p.why) ? <Press look="text" disabled={busy} onClick={() => leave(p, true)}>Leave it<span className="ge-hidden"> {name}</span></Press>
              : p.kind === 'post' && p.uuid ? <Go look="text" to={href('post_live', p.uuid)}>Open the post<span className="ge-hidden"> {name}</span></Go> : null}
        <Dots about={name} items={[
          { label: 'Open the post', to: href('post_live', p.uuid ?? ''), hidden: p.kind !== 'post' || !p.uuid },
          { label: 'See it as a reader', act: () => void window.open(p.url, '_blank', 'noopener') },
          { label: 'Ask Google to look again', hidden: !p.ask_google || !canEdit, act: () => void window.open(p.ask_google!, '_blank', 'noopener') },
          { label: 'Leave it', hidden: p.left || !canEdit, act: () => leave(p, true) },
          { label: 'Copy its address', act: () => void copy(p.url, 'Its address is copied.') },
        ]} />
      </Row>
    );
  };
  const left = t.out.filter((p) => p.left);

  return (
    <Mid>
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Card title={out.length > 0 ? 'Not in Google' : 'Nothing is missing in Google'} says={out.length > 0 ? 'After you change something, Google looks again by itself within days. Asking it is quicker.' : 'Every page that should be found can be found.'}>
        {out.length > 0 ? <Rows label="Not in Google">{out.map(row)}</Rows> : null}
      </Card>
      {t.slow.length > 0 ? (
        <Card title="Slow to open" says={`On the phones and computers of people who came. Good is under ${t.slow[0]!.good} seconds.`}>
          <Rows label="Slow to open">{t.slow.map((p) => <Row key={p.url} name={calledPage(p)} says={`${p.seconds} seconds. Large pictures are the usual reason`}>{p.kind === 'post' && p.uuid ? <Go look="text" to={href('post_live', p.uuid)}>Open the post<span className="ge-hidden"> {calledPage(p)}</span></Go> : null}</Row>)}</Rows>
        </Card>
      ) : null}
      {t.hard_on_a_phone.length > 0 ? <Card title="Hard to read on a phone"><Rows label="Hard to read on a phone">{t.hard_on_a_phone.map((p) => <Row key={p.url} name={calledPage(p)} says={<span className="ge-any">{saidAddress(p.url)}</span>} />)}</Rows></Card> : null}
      {left.length > 0 ? <Card title="Left as it is" says="Not in Google, and somebody of us said that is right so."><Rows label="Left as it is">{left.map(row)}</Rows></Card> : null}
      {one ? <OnePost page={one} onClose={() => setOne(null)} onDone={() => { setOne(null); setAfter(null); read.again(); }} /> : null}
    </Mid>
  );
}

/** Two posts that Google takes for one: the first goes off the blog and its address leads to the second. */
function OnePost({ page, onClose, onDone }: { page: PageOut; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { href } = useEveryday();
  const { busy, refused, press } = usePress();
  const other = page.same_as!;

  return (
    <Win
      title="Make them one post?"
      says={`${quoted(calledPage(page))} goes off the blog. Whoever opens its address reads ${quoted(calledPage(other))} instead.`}
      onClose={onClose}
      acts={<>
        <Press look="go" busy={busy} onClick={() => void press(async () => {
          await request('POST', `everyday/posts/${page.uuid}/off`, { lead: 'into', into: other.uuid });
          notify('They are one post now. The first is kept under Written, and can be put back.');
          onDone();
        })}>Make them one</Press>
        <Press look="text" onClick={onClose}>Leave them</Press>
      </>}
    >
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Say>Does the first say something the second does not? Bring it over before you press.</Say>
      <Acts><Go look="text" to={href('post', page.uuid!)}>Read the first</Go><Go look="text" to={href('post', other.uuid!)}>Change the second</Go></Acts>
    </Win>
  );
}

/** One address of ours that is not a post: how it does in Google, and what people typed. */
export function PageInGoogle({ url }: { url: string }) {
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ page: { last_day: string | null; totals: { clicks: number; impressions: number; click_rate: number | null; position: number | null }; queries: Typed[]; inspection: { verdict: string | null; coverage_state: string | null; advice: string | null; inspected_at: string | null } | null } }>(`search/page?period=28d&url=${encodeURIComponent(url)}`);
  const path = saidAddress(url);
  const name = calledPage({ name: null, kind: path === '/' ? 'front' : 'other', url });
  const p = data?.page ?? null;
  usePlace(name, p?.last_day ? `In Google, the 28 days until ${day(p.last_day)}` : 'In Google', { label: 'In Google', href: href('google') });

  if (p === null) return <Mid>{failed ? <NotLoaded what="What Google counted" says="It is kept, and read again each day." again={again} /> : <Bones what="what Google counted" cards={2} />}</Mid>;
  const seen = p.inspection;

  return (
    <div className="ge-two">
      <div className="ge-stack">
        <Card title="How it did">
          <Numbers items={[
            { n: p.totals.clicks, says: 'came from Google' }, { n: p.totals.impressions, says: 'times shown' },
            { n: p.totals.click_rate === null ? null : `${p.totals.click_rate} of 100`, says: 'pressed' }, { n: p.totals.position === null ? null : Math.round(p.totals.position), says: 'its place, on average' },
          ]} />
          <Acts><a className="ge-btn ge-btn-line" href={url} target="_blank" rel="noopener noreferrer">Open the page<span className="ge-hidden"> (beside this one)</span></a></Acts>
        </Card>
        {seen?.verdict ? <Card title={seen.verdict === 'PASS' ? 'It is in Google' : 'It is not in Google'} says={seen.verdict === 'PASS' ? `Looked at ${when(seen.inspected_at!)}.` : (seen.advice ?? `Google says: ${seen.coverage_state}`)} /> : null}
      </div>
      <TypedInGoogle typed={p.queries} until={p.last_day} />
    </div>
  );
}
