import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { Tile } from '../stats/StatsParts';
import { Card, LoadError, Loading } from '../ui/primitives';

type Rating = 'good' | 'needs_improvement' | 'poor' | null;

export interface WebVitalsRow {
  scope: 'page' | 'origin';
  target: string;
  form_factor: 'PHONE' | 'DESKTOP';
  lcp_ms: number | null;
  inp_ms: number | null;
  cls: number | null;
  period_end: string | null;
  ratings: { lcp: Rating; inp: Rating; cls: Rating };
  overall: Rating;
}

export interface SearchIssuesData {
  configured: boolean;
  inspected: number;
  indexed: number;
  with_problems: number;
  new_this_week: number;
  last_inspected: string | null;
  groups: Array<{ reason: string; advice: string | null; pages: Array<{ url: string; path: string; last_crawl_at: string | null; problem_since: string | null }> }>;
  mobile_problems: string[];
  rich_result_issues: Array<{ url: string; issues: Array<{ type: string; issue: string; severity: string }> }>;
  sitemaps: Array<{ path: string; errors: number; warnings: number; submitted: number; is_pending: boolean; last_downloaded_at: string | null }>;
  not_readable: string[];
  web_vitals: { configured: boolean; site: WebVitalsRow[]; pages: WebVitalsRow[]; checked_at: string | null };
}

const RATING_WORDS: Record<string, string> = { good: 'Good', needs_improvement: 'Needs improvement', poor: 'Poor' };
const ratingWords = (r: Rating) => (r ? RATING_WORDS[r] : 'Not enough visits');
const device = (f: string) => (f === 'PHONE' ? 'Phones' : 'Computers');
const path = (u: string) => {
  try {
    return new URL(u).pathname;
  } catch {
    return u;
  }
};
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : 'not yet');

/** "2.4 s" / "180 ms" / "0.05" for a vitals value. */
function vital(kind: 'lcp' | 'inp' | 'cls', v: number | null): string {
  if (v === null) return 'No data';
  if (kind === 'cls') return v.toFixed(2);

  return kind === 'lcp' ? `${(v / 1000).toFixed(1)} s` : `${v} ms`;
}

/**
 * The problems Google reports about the site (shared growth infra, G5): pages not in Google grouped by Google's own
 * reason with what to do, mobile and rich-result problems, sitemap health, and Core Web Vitals for real visitors. What
 * Google offers no API for (manual actions, security issues) is named, so nobody assumes it is covered.
 */
export function SearchIssuesPanel() {
  const { request, onError } = useGrowth();
  const [data, setData] = useState<SearchIssuesData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    request<Envelope<{ issues: SearchIssuesData }>>('GET', 'search/issues')
      .then((b) => {
        if (live) setData(unwrap(b).issues);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [request, onError]);

  if (failed && !data) return <LoadError message="The problems Google reports could not be loaded." />;
  if (!data) return <Loading label="Loading what Google reports…" />;
  if (!data.configured) return null;

  const vitals = data.web_vitals;

  return (
    <div className="gr-stack">
      <h2 className="gr-section-title">What Google reports</h2>
      {data.inspected === 0 ? (
        <Card><p className="gr-hint">Google has not been asked about the pages yet; it happens once a day.</p></Card>
      ) : (
        <>
          <div className="gr-tiles">
            <Tile label="Pages checked" value={data.inspected.toLocaleString()} note={`Last checked ${day(data.last_inspected)}`} />
            <Tile label="In Google" value={data.indexed.toLocaleString()} />
            <Tile label="Not in Google" value={data.with_problems.toLocaleString()} note={data.new_this_week > 0 ? `${data.new_this_week} new this week` : undefined} />
          </div>
          {data.groups.length > 0 ? (
            <Card>
              <h3 className="gr-section-title">Pages Google is not showing, and why</h3>
              <div className="gr-stack">
                {data.groups.map((g) => (
                  <div key={g.reason} className="gr-stack-tight">
                    <p><strong>{g.reason}</strong> <span className="gr-hint">({g.pages.length})</span></p>
                    {g.advice ? <p className="gr-hint">{g.advice}</p> : null}
                    <ul className="gr-list">
                      {g.pages.map((p) => (
                        <li key={p.url} className="gr-list-row">
                          <a className="gr-grow" href={p.url} target="_blank" rel="noreferrer">{p.path}</a>
                          <span className="gr-hint">since {day(p.problem_since)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <Card><p className="gr-hint">Every page checked is in Google.</p></Card>
          )}
          {data.mobile_problems.length > 0 || data.rich_result_issues.length > 0 ? (
            <Card>
              <h3 className="gr-section-title">Mobile and rich results</h3>
              <ul className="gr-list">
                {data.mobile_problems.map((u) => (
                  <li key={`m-${u}`} className="gr-list-row"><span className="gr-grow">{path(u)}</span><span className="gr-hint">Hard to use on a phone</span></li>
                ))}
                {data.rich_result_issues.flatMap((r) => r.issues.map((i, n) => (
                  <li key={`r-${r.url}-${n}`} className="gr-list-row"><span className="gr-grow">{path(r.url)}</span><span className="gr-hint">{i.type}: {i.issue}</span></li>
                )))}
              </ul>
            </Card>
          ) : null}
        </>
      )}

      {data.sitemaps.length > 0 ? (
        <Card>
          <h3 className="gr-section-title">Sitemaps</h3>
          <ul className="gr-list">
            {data.sitemaps.map((s) => (
              <li key={s.path} className="gr-list-row">
                <span className="gr-grow">{s.path}</span>
                <span className="gr-hint">
                  {s.submitted.toLocaleString()} pages · {s.errors} errors · {s.warnings} warnings · read {day(s.last_downloaded_at)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <h3 className="gr-section-title">Page speed for real visitors (Core Web Vitals)</h3>
        {!vitals.configured ? (
          <p className="gr-hint">Not set up yet: it needs a Chrome UX Report key on the server.</p>
        ) : vitals.site.length === 0 && vitals.pages.length === 0 ? (
          <p className="gr-hint">No figures yet. Google only reports pages with enough Chrome visits; it is read once a week.</p>
        ) : (
          <div className="gr-table-wrap">
            <table className="gr-table">
              <thead>
                <tr>
                  <th className="gr-table-main">Page</th>
                  <th>Device</th>
                  <th>Overall</th>
                  <th className="gr-num">Loading (LCP)</th>
                  <th className="gr-num">Responsiveness (INP)</th>
                  <th className="gr-num">Stability (CLS)</th>
                </tr>
              </thead>
              <tbody>
                {[...vitals.site, ...vitals.pages].map((v) => (
                  <tr key={`${v.target}-${v.form_factor}`}>
                    <td className="gr-table-main">{v.scope === 'origin' ? 'The whole site' : path(v.target)}</td>
                    <td>{device(v.form_factor)}</td>
                    <td>{ratingWords(v.overall)}</td>
                    <td className="gr-num" title={ratingWords(v.ratings.lcp)}>{vital('lcp', v.lcp_ms)}</td>
                    <td className="gr-num" title={ratingWords(v.ratings.inp)}>{vital('inp', v.inp_ms)}</td>
                    <td className="gr-num" title={ratingWords(v.ratings.cls)}>{vital('cls', v.cls)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="gr-hint">Google&apos;s figures for the slowest quarter of visits over 28 days. Good: loading under 2.5 s, responding under 200 ms, stability under 0.1.</p>
      </Card>

      <p className="gr-hint">
        Not shown here, because Google offers no way to read them: {data.not_readable.join(' and ').toLowerCase()}. Google emails the site&apos;s
        owners about those, and they are in Search Console.
      </p>
    </div>
  );
}
