import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthProvider } from '../src/GrowthProvider';
import { TemplatesPage } from '../src/templates/TemplatesPage';

/** Growth templates D1 (owner 2026-11-20): admins manage blog and newsletter templates on one page; retire, never erase. */
/** The rejection the host's request throws for a service refusal (axios-shaped 422). */
const refused = (message: string) => Object.assign(new Error(message), { response: { status: 422, data: { message } } });

const asked = (request: ReturnType<typeof vi.fn>, method: string, path: string) => request.mock.calls.some((c) => c[0] === method && c[1] === path);

const rows = [
  { key: 'full-guide', kind: 'post', name: 'Classic', version: 2, status: 'active', parts: 17, source: null },
  { key: 'portify-weekly', kind: 'email', name: 'Portify Weekly', version: 1, status: 'active', parts: 10, source: { kind: 'post', uuid: 'u', title: 'LMIA guide', words: 'keep' } },
  { key: 'waitlist', kind: 'page', name: 'Waitlist page', version: 1, status: 'active', parts: 3, source: null },
];

function mount(request: ReturnType<typeof vi.fn>, onEdit = vi.fn(), framePreview = vi.fn(async () => null), onError = vi.fn(), onPreview?: ReturnType<typeof vi.fn>) {
  const notify = vi.fn();
  render(
    <GrowthProvider product="portify" request={request as never} hrefFor={(() => '#') as never} onError={onError} onNotice={notify} words={{ audiences: {}, product: 'Portify' }}>
      <TemplatesPage onEdit={onEdit} framePreview={framePreview} onPreview={onPreview} />
    </GrowthProvider>,
  );

  return { notify, onEdit, framePreview };
}

describe('the Templates page', () => {
  it('lists both kinds, says what each was made from, and asks each for its reader thumbnail', async () => {
    const request = vi.fn(async (_m: string, path: string) => {
      if (path === 'layouts') return { data: { layouts: rows } };
      if (path === 'layouts/portify-weekly/reader-preview') return { data: { preview: { kind: 'email', html: '<html><body>Sample</body></html>' } } };

      throw new Error('no');
    });
    const { framePreview } = mount(request);

    expect(await screen.findByText('Classic')).toBeTruthy();
    expect(screen.getByText('Made from “LMIA guide”')).toBeTruthy();
    expect(screen.getByText(/Newsletter template, 10 parts, version 1/)).toBeTruthy();
    await waitFor(() => expect(framePreview).toHaveBeenCalledWith('full-guide'));
    // A landing page template is framed by the product too (the page a visitor gets), never read as an email.
    await waitFor(() => expect(framePreview).toHaveBeenCalledWith('waitlist'));
    expect(asked(request, 'GET', 'layouts/waitlist/reader-preview')).toBe(false);
    await waitFor(() => expect(asked(request, 'GET', 'layouts/portify-weekly/reader-preview')).toBe(true));
  });

  it('draws a LinkedIn template in the LinkedIn frame and lists it under Social and Medium (mirror F3)', async () => {
    const linkedin = { key: 'crs-change', kind: 'linkedin_post', name: 'LinkedIn: CRS change', version: 1, status: 'active', parts: 0, source: null };
    const request = vi.fn(async (_m: string, path: string) => {
      if (path === 'layouts') return { data: { layouts: [rows[0], linkedin] } };
      if (path === 'layouts/crs-change/reader-preview') {
        return { data: { preview: { kind: 'linkedin_post', channel: { hook: 'If you checked your Express Entry score in October, it may not be your score today.', hashtags: '#ExpressEntry #CRS #CanadaImmigration' } } } };
      }

      return { data: { preview: {} } };
    });
    mount(request);

    expect(await screen.findByText('LinkedIn post template, version 1')).toBeTruthy();
    expect(await screen.findByText(/it may not be your score today/)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: 'Social and Medium' }));
    await waitFor(() => expect(screen.queryByText('Classic')).toBeNull());
    expect(screen.getByText('LinkedIn: CRS change')).toBeTruthy();
  });

  it('leaves the channel templates out, filter and cards, while the host has sharing off', async () => {
    const linkedin = { key: 'crs-change', kind: 'linkedin_post', name: 'LinkedIn: CRS change', version: 1, status: 'active', parts: 0, source: null };
    const request = vi.fn(async (_m: string, path: string) => (path === 'layouts' ? { data: { layouts: [rows[0], linkedin] } } : { data: { preview: {} } }));
    render(
      <GrowthProvider product="portify" request={request as never} hrefFor={(() => '#') as never} onError={vi.fn()} onNotice={vi.fn()} words={{ audiences: {}, product: 'Portify' }}>
        <TemplatesPage onEdit={vi.fn()} framePreview={vi.fn(async () => null)} channels={false} />
      </GrowthProvider>,
    );

    expect(await screen.findByText('Classic')).toBeTruthy();
    expect(screen.queryByText('LinkedIn: CRS change')).toBeNull();
    expect(screen.queryByRole('radio', { name: 'Social and Medium' })).toBeNull();
  });

  it('filters to retired templates and asks the service for them', async () => {
    const request = vi.fn(async (_m: string, path: string) => (path.startsWith('layouts?') || path === 'layouts' ? { data: { layouts: [] } } : { data: { preview: {} } }));
    mount(request);

    fireEvent.click(await screen.findByRole('radio', { name: 'Retired' }));

    await waitFor(() => expect(asked(request, 'GET', 'layouts?status=retired')).toBe(true));
    expect(await screen.findByText(/No retired templates/)).toBeTruthy();
  });

  it('offers Preview when the host can show a template as its reader gets it (2026-11-23)', async () => {
    const request = vi.fn(async (method: string, path: string) => (method === 'GET' && path === 'layouts' ? { data: { layouts: [rows[0]] } } : { data: { preview: {} } }));
    const onPreview = vi.fn();
    mount(request, vi.fn(), vi.fn(async () => null), vi.fn(), onPreview);

    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Classic' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Preview', 'Duplicate', 'Copy key', 'Retire']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Preview' }));
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ key: 'full-guide' }));
  });

  it('asks before retiring, and shows the service refusing the last template of a kind in its own words', async () => {
    const request = vi.fn(async (method: string, path: string) => {
      if (method === 'GET' && path === 'layouts') return { data: { layouts: [rows[0]] } };
      if (method === 'POST' && path === 'layouts/full-guide/retire') throw refused('"Classic" is the only blog template left, so it stays: add another blog template first.');

      return { data: { preview: {} } };
    });
    const onError = vi.fn();
    mount(request, vi.fn(), vi.fn(async () => null), onError);

    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Classic' }));
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent);
    expect(items).toEqual(['Edit', 'Duplicate', 'Copy key', 'Retire']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Retire' }));

    expect(screen.getByRole('dialog', { name: 'Retire "Classic"?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retire' }));
    expect(await screen.findByText('"Classic" is the only blog template left, so it stays: add another blog template first.')).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });

  it('offers a chip per category with its count, filters by it, and says when a template\'s figures were true (D2c)', async () => {
    const library = [
      { key: 'daily-digest', kind: 'email', name: 'The Daily', version: 1, status: 'active', parts: 6, library: { category: 'Daily digest', audience: 'Applicants', description: 'Three minutes on what moved today.', examples_as_of: '2026-11-22' } },
      { key: 'lmia-wages', kind: 'post', name: 'Blog post: LMIA wages', version: 1, status: 'active', parts: 9, library: { category: 'Blog post', audience: 'Employers', description: 'About 800 words for employers.', examples_as_of: '2026-11-22' } },
      { key: 'crs-changes-short', kind: 'post', name: 'Short blog: policy update', version: 1, status: 'active', parts: 12, library: { category: 'Blog post' } },
      rows[0],
    ];
    const request = vi.fn(async (_m: string, path: string) => (path === 'layouts' ? { data: { layouts: library } } : { data: { preview: {} } }));
    mount(request);

    const chips = within(await screen.findByRole('radiogroup', { name: 'Category' })).getAllByRole('radio').map((c) => c.textContent);
    expect(chips).toEqual(['Every category (4)', 'Daily digest (1)', 'Blog post (2)']);
    expect(screen.getByText('For employers. About 800 words for employers.')).toBeTruthy();
    expect(screen.getAllByText('Figures as of 22 November 2026: check them before you publish or send.')).toHaveLength(2);

    fireEvent.click(screen.getByRole('radio', { name: 'Blog post (2)' }));
    expect(screen.queryByText('The Daily')).toBeNull();
    expect(screen.queryByText('Classic')).toBeNull();
    expect(screen.getByText('Short blog: policy update')).toBeTruthy();
  });

  it('shows no category chips when no template carries one', async () => {
    const request = vi.fn(async (_m: string, path: string) => (path === 'layouts' ? { data: { layouts: rows } } : { data: { preview: {} } }));
    mount(request);

    expect(await screen.findByText('Classic')).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Category' })).toBeNull();
  });

  it('opens a card in a full preview, with Edit there (owner 2026-12-14)', async () => {
    const request = vi.fn(async (_m: string, path: string) => (path === 'layouts' ? { data: { layouts: [rows[0]] } } : { data: { preview: {} } }));
    const { onEdit } = mount(request);

    fireEvent.click(await screen.findByRole('button', { name: 'Preview Classic' }));
    const dialog = await screen.findByRole('dialog', { name: 'Classic' });
    expect(within(dialog).getByText(/Blog template, version 2/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Edit' }));

    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ key: 'full-guide' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('starts a newsletter from a template in the preview, and offers no start for a channel template', async () => {
    const linkedin = { key: 'crs-change', kind: 'linkedin_post', name: 'LinkedIn: CRS change', version: 1, status: 'active', parts: 0, source: null };
    const request = vi.fn(async (_m: string, path: string) => {
      if (path === 'layouts') return { data: { layouts: [rows[1], linkedin] } };
      if (path === 'layouts/portify-weekly/reader-preview') return { data: { preview: { kind: 'email', html: '<html><body>Sample issue</body></html>' } } };

      // Long enough (over 210 characters) that the frame cuts it with "...see more".
      return { data: { preview: { kind: 'linkedin_post', channel: { hook: 'Draws are back. '.repeat(20) } } } };
    });
    const onUse = vi.fn();
    render(
      <GrowthProvider product="portify" request={request as never} hrefFor={(() => '#') as never} onError={vi.fn()} onNotice={vi.fn()} words={{ audiences: {}, product: 'Portify' }}>
        <TemplatesPage onEdit={vi.fn()} framePreview={vi.fn(async () => null)} onUse={onUse} />
      </GrowthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Preview Portify Weekly' }));
    let dialog = await screen.findByRole('dialog', { name: 'Portify Weekly' });
    await waitFor(() => expect(within(dialog).getByTitle('Portify Weekly preview')).toBeTruthy());
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start a newsletter with it' }));
    expect(onUse).toHaveBeenCalledWith(expect.objectContaining({ key: 'portify-weekly' }));

    // A card is a button, so its thumbnail draws the frame's "More" and links as text (no nested button or link).
    const card = await screen.findByRole('button', { name: 'Preview LinkedIn: CRS change' });
    expect(card.querySelector('button, a')).toBeNull();

    fireEvent.click(card);
    dialog = await screen.findByRole('dialog', { name: 'LinkedIn: CRS change' });
    expect(within(dialog).queryByRole('button', { name: /with it/ })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Mobile' })).toBeTruthy();
  });
});
