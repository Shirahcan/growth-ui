import type { CSSProperties, ReactNode } from 'react';
import { themeStyle, type GrowthTheme } from '../theme';
import { PublicBlogList, type BlogCovers } from './PublicBlogList';
import { mediaAt } from './media';
import {
  DEFAULT_PUBLIC_PATHS,
  DEFAULT_PUBLIC_WORDS,
  type BlogListMeta,
  type PublicBlogAuthor,
  type PublicBlogCard,
  type PublicBlogPaths,
  type PublicBlogWords,
  type PublicLink,
} from './types';

/**
 * An author's page (growth go-live plan, phase 04): who they are (photo, role, bio, profile link), then their guides in
 * the blog's own grid and pager. The host's page header carries the author's name as the page's one h1, so this draws
 * none. SERVER-SAFE, like the rest of ./public.
 */
export interface PublicBlogAuthorPageProps {
  author: PublicBlogAuthor;
  posts: PublicBlogCard[];
  meta: BlogListMeta;
  /** The address the pager pages (the author's page). */
  basePath: string;
  Link?: PublicLink;
  words?: Partial<PublicBlogWords>;
  paths?: PublicBlogPaths;
  locale?: string;
  theme?: Partial<GrowthTheme>;
  /** As on the list. */
  covers?: BlogCovers;
  noCover?: (post: PublicBlogCard) => ReactNode;
}

const Anchor: PublicLink = ({ href, className, children, rel, 'aria-current': current }) => (
  <a href={href} className={className} rel={rel} aria-current={current}>{children}</a>
);

export function PublicBlogAuthorPage({ author, posts, meta, basePath, Link = Anchor, words, paths = DEFAULT_PUBLIC_PATHS, locale = 'en-CA', theme, covers, noCover }: PublicBlogAuthorPageProps) {
  const w = { ...DEFAULT_PUBLIC_WORDS, ...(words ?? {}) };
  const style: CSSProperties | undefined = theme ? themeStyle(theme) : undefined;
  // Nothing to say beyond the name (the host's h1 already says it): no profile block, just their guides.
  const hasProfile = Boolean(author.photo_url || author.role_line || author.bio || author.profile_url);

  return (
    <div className="gr-blog" style={style}>
      {hasProfile ? (
      <section className="gr-blog-author-page" aria-label={author.name}>
        {author.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a package, not a Next app: the host's own picture.
          <img src={mediaAt(author.photo_url, 480)} alt={author.photo_alt ?? ''} className="gr-blog-author-page-photo" width={112} height={112} />
        ) : (
          <span className="gr-blog-author-page-photo gr-blog-avatar-initials" aria-hidden="true">
            {author.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('')}
          </span>
        )}
        <div className="gr-blog-author-page-words">
          {author.role_line ? <p className="gr-blog-author-page-role">{author.role_line}</p> : null}
          {author.bio ? <p className="gr-blog-author-page-bio">{author.bio}</p> : null}
          {author.profile_url ? (
            <a href={author.profile_url} target="_blank" rel="noopener noreferrer me" className="gr-blog-author-link">{w.authorProfile}</a>
          ) : null}
        </div>
      </section>
      ) : null}

      <h2 className="gr-blog-h gr-blog-author-page-heading">{w.postsBy(author.name)}</h2>
      <PublicBlogList posts={posts} categories={[]} active={null} meta={meta} basePath={basePath} Link={Link} words={words} paths={paths} locale={locale} lead={false} covers={covers} noCover={noCover} />
    </div>
  );
}
