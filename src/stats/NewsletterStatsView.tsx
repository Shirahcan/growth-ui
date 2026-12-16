import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { Card, LoadError, Loading } from '../ui/primitives';
import { Tile, Trend, known, rate } from './StatsParts';

/** growth-service `GET campaigns/{uuid}/stats` (2026-12-16). A newsletter not sent yet answers `sent: 0` only. */
export interface NewsletterStatsData {
  status: string;
  sent_at: string | null;
  sent: number;
  recipients?: number;
  failed?: number;
  delivered?: number;
  /** Null on a totals-only answer (see `detail`). */
  bounced?: { hard: number; soft: number } | null;
  opened?: number;
  open_rate?: number | null;
  clicked?: number;
  click_rate?: number | null;
  click_to_open?: number | null;
  unsubscribed?: number | null;
  unsubscribe_rate?: number | null;
  complaints?: number | null;
  report_days?: number;
  links?: Array<{ url: string; people: number; clicks: number }>;
  daily?: Array<{ date: string; opens: number; clicks: number }>;
  booked?: number | null;
  conversions_known?: boolean;
  /**
   * False: it went out before its per-recipient rows were kept (moved over from a product's own newsletter), so only
   * its totals stand; bounces, unsubscribes, complaints, links, days and bookings are not known.
   */
  detail?: boolean;
}

/**
 * One newsletter's stats (owner 2026-12-16): delivery, who opened and clicked (people, not reloads), which links drew
 * them, who left, complaints, and bookings after a click. Open rates are flagged as including privacy-protected opens.
 */
export function NewsletterStatsView({ uuid, bookedMeans = 'became a customer' }: { uuid: string; bookedMeans?: string }) {
  const { request, onError } = useGrowth();
  const [stats, setStats] = useState<NewsletterStatsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    request<{ data?: { stats: NewsletterStatsData }; stats?: NewsletterStatsData }>('GET', `campaigns/${encodeURIComponent(uuid)}/stats`)
      .then((b) => {
        if (!live) return;
        setFailed(false);
        setStats((b.data?.stats ?? b.stats) ?? null);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [uuid, tries, request, onError]);

  if (failed && !stats) return <LoadError message="The newsletter's stats could not be loaded." onRetry={() => setTries((t) => t + 1)} />;
  if (!stats) return <Loading label="Loading the stats…" />;
  if (stats.sent === 0) {
    return (
      <Card>
        <p className="gr-hint">Not sent yet. Its stats appear here once it goes out.</p>
      </Card>
    );
  }
  const days = stats.report_days ?? 7;
  const totalsOnly = stats.detail === false;

  return (
    <div className="gr-stack">
      {totalsOnly ? (
        <p className="gr-hint" role="status">
          This newsletter went out before each recipient&apos;s opens and clicks were kept, so only its totals are known.
        </p>
      ) : null}
      <div className="gr-tiles">
        <Tile
          label="Delivered"
          value={(stats.delivered ?? 0).toLocaleString()}
          note={totalsOnly ? `Sent to ${stats.sent.toLocaleString()}` : `Sent to ${stats.sent.toLocaleString()}, ${stats.bounced?.hard ?? 0} bounced`}
        />
        <Tile label="Opened" value={(stats.opened ?? 0).toLocaleString()} note={`${rate(stats.open_rate)}, includes privacy-protected opens`} />
        <Tile label="Clicked" value={(stats.clicked ?? 0).toLocaleString()} note={`${rate(stats.click_rate)} of delivered, ${rate(stats.click_to_open)} of openers`} />
        <Tile label="Unsubscribed" value={known(stats.unsubscribed)} note={totalsOnly ? 'Not kept for this newsletter' : `${rate(stats.unsubscribe_rate)}, within ${days} days of receiving it`} />
        <Tile label="Complaints" value={known(stats.complaints)} note={totalsOnly ? 'Not kept for this newsletter' : `Marked as spam, within ${days} days`} />
        <Tile label="Booked" value={known(stats.booked)} note={`Clicked, then ${bookedMeans}`} />
      </div>

      {stats.daily && stats.daily.length > 0 ? (
        <Card>
          <h2 className="gr-section-title">Opens and clicks, by day</h2>
          <Trend points={stats.daily.map((d) => ({ date: d.date, a: d.opens, b: d.clicks }))} a="First opens" b="First clicks" />
        </Card>
      ) : null}

      <Card>
        <h2 className="gr-section-title">Links that drew clicks</h2>
        {totalsOnly ? (
          <p className="gr-hint">Not kept for this newsletter.</p>
        ) : !stats.links || stats.links.length === 0 ? (
          <p className="gr-hint">No link has been clicked yet.</p>
        ) : (
          <div className="gr-table-wrap">
            <table className="gr-table">
              <thead>
                <tr>
                  <th className="gr-table-main">Link</th>
                  <th className="gr-num">People</th>
                  <th className="gr-num">Clicks</th>
                </tr>
              </thead>
              <tbody>
                {stats.links.map((l) => (
                  <tr key={l.url}>
                    <td className="gr-table-main"><span className="gr-code-line" title={l.url}>{l.url}</span></td>
                    <td className="gr-num">{l.people.toLocaleString()}</td>
                    <td className="gr-num">{l.clicks.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {stats.conversions_known === false && !totalsOnly ? <p className="gr-warning" role="status">Bookings could not be read just now, so Booked shows Unknown.</p> : null}
      </Card>
    </div>
  );
}
