import { useState, type ReactNode } from 'react';

import { seoJumpOf, type SeoGroup, type SeoItem, type SeoJump } from '../PostSeoPanel';

/** How many misses show before "Show all": enough to work on, few enough to read. */
const FIRST = 5;

/** The score in words, against the pass line: "62 of 100. 85 passes: 23 to go." */
export function seoScoreWords(score: number, pass: number): string {
  return score >= pass ? `${score} of 100. ${pass} passes, so this post passes.` : `${score} of 100. ${pass} passes: ${pass - score} to go.`;
}

/**
 * "Fix these first" (Portify plan growth-retire-and-share 04c): the checks that still cost points, the costliest first,
 * each saying why it matters, what to do and where (the same jump as the full list). Only drawn from a service that
 * says what each check costs (04b); an older one keeps the plain list.
 */
export function SeoFixFirst({
  groups,
  onJump,
  renderHelp,
  onFixAll,
  fixAllLabel = 'Help me fix everything',
}: {
  groups: SeoGroup[];
  onJump?: (to: SeoJump) => void;
  /** An extra action per miss, drawn after "Take me there" (the host's "Fix with Porter"). */
  renderHelp?: (item: SeoItem) => ReactNode;
  /** Every miss, costliest first, handed to the host's assistant in one go (05b). Absent: no button. */
  onFixAll?: (misses: SeoItem[]) => void;
  fixAllLabel?: string;
}) {
  const [all, setAll] = useState(false);
  const items = groups.flatMap((g) => g.items);
  if (!items.some((i) => typeof i.missed === 'number')) return null;

  const misses = items.filter((i) => !i.ok).sort((a, b) => (b.missed ?? 0) - (a.missed ?? 0));
  if (misses.length === 0) {
    return <p className="gr-notice" role="status">Every check passes. Nothing to fix.</p>;
  }
  const shown = all ? misses : misses.slice(0, FIRST);

  return (
    <section className="gr-stack" aria-labelledby="gr-seo-fix-first">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <h3 id="gr-seo-fix-first" className="gr-section-title">Fix these first</h3>
        {onFixAll ? (
          <button
            type="button"
            onClick={() => onFixAll(misses)}
            style={{ whiteSpace: 'nowrap', borderRadius: 999, padding: '4px 12px', fontSize: 12, fontWeight: 700, border: 0, background: 'var(--gr-accent, #4361ee)', color: '#fff', cursor: 'pointer', outline: 'none' }}
          >
            {fixAllLabel}
          </button>
        ) : null}
      </div>
      <p className="gr-hint">The checks that still cost points, the most points first.</p>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }} aria-label="Checks to fix, most points first">
        {shown.map((item) => {
          const to = seoJumpOf(item);

          return (
            <li key={item.key ?? item.label} style={{ border: '1px solid #E4E4EF', borderRadius: 8, padding: '10px 12px', display: 'grid', gap: 4, fontSize: 12.5, lineHeight: 1.45 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <b style={{ fontSize: 13 }}>{item.label}</b>
                <span style={{ marginLeft: 'auto', whiteSpace: 'nowrap', fontSize: 11, fontWeight: 700, borderRadius: 999, padding: '1px 8px', background: '#FDECEC', color: '#C62828' }}>
                  +{item.missed ?? item.weight} {(item.missed ?? item.weight) === 1 ? 'point' : 'points'}
                </span>
              </div>
              {item.why ? <span style={{ color: '#5A5A80' }}>{item.why}</span> : null}
              {item.fix ? (
                <span>
                  <span className="gr-sr-only">What to do: </span>
                  {item.fix}
                </span>
              ) : null}
              {(to && onJump) || renderHelp ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                  {to && onJump ? (
                    <button
                      type="button"
                      onClick={() => onJump(to)}
                      aria-label={`Take me there: ${item.label}`}
                      style={{ whiteSpace: 'nowrap', borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 600, border: '1px solid #E4E4EF', background: '#fff', color: '#0B0A33', cursor: 'pointer', outline: 'none' }}
                    >
                      Take me there
                    </button>
                  ) : null}
                  {renderHelp?.(item)}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {misses.length > FIRST ? (
        <div>
          <button type="button" onClick={() => setAll((v) => !v)} style={{ background: 'none', border: 0, padding: 0, color: 'var(--gr-accent, #4361ee)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer', outline: 'none' }}>
            {all ? 'Show the first five' : `Show all ${misses.length}`}
          </button>
        </div>
      ) : null}
    </section>
  );
}
