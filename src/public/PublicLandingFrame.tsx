import type { CSSProperties, ReactNode } from 'react';

import { themeStyle, type GrowthTheme } from '../theme';

export interface PublicLandingFrameProps {
  headline: string;
  intro?: string | null;
  /** A paused or ended page: its own words replace the form (never a 404). */
  paused?: boolean;
  /** The paused page's words, e.g. "This offer has ended."; the fallback says it is taking a break. */
  notice?: string | null;
  /** Where a closed page leads instead (the product's own link to its blog). */
  onward?: ReactNode;
  /** `h2` inside an admin's preview, which already sits on a page with its own h1. */
  heading?: 'h1' | 'h2';
  /** The product's look (its brand kit); unset reads as the estate's. */
  theme?: GrowthTheme;
  /** What the visitor came for: the form, usually. */
  children: ReactNode;
}

/**
 * What a visitor sees on a landing page that has no design of its own (G8b): the headline, the intro and the form on one
 * card. ONE layout for the public page and the admin's preview, so the preview cannot drift. Server-safe (no state, no
 * provider), so a product's server page renders it directly.
 */
export function PublicLandingFrame({ headline, intro = null, paused = false, notice = null, onward = null, heading: Heading = 'h1', theme, children }: PublicLandingFrameProps) {
  const style: CSSProperties | undefined = theme ? themeStyle(theme) : undefined;

  return (
    <section className="gr-blog gr-landing" style={style}>
      <div className="gr-landing-card">
        <Heading className="gr-landing-title">{headline}</Heading>
        {paused ? (
          <>
            <p className="gr-landing-intro">{notice ?? 'This page is taking a break. Please check back soon.'}</p>
            {onward}
          </>
        ) : (
          <>
            {intro ? <p className="gr-landing-intro gr-landing-pre">{intro}</p> : null}
            {children}
          </>
        )}
      </div>
    </section>
  );
}
