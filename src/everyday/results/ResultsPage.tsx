import { useState } from 'react';
import { useEveryday, useRead } from '../host';
import { Acts, Bones, Card, Chips, Go, Mid, NotLoaded, Press, Row, Rows } from '../parts';
import { count, number } from '../words';
import { Bars } from './Bars';
import { CAME, money, type Clients, type Touch, type Went, type WentPeriod } from './types';

const PERIODS: { value: WentPeriod; label: string }[] = [
  { value: '7d', label: 'Last 7 days' }, { value: '30d', label: 'Last 30 days' }, { value: '90d', label: 'Last 90 days' }, { value: 'year', label: 'This year' },
];

const IN: Record<WentPeriod, string> = { '7d': 'in the last 7 days', '30d': 'in the last 30 days', '90d': 'in the last 90 days', year: 'this year' };

export const isWentPeriod = (p: string | null | undefined): p is WentPeriod => PERIODS.some((o) => o.value === p);

const PLACES: Record<Went['joined']['places'][number]['place'], string> = {
  blog: 'The blog', sign_up_pages: 'Sign-up pages', foot: 'The foot of our pages', lists: 'Lists we brought', unknown: 'We do not know where', other: 'Somewhere else',
};

/** What came of what we wrote. Who became a client stands first and is read by itself: the rest is right without it. */
export function ResultsPage({ period: given, onPeriod }: { period?: WentPeriod; onPeriod?: (period: WentPeriod) => void }) {
  const { href } = useEveryday();
  const [own, setOwn] = useState<WentPeriod>('30d');
  const period = given ?? own;
  const { data, failed, again } = useRead<{ results: Went }>(`everyday/results?period=${period}`);
  const clients = useRead<{ clients: Clients }>(`everyday/results/clients?period=${period}`);
  const show = (p: WentPeriod) => (onPeriod ?? setOwn)(p);
  const r = data?.results ?? null;
  // Another time was asked for: its numbers are not here yet, and the old ones would be read as these.
  const now = r?.period === period ? r : null;
  const nothing = now !== null && now.went_out.posts + now.went_out.newsletters === 0 && now.read.length === 0 && now.joined.total === 0;

  return (
    <div className="ge-stack">
      <Chips label="Since when" value={period} options={PERIODS} onChange={show} />
      {now === null ? (
        failed ? <Mid><NotLoaded what="The results" says="Nothing is lost: they are counted all the time." again={again} /></Mid> : <Bones what="the results" cards={2} />
      ) : nothing ? (
        <Mid>
          <Card title="Nothing to count yet" says={`No post and no newsletter went out ${IN[period]}.`}>
            <Acts>
              {period === '7d' ? <Press look="go" onClick={() => show('30d')}>Look at 30 days</Press> : period !== 'year' ? <Press look="go" onClick={() => show('year')}>Look at this year</Press> : null}
              <Go to={href('make')}>Write something</Go>
            </Acts>
          </Card>
        </Mid>
      ) : (
        <div className="ge-two">
          <div className="ge-stack">
            <BecameClients read={clients} period={period} />
            <Card title="What people read" says={now.read.length === 0 ? `Nobody read a post ${IN[period]}.` : undefined}>
              {now.read.length > 0 ? <Bars label="What people read" items={now.read.map((p) => ({ key: p.uuid ?? p.title, name: p.title, n: p.people, to: p.uuid ? href('post_results', p.uuid) : undefined }))} /> : null}
              {now.posts > 0 ? <Acts><Go look="text" to={href('written', 'post')}>{now.posts === 1 ? 'The one post' : `All ${number(now.posts)} posts`}</Go></Acts> : null}
            </Card>
          </div>
          <div className="ge-stack">
            <Card title={now.joined.total === 0 ? 'Nobody new gets our emails' : `${count(now.joined.total, 'person', 'people')} more ${now.joined.total === 1 ? 'gets' : 'get'} our emails`} says={now.joined.total === 0 ? `Nobody asked for them ${IN[period]}.` : undefined}>
              {now.joined.total > 0 ? <Bars label="Where they asked for our emails" items={now.joined.places.map((p) => ({ key: `${p.place}${p.name ?? ''}`, name: p.name ?? PLACES[p.place], n: p.people }))} /> : null}
            </Card>
            <Card title="Where readers come from" says={now.came_from.length === 0 ? 'Known as soon as somebody reads a post.' : undefined}>
              {now.came_from.length > 0 ? <Bars label="Where readers come from" items={now.came_from.map((c) => ({ key: c.from, name: CAME[c.from] ?? c.from, n: c.people }))} /> : null}
              <Acts>
                {now.google ? <Go to={href('google')}>In Google</Go> : <Go look="text" to={href('google_setup')}>Let Google tell us</Go>}
                <Go look="text" to={href('assistants')}>In assistants</Go>
              </Acts>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function BecameClients({ read, period }: { read: { data: { clients: Clients & { period?: string } } | null; failed: boolean; again: () => void }; period: WentPeriod }) {
  const { href } = useEveryday();
  const [which, setWhich] = useState<'first' | 'last'>('first');
  const c = read.data?.clients.period === period ? read.data.clients : null;
  if (read.failed || (c !== null && !c.known)) return <NotLoaded what="Who became a client" says="The other numbers are right." again={read.again} />;
  if (c === null) return <Bones what="who became a client" />;
  const missed = c.without_reading > 0 ? `${count(c.without_reading, 'person who gets', 'people who get')} our emails became ${c.without_reading === 1 ? 'a client' : 'clients'} too, and we did not see them read anything.` : null;
  if (c.credited === 0) return <Card title="Nobody became a client after reading us" says={missed ?? `Nobody we can follow, ${IN[period]}. We only see who gave an address.`} />;

  const paid = money(c.paid);
  const rows = which === 'first' ? c.first_touch : c.last_touch;
  const to = (t: Touch) => (t.uuid === null || t.uuid === '' ? null : href(t.kind === 'post' ? 'post_results' : t.kind === 'landing' ? 'page' : 'newsletter_results', t.uuid));

  return (
    <Card
      title={`${count(c.credited, 'person', 'people')} became ${c.credited === 1 ? 'a client' : 'clients'} after reading us`}
      says={`${paid ? `They paid ${paid}${c.credited === 1 ? '' : ' together'}. ` : 'Nothing is paid yet. '}The least it can be: we only see who gave an address.`}
    >
      <Rows label={which === 'first' ? 'What they read first' : 'What they read last'}>
        {rows.map((t) => {
          const sum = money(t.paid);
          const at = to(t);

          return <Row key={`${t.kind}:${t.ref}`} name={t.title} says={`${count(t.people, 'client', 'clients')}${sum ? `, ${sum}` : ''}`}>{at ? <Go look="text" to={at}>Open<span className="ge-hidden"> {t.title}</span></Go> : null}</Row>;
        })}
      </Rows>
      <Acts><Chips label="Which one counts" value={which} options={[{ value: 'first', label: 'What they read first' }, { value: 'last', label: 'What they read last' }]} onChange={setWhich} /></Acts>
      {missed ? <p className="ge-sub">{missed}</p> : null}
    </Card>
  );
}
