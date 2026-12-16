import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthProvider, PostStatsView, SearchPagesView, SearchSettingsCard } from '../src';

/** Owner 2026-12-16: Google search numbers for every page of the product (shared growth infra). */
function mount(request: ReturnType<typeof vi.fn>, child: React.ReactNode, onNotice = vi.fn()) {
  render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/admin/growth/${t}`) as never} onError={vi.fn()} onNotice={onNotice} words={{ audiences: {}, product: 'Portify' }}>
      {child}
    </GrowthProvider>,
  );
}

const pages = {
  configured: true, last_day: '2026-12-13', period: '28d', from: '2026-11-16',
  totals: { clicks: 25, impressions: 1000, click_rate: 2.5, position: 9.2 },
  totals_before: { clicks: 20, impressions: 900, click_rate: 2.2, position: 10.1 },
  pages: [
    { url: 'https://portify.shirah.co/', path: '/', clicks: 23, impressions: 906, click_rate: 2.5, position: 9.6, clicks_before: 18, position_before: 10.4 },
    { url: 'https://portify.shirah.co/marketplace', path: '/marketplace', clicks: 2, impressions: 94, click_rate: 2.1, position: 10.3, clicks_before: 2, position_before: null },
  ],
};

const page = {
  url: 'https://portify.shirah.co/', last_day: '2026-12-13', totals: { clicks: 23, impressions: 906, click_rate: 2.5, position: 9.6 },
  daily: [{ date: '2026-12-12', clicks: 1, impressions: 30, position: 9 }, { date: '2026-12-13', clicks: 2, impressions: 40, position: 8.5 }],
  queries: [{ query: 'immigration consultant canada', clicks: 3, impressions: 120, position: 7.4, window_days: 28 }],
};

describe('search', () => {
  it('lists every page with its numbers and the change, and a page opens to its searches', async () => {
    const request = vi.fn(async (_m: string, path: string) => (path.startsWith('search/page?') ? { data: { page } } : { data: { search: pages } }));
    mount(request, <SearchPagesView />);

    expect(await screen.findByText('/marketplace')).toBeTruthy();
    expect(screen.getByText("Google's figures up to 2026-12-13.")).toBeTruthy();
    expect(screen.getAllByText('▲ 5 better')).toHaveLength(2); // the total (25 vs 20) and the home page (23 vs 18)
    expect(screen.getByText('no change')).toBeTruthy(); // /marketplace 2 vs 2

    fireEvent.click(screen.getByText('/', { selector: 'button' }));
    expect(await screen.findByText('immigration consultant canada')).toBeTruthy();
    expect(request.mock.calls.map((c) => c.slice(0, 2))).toContainEqual(['GET', 'search/page?url=https%3A%2F%2Fportify.shirah.co%2F&period=28d']);
  });

  it('says plainly when search is not set up, and offers the way to set it up', async () => {
    const onSetUp = vi.fn();
    mount(vi.fn(async () => ({ data: { search: { configured: false, last_day: null, period: '28d', totals: pages.totals, pages: [] } } })), <SearchPagesView onSetUp={onSetUp} />);

    expect(await screen.findByText('Google search is not set up yet')).toBeTruthy();
    fireEvent.click(screen.getByText('Set up Google search'));
    expect(onSetUp).toHaveBeenCalled();
  });

  it('saves the property and the site addresses', async () => {
    const request = vi.fn(async (method: string) => ({ data: { settings: { property: method === 'PUT' ? 'sc-domain:shirah.co' : null, site_urls: method === 'PUT' ? ['https://portify.shirah.co/'] : [], configured: method === 'PUT', last_day: null } } }));
    const onNotice = vi.fn();
    mount(request, <SearchSettingsCard />, onNotice);

    fireEvent.change(await screen.findByLabelText('Search Console property'), { target: { value: 'sc-domain:shirah.co' } });
    fireEvent.change(screen.getByLabelText("This site's addresses"), { target: { value: 'https://portify.shirah.co/' } });
    fireEvent.click(screen.getByText('Save'));

    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('Saved. The numbers fill in on the next daily read.'));
    expect(request).toHaveBeenCalledWith('PUT', 'search/settings', { property: 'sc-domain:shirah.co', site_urls: ['https://portify.shirah.co/'] });
  });

  it('shows what Google reports: pages not in Google with why and what to do, sitemaps, and real-visitor speed', async () => {
    const issues = {
      configured: true, inspected: 3, indexed: 2, with_problems: 1, new_this_week: 1, last_inspected: '2026-12-16T06:40:00Z',
      groups: [{ reason: 'Crawled - currently not indexed', advice: 'Google read the page but chose not to list it yet.', pages: [{ url: 'https://portify.shirah.co/about', path: '/about', last_crawl_at: null, problem_since: '2026-12-15T06:40:00Z' }] }],
      mobile_problems: [], rich_result_issues: [],
      sitemaps: [{ path: 'https://portify.shirah.co/sitemap.xml', errors: 0, warnings: 1, submitted: 51, is_pending: false, last_downloaded_at: '2026-12-16T05:00:00Z' }],
      not_readable: ['Manual actions', 'Security issues'],
      web_vitals: { configured: true, checked_at: null, site: [], pages: [
        { scope: 'page', target: 'https://portify.shirah.co/marketplace', form_factor: 'PHONE', lcp_ms: 4800, inp_ms: 150, cls: 0.05, period_end: '2026-12-14', ratings: { lcp: 'poor', inp: 'good', cls: 'good' }, overall: 'poor' },
      ] },
    };
    const request = vi.fn(async (_m: string, path: string) => (path === 'search/issues' ? { data: { issues } } : { data: { search: pages } }));
    mount(request, <SearchPagesView />);

    expect(await screen.findByText('Crawled - currently not indexed')).toBeTruthy();
    expect(screen.getByText('Google read the page but chose not to list it yet.')).toBeTruthy();
    expect(screen.getByText('4.8 s')).toBeTruthy();
    expect(screen.getByText('Poor')).toBeTruthy();
    expect(screen.getByText(/manual actions and security issues/)).toBeTruthy();
  });

  it("a post's stats show Google's own numbers for it", async () => {
    const stats = {
      period: '30d', from: null, published_at: null, visits: 1, visitors: 1, engaged_reads: 0, read_rate: 0, signed_in_readers: 0, cta_clicks: 0, cta_rate: 0,
      shares: 0, shares_by_channel: {}, source_links_opened: 0, sources: [], daily: [], subscribed: 0, booked: 0, conversions_known: true,
      search: { url: 'https://portify.shirah.co/blog/draws', last_day: '2026-12-13', totals: { clicks: 4, impressions: 80, click_rate: 5, position: 6.2 }, queries: page.queries },
    };
    mount(vi.fn(async () => ({ data: { stats } })), <PostStatsView uuid="u-1" />);

    expect(await screen.findByText('Clicks from Google')).toBeTruthy();
    expect(screen.getByText('6.2')).toBeTruthy();
    expect(screen.getByText('immigration consultant canada')).toBeTruthy();
  });
});
