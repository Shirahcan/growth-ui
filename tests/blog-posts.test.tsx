import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BlogPosts, GrowthProvider, postDate, postStatus, postTemplate, postsPath, type BlogPostSummary } from '../src';

const hrefFor = (tab: string) => `/admin/growth/${tab}`;

const base: Omit<BlogPostSummary, 'uuid' | 'id' | 'title'> = {
  slug: null, status: 'draft', body_format: 'html', category: null, audience: null, stale_reason: null, live: false,
  has_unpublished_changes: false, published_at: null, scheduled_for: null, updated_at: null, public_url: null,
};
const live: BlogPostSummary = { ...base, uuid: 'u-live', id: 1, title: 'CRS explained', slug: 'crs-explained', status: 'published', live: true, category: { id: 4, name: 'Express Entry' }, public_url: 'https://portify.ca/blog/crs-explained' };
const designed: BlogPostSummary = { ...base, uuid: 'u-design', id: 2, title: 'Study permit checklist', body_format: 'pml' };
const stale: BlogPostSummary = { ...live, uuid: 'u-stale', id: 3, title: 'Fees in 2026', stale_reason: 'The biometrics fee it quotes changed on 1 Dec.' };

function mount(request: ReturnType<typeof vi.fn>, props: Partial<React.ComponentProps<typeof BlogPosts>> = {}, onNotice = vi.fn()) {
  const navigate = vi.fn();
  render(
    <GrowthProvider product="portify" request={request as never} hrefFor={hrefFor as never} onError={vi.fn()} onNotice={onNotice} words={{ audiences: {}, product: 'Portify' }}>
      <BlogPosts postHref={(uuid) => `/admin/growth/blog/${uuid}`} designHref={(p) => `/admin/growth/blog/${p.uuid}/design`} navigate={navigate} {...props} />
    </GrowthProvider>,
  );

  return { navigate };
}

function server(posts: BlogPostSummary[], scores: Record<string, number> | 'fail' = {}) {
  return vi.fn(async (method: string, path: string) => {
    if (method === 'GET' && path.startsWith('blog/categories')) return { data: { categories: [] } };
    if (method === 'GET') return { data: { posts } };
    if (method === 'POST' && path === 'blog/posts/scores') {
      if (scores === 'fail') throw new Error('The service could not score the posts.');
      return { data: { scores, pass: 85 } };
    }
    return { message: method === 'DELETE' ? 'Post deleted. Anything already published keeps its record.' : 'Unpublished. It no longer appears on the blog.', data: {} };
  });
}

/** Growth > Blog on growth-service (S5 step 1): the posts list, its filters and its row menu. */
describe('the blog posts list', () => {
  it('is a table of title, author, template, score, status and date, as the reference studio lists posts', async () => {
    const guide = { ...live, author_name: 'Ada Okafor', layout_key: 'full-guide', layout_name: 'Full guide', published_at: '2026-11-16T15:00:00Z' };
    const request = server([guide, designed], { 'u-live': 92, 'u-design': 41 });
    mount(request);

    const table = within(await screen.findByRole('table', { name: 'Posts' }));
    expect(table.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Title', 'Author', 'Template', 'Score', 'Status', 'Date', 'Actions']);
    const [, first, second] = table.getAllByRole('row') as [HTMLElement, HTMLElement, HTMLElement];
    expect(within(first).getByRole('link', { name: 'CRS explained' })).toBeTruthy();
    expect(within(first).getByText('Ada Okafor')).toBeTruthy();
    expect(within(first).getByText('Full guide')).toBeTruthy();
    expect(within(first).getAllByText('Published')).toHaveLength(2); // the status, and what the date means
    expect(await within(first).findByText('92')).toBeTruthy();
    expect(first.textContent).toContain('92/100');
    expect(within(second).getByText('Not named yet')).toBeTruthy();
    expect(within(second).getByText('Designed, no template')).toBeTruthy();
    expect(within(second).getByText('41')).toBeTruthy();
    // One call for exactly the rows on screen.
    expect(request).toHaveBeenCalledWith('POST', 'blog/posts/scores', { uuids: ['u-live', 'u-design'] });
  });

  it('the score says in words how far it is from passing, and opens the post on its search score (04c)', async () => {
    mount(server([live], { 'u-live': 62 }), { scoreHref: (p) => `/admin/growth/blog/${p.uuid}?open=search-score` });

    const link = (await screen.findByText('62')).closest('a');
    expect(link?.getAttribute('href')).toBe('/admin/growth/blog/u-live?open=search-score');
    expect(link?.getAttribute('title')).toBe('Search score 62 of 100. 85 passes: 23 to go. Open the post to see what to fix.');
  });

  it('a row the service could not score says so, and a failed call never leaves the table waiting', async () => {
    mount(server([live], 'fail'));
    expect(await screen.findByText('Not scored')).toBeTruthy();
  });

  it('names a template by its name, and dates a row by what it means', () => {
    expect(postTemplate({ ...live, layout_name: 'Classic' })).toBe('Classic');
    expect(postTemplate({ ...live, layout_key: 'news-update', layout_name: null })).toBe('News update');
    expect(postTemplate({ ...live, body_format: 'html' })).toBe('Written, no template');
    expect(postDate({ ...live, published_at: '2026-11-16T15:00:00Z' })).toEqual({ label: 'Published', iso: '2026-11-16T15:00:00Z' });
    expect(postDate({ ...base, uuid: 's', id: 9, title: 'x', status: 'scheduled', scheduled_for: '2026-12-01T09:00:00Z' })).toEqual({ label: 'Scheduled', iso: '2026-12-01T09:00:00Z' });
    expect(postDate({ ...designed, updated_at: '2026-11-18T10:00:00Z' })).toEqual({ label: 'Last edited', iso: '2026-11-18T10:00:00Z' });
    expect(postDate(designed)).toBeNull();
  });

  it('shows each post with its status, category and the product’s own reach figures', async () => {
    mount(server([live, designed, stale]), { reach: { 'u-live': { readers: 1, subscribers: 3 } } });

    expect(await screen.findByText('CRS explained')).toBeTruthy();
    // The status tabs share some words with the pills, so read the pills inside the list itself.
    const list = within(screen.getByRole('table', { name: 'Posts' }));
    expect(list.getByText('Published')).toBeTruthy();
    expect(list.getByText('Draft')).toBeTruthy();
    expect(list.getByText('Facts need a look')).toBeTruthy();
    expect(list.getByText('The biometrics fee it quotes changed on 1 Dec.')).toBeTruthy();
    expect(list.getByText('1 reader, 3 subscribers')).toBeTruthy();
    expect(list.getAllByText('0 readers, 0 subscribers')).toHaveLength(2); // a post the host has no figures for
    expect(list.getAllByText('Express Entry')).toHaveLength(2);
  });

  it('asks the host for the figures of exactly the rows it loaded, by uuid and address', async () => {
    const reachFor = vi.fn(async () => ({ 'u-live': { readers: 7, subscribers: 2 } }));
    mount(server([live, designed]), { reachFor });

    const list = within(await screen.findByRole('table', { name: 'Posts' }));
    expect(await list.findByText('7 readers, 2 subscribers')).toBeTruthy();
    expect(reachFor).toHaveBeenCalledWith([{ uuid: 'u-live', slug: 'crs-explained' }, { uuid: 'u-design', slug: designed.slug }]);
  });

  it('without reach figures from the host, no readers or subscribers are shown at all', async () => {
    mount(server([live]));
    expect(await screen.findByText('CRS explained')).toBeTruthy();
    expect(screen.queryByText(/readers?,/)).toBeNull();
  });

  it('asks the service only for the filters in use, and Facts need a look asks for stale posts', async () => {
    const request = server([]);
    mount(request);
    await waitFor(() => expect(request.mock.calls.some(([m, p]) => m === 'GET' && p === 'blog/posts')).toBe(true));

    fireEvent.click(screen.getByRole('radio', { name: 'Facts need a look' }));
    await waitFor(() => expect(request.mock.calls.some(([, p]) => p === 'blog/posts?status=stale')).toBe(true));
    expect(await screen.findByText('No posts match. Try another filter.')).toBeTruthy();
  });

  it('each row offers only what makes sense for that post, and Edit goes through the host’s navigation', async () => {
    const { navigate } = mount(server([live, designed]));

    fireEvent.click(await screen.findByLabelText('Actions for CRS explained'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'View on the blog', 'Copy link', 'Duplicate', 'Unpublish', 'Delete']);
    fireEvent.click(screen.getByText('Edit'));
    expect(navigate).toHaveBeenCalledWith('/admin/growth/blog/u-live');

    fireEvent.click(screen.getByLabelText('Actions for Study permit checklist'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Open the design', 'Duplicate', 'Delete']);
    fireEvent.click(screen.getByText('Open the design'));
    expect(navigate).toHaveBeenCalledWith('/admin/growth/blog/u-design/design');
  });

  it('with the host’s preview and template flow, a row also offers Preview, Copy preview link and Save as a template (2026-11-23)', async () => {
    const onPreview = vi.fn();
    const onCopyPreviewLink = vi.fn();
    const onSaveAsTemplate = vi.fn();
    mount(server([{ ...live, body_format: 'pml' }, { ...stale, title: 'Written post' }]), { onPreview, onCopyPreviewLink, onSaveAsTemplate });

    // A written post can be previewed, but has no design to make a template from.
    fireEvent.click(await screen.findByLabelText('Actions for Written post'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Preview', 'View on the blog', 'Copy link', 'Copy preview link', 'Duplicate', 'Unpublish', 'Delete']);
    fireEvent.click(screen.getByLabelText('Actions for Written post'));

    fireEvent.click(screen.getByLabelText('Actions for CRS explained'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Open the design', 'Preview', 'View on the blog', 'Copy link', 'Copy preview link', 'Duplicate', 'Save as a template', 'Unpublish', 'Delete']);
    fireEvent.click(screen.getByText('Preview'));
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ uuid: 'u-live' }));
    fireEvent.click(screen.getByLabelText('Actions for CRS explained'));
    fireEvent.click(screen.getByText('Save as a template'));
    expect(onSaveAsTemplate).toHaveBeenCalledWith(expect.objectContaining({ uuid: 'u-live' }));
    fireEvent.click(screen.getByLabelText('Actions for CRS explained'));
    fireEvent.click(screen.getByText('Copy preview link'));
    expect(onCopyPreviewLink).toHaveBeenCalledWith(expect.objectContaining({ uuid: 'u-live' }));
  });

  it('with the host’s sharing, a LIVE post offers Share and a draft does not (06a)', async () => {
    const onShare = vi.fn();
    mount(server([live, designed]), { onShare });

    fireEvent.click(await screen.findByLabelText('Actions for CRS explained'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Share', 'View on the blog', 'Copy link', 'Duplicate', 'Unpublish', 'Delete']);
    fireEvent.click(screen.getByText('Share'));
    expect(onShare).toHaveBeenCalledWith(expect.objectContaining({ uuid: 'u-live' }));

    fireEvent.click(screen.getByLabelText('Actions for Study permit checklist'));
    expect(screen.queryByText('Share')).toBeNull();
  });

  it('a row says where the post was marked shared, each network once (06b)', async () => {
    const shared = [{ channel: 'linkedin_post' as const, shared_at: '2026-12-12T10:00:00Z' }, { channel: 'medium' as const, shared_at: '2026-12-13T10:00:00Z' }];
    mount(server([{ ...live, shared_on: shared }, designed]));

    expect(await screen.findByText('Shared on LinkedIn and Medium')).toBeTruthy();
    expect(document.querySelectorAll('[data-shared-on]')).toHaveLength(1);
  });

  it('a live post with no public address offers no link and says why, never a guessed address', async () => {
    mount(server([{ ...live, public_url: null }]));

    expect(await screen.findByText(/public address is not set yet/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Actions for CRS explained'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Duplicate', 'Unpublish', 'Delete']);
  });

  it('unpublishes in one step, and deleting asks first', async () => {
    const onNotice = vi.fn();
    const request = server([live]);
    mount(request, {}, onNotice);

    fireEvent.click(await screen.findByLabelText('Actions for CRS explained'));
    fireEvent.click(screen.getByText('Unpublish'));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'blog/posts/u-live/unpublish', {}));

    fireEvent.click(screen.getByLabelText('Actions for CRS explained'));
    fireEvent.click(screen.getByText('Delete'));
    const dialog = await screen.findByRole('dialog', { name: 'Delete "CRS explained"?' });
    expect(request.mock.calls.some(([m]) => m === 'DELETE')).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('DELETE', 'blog/posts/u-live', {}));
  });

  it('opens the categories manager from the list', async () => {
    mount(server([]));
    fireEvent.click(await screen.findByRole('button', { name: 'Manage categories' }));
    expect(await screen.findByRole('dialog', { name: 'Blog categories' })).toBeTruthy();
  });

  it('names a post’s state the way the list shows it, and builds the list address from the filters in use', () => {
    expect(postStatus({ ...live, has_unpublished_changes: true }).label).toBe('Live, changes waiting');
    expect(postStatus({ ...base, uuid: 'x', id: 9, title: null, status: 'scheduled' }).label).toBe('Scheduled');
    expect(postStatus({ ...base, uuid: 'x', id: 9, title: null, status: 'unpublished' }).label).toBe('Unpublished');
    expect(postStatus(stale).label).toBe('Facts need a look'); // facts outrank everything, even a live post

    expect(postsPath('all', '', '  ')).toBe('blog/posts');
    expect(postsPath('draft', 4, 'crs score')).toBe('blog/posts?status=draft&category=4&q=crs+score');
  });
});
