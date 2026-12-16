import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { Tile, Trend, rate } from '../stats/StatsParts';
import { Button, Card, ChoiceGroup, Empty, INPUT, LoadError, Loading } from '../ui/primitives';
import { SearchIssuesPanel } from './SearchIssuesPanel';

export interface SearchTotals {
  clicks: number;
  impressions: number;
  click_rate: number | null;
  position: number | null;
}

export interface SearchPageRow extends SearchTotals {
  url: string;
  path: string;
  clicks_before: number;
  position_before: number | null;
}

export interface SearchPagesData {
  configured: boolean;
  last_day: string | null;
  period: string;
  from?: string;
  totals: SearchTotals;
  totals_before?: SearchTotals;
  pages: SearchPageRow[];
}

export interface SearchPageData {
  url: string;
  last_day: string | null;
  totals: SearchTotals;
  daily: Array<{ date: string; clicks: number; impressions: number; position: number | null }>;
  queries: Array<{ query: string; clicks: number; impressions: number; position: number; window_days: number }>;
  /** Google's latest inspection of the page (G5), null until it has been checked. */
  inspection?: {
    verdict: string | null;
    coverage_state: string | null;
    last_crawl_at: string | null;
    google_canonical: string | null;
    user_canonical: string | null;
    mobile_verdict: string | null;
    inspected_at: string | null;
    advice: string | null;
    rich_results: Array<{ type: string; issue: string; severity: string }>;
  } | null;
}

type Period = '7d' | '28d' | '90d';
const PERIODS: Array<{ value: Period; label: string }> = [
  { value: '7d', label: 'Last 7 days' },
  { value: '28d', label: 'Last 28 days' },
  { value: '90d', label: 'Last 90 days' },
];

/** "4.2" for a position, "Not yet" when Google has not shown the page. */
export function position(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Not yet' : value.toFixed(1);
}

/** Up/down against the period before, in words a screen reader reads too. Lower position is better. */
function change(now: number, before: number, lowerIsBetter = false): string {
  if (before === now) return 'no change';
  const up = now > before;
  const better = lowerIsBetter ? !up : up;

  return `${better ? '▲' : '▼'} ${Math.abs(now - before).toLocaleString()} ${better ? 'better' : 'worse'}`;
}

/**
 * Google search for every page of the product (shared growth infra, 2026-12-16): how often each page was shown in
 * Google, clicked, its average position, and the change against the period before. A page opens to its days and the
 * searches that found it. The numbers come from Search Console, copied once a day; Google's newest day is ~3 days ago.
 */
export function SearchPagesView({ onSetUp }: { onSetUp?: () => void } = {}) {
  const { request, onError } = useGrowth();
  const [period, setPeriod] = useState<Period>('28d');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState<SearchPagesData | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [opened, setOpened] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ period, ...(search ? { q: search } : {}) });
    request<Envelope<{ search: SearchPagesData }>>('GET', `search/pages?${params.toString()}`)
      .then((b) => {
        if (!live) return;
        setFailed(false);
        setData(unwrap(b).search);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [period, search, tries, request, onError]);

  if (opened !== null) {
    return <SearchPageDetail url={opened} period={period} onBack={() => setOpened(null)} />;
  }
  if (failed && !data) return <LoadError message="The search numbers could not be loaded." onRetry={() => setTries((t) => t + 1)} />;
  if (!data) return <Loading label="Loading the search numbers…" />;
  if (!data.configured && data.last_day === null) {
    return (
      <Card>
        <div className="gr-stack">
          <h2 className="gr-section-title">Google search is not set up yet</h2>
          <p className="gr-hint">
            Say which Search Console property holds this site and which addresses are its pages. The numbers then fill in
            after the next daily read (Google&apos;s newest figures are about three days old).
          </p>
          {onSetUp ? <div><Button tone="primary" onClick={onSetUp}>Set up Google search</Button></div> : null}
        </div>
      </Card>
    );
  }
  const before = data.totals_before;

  return (
    <div className="gr-stack">
      <div className="gr-row-between">
        <ChoiceGroup label="Period" value={period} options={PERIODS} onChange={setPeriod} />
        <p className="gr-hint">{data.last_day ? `Google's figures up to ${data.last_day}.` : 'No figures from Google yet.'}</p>
      </div>
      <div className="gr-tiles">
        <Tile label="Clicks" value={data.totals.clicks.toLocaleString()} note={before ? change(data.totals.clicks, before.clicks) : undefined} />
        <Tile label="Impressions" value={data.totals.impressions.toLocaleString()} note="Times a page was shown in Google" />
        <Tile label="Click rate" value={rate(data.totals.click_rate)} note="Clicks out of impressions" />
        <Tile label="Average position" value={position(data.totals.position)} note="1 is the top of Google's first page" />
      </div>
      <Card>
        <div className="gr-stack">
          <form className="gr-row-between" onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); }}>
            <input aria-label="Find a page by its address" placeholder="Find a page by its address" className={`${INPUT} gr-grow`} value={query} onChange={(e) => setQuery(e.target.value)} />
            <Button type="submit">Find</Button>
          </form>
          {data.pages.length === 0 ? (
            <Empty>{search ? `No page matching "${search}" was shown in Google in this period.` : 'No page was shown in Google in this period.'}</Empty>
          ) : (
            <div className="gr-table-wrap">
              <table className="gr-table">
                <thead>
                  <tr>
                    <th className="gr-table-main">Page</th>
                    <th className="gr-num">Clicks</th>
                    <th className="gr-num">Impressions</th>
                    <th className="gr-num">Click rate</th>
                    <th className="gr-num">Position</th>
                  </tr>
                </thead>
                <tbody>
                  {data.pages.map((p) => (
                    <tr key={p.url}>
                      <td className="gr-table-main">
                        <button type="button" className="gr-table-link" title={p.url} onClick={() => setOpened(p.url)}>{p.path}</button>
                      </td>
                      <td className="gr-num">{p.clicks.toLocaleString()} <span className="gr-hint">{change(p.clicks, p.clicks_before)}</span></td>
                      <td className="gr-num">{p.impressions.toLocaleString()}</td>
                      <td className="gr-num">{rate(p.click_rate)}</td>
                      <td className="gr-num">
                        {position(p.position)}
                        {p.position !== null && p.position_before !== null ? <span className="gr-hint"> {change(p.position, p.position_before, true)}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
      <SearchIssuesPanel />
    </div>
  );
}

/** One page: its days in Google and the searches that found it. */
export function SearchPageDetail({ url, period = '28d', onBack }: { url: string; period?: Period; onBack?: () => void }) {
  const { request, onError } = useGrowth();
  const [data, setData] = useState<SearchPageData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    request<Envelope<{ page: SearchPageData }>>('GET', `search/page?${new URLSearchParams({ url, period }).toString()}`)
      .then((b) => {
        if (live) setData(unwrap(b).page);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [url, period, request, onError]);

  return (
    <div className="gr-stack">
      <div className="gr-row-between">
        <div>
          <h2 className="gr-section-title">{(() => { try { return new URL(url).pathname; } catch { return url; } })()}</h2>
          <p className="gr-hint"><a href={url} target="_blank" rel="noreferrer">{url}</a></p>
        </div>
        {onBack ? <Button onClick={onBack}>All pages</Button> : null}
      </div>
      {failed && !data ? <LoadError message="This page's search numbers could not be loaded." /> : !data ? <Loading /> : (
        <>
          <div className="gr-tiles">
            <Tile label="Clicks" value={data.totals.clicks.toLocaleString()} />
            <Tile label="Impressions" value={data.totals.impressions.toLocaleString()} />
            <Tile label="Click rate" value={rate(data.totals.click_rate)} />
            <Tile label="Average position" value={position(data.totals.position)} />
          </div>
          {data.daily.length > 0 ? (
            <Card>
              <h2 className="gr-section-title">Impressions and clicks, by day</h2>
              <Trend points={data.daily.map((d) => ({ date: d.date, a: d.impressions, b: d.clicks }))} a="Impressions" b="Clicks" />
            </Card>
          ) : null}
          {data.inspection ? (
            <Card>
              <h2 className="gr-section-title">In Google?</h2>
              <ul className="gr-list">
                <li className="gr-list-row"><span className="gr-grow">Google says</span><span>{data.inspection.coverage_state ?? 'Not known yet'}</span></li>
                <li className="gr-list-row"><span className="gr-grow">Last read by Google</span><span>{data.inspection.last_crawl_at ? data.inspection.last_crawl_at.slice(0, 10) : 'Never'}</span></li>
                {data.inspection.google_canonical && data.inspection.user_canonical && data.inspection.google_canonical !== data.inspection.user_canonical ? (
                  <li className="gr-list-row"><span className="gr-grow">Google treats it as a copy of</span><span>{data.inspection.google_canonical}</span></li>
                ) : null}
                {data.inspection.mobile_verdict && data.inspection.mobile_verdict !== 'PASS' ? (
                  <li className="gr-list-row"><span className="gr-grow">On a phone</span><span>Hard to use</span></li>
                ) : null}
                {data.inspection.rich_results.map((r, i) => (
                  <li key={i} className="gr-list-row"><span className="gr-grow">{r.type}</span><span>{r.issue}</span></li>
                ))}
              </ul>
              {data.inspection.advice ? <p className="gr-hint">{data.inspection.advice}</p> : null}
              <p className="gr-hint">Checked {data.inspection.inspected_at ? data.inspection.inspected_at.slice(0, 10) : 'not yet'}.</p>
            </Card>
          ) : null}
          <SearchQueries queries={data.queries} />
        </>
      )}
    </div>
  );
}

/** The searches that found a page (Google's last 28 days). */
export function SearchQueries({ queries }: { queries: SearchPageData['queries'] }) {
  return (
    <Card>
      <h2 className="gr-section-title">Searches that found it</h2>
      {queries.length === 0 ? (
        <p className="gr-hint">Google has not reported any searches for this page yet (it leaves out rare and private ones).</p>
      ) : (
        <div className="gr-table-wrap">
          <table className="gr-table">
            <thead>
              <tr>
                <th className="gr-table-main">Search</th>
                <th className="gr-num">Clicks</th>
                <th className="gr-num">Impressions</th>
                <th className="gr-num">Position</th>
              </tr>
            </thead>
            <tbody>
              {queries.map((q) => (
                <tr key={q.query}>
                  <td className="gr-table-main">{q.query}</td>
                  <td className="gr-num">{q.clicks.toLocaleString()}</td>
                  <td className="gr-num">{q.impressions.toLocaleString()}</td>
                  <td className="gr-num">{q.position.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
