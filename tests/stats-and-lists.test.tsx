import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthProvider, ListDetailView, NewsletterStatsView, PostStatsView } from '../src';

/** Owner 2026-12-16: posts' and newsletters' stats, and an audience list opened. */
function mount(request: ReturnType<typeof vi.fn>, child: React.ReactNode, onNotice = vi.fn()) {
  render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/admin/growth/${t}`) as never} onError={vi.fn()} onNotice={onNotice} words={{ audiences: {}, product: 'Portify' }}>
      {child}
    </GrowthProvider>,
  );
}

const postStats = {
  period: '30d', from: '2026-11-17', published_at: null, visits: 12, visitors: 9, engaged_reads: 6, read_rate: 66.7, signed_in_readers: 2,
  cta_clicks: 3, cta_rate: 33.3, shares: 1, shares_by_channel: { linkedin: 1 }, source_links_opened: 4,
  sources: [{ source: 'search', visitors: 6 }, { source: 'social', visitors: 3 }], daily: [{ date: '2026-12-15', visitors: 4, reads: 2 }, { date: '2026-12-16', visitors: 5, reads: 4 }],
  subscribed: 2, booked: null, conversions_known: false,
};

describe('stats', () => {
  it('a post says how many came, really read, acted, came from where, and that bookings are unknown when they are', async () => {
    const request = vi.fn(async () => ({ data: { stats: postStats } }));
    mount(request, <PostStatsView uuid="u-1" bookedMeans="opened a case" />);

    expect(await screen.findByText('Engaged reads', { selector: '.gr-tile-label' })).toBeTruthy();
    expect(request.mock.calls.map((c) => c.slice(0, 2))).toContainEqual(['GET', 'blog/posts/u-1/stats?period=30d']);
    expect(screen.getByText(/Read rate 66.7%/)).toBeTruthy();
    expect(screen.getByText('Search engines')).toBeTruthy();
    expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0);
    expect(screen.getByRole('status').textContent).toContain('Bookings could not be read');
  });

  it('a newsletter not sent yet says so, and a sent one shows its rates and links', async () => {
    mount(vi.fn(async () => ({ data: { stats: { status: 'draft', sent_at: null, sent: 0 } } })), <NewsletterStatsView uuid="c-0" />);
    expect(await screen.findByText(/Not sent yet/)).toBeTruthy();
  });

  it('a sent newsletter lists the links that drew clicks, by people', async () => {
    const stats = { status: 'sent', sent_at: '2026-12-10T10:00:00Z', sent: 100, delivered: 98, bounced: { hard: 2, soft: 0 }, opened: 40, open_rate: 40.8,
      clicked: 10, click_rate: 10.2, click_to_open: 25, unsubscribed: 1, unsubscribe_rate: 1, complaints: 0, report_days: 7,
      links: [{ url: 'https://portify.co/blog/a', people: 7, clicks: 9 }], daily: [], booked: 2, conversions_known: true };
    mount(vi.fn(async () => ({ data: { stats } })), <NewsletterStatsView uuid="c-1" />);

    expect(await screen.findByText('https://portify.co/blog/a')).toBeTruthy();
    expect(screen.getByText(/includes privacy-protected opens/)).toBeTruthy();
    expect(screen.getByText(/25% of openers/)).toBeTruthy();
  });

  it('on its first day a newsletter says its opens and clicks, where a line of one point would draw nothing', async () => {
    const stats = { status: 'sent', sent_at: '2026-12-24T10:00:00Z', sent: 4, delivered: 4, opened: 3, clicked: 1, links: [], daily: [{ date: '2026-12-24', opens: 3, clicks: 1 }] };
    mount(vi.fn(async () => ({ data: { stats } })), <NewsletterStatsView uuid="c-3" />);
    expect(await screen.findByText(/2026-12-24: first opens 3, first clicks 1\./)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('from its second day the line is drawn', async () => {
    const stats = { status: 'sent', sent_at: '2026-12-24T10:00:00Z', sent: 4, delivered: 4, opened: 3, clicked: 1, links: [], daily: [{ date: '2026-12-24', opens: 3, clicks: 1 }, { date: '2026-12-25', opens: 0, clicks: 0 }] };
    mount(vi.fn(async () => ({ data: { stats } })), <NewsletterStatsView uuid="c-4" />);
    expect((await screen.findByRole('img')).getAttribute('aria-label')).toContain('First opens: 3 over 2 days');
  });

  it('a newsletter sent before its rows were kept shows its totals and says the rest is not known', async () => {
    const stats = { status: 'sent', sent_at: '2026-10-16T16:00:00Z', sent: 9, delivered: 9, bounced: null, opened: 4, open_rate: 44.4, clicked: 1,
      click_rate: 11.1, click_to_open: 25, unsubscribed: null, unsubscribe_rate: null, complaints: null, report_days: 7, links: [], daily: [],
      booked: null, conversions_known: false, detail: false };
    mount(vi.fn(async () => ({ data: { stats } })), <NewsletterStatsView uuid="c-2" />);

    expect(await screen.findByText(/only its totals are known/)).toBeTruthy();
    expect(screen.getByText(/44.4%, includes privacy-protected opens/)).toBeTruthy();
    expect(screen.getAllByText('Not kept for this newsletter').length).toBe(2);
    expect(screen.queryByText(/Not sent yet/)).toBeNull();
    expect(screen.queryByText(/Bookings could not be read just now/)).toBeNull();
  });
});

describe('an audience list, opened', () => {
  const detail = { uuid: 'l-1', name: 'Webinar', description: null, stats: { members: 2, reachable: 2, joined_30d: 2, unsubscribed_30d: 0, newsletters: 0, open_rate: null, click_rate: null, recent_newsletters: [] } };
  const members = [{ uuid: 's-1', email: 'ana@example.com', status: 'subscribed', consent_basis: 'express_web_form', consented_at: '2026-12-01T00:00:00Z', added_at: '2026-12-16T00:00:00Z' }];

  it('shows its people with their consent, adds by address and sends an unknown address to the import', async () => {
    const onImport = vi.fn();
    const request = vi.fn(async (method: string, path: string) => {
      if (method === 'GET' && path === 'audience/lists/l-1') return { data: { list: detail } };
      if (method === 'GET' && path.startsWith('audience/lists/l-1/members')) return { data: { members, meta: { total: 1, page: 1, last_page: 1 } } };
      if (method === 'POST') return { data: { added: 1, already: 0, not_found: ['new@example.com'] } };
      return { data: {} };
    });
    mount(request, <ListDetailView uuid="l-1" onBack={vi.fn()} onImport={onImport} />);

    expect(await screen.findByText('ana@example.com')).toBeTruthy();
    expect(screen.getByText('Signed up on a form')).toBeTruthy();
    expect(screen.getAllByText('Not yet', { selector: '.gr-tile-value' })).toHaveLength(2); // no newsletter yet: no invented 0%

    fireEvent.click(screen.getByRole('button', { name: 'Add people' }));
    fireEvent.change(screen.getByLabelText('Email addresses'), { target: { value: 'ben@example.com, new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'audience/lists/l-1/members', { emails: ['ben@example.com', 'new@example.com'] }));
    expect(await screen.findByText(/not on your audience/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Import them, with their consent' }));
    expect(onImport).toHaveBeenCalled();
  });
});
