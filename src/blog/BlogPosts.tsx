import { useEffect, useState } from 'react';
import { useGrowth, type GrowthLink } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { Button, Card, ChoiceGroup, Dialog, Empty, Field, INPUT, Kebab, LoadError, Loading, Notice, Pill, copyText } from '../ui/primitives';
import { BlogAuthors } from './BlogAuthors';
import { BlogCategories } from './BlogCategories';
import type { SharePictureSource } from './share/SharePicturePicker';
import { seoScoreColor } from './PostSeoPanel';
import { seoScoreWords } from './seo/SeoFixFirst';
import type { BlogCategory, BlogPostReach, BlogPostSummary } from './types';

type StatusFilter = 'all' | 'published' | 'draft' | 'stale' | 'links_broken';

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'stale', label: 'Facts need a look' },
  { value: 'links_broken', label: 'Links broken' },
];

/** The one status a reader of the list needs, most urgent first (the same six Portify's list showed). */
export function postStatus(post: BlogPostSummary): { label: string; tone: 'muted' | 'accent' | 'good' | 'bad' } {
  // A figure moved, was not checked at publish, or is past its review date: the hint line under the title says which.
  if (post.stale_reason) return { label: 'Facts need a look', tone: 'bad' };
  if (post.live && post.has_unpublished_changes) return { label: 'Live, changes waiting', tone: 'accent' };
  if (post.live) return { label: 'Published', tone: 'good' };
  if (post.status === 'scheduled') return { label: 'Scheduled', tone: 'accent' };
  if (post.status === 'unpublished') return { label: 'Unpublished', tone: 'muted' };

  return { label: 'Draft', tone: 'muted' };
}

const NETWORK: Record<string, string> = { linkedin_post: 'LinkedIn', linkedin_article: 'LinkedIn article', google_post: 'Google', medium: 'Medium' };

/** "Shared on LinkedIn and Medium" from the versions the author marked shared (06b); a LinkedIn post and article read once each. */
export function sharedOnText(shared: NonNullable<BlogPostSummary['shared_on']>): string {
  const names = [...new Set(shared.map((s) => NETWORK[s.channel] ?? s.channel))];
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];

  return `Shared on ${list}`;
}

/** The template a post was started from, by name; a post with none was written before templates or designed freely. */
export function postTemplate(post: BlogPostSummary): string {
  if (post.layout_name) return post.layout_name;
  if (post.layout_key) return post.layout_key.replace(/[-_.]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

  return post.body_format === 'pml' ? 'Designed, no template' : 'Written, no template';
}

/** The one date a row shows and what it means: when it went live, when it will, or when it was last edited. */
export function postDate(post: BlogPostSummary): { label: string; iso: string } | null {
  if (post.live && post.published_at) return { label: 'Published', iso: post.published_at };
  if (post.status === 'scheduled' && post.scheduled_for) return { label: 'Scheduled', iso: post.scheduled_for };

  return post.updated_at ? { label: 'Last edited', iso: post.updated_at } : null;
}

function day(iso: string): string {
  const d = new Date(iso);

  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

/** The search score out of 100, coloured as the designer's search panel colours it. */
function Score({ score, pass, settled, href, Link }: { score: number | undefined; pass: number | null; settled: boolean; href?: string | null; Link: GrowthLink }) {
  // Settled with no number: the service could not score this row (or the call failed, which Porter reports).
  if (score === undefined) return <span className="gr-hint">{settled ? 'Not scored' : 'Scoring…'}</span>;

  // In words, so the number means something (04c): how far from passing, and that pressing it shows what to fix.
  const words = `Search score ${pass === null ? `${score} of 100.` : seoScoreWords(score, pass)}`;
  const pill = (
    <>
      <span className="gr-score-value" style={{ background: seoScoreColor(score) }}>{score}</span>/100
    </>
  );

  return href ? (
    <Link href={href} className="gr-score" title={`${words} Open the post to see what to fix.`}>
      {pill}
      <span className="gr-sr-only">. {words} See what to fix.</span>
    </Link>
  ) : (
    <span className="gr-score" title={words}>
      {pill}
    </span>
  );
}

/** The list's address on the service: only the filters in use. */
export function postsPath(status: StatusFilter, category: number | '', q: string): string {
  const params = new URLSearchParams();
  if (status !== 'all') params.set('status', status);
  if (category !== '') params.set('category', String(category));
  if (q.trim() !== '') params.set('q', q.trim());
  const query = params.toString();

  return query === '' ? 'blog/posts' : `blog/posts?${query}`;
}

export interface BlogPostsProps {
  /** The host's page for one post (its fields and readiness). */
  postHref: (uuid: string) => string;
  /** The host's designer for a designed post, or null when the host offers none for it. */
  designHref?: (post: BlogPostSummary) => string | null;
  /** In-app navigation the host's way (its router), for the row menu. */
  navigate: (href: string) => void;
  /** Each post's readers and subscribers as the PRODUCT measures them, by post uuid. Absent: the columns are not shown. */
  reach?: Record<string, BlogPostReach>;
  /**
   * The same figures, asked for exactly the rows on screen (by uuid and address) each time the list loads. For a host
   * that measures by address and cannot know the list in advance. Ignored when `reach` is given.
   */
  reachFor?: (posts: readonly { uuid: string; slug: string | null }[]) => Promise<Record<string, BlogPostReach>>;
  /**
   * The row menu's items a post's designer also offers (owner 2026-11-23: "preview, save as template, etc"), each the
   * HOST's, since the preview page and the template flow are the product's. Absent: the item is not shown.
   * `onPreview`: the post as a reader sees it now, draft included. `onCopyPreviewLink`: that preview's link, for a
   * reviewer without an account. `onSaveAsTemplate`: a new template made from the post, offered only for a designed post
   * (a written one has no structure to make a template from).
   */
  onPreview?: (post: BlogPostSummary) => void;
  onCopyPreviewLink?: (post: BlogPostSummary) => void;
  onSaveAsTemplate?: (post: BlogPostSummary) => void;
  /** The post's stats page (2026-12-16; the host's, behind its gate). Absent: no "Stats" item. */
  onStats?: (post: BlogPostSummary) => void;
  /**
   * "Share" (sharing easy to find, 06a): the post's Share panel, offered only while the post is LIVE (a draft has no
   * address to share). The host's, behind its sharing gate. Absent: no "Share" item.
   */
  onShare?: (post: BlogPostSummary) => void;
  /** Where the score pill takes the author: the post opened on its search score (04c). Absent or null: the pill is plain. */
  scoreHref?: (post: BlogPostSummary) => string | null;
  /**
   * The product's author list (owner 2026-12-19): true shows "Manage authors" beside the categories. The host's gate;
   * absent or false keeps the list hidden (a post's author is then typed, as before).
   */
  authorsOn?: boolean;
  /** Where an author's photo comes from (the host's picture library). Absent: a secure address is typed. */
  pictures?: SharePictureSource;
}

/**
 * Growth > Blog (blog on growth-service S5, step 1): every post on the service as a table (owner 2026-11-18: as the
 * reference studio lists posts: Title, Author, Template, Score, Status, Date), and one menu of actions per row (the kebab
 * rule: a row's 2+ actions sit behind one trigger, never as inline links). The score is the designer's own, asked for
 * once the rows are on screen (`POST blog/posts/scores`), so the table never waits on it. The service answers what each post is (live, waiting changes, facts changed); readers and subscribers are the
 * product's own figures, passed in by the host, because the service does not measure them. A post's address comes from
 * the service (`public_url`), never assembled here, so a product whose blog address is not set yet shows no link at all.
 */
export function BlogPosts({ postHref, designHref, navigate, reach: given, reachFor, onPreview, onCopyPreviewLink, onSaveAsTemplate, onStats, onShare, scoreHref, authorsOn = false, pictures }: BlogPostsProps) {
  const { request, notify, onError, canEdit, Link } = useGrowth();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState<number | ''>('');
  const [q, setQ] = useState('');
  const [posts, setPosts] = useState<BlogPostSummary[] | null>(null);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [deleting, setDeleting] = useState<BlogPostSummary | null>(null);
  const [managing, setManaging] = useState(false);
  const [managingAuthors, setManagingAuthors] = useState(false);
  const [asked, setAsked] = useState<Record<string, BlogPostReach> | undefined>(undefined);
  // `passes`: each post's own pass mark (a template may set its own); `pass` is the product's, for an older service.
  const [scores, setScores] = useState<{ scores: Record<string, number>; pass: number | null; passes: Record<string, number>; settled: boolean }>({ scores: {}, pass: null, passes: {}, settled: false });
  const reach = given ?? asked;

  // The list follows its filters; typing waits a moment so every key is not a request.
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      request<Envelope<{ posts: BlogPostSummary[] }>>('GET', postsPath(status, category, q))
        .then((res) => {
          if (!live) return;
          const rows = unwrap(res).posts;
          setPosts(rows);
          setFailed(null);
          // Each row's search score, the designer's own number; a failure says "Not scored", never a guessed figure.
          if (rows.length > 0) {
            setScores((was) => ({ ...was, settled: false }));
            request<Envelope<{ scores: Record<string, number>; pass: number; passes?: Record<string, number> }>>('POST', 'blog/posts/scores', { uuids: rows.map((p) => p.uuid) })
              .then((body) => {
                if (!live) return;
                const got = unwrap(body);
                setScores({ scores: got.scores ?? {}, pass: typeof got.pass === 'number' ? got.pass : null, passes: got.passes ?? {}, settled: true });
              })
              .catch((e) => {
                if (!live) return;
                setScores((was) => ({ ...was, settled: true }));
                onError(e);
              });
          }
          // The product's figures for these rows; a failure leaves the columns out rather than showing zeros as fact.
          if (!given && reachFor) {
            reachFor(rows.map((p) => ({ uuid: p.uuid, slug: p.slug })))
              .then((figures) => live && setAsked(figures))
              .catch((e) => live && onError(e));
          }
        })
        .catch((e) => {
          if (!live) return;
          setFailed(e instanceof Error ? e.message : 'The posts could not be loaded.');
          onError(e);
        });
    }, 250);

    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [request, onError, status, category, q, reloadKey, given, reachFor]);

  // Every category, switched-off ones too: an older post can still sit in one.
  useEffect(() => {
    let live = true;
    request<Envelope<{ categories: BlogCategory[] }>>('GET', 'blog/categories')
      .then((res) => live && setCategories(unwrap(res).categories))
      .catch((e) => live && onError(e));

    return () => {
      live = false;
    };
  }, [request, onError, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);
  const filtered = status !== 'all' || category !== '' || q.trim() !== '';
  const noAddress = (posts ?? []).some((p) => p.live && p.public_url === null);

  async function unpublish(post: BlogPostSummary) {
    try {
      const res = await request<Envelope<unknown>>('POST', `blog/posts/${post.uuid}/unpublish`, {});
      notify(res?.message || 'Unpublished. It no longer appears on the blog.');
      reload();
    } catch (e) {
      onError(e);
    }
  }

  /** A draft copy to start the next post from (growth team ready P1); it opens where the original would. */
  async function duplicate(post: BlogPostSummary) {
    try {
      const res = await request<Envelope<{ post: BlogPostSummary }>>('POST', `blog/posts/${post.uuid}/duplicate`, {});
      const copy = unwrap(res).post;
      notify(res?.message || 'Copy created as a draft.');
      const design = copy.body_format === 'pml' ? (designHref?.(copy) ?? null) : null;
      navigate(design ?? postHref(copy.uuid));
    } catch (e) {
      onError(e);
    }
  }

  async function remove(post: BlogPostSummary) {
    try {
      const res = await request<Envelope<unknown>>('DELETE', `blog/posts/${post.uuid}`, {});
      notify(res?.message || 'Post deleted.');
      setDeleting(null);
      reload();
    } catch (e) {
      onError(e);
    }
  }

  async function copy(url: string) {
    if (await copyText(url)) notify('Post link copied.');
    else onError(new Error('Copying was blocked by the browser. Select the address and copy it instead.'));
  }

  return (
    <Card>
      <div className="gr-stack">
        <div className="gr-filters">
          <Field label="Search posts">
            {(id) => <input id={id} type="search" className={INPUT} value={q} onChange={(e) => setQ(e.target.value)} placeholder="A word in the title" />}
          </Field>
          <Field label="Category">
            {(id) => (
              <select id={id} className={INPUT} value={category} onChange={(e) => setCategory(e.target.value === '' ? '' : Number(e.target.value))}>
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.is_active ? c.name : `${c.name} (switched off)`}</option>
                ))}
              </select>
            )}
          </Field>
          <Button onClick={() => setManaging(true)}>{canEdit ? 'Manage categories' : 'See categories'}</Button>
          {authorsOn ? <Button onClick={() => setManagingAuthors(true)}>{canEdit ? 'Manage authors' : 'See authors'}</Button> : null}
        </div>
        <ChoiceGroup<StatusFilter> label="Which posts" value={status} options={STATUS_FILTERS} onChange={setStatus} />

        {noAddress ? <Notice>The blog&apos;s public address is not set yet, so posts have no link to open or copy. Links appear here once it is set.</Notice> : null}

        {failed ? (
          <LoadError message={failed} onRetry={reload} />
        ) : posts === null ? (
          <Loading />
        ) : posts.length === 0 ? (
          <Empty>{filtered ? 'No posts match. Try another filter.' : 'No posts yet. Use New post to write the first one.'}</Empty>
        ) : (
          <div className="gr-table-wrap">
            <table className="gr-table gr-table-posts" aria-label="Posts">
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col" className="gr-table-wide">Author</th>
                  <th scope="col" className="gr-table-wide">Template</th>
                  <th scope="col">Score</th>
                  <th scope="col">Status</th>
                  <th scope="col">Date</th>
                  <th scope="col"><span className="gr-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {posts.map((post) => {
                  const pill = postStatus(post);
                  const title = post.title || 'Untitled post';
                  const design = post.body_format === 'pml' ? (designHref?.(post) ?? null) : null;
                  const figures = reach ? (reach[post.uuid] ?? { readers: 0, subscribers: 0 }) : null;
                  const when = postDate(post);

                  return (
                    <tr key={post.uuid}>
                      <td className="gr-table-main">
                        <Link href={postHref(post.uuid)} className="gr-table-link">{title}</Link>
                        {post.stale_reason ? <p className="gr-hint">{post.stale_reason}</p> : null}
                        <div className="gr-table-sub">
                          {/* A narrow card has no Author column, so the name is said here instead. */}
                          <span className="gr-table-narrow">{post.author_name ? `By ${post.author_name}` : 'No author yet'}</span>
                          <span>{post.category?.name ?? 'No category'}</span>
                          {post.shared_on?.length ? <span data-shared-on="">{sharedOnText(post.shared_on)}</span> : null}
                          {figures ? (
                            <span>
                              {figures.readers} {figures.readers === 1 ? 'reader' : 'readers'}, {figures.subscribers} {figures.subscribers === 1 ? 'subscriber' : 'subscribers'}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="gr-table-clip gr-table-wide" title={post.author_name || undefined}>{post.author_name ? post.author_name : <span className="gr-hint">Not named yet</span>}</td>
                      <td className="gr-table-clip gr-table-wide" title={postTemplate(post)}>{postTemplate(post)}</td>
                      <td><Score score={scores.scores[post.uuid]} pass={scores.passes[post.uuid] ?? scores.pass} settled={scores.settled} href={scoreHref?.(post) ?? null} Link={Link} /></td>
                      <td><Pill tone={pill.tone}>{pill.label}</Pill></td>
                      <td className="gr-nowrap">
                        {when ? (
                          <>
                            <span className="gr-table-when">{when.label}</span>
                            <time dateTime={when.iso}>{day(when.iso)}</time>
                          </>
                        ) : null}
                      </td>
                      <td className="gr-table-actions">
                        <Kebab
                          label={`Actions for ${title}`}
                          items={[
                            { label: 'Edit', onSelect: () => navigate(postHref(post.uuid)) },
                            { label: 'Open the design', hidden: design === null, onSelect: () => design && navigate(design) },
                            { label: 'Preview', hidden: !onPreview, onSelect: () => onPreview?.(post) },
                            { label: 'Share', hidden: !onShare || !post.live, onSelect: () => onShare?.(post) },
                            { label: 'Stats', hidden: !onStats, onSelect: () => onStats?.(post) },
                            { label: 'View on the blog', hidden: !post.live || !post.public_url, onSelect: () => post.public_url && window.open(post.public_url, '_blank', 'noopener,noreferrer') },
                            { label: 'Copy link', hidden: !post.public_url, onSelect: () => post.public_url && void copy(post.public_url) },
                            { label: 'Copy preview link', hidden: !onCopyPreviewLink, onSelect: () => onCopyPreviewLink?.(post) },
                            { label: 'Duplicate', hidden: !canEdit, onSelect: () => void duplicate(post) },
                            { label: 'Save as a template', hidden: !canEdit || !onSaveAsTemplate || post.body_format !== 'pml', onSelect: () => onSaveAsTemplate?.(post) },
                            { label: 'Unpublish', hidden: !canEdit || !post.live, onSelect: () => void unpublish(post) },
                            { label: 'Delete', danger: true, hidden: !canEdit, onSelect: () => setDeleting(post) },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deleting ? (
        <Dialog
          title={`Delete "${deleting.title || 'Untitled post'}"?`}
          description="The post leaves the blog and this list. Anything already published keeps its record."
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button onClick={() => setDeleting(null)}>Keep it</Button>
              <Button tone="danger" onClick={() => void remove(deleting)}>Delete</Button>
            </>
          }
        >
          <p className="gr-hint">To take a live post off the blog but keep it, choose Unpublish instead.</p>
        </Dialog>
      ) : null}

      {managing ? <BlogCategories onClose={() => setManaging(false)} onChanged={reload} /> : null}
      {managingAuthors ? <BlogAuthors onClose={() => setManagingAuthors(false)} onChanged={reload} pictures={pictures} /> : null}
    </Card>
  );
}
