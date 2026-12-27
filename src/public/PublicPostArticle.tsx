import type { CSSProperties, ReactNode } from 'react';
import { themeStyle, type GrowthTheme } from '../theme';
import { blogDate } from './dates';
import { mediaAt, responsiveMedia } from './media';
import {
  DEFAULT_PUBLIC_PATHS,
  DEFAULT_PUBLIC_WORDS,
  authorPath,
  categoryPath,
  type PublicBlogAuthor,
  type PublicBlogPaths,
  type PublicBlogPost,
  type PublicBlogWords,
  type PublicDesignDraws,
  type PublicLink,
} from './types';

/**
 * Which stretch of the article a column holds. A written post is one column (`post`); a designed post's header and
 * footer are two (`header`, `footer`) with the design drawn full width between them.
 */
export type PublicPostPart = 'post' | 'header' | 'footer';

/**
 * The host's column, as a render function (a host builds it from the post it is drawing, which a component defined
 * during render could not do cleanly). The site's page frame (its widths, its gutter, the post's chosen width)
 * belongs to the host, which owns that map (Portify's comes from the page builder, so a "Wide" post and a "Wide"
 * block match); the package owns the ORDER of everything inside, so no product can drift from it.
 */
export type PublicPostColumn = (part: PublicPostPart, children: ReactNode) => ReactNode;

export interface PublicPostArticleProps {
  post: PublicBlogPost;
  Link?: PublicLink;
  column?: PublicPostColumn;
  /** A designed post's design, already rendered by the host's page renderer. Absent for a written post. */
  design?: ReactNode;
  /** Inside the article before anything visible: structured data, a view beacon. */
  head?: ReactNode;
  /** The host's signup form, drawn inside the box when the call to action is `subscribe`. */
  signup?: ReactNode;
  /** After the call to action: the host's own extras (Portify's "ask about this guide"). */
  ask?: ReactNode;
  /** Last of all: keep reading, reading history. */
  after?: ReactNode;
  words?: Partial<PublicBlogWords>;
  paths?: PublicBlogPaths;
  locale?: string;
  theme?: Partial<GrowthTheme>;
}

const Anchor: PublicLink = ({ href, className, children, rel, 'aria-current': current }) => (
  <a href={href} className={className} rel={rel} aria-current={current}>{children}</a>
);

const plainColumn: PublicPostColumn = (part, children) => (
  <div className={`gr-blog-column gr-blog-column-${part}`}>{children}</div>
);

/**
 * One published post (blog on growth-service S8b-1). SERVER-SAFE: no hooks, no provider.
 *
 * Order, the same for every product: breadcrumb, category, title, byline, the answer, the written body; then the
 * design for a designed post; then Sources, the questions readers ask, the disclaimer, the call to action, the
 * host's extras. A written body is drawn as saved (it was sanitised then) and never re-cleaned here.
 *
 * A design that draws a piece itself (`post.design_draws`) is never drawn around twice: a full guide's own header
 * replaces the article's (one title, one h1), and its FAQ, disclaimer and calls to action replace the footer's.
 */
export function PublicPostArticle({ post, Link = Anchor, column = plainColumn, design, head, signup, ask, after, words, paths = DEFAULT_PUBLIC_PATHS, locale = 'en-CA', theme }: PublicPostArticleProps) {
  const w = { ...DEFAULT_PUBLIC_WORDS, ...(words ?? {}) };
  const style: CSSProperties | undefined = theme ? themeStyle(theme) : undefined;
  const draws = design ? post.design_draws ?? null : null;
  const header = <PostHeader post={post} Link={Link} words={w} paths={paths} locale={locale} />;
  const footer = <PostFooter post={post} Link={Link} words={w} paths={paths} draws={draws} signup={signup} ask={ask} after={after} />;

  return (
    <article className="gr-blog gr-blog-article" style={style}>
      {head}
      {design ? (
        <>
          {draws?.header ? null : column('header', header)}
          {design}
          {column('footer', footer)}
        </>
      ) : (
        column('post', <>{header}{footer}</>)
      )}
    </article>
  );
}

const COVER_SIZES = '(min-width: 1024px) 960px, 100vw';

/**
 * The cover the article draws under its title (owner 2026-12-27: posts showed theirs only on the list), or null when the
 * body already shows it. A design says so itself; one that does not say (an older payload) is left as it is.
 */
function articleCover(post: PublicBlogPost): string | null {
  const media = post.cover?.media?.trim();
  if (!media) return null;
  if (post.body_format === 'html') return post.body_html?.includes(media) ? null : media;

  return post.design_draws?.cover === false ? media : null;
}

function PostHeader({ post, Link, words, paths, locale }: { post: PublicBlogPost; Link: PublicLink; words: PublicBlogWords; paths: PublicBlogPaths; locale: string }) {
  const cover = articleCover(post);
  const published = blogDate(post.published_at, locale);
  const updated = blogDate(post.updated_at, locale);
  const by = post.author_name ? words.by(post.author?.role_line ? `${post.author_name}, ${post.author.role_line}` : post.author_name) : null;
  const dates = [
    published ? words.published(published) : null,
    updated && updated !== published ? words.updated(updated) : null,
  ].filter(Boolean).join(' · ');
  // A listed author with a page: their part of the byline opens it (growth go-live phase 04).
  // One text run per side of the link: adjacent text nodes would render with comment markers between them.
  const byline = by && post.author?.slug ? (
    <>
      <Link href={authorPath(paths, post.author.slug)} className="gr-blog-byline-author">{by}</Link>
      {dates ? ` · ${dates}` : null}
    </>
  ) : [by, dates].filter(Boolean).join(' · ') || null;

  return (
    <>
      <nav className="gr-blog-breadcrumb" aria-label={words.breadcrumbLabel}>
        <Link href={paths.home}>{words.home}</Link>
        <span className="gr-blog-crumb-sep">/</span>
        <Link href={paths.blog}>{words.blog}</Link>
        {post.category ? (
          <>
            <span className="gr-blog-crumb-sep">/</span>
            <Link href={categoryPath(paths, post.category.slug)}>{post.category.name}</Link>
          </>
        ) : null}
      </nav>

      {post.category ? (
        <p className="gr-blog-article-category">
          <Link href={categoryPath(paths, post.category.slug)}>{post.category.name}</Link>
        </p>
      ) : null}
      <h1 className="gr-blog-title">{post.title}</h1>
      {byline ? <p className="gr-blog-byline">{byline}</p> : null}
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- a package, not a Next app: the host's own picture.
        <img {...responsiveMedia(cover, COVER_SIZES)} alt={post.cover?.alt ?? ''} className="gr-blog-article-cover" decoding="async" fetchPriority="high" />
      ) : null}
      <p className="gr-blog-answer">{post.answer}</p>

      {post.body_format === 'html' && post.body_html ? (
        <div className="gr-prose" dangerouslySetInnerHTML={{ __html: post.body_html }} />
      ) : null}
    </>
  );
}

/**
 * Who wrote it (owner 2026-12-19): the listed author's photo, name, role, bio and profile link, under the post. Shown only
 * when the author has more to say than the byline already does (a bio, a photo or a profile link).
 */
function AuthorBox({ author, words, Link, paths }: { author: PublicBlogAuthor | null; words: PublicBlogWords; Link: PublicLink; paths: PublicBlogPaths }) {
  if (!author || !(author.bio || author.photo_url || author.profile_url || author.slug)) return null;

  return (
    <section className="gr-blog-author" aria-labelledby="gr-blog-author">
      <h2 id="gr-blog-author" className="gr-blog-h-small">{words.aboutAuthor}</h2>
      <div className="gr-blog-author-card">
        {author.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a package, not a Next app: the host's own picture, as shared.
          <img src={mediaAt(author.photo_url, 480)} alt={author.photo_alt ?? ''} className="gr-blog-author-photo" width={64} height={64} />
        ) : null}
        <div>
          <p className="gr-blog-author-name">{author.slug ? <Link href={authorPath(paths, author.slug)}>{author.name}</Link> : author.name}</p>
          {author.role_line ? <p className="gr-blog-author-role">{author.role_line}</p> : null}
          {author.bio ? <p className="gr-blog-author-bio">{author.bio}</p> : null}
          <div className="gr-blog-author-links">
            {author.slug ? <Link href={authorPath(paths, author.slug)} className="gr-blog-author-link">{words.morePosts(author.name)}</Link> : null}
            {author.profile_url ? (
              <a href={author.profile_url} target="_blank" rel="noopener noreferrer me" className="gr-blog-author-link">{words.authorProfile}</a>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function PostFooter({ post, Link, words, paths, draws, signup, ask, after }: { post: PublicBlogPost; Link: PublicLink; words: PublicBlogWords; paths: PublicBlogPaths; draws: PublicDesignDraws | null; signup?: ReactNode; ask?: ReactNode; after?: ReactNode }) {
  const sources = draws?.sources ? [] : (post.sources ?? []).filter((s) => s.url && s.label);
  // The design's own FAQ, disclaimer and calls to action are already on the page; the questions still feed the
  // host's FAQ markup from `post.reader_questions`.
  const questions = draws?.questions ? [] : post.reader_questions ?? [];
  const cta = draws?.cta ? null : post.cta ?? null;

  return (
    <>
      {sources.length > 0 ? (
        <section className="gr-blog-sources" aria-labelledby="gr-blog-sources">
          <h2 id="gr-blog-sources" className="gr-blog-h-small">{words.sources}</h2>
          <ul>
            {sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {questions.length > 0 ? (
        <section className="gr-blog-questions" aria-labelledby="gr-blog-questions">
          <h2 id="gr-blog-questions" className="gr-blog-h">{words.questions}</h2>
          <dl>
            {questions.map((item) => (
              <div key={item.q}>
                <dt>{item.q}</dt>
                <dd>{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <AuthorBox author={post.author ?? null} words={words} Link={Link} paths={paths} />

      {draws?.disclaimer ? null : <p className="gr-blog-disclaimer">{words.disclaimer}</p>}

      {cta?.kind === 'subscribe' && cta.label && signup ? (
        <div className="gr-blog-signup" data-page-signup>
          <p className="gr-blog-signup-label">{cta.label}</p>
          <div>{signup}</div>
        </div>
      ) : null}
      {cta && cta.kind !== 'subscribe' && cta.url && cta.label ? (
        <div className="gr-blog-cta">
          <Link href={cta.url} className="gr-blog-cta-button">{cta.label}</Link>
        </div>
      ) : null}

      {ask}
      {after}
    </>
  );
}
