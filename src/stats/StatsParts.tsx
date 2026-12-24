/**
 * The pieces every stats view shares (2026-12-16): a figure tile that says what it counts, a rate that reads "Not yet"
 * rather than an invented 0%, and a quiet two-line trend drawn with nothing but SVG.
 */

/** A rate, or "Not yet" when there is nothing to divide by (never a made-up 0%). */
export function rate(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Not yet' : `${value}%`;
}

/** A count, or "Unknown" when the product could not answer (never a guessed 0). */
export function known(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Unknown' : value.toLocaleString();
}

export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="gr-tile">
      <div className="gr-tile-label">{label}</div>
      <div className="gr-tile-value">{value}</div>
      {note ? <div className="gr-tile-note">{note}</div> : null}
    </div>
  );
}

export interface TrendPoint {
  date: string;
  a: number;
  b: number;
}

/** Two series over days (e.g. visitors and reads), scaled to the larger. Labelled for a screen reader as a summary. */
export function Trend({ points, a, b }: { points: TrendPoint[]; a: string; b: string }) {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;
  // One day is a point, not a line, and drew an empty box: a newsletter's whole first day. Say the figures instead.
  if (points.length === 1) {
    return (
      <p className="gr-hint">
        {`${first.date}: ${a.toLowerCase()} ${first.a.toLocaleString()}, ${b.toLowerCase()} ${first.b.toLocaleString()}. A line is drawn once there is a second day.`}
      </p>
    );
  }
  const max = Math.max(1, ...points.map((p) => Math.max(p.a, p.b)));
  const w = 600;
  const h = 96;
  const step = w / (points.length - 1);
  const line = (key: 'a' | 'b') => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(h - 4 - (p[key] / max) * (h - 8)).toFixed(1)}`).join(' ');
  const total = (key: 'a' | 'b') => points.reduce((n, p) => n + p[key], 0);

  return (
    <div className="gr-stack-tight">
      <svg className="gr-trend" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img"
        aria-label={`${a}: ${total('a')} over ${points.length} days; ${b}: ${total('b')}. From ${first.date} to ${last.date}.`}>
        <path className="gr-trend-line" d={line('a')} />
        <path className="gr-trend-line-2" d={line('b')} />
      </svg>
      <div className="gr-legend" aria-hidden="true">
        <span><span className="gr-legend-key" />{a}</span>
        <span><span className="gr-legend-key gr-legend-key-2" />{b}</span>
        <span className="gr-grow" />
        <span>{first.date} to {last.date}</span>
      </div>
    </div>
  );
}
