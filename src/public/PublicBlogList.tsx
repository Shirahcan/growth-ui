import type { CSSProperties, ReactNode } from 'react';
import { themeStyle, type GrowthTheme } from '../theme';
import { blogDateLine, blogPageHref } from './dates';
import { mediaAt, responsiveMedia } from './media';
import {
  DEFAULT_PUBLIC_PATHS,
  DEFAULT_PUBLIC_WORDS,
  categoryPath,
  postPath,
  type BlogListMeta,
  type PublicBlogCard,
  type PublicBlogCategory,
  type PublicBlogPaths,
  type PublicBlogWords,
  type PublicLink,
} from './types';

/**
 * The public blog's list (blog on growth-service S8b-1): the category row, the card grid and the pager, one
 * assembly for the blog home and a category page, so the two cannot drift.
 *
 * SERVER-SAFE: no hooks and no provider. It renders on the server, so crawlers and readers without JavaScript get
 * every link. Paged: a list without its pager leaves every post after the first page reachable only by sitemap.
 *
 * Each card carries `data-blog-slug`; a host's browser-only read markers set `data-read="true"` on it, which
 * shows the card's "Read" pill.
 */
export interface PublicBlogListProps {
  posts: PublicBlogCard[];
  categories: PublicBlogCategory[];
  /** The category being shown, or null on the blog home. */
  active: string | null;
  meta: BlogListMeta;
  /** The address the pager pages (the blog home or the category page). */
  basePath: string;
  Link?: PublicLink;
  words?: Partial<PublicBlogWords>;
  paths?: PublicBlogPaths;
  locale?: string;
  theme?: Partial<GrowthTheme>;
  /** Drawn when the list is empty, in the grid's place. */
  empty?: ReactNode;
  /** The newest post leads the blog home's first page, wide (default on). */
  lead?: boolean;
  /** `whole`: a cover is never cut, for a blog whose covers carry words (default: it fills its frame, cut where it must). */
  covers?: BlogCovers;
  /** The product's own picture for a post without a cover, in the cover's frame. Decorative: the title names the post. */
  noCover?: (post: PublicBlogCard) => ReactNode;
}

export type BlogCovers = 'cut' | 'whole';

const Anchor: PublicLink = ({ href, className, children, rel, 'aria-current': current }) => (
  <a href={href} className={className} rel={rel} aria-current={current}>{children}</a>
);

export function PublicBlogList({ posts, categories, active, meta, basePath, Link = Anchor, words, paths = DEFAULT_PUBLIC_PATHS, locale = 'en-CA', theme, empty, lead = true, covers = 'cut', noCover }: PublicBlogListProps) {
  const w = { ...DEFAULT_PUBLIC_WORDS, ...(words ?? {}) };
  const style: CSSProperties | undefined = theme ? themeStyle(theme) : undefined;
  // The newest post leads the blog home's first page; a category page and later pages are a plain grid.
  const leading = lead && active === null && meta.current_page <= 1 && posts.length > 1 ? posts[0] : null;
  const rest = leading ? posts.slice(1) : posts;

  return (
    <div className={covers === 'whole' ? 'gr-blog gr-blog-whole' : 'gr-blog'} style={style}>
      <BlogCategoryRow categories={categories} active={active} Link={Link} words={w} paths={paths} />
      {posts.length === 0 && empty ? empty : (
        <>
          {leading ? <BlogLeadStory post={leading} Link={Link} words={w} paths={paths} locale={locale} noCover={noCover} /> : null}
          <BlogCardGrid posts={rest} Link={Link} words={w} paths={paths} locale={locale} noCover={noCover} />
        </>
      )}
      <BlogPager meta={meta} basePath={basePath} Link={Link} words={w} />
    </div>
  );
}

interface Parts {
  Link: PublicLink;
  words: PublicBlogWords;
}

export function BlogCategoryRow({ categories, active, Link, words, paths }: Parts & { categories: PublicBlogCategory[]; active: string | null; paths: PublicBlogPaths }) {
  if (categories.length === 0) return null;
  const pill = (on: boolean) => `gr-blog-pill${on ? ' gr-blog-pill-on' : ''}`;

  return (
    <nav aria-label={words.categoriesLabel} className="gr-blog-categories">
      <Link href={paths.blog} aria-current={active === null ? 'page' : undefined} className={pill(active === null)}>
        {words.allPosts}
      </Link>
      {categories.map((c) => (
        <Link key={c.slug} href={categoryPath(paths, c.slug)} aria-current={active === c.slug ? 'page' : undefined} className={pill(active === c.slug)}>
          {c.name}
        </Link>
      ))}
    </nav>
  );
}

type CardParts = Parts & { paths: PublicBlogPaths; locale: string; noCover?: PublicBlogListProps['noCover'] };

/**
 * The blog home's newest post, wide: the picture on one side, the words on the other (owner 2026-12-19: the list was
 * "too anemic, missing cover photos"). Its picture loads eagerly, it is the page's largest paint.
 */
export function BlogLeadStory({ post, Link, words, paths, locale, noCover }: CardParts & { post: PublicBlogCard }) {
  return (
    <article data-blog-slug={post.slug} className="gr-blog-card gr-blog-lead">
      <BlogCardCover post={post} noCover={noCover} eager />
      <div className="gr-blog-lead-words">
        <p className="gr-blog-lead-label">
          {words.latest}
          {post.category ? <span className="gr-blog-lead-category">{post.category.name}</span> : null}
        </p>
        <h2 className="gr-blog-card-title gr-blog-lead-title">
          <Link href={postPath(paths, post.slug)}>{post.title}</Link>
        </h2>
        <p className="gr-blog-card-answer gr-blog-lead-answer">{post.answer}</p>
        <BlogCardByline post={post} words={words} locale={locale} />
      </div>
      <span className="gr-blog-read">{words.read}</span>
    </article>
  );
}

/** Three across from a laptop up, four only once the column itself is wide; 12 a page fills both evenly. */
export function BlogCardGrid({ posts, Link, words, paths, locale, noCover }: CardParts & { posts: PublicBlogCard[] }) {
  if (posts.length === 0) return null;

  return (
    <ul className="gr-blog-grid">
      {posts.map((post) => (
        <li key={post.slug} data-blog-slug={post.slug} className="gr-blog-card">
          <BlogCardCover post={post} noCover={noCover} />
          <span className="gr-blog-read">{words.read}</span>
          {post.category ? <p className="gr-blog-card-category">{post.category.name}</p> : null}
          <h2 className="gr-blog-card-title">
            <Link href={postPath(paths, post.slug)}>{post.title}</Link>
          </h2>
          <p className="gr-blog-card-answer">{post.answer}</p>
          <BlogCardByline post={post} words={words} locale={locale} />
        </li>
      ))}
    </ul>
  );
}

/**
 * The card's picture, in a fixed frame so the page never jumps as pictures arrive. A post without one gets a drawn
 * cover (its category set large on the accent tint), never an empty frame. Decorative: the title names the post.
 */
/** How wide a cover is drawn: the lead story takes 3/5 of a 1280px column; a card a third of it, half, or all. */
const LEAD_SIZES = '(min-width: 1024px) 760px, 100vw';
const CARD_SIZES = '(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw';

export function BlogCardCover({ post, eager = false, noCover }: { post: PublicBlogCard; eager?: boolean; noCover?: PublicBlogListProps['noCover'] }) {
  const media = post.cover?.media?.trim();
  if (media) {
    return (
      <div className="gr-blog-cover">
        {/* eslint-disable-next-line @next/next/no-img-element -- a package, not a Next app: the host's own picture. */}
        <img
          {...responsiveMedia(media, eager ? LEAD_SIZES : CARD_SIZES)}
          alt={post.cover?.alt ?? ''}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={eager ? 'high' : undefined}
        />
      </div>
    );
  }

  const own = noCover?.(post);
  if (own) return <div className="gr-blog-cover gr-blog-cover-own" aria-hidden="true">{own}</div>;

  const category = post.category?.name?.trim();

  return (
    <div className={`gr-blog-cover gr-blog-cover-drawn${category ? '' : ' gr-blog-cover-mark'}`} aria-hidden="true">
      <span className="gr-blog-cover-word">{category || post.title.trim().charAt(0).toUpperCase()}</span>
    </div>
  );
}

/** Who wrote it (with their face when listed), when, and how long a read. */
export function BlogCardByline({ post, words, locale }: { post: PublicBlogCard; words: PublicBlogWords; locale: string }) {
  const name = post.author?.name ?? post.author_name ?? '';
  const date = blogDateLine(post, words.updated, locale);
  const minutes = post.reading_minutes && post.reading_minutes > 0 ? words.minutesRead(post.reading_minutes) : null;

  return (
    <div className="gr-blog-card-byline">
      {name ? <BlogAvatar name={name} photo={post.author?.photo_url ?? null} alt={post.author?.photo_alt ?? ''} /> : null}
      <div className="gr-blog-card-byline-words">
        {name ? <p className="gr-blog-card-author">{name}</p> : null}
        <p className="gr-blog-card-meta">
          {date ? <span>{date}</span> : null}
          {minutes ? <span>{minutes}</span> : null}
        </p>
      </div>
    </div>
  );
}

function BlogAvatar({ name, photo, alt }: { name: string; photo: string | null; alt: string }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element -- a package, not a Next app: the host's own picture.
    return <img className="gr-blog-avatar" src={mediaAt(photo, 480)} alt={alt} loading="lazy" decoding="async" width={36} height={36} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');

  return <span className="gr-blog-avatar gr-blog-avatar-initials" aria-hidden="true">{initials}</span>;
}

export function BlogPager({ meta, basePath, Link, words }: Parts & { meta: BlogListMeta; basePath: string }) {
  if (meta.last_page <= 1) return null;
  const page = meta.current_page;

  return (
    <nav aria-label={words.pagerLabel} className="gr-blog-pager">
      {page > 1 ? <Link href={blogPageHref(basePath, page - 1)} rel="prev" className="gr-blog-pill">{words.newer}</Link> : <span />}
      <p className="gr-blog-pager-count">{words.pageOf(page, meta.last_page)}</p>
      {page < meta.last_page ? <Link href={blogPageHref(basePath, page + 1)} rel="next" className="gr-blog-pill">{words.older}</Link> : <span />}
    </nav>
  );
}
