import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { Card, ChoiceGroup, LoadError, Loading } from '../ui/primitives';
import { Tile, Trend, known, rate } from './StatsParts';

/** growth-service `GET blog/posts/{uuid}/stats` (2026-12-16). */
export interface PostStatsData {
  period: '30d' | '90d' | 'all';
  from: string | null;
  published_at: string | null;
  visits: number;
  visitors: number;
  engaged_reads: number;
  read_rate: number | null;
  signed_in_readers: number;
  cta_clicks: number;
  cta_rate: number | null;
  shares: number;
  shares_by_channel: Record<string, number>;
  source_links_opened: number;
  sources: Array<{ source: string; visitors: number }>;
  daily: Array<{ date: string; visitors: number; reads: number }>;
  subscribed: number;
  booked: number | null;
  conversions_known: boolean;
}

const PERIODS = [
  { value: '30d' as const, label: 'Last 30 days' },
  { value: '90d' as const, label: 'Last 90 days' },
  { value: 'all' as const, label: 'All time' },
];

const SOURCE_WORDS: Record<string, string> = {
  search: 'Search engines', newsletter: 'Newsletter', social: 'Social media', ai_assistant: 'AI assistants', direct: 'Direct', other: 'Other sites',
};

/**
 * One post's stats (owner 2026-12-16: "views/reads, engagements, conversions"): who came, who really read it, what they
 * did, where they came from, and who went on to subscribe and book. Every figure says what it counts.
 */
export function PostStatsView({ uuid, bookedMeans = 'became a customer' }: { uuid: string; bookedMeans?: string }) {
  const { request, onError } = useGrowth();
  const [period, setPeriod] = useState<PostStatsData['period']>('30d');
  const [stats, setStats] = useState<PostStatsData | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const key = `${uuid}:${period}:${tries}`;

  useEffect(() => {
    let live = true;
    request<{ data?: { stats: PostStatsData }; stats?: PostStatsData }>('GET', `blog/posts/${encodeURIComponent(uuid)}/stats?period=${period}`)
      .then((b) => {
        if (live) setStats((b.data?.stats ?? b.stats) ?? null);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(key);
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [uuid, period, tries, key, request, onError]);

  const shown = stats?.period === period ? stats : null;

  return (
    <div className="gr-stack">
      <ChoiceGroup label="Period" value={period} options={PERIODS} onChange={setPeriod} />
      {failed === key && !shown ? (
        <LoadError message="The stats could not be loaded." onRetry={() => setTries((t) => t + 1)} />
      ) : !shown ? (
        <Loading label="Loading the stats…" />
      ) : shown.visitors === 0 && shown.engaged_reads === 0 ? (
        <Card>
          <p className="gr-hint">No visits yet in this period. Visits appear once the post is live and someone opens it.</p>
        </Card>
      ) : (
        <>
          <div className="gr-tiles">
            <Tile label="Visitors" value={shown.visitors.toLocaleString()} note={`${shown.visits.toLocaleString()} visits (one per person per day)`} />
            <Tile label="Engaged reads" value={shown.engaged_reads.toLocaleString()} note={`Read rate ${rate(shown.read_rate)}: stayed 15 s or scrolled half`} />
            <Tile label="Call to action" value={shown.cta_clicks.toLocaleString()} note={`Pressed by ${rate(shown.cta_rate)} of visitors`} />
            <Tile label="Shares" value={shown.shares.toLocaleString()} note={Object.entries(shown.shares_by_channel).map(([c, n]) => `${c || 'link'} ${n}`).join(', ') || 'Share buttons and Copy link'} />
            <Tile label="Subscribed" value={shown.subscribed.toLocaleString()} note="Signed up from this post" />
            <Tile label="Booked" value={known(shown.booked)} note={`Of those, ${bookedMeans} afterwards`} />
          </div>

          <Card>
            <h2 className="gr-section-title">Visitors and engaged reads, by day</h2>
            <Trend points={shown.daily.map((d) => ({ date: d.date, a: d.visitors, b: d.reads }))} a="Visitors" b="Engaged reads" />
          </Card>

          <div className="gr-grid-2">
            <Card>
              <h2 className="gr-section-title">Where visitors came from</h2>
              {shown.sources.length === 0 ? <p className="gr-hint">Nothing yet.</p> : (
                <ul className="gr-bars">
                  {shown.sources.map((s) => (
                    <li key={s.source} className="gr-bar-row">
                      <div className="gr-bar-label">
                        <span className="gr-bar-name">{SOURCE_WORDS[s.source] ?? s.source}</span>
                        <span className="gr-bar-total">{s.visitors.toLocaleString()}</span>
                      </div>
                      <div className="gr-bar-track" aria-hidden="true">
                        <div className="gr-bar-fill" style={{ width: `${Math.max(4, Math.round((s.visitors / Math.max(1, shown.visitors)) * 100))}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <h2 className="gr-section-title">What readers did</h2>
              <ul className="gr-list">
                <li className="gr-list-row"><span className="gr-grow">Signed-in readers</span><span className="gr-num">{shown.signed_in_readers.toLocaleString()}</span></li>
                <li className="gr-list-row"><span className="gr-grow">Source links opened</span><span className="gr-num">{shown.source_links_opened.toLocaleString()}</span></li>
                <li className="gr-list-row"><span className="gr-grow">Shared</span><span className="gr-num">{shown.shares.toLocaleString()}</span></li>
              </ul>
              {!shown.conversions_known ? <p className="gr-warning" role="status">Bookings could not be read just now, so Booked shows Unknown.</p> : null}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
