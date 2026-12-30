import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Chips, Go, Mid, NotLoaded, Numbers, Row, Rows, Say } from '../parts';
import { OFFERS, type PostOnTheBlog } from '../PostPage';
import { count, day, number } from '../words';
import { Bars } from './Bars';
import { CAME, type CameFrom } from './types';

type Period = '30d' | '90d' | 'all';

const PERIODS: { value: Period; label: string }[] = [{ value: '30d', label: 'Last 30 days' }, { value: '90d', label: 'Last 90 days' }, { value: 'all', label: 'Since the first day' }];

export interface Typed {
  query: string;
  clicks: number;
  impressions: number;
  position: number;
}

interface Stats {
  period: Period;
  visitors: number;
  engaged_reads: number;
  subscribed: number;
  booked: number | null;
  cta_clicks: number;
  shares: number;
  source_links_opened: number;
  opened_sites?: { site: string; people: number }[];
  sources: { source: CameFrom; visitors: number }[];
  /** Null while Google tells us nothing, or the post has no address yet. */
  search: { last_day: string | null; queries: Typed[] } | null;
}

const site = (host: string) => host.replace(/^www\./, '');

/** Shown often and hardly ever pressed: a few sentences in the post could answer it. The one most people type. */
export function worthAnswering(typed: Typed[]): Typed | null {
  return typed.filter((t) => t.impressions >= 100 && t.position > 5 && t.clicks / t.impressions < 0.02).sort((a, b) => b.impressions - a.impressions)[0] ?? null;
}

/** What people typed in Google before they found the page. */
export function TypedInGoogle({ typed, until, children }: { typed: Typed[]; until: string | null; children?: React.ReactNode }) {
  return (
    <Card title="What they typed in Google" says={typed.length === 0 ? (until === null ? 'Google has told us nothing yet.' : 'Google names no words for it yet. That takes a few visits.') : `The last 28 days Google has told us about, until ${day(until!)}.`}>
      {typed.length > 0 ? (
        <Rows label="What they typed in Google">
          {typed.slice(0, 6).map((t) => <Row key={t.query} name={t.query} says={`Shown ${count(t.impressions, 'time', 'times')}, pressed ${number(t.clicks)}. Place ${Math.round(t.position)}`} />)}
        </Rows>
      ) : null}
      {children}
    </Card>
  );
}

/** How one post did: who read it, what they did, and how they found it. */
export function PostResults({ uuid }: { uuid: string }) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const at = encodeURIComponent(uuid);
  const [period, setPeriod] = useState<Period>('30d');
  const about = useRead<{ post: PostOnTheBlog }>(`everyday/posts/${at}`);
  const { data, failed, again } = useRead<{ stats: Stats }>(`blog/posts/${at}/stats?period=${period}`);
  const p = about.data?.post ?? null;
  const s = data?.stats.period === period ? data.stats : null;
  usePlace(p?.title || 'A post', 'How it did', { label: 'Results', href: href('results') });

  if (p === null) return <Mid>{about.failed ? <NotLoaded what="The post" says="It is safe, and readers see it as before." again={about.again} /> : <Bones what="how it did" cards={2} />}</Mid>;

  const missing = s?.search ? worthAnswering(s.search.queries) : null;
  const offer = p.offer.kind && p.offer.kind !== 'none' ? OFFERS[p.offer.kind] : null;
  const did = s === null ? [] : [
    ...(s.opened_sites ?? []).map((o) => ({ name: `Opened ${site(o.site)} from it`, says: count(o.people, 'person', 'people') })),
    ...(s.cta_clicks > 0 ? [{ name: offer ? `Pressed “${offer}”` : 'Pressed what we offer at the end', says: count(s.cta_clicks, 'person', 'people') }] : []),
    ...(s.shares > 0 ? [{ name: 'Shared it', says: count(s.shares, 'time', 'times') }] : []),
  ];

  return (
    <div className="ge-stack">
      <Chips label="Since when" value={period} options={PERIODS} onChange={setPeriod} />
      {s === null ? (failed ? <Mid><NotLoaded what="How it did" says="Nothing is lost: it is counted all the time." again={again} /></Mid> : <Bones what="how it did" cards={2} />) : (
        <div className="ge-two">
          <div className="ge-stack">
            <Card title={s.visitors === 0 ? 'Nobody read it in this time' : 'How many read it'}>
              <Numbers items={[
                { n: s.visitors, says: s.visitors === 1 ? 'person read it' : 'people read it' },
                { n: s.engaged_reads, says: 'stayed to read' },
                { n: s.subscribed, says: 'asked for our news' },
                { n: s.booked, says: s.booked === 1 ? 'became a client' : 'became clients' },
              ]} />
              {s.booked === null ? <p className="ge-sub">Who became a client could not be read just now.</p> : null}
              <Acts><Go to={href('post_live', uuid)}>Open the post</Go></Acts>
            </Card>
            <Card title="What they did" says={did.length === 0 ? 'Nobody opened a link in it, or shared it, in this time.' : undefined}>
              {did.length > 0 ? <Rows label="What they did">{did.map((d) => <Row key={d.name} name={d.name} says={d.says} />)}</Rows> : null}
            </Card>
          </div>
          <div className="ge-stack">
            {s.search ? (
              <TypedInGoogle typed={s.search.queries} until={s.search.last_day}>
                {missing ? <Say>Many type “{missing.query}”, and few of them press ours. Two sentences that answer it could bring them here.</Say> : null}
                {missing && canEdit ? <Acts><Go to={href('post_ask', `${uuid}|Write two sentences for this post that answer what people type in Google: “${missing.query}”. Put them where they fit best.`)}>Write them for me</Go></Acts> : null}
              </TypedInGoogle>
            ) : null}
            <Card title="Where they came from" says={s.sources.length === 0 ? 'Known as soon as somebody reads it.' : undefined}>
              {s.sources.length > 0 ? <Bars label="Where they came from" items={s.sources.map((c) => ({ key: c.source, name: CAME[c.source] ?? c.source, n: c.visitors }))} /> : null}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
