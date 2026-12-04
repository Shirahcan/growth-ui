import { useEffect } from 'react';
import { DEFAULT_PUBLIC_PATHS, postPath, type PublicBlogPaths, type PublicLink } from '../../public/types';
import { useGuestReading } from './guestStore';

export interface ReadMarkersWords {
  resume: string;
  lastPost: string;
}

export const DEFAULT_READ_MARKERS_WORDS: ReadMarkersWords = {
  resume: 'Pick up where you left off:',
  lastPost: 'your last post',
};

export interface ReadMarkersProps {
  /** The browser storage key of the product's guest history (Portify: `portify.blog.read`). */
  storageKey: string;
  Link?: PublicLink;
  paths?: PublicBlogPaths;
  words?: Partial<ReadMarkersWords>;
}

const Anchor: PublicLink = ({ href, className, children }) => <a href={href} className={className}>{children}</a>;

/**
 * Marks the posts a GUEST has already opened on a list page, and offers "Pick up where you left off" (G8b, moved from
 * Portify). Reads the browser-only history; nothing is sent. The list's cards are server-rendered with
 * `data-blog-slug`, so the marker is a `data-read` attribute their own CSS shows: setting a DOM attribute is syncing
 * with something outside React, which is what an effect is for.
 */
export function ReadMarkers({ storageKey, Link = Anchor, paths = DEFAULT_PUBLIC_PATHS, words }: ReadMarkersProps) {
  const w = { ...DEFAULT_READ_MARKERS_WORDS, ...(words ?? {}) };
  const history = useGuestReading(storageKey);

  useEffect(() => {
    const read = new Set(history.map((e) => e.slug));
    document.querySelectorAll<HTMLElement>('[data-blog-slug]').forEach((el) => {
      el.dataset.read = read.has(el.dataset.blogSlug ?? '') ? 'true' : 'false';
    });
  }, [history]);

  const last = history[0];
  if (!last) return null;

  return (
    <p className="gr-read-resume">
      {w.resume}{' '}
      <Link href={postPath(paths, last.slug)} className="gr-read-resume-link">
        {last.title || w.lastPost}
      </Link>
    </p>
  );
}
