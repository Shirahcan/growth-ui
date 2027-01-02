import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EverydayProvider, EverydayResults, GoogleTellsPage, GrowthProvider, InAssistantsPage, InGooglePage, PageInGoogle, PostResults, type EverydayHost } from '../src';
import { worthAnswering } from '../src/everyday/results/PostResults';
import { calledPage, money } from '../src/everyday/results/types';

const WENT = (over = {}) => ({ period: '30d', from: '2026-11-30', went_out: { posts: 2, newsletters: 1 }, read: [{ uuid: 'p1', title: 'How much money', people: 388 }, { uuid: null, title: 'gone', people: 3 }], posts: 78, joined: { total: 86, places: [{ place: 'blog', name: null, people: 41 }, { place: 'other', name: 'Job fair', people: 2 }] }, came_from: [{ from: 'search', people: 611 }, { from: 'ai_assistant', people: 12 }], google: true, ...over });
const touch = (over = {}) => ({ kind: 'post', ref: 'bio', uuid: 'p2', title: 'Biometrics', people: 1, cases: 1, paid: { CAD: 1285 }, ...over });
const CLIENTS = (over = {}) => ({ period: '30d', known: true, first_touch: [touch()], last_touch: [touch({ kind: 'campaign', ref: 'c1', uuid: 'c1', title: 'December news' })], credited: 3, without_reading: 1, paid: { CAD: 6420 }, ...over });
const OUT = (over = {}) => ({ name: null, kind: 'other', uuid: null, url: 'https://x.test/blog/tag/news', path: '/blog/tag/news', why: 'kept_out', reason: 'Excluded', advice: null, same_as: null, since: null, left: false, ask_google: 'https://search.google.com/x', ...over });
const TELLS = (over = {}) => ({ set_up: true, looked_at: new Date().toISOString(), pages: 82, out: [], phone_known: true, hard_on_a_phone: [], speed_known: true, slow: [], ...over });

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
const onError = vi.fn();
const onNotice = vi.fn();

function mount(ui: React.ReactNode, host: Partial<EverydayHost> = {}) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={onError} onNotice={onNotice} words={{ assistant: 'Porter', audiences: {}, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go: vi.fn(), writer: null, ...host }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}
const calls = (method: string) => request.mock.calls.filter(([m]) => m === method).map(([, path, body]) => [path, body]);

beforeEach(() => {
  // The days in these tests are December 2026; a later year is rightly said beside them.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T15:00:00Z') });
  vi.clearAllMocks();
  answers = {};
  request = vi.fn(async (method: string, path: string) => {
    const key = Object.keys(answers).filter((k) => `${method} ${path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) throw new Error(`No answer for ${method} ${path}`);
    const said = answers[key];
    if (said instanceof Error) throw said;

    return { success: true, data: typeof said === 'function' ? said() : said };
  });
});

describe('Results', () => {
  it('begins with who became a client, and says the least it can be', async () => {
    answers = { 'GET everyday/results?': { results: WENT() }, 'GET everyday/results/clients': { clients: CLIENTS() } };
    mount(<EverydayResults />);
    expect(await screen.findByRole('heading', { name: '3 people became clients after reading us' })).toBeTruthy();
    expect(screen.getByText(/They paid \$6,420 together\. The least it can be/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Biometrics' }).getAttribute('href')).toBe('/g/post_results/p2');
    fireEvent.click(screen.getByRole('radio', { name: 'What they read last' }));
    expect(screen.getByRole('link', { name: 'Open December news' }).getAttribute('href')).toBe('/g/newsletter_results/c1');
    expect(screen.getByText(/1 person who gets our emails became a client too/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'How much money' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'gone' })).toBeNull();
    expect(screen.getByRole('heading', { name: '86 people more get our emails' })).toBeTruthy();
    expect(screen.getByText('Job fair')).toBeTruthy();
    expect(screen.getByText('Assistants such as ChatGPT')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All 78 posts' })).toBeTruthy();
  });

  it('keeps the other numbers when nobody can say who became a client', async () => {
    answers = { 'GET everyday/results?': { results: WENT() }, 'GET everyday/results/clients': { clients: CLIENTS({ known: false, credited: 0 }) } };
    mount(<EverydayResults />);
    expect(await screen.findByRole('heading', { name: 'Who became a client did not load' })).toBeTruthy();
    expect(screen.getByText('The other numbers are right.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'What people read' })).toBeTruthy();
    expect(screen.queryByText(/Nobody became a client/)).toBeNull();
  });

  it('says when there is nothing to count, and never shows the numbers of another time', async () => {
    answers = {
      'GET everyday/results?period=30d': { results: WENT() }, 'GET everyday/results/clients': { clients: CLIENTS({ credited: 0, first_touch: [], last_touch: [], without_reading: 0 }) },
      'GET everyday/results?period=7d': { results: WENT({ period: '7d', went_out: { posts: 0, newsletters: 0 }, read: [], joined: { total: 0, places: [] }, came_from: [], google: false }) },
    };
    mount(<EverydayResults />);
    expect(await screen.findByRole('heading', { name: 'Nobody became a client after reading us' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Last 7 days' }));
    expect(await screen.findByRole('heading', { name: 'Nothing to count yet' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Look at 30 days' }));
    expect(await screen.findByRole('heading', { name: 'What people read' })).toBeTruthy();
  });

  it('says money as it is paid, and a page by its name', () => {
    expect(money({ CAD: 1285.5, USD: 300, EUR: 0 })).toBe('$1,285.50 and US$300');
    expect(money({})).toBe('');
    expect(calledPage({ name: null, kind: 'other', url: 'https://x.test/for-consultants' })).toBe('For consultants');
    expect(calledPage({ name: null, kind: 'front', url: 'https://x.test/' })).toBe('Our front page');
  });
});

describe('One post', () => {
  const POST = { uuid: 'p2', title: 'Biometrics', offer: { kind: 'booking', ref: null } };
  const typed = [{ query: 'biometrics canada how long valid', clicks: 61, impressions: 2104, position: 4 }, { query: 'biometrics near me', clicks: 2, impressions: 940, position: 11 }];
  const STATS = (over = {}) => ({ period: '30d', visitors: 352, engaged_reads: 214, subscribed: 9, booked: 1, cta_clicks: 21, shares: 6, source_links_opened: 88, opened_sites: [{ site: 'www.canada.ca', people: 88 }], sources: [{ source: 'search', visitors: 261 }], search: { last_day: '2026-12-27', queries: typed }, ...over });

  it('says what readers did, and what they typed that the post does not answer', async () => {
    answers = { 'GET everyday/posts/p2': { post: POST }, 'GET blog/posts/p2/stats': { stats: STATS() } };
    mount(<PostResults uuid="p2" />);
    expect(await screen.findByText('Opened canada.ca from it')).toBeTruthy();
    expect(screen.getByText('Pressed “Ask a consultant”')).toBeTruthy();
    expect(screen.getByText('Shown 940 times, pressed 2. Place 11')).toBeTruthy();
    const ask = screen.getByRole('link', { name: 'Write them for me' }).getAttribute('href')!;
    expect(ask.startsWith('/g/post_ask/p2|')).toBe(true);
    expect(ask).toContain('“biometrics near me”');
    expect(worthAnswering([typed[0]!])).toBeNull();
  });

  it('never guesses who became a client, and says nothing of Google while it tells us nothing', async () => {
    answers = { 'GET everyday/posts/p2': { post: POST }, 'GET blog/posts/p2/stats': { stats: STATS({ booked: null, search: null }) } };
    mount(<PostResults uuid="p2" />);
    expect(await screen.findByText('Not known')).toBeTruthy();
    expect(screen.queryByText('What they typed in Google')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Write them for me' })).toBeNull();
  });
});

describe('In Google', () => {
  const page = (over = {}) => ({ name: 'How much money', kind: 'post', uuid: 'p1', url: 'https://x.test/blog/money', path: '/blog/money', pressed: 214, shown: 9000, place: 3.2, before: 174, ...over });
  const GOOGLE = (over = {}) => ({ set_up: true, until: '2026-12-27', period: '28d', totals: { came: 612, shown: 31400, pressed_of_100: 2, place: 11.4 }, pages: [page(), page({ name: null, kind: 'front', uuid: null, url: 'https://x.test/', path: '/', pressed: 118, before: 130 })], ...over });

  it('names our pages, finds one, and says what is not known about phones', async () => {
    answers = { 'GET everyday/google?': { google: GOOGLE() }, 'GET everyday/google/tells': { tells: TELLS({ out: [OUT(), OUT({ url: 'https://x.test/a', left: true })], phone_known: false, slow: [{ name: null, kind: 'front', uuid: null, url: 'https://x.test/', seconds: 4.1, good: 2.5 }] }) } };
    mount(<InGooglePage />);
    expect(await screen.findByText('2 of 100')).toBeTruthy();
    expect(screen.getByText('40 more')).toBeTruthy();
    expect(screen.getByText('12 fewer')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Our front page' }).getAttribute('href')).toBe('/g/google_page/https://x.test/');
    expect(await screen.findByText('1 page is not in Google')).toBeTruthy();
    expect(screen.getByText('4.1 seconds. Good is under 2.5')).toBeTruthy();
    expect(screen.queryByText('All pages work on a phone')).toBeNull();
    fireEvent.change(screen.getByLabelText('Find a page'), { target: { value: 'front' } });
    expect(screen.queryByText('How much money')).toBeNull();
    fireEvent.change(screen.getByLabelText('Find a page'), { target: { value: 'zzz' } });
    expect(screen.getByText('No page of ours is called that.')).toBeTruthy();
  });

  it('leads to setting it up while Google does not tell us', async () => {
    answers = { 'GET everyday/google?': { google: GOOGLE({ set_up: false, until: null }) } };
    mount(<InGooglePage />);
    expect((await screen.findByRole('link', { name: 'Set it up' })).getAttribute('href')).toBe('/g/google_setup');
  });

  it('leaves a page as it is, and makes two posts one', async () => {
    const twin = OUT({ name: 'PR card renewal', kind: 'post', uuid: 'a', url: 'https://x.test/blog/renewal', why: 'same_as', same_as: { name: 'Renew your PR card', kind: 'post', uuid: 'b', url: 'https://x.test/blog/renew' } });
    answers = { 'GET everyday/google/tells': { tells: TELLS({ out: [twin, OUT()] }) }, 'POST everyday/google/leave': { tells: TELLS({ out: [twin, OUT({ left: true })] }) }, 'POST everyday/posts/a/off': {} };
    mount(<GoogleTellsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Leave it News' }));
    const left = await screen.findByRole('list', { name: 'Left as it is' });
    expect(within(left).getByRole('button', { name: 'Look at it again News' })).toBeTruthy();
    expect(calls('POST')[0]).toEqual(['everyday/google/leave', { url: 'https://x.test/blog/tag/news', left: true }]);
    fireEvent.click(screen.getByRole('button', { name: 'Make them one post' }));
    expect(await screen.findByText(/“PR card renewal” goes off the blog/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make them one' }));
    await waitFor(() => expect(calls('POST')[1]).toEqual(['everyday/posts/a/off', { lead: 'into', into: 'b' }]));
  });

  it('shows one address that is not a post', async () => {
    answers = { 'GET search/page': { page: { last_day: '2026-12-27', totals: { clicks: 31, impressions: 900, click_rate: 3.4, position: 9.1 }, queries: [], inspection: { verdict: 'PASS', coverage_state: 'Submitted and indexed', advice: null, inspected_at: new Date().toISOString() } } } };
    mount(<PageInGoogle url="https://x.test/for-consultants" />);
    expect(await screen.findByRole('heading', { name: 'It is in Google' })).toBeTruthy();
    expect(screen.getByText('3.4 of 100')).toBeTruthy();
    expect(calls('GET')[0]![0]).toContain('url=https%3A%2F%2Fx.test%2Ffor-consultants');
  });
});

describe('In assistants', () => {
  const SEEN = (over = {}) => ({ period: '30d', own_hosts: ['x.test'], domains: [], people: 12, visits: [{ kind: 'post', ref: 'money', title: 'How much money', visits: 14 }], questions: [{ question: 'How long is an extension?', last_check: { question: '', cited: false, position: null, sources: [], checked_at: '2026-11-27T10:00:00Z' } }, { question: 'How much money is needed?', last_check: { question: '', cited: true, position: 3, sources: [], checked_at: '2026-11-27T10:00:00Z' } }], cost: { web_searches: 2 }, ...over });

  it('asks one question only when pressed, and says how it went', async () => {
    answers = { 'GET results/ai-visibility': SEEN(), 'POST results/ai-visibility/check': {} };
    mount(<InAssistantsPage />);
    expect(await screen.findByRole('heading', { name: '12 people came from an assistant' })).toBeTruthy();
    expect(screen.getByText('27 November: we were not among the first ten')).toBeTruthy();
    expect(screen.getByText('27 November: we were third')).toBeTruthy();
    expect(calls('POST')).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Ask now How long is an extension?' }));
    await waitFor(() => expect(calls('POST')).toEqual([['results/ai-visibility/check', { question: 'How long is an extension?' }]]));
    await waitFor(() => expect(onNotice).toHaveBeenCalled());
  });

  it('keeps the questions, one on each line', async () => {
    answers = { 'GET results/ai-visibility': SEEN({ questions: [], own_hosts: [], people: 0, visits: [] }), 'PUT settings/ai-visibility': {} };
    mount(<InAssistantsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Write the first questions' }));
    fireEvent.change(await screen.findByLabelText(/The questions/), { target: { value: 'How long does it take?\n\n What does it cost? ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep them' }));
    await waitFor(() => expect(calls('PUT')).toEqual([['settings/ai-visibility', { questions: ['How long does it take?', 'What does it cost?'], domains: [] }]]));
  });
});
