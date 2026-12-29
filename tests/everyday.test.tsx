import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComesNextPage, EverydayProvider, GrowthProvider, IdeaPage, MakePage, NewsPage, OlderNews, StartPost, ThisWeek, WritingPage, WrittenPage, type EverydayHost, type Writing } from '../src';
import { calendarFile } from '../src/everyday/ComesNext';
import { clock, day, moment } from '../src/everyday/words';

const inDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);

  return d.toISOString();
};
const NEWS = { id: 7, title: '500 researchers invited', detail: 'The lowest score was 518.', audience: 'applicants', source_name: 'canada.ca', source_url: 'https://canada.ca/x', seen_at: inDays(-1), best_by: inDays(4), people: 31 };
const WEEK = {
  news: [NEWS], more_news: false, older: 5, pages: { reading: true, count: 14, read_at: inDays(0) },
  waits: [{ kind: 'old_fact', ref: 'p1', title: 'Money you must show', detail: 'The amount changed.' }, { kind: 'draft', what: 'post', ref: 'w1', title: 'What an invitation asks', at: inDays(0), by: 'Ada' }],
  next: [{ what: 'newsletter', ref: 'c1', title: 'Your month', at: inDays(3) }], people: { total: 1240, added: 86 }, first: false,
};
const WRITING: Writing = { id: 'r1', state: 'ready', title: '500 researchers invited', steps: [], made: [{ what: 'post', ref: 'w1', title: 'What an invitation asks' }], unsure: [{ what: '60 days', why: 'It is not on the page.' }], why: null, ask: { news: 7, ways: ['post'] } };

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
const go = vi.fn();
const writer = { start: vi.fn(async () => ({ ...WRITING, state: 'writing' as const })), read: vi.fn(async () => WRITING), stop: vi.fn(), seen: vi.fn(async () => undefined), waiting: vi.fn(async () => [] as Writing[]) };

function mount(ui: React.ReactNode, host: Partial<EverydayHost> = {}) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={onError} onNotice={onNotice} words={{ assistant: 'Porter', audiences: { applicants: 'Moving to Canada' }, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer, ...host }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}
const onError = vi.fn();
const onNotice = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  answers = {};
  request = vi.fn(async (method: string, path: string) => {
    const key = Object.keys(answers).find((k) => `${method} ${path}`.startsWith(k));
    if (key === undefined) throw new Error(`No answer for ${method} ${path}`);
    const a = answers[key];
    if (a instanceof Error) throw a;

    return { data: a };
  });
});

describe('This week', () => {
  it('shows what is worth telling, what waits, what goes out, and each leads on', async () => {
    answers = { 'GET everyday/week': WEEK, 'GET results/attribution': { known: true, credited: 3 } };
    mount(<ThisWeek />);

    expect((await screen.findByRole('link', { name: 'Tell people' })).getAttribute('href')).toBe('/g/news/7');
    expect(screen.getByText(/Best told within 4 days\. 31 readers of ours: Moving to Canada/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Older news, 5' })).toBeTruthy();
    expect(screen.getByText('“Money you must show” says something old')).toBeTruthy();
    expect(screen.getByText('“What an invitation asks” is not finished')).toBeTruthy();
    expect(screen.getByText('1,240')).toBeTruthy();
    expect(await screen.findByText('became clients after reading us')).toBeTruthy();
  });

  it('says once what the assistant wrote and nobody read, not as a draft too', async () => {
    answers = { 'GET everyday/week': WEEK, 'GET results/attribution': { known: false, credited: 0 } };
    writer.waiting.mockResolvedValueOnce([WRITING]);
    mount(<ThisWeek />);

    expect(await screen.findByText('“What an invitation asks” is written')).toBeTruthy();
    expect(screen.queryByText('“What an invitation asks” is not finished')).toBeNull();
    // Nobody could say who became a client: nothing stands there, never a 0.
    expect(screen.queryByText(/after reading us/)).toBeNull();
  });

  it('is calm when nothing waits, and helps when nothing was ever written', async () => {
    answers = { 'GET everyday/week': { ...WEEK, news: [], waits: [] }, 'GET results/attribution': { known: false, credited: 0 } };
    const { unmount } = mount(<ThisWeek />);
    expect(await screen.findByRole('heading', { name: 'Nothing waits for you' })).toBeTruthy();
    unmount();

    answers = { 'GET everyday/week': { ...WEEK, news: [], waits: [], first: true } };
    mount(<ThisWeek />);
    expect((await screen.findByRole('link', { name: 'Write the first post' })).getAttribute('href')).toBe('/g/make');
  });

  it('says when it did not load, and reads again', async () => {
    answers = { 'GET everyday/week': new Error('down'), 'GET results/attribution': { known: false, credited: 0 } };
    mount(<ThisWeek />);
    await screen.findByRole('heading', { name: 'This week did not load' });
    answers['GET everyday/week'] = WEEK;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('500 researchers invited')).toBeTruthy();
  });
});

describe('One piece of news', () => {
  const one = { news: { ...NEWS, open: true, post_uuid: null, campaign_uuid: null, read_at: inDays(0), every_update: 402, next_letter: { uuid: 'c9', subject: 'Your month' } } };

  it('is told in the ways one takes; words for LinkedIn bring the post along', async () => {
    answers = { 'GET everyday/news/7': one };
    mount(<NewsPage id="7" />);

    fireEvent.click(await screen.findByRole('checkbox', { name: /A post on the blog/ }));
    expect((screen.getByRole('button', { name: 'Write it for me' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /For LinkedIn and Google/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /To the 402 people who asked for every update/ }));
    fireEvent.change(screen.getByLabelText('What should I not forget?'), { target: { value: 'We help with it' } });
    fireEvent.click(screen.getByRole('button', { name: 'Write it for me' }));

    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/writing/r1'));
    expect(writer.start).toHaveBeenCalledWith({ news: 7, ways: ['post', 'words', 'email'], words: 'We help with it' });
  });

  it('is left out with a reason', async () => {
    answers = { 'GET everyday/news/7': one, 'POST plan/radar/7/dismiss': {} };
    mount(<NewsPage id="7" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Not for our people' }));
    const win = await screen.findByRole('dialog', { name: 'Not for our people?' });
    expect((within(win).getByRole('button', { name: 'Leave it out' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(win).getByRole('radio', { name: 'Too late' }));
    fireEvent.click(within(win).getByRole('button', { name: 'Leave it out' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'plan/radar/7/dismiss', { reason: 'Too late' }));
    expect(go).toHaveBeenCalledWith('/g/week');
  });

  it('what was left out comes back', async () => {
    answers = { 'GET everyday/older-news': { news: [{ ...NEWS, state: 'left_out', why: 'Too few of our people', post: null }] }, 'POST everyday/news/7/bring-back': { news: { in_time: true } } };
    mount(<OlderNews />);
    expect(await screen.findByText(/Left out: too few of our people/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bring it back' }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('It stands under This week again.'));
  });
});

describe('Writing', () => {
  it('shows what is ready and what was left open, and reading it is remembered', async () => {
    mount(<WritingPage id="r1" />);
    expect(await screen.findByRole('heading', { name: 'One thing is written' })).toBeTruthy();
    expect(screen.getByText('It is not on the page.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Read it' }));
    expect(writer.seen).toHaveBeenCalledWith('r1', 'w1');
    expect(go).toHaveBeenCalledWith('/g/post/w1');
  });

  it('starts again with what was told', async () => {
    writer.read.mockResolvedValueOnce({ ...WRITING, state: 'failed', why: 'The page did not open.' });
    mount(<WritingPage id="r1" />);
    expect(await screen.findByText('The page did not open.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(writer.start).toHaveBeenCalledWith(WRITING.ask));
  });
});

describe('Write something', () => {
  it('is one door to four things', () => {
    mount(<MakePage />);
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/g/start', '/g/newsletter_new', '/g/notice_new', '/g/page_new']);
  });

  it('writes a post about what one tells, and keeps the words when refused', async () => {
    writer.start.mockRejectedValueOnce({ response: { status: 422, data: { message: 'I am already writing three things.' } } });
    mount(<StartPost />);
    fireEvent.click(screen.getByRole('radio', { name: /Tell me what it is about/ }));
    fireEvent.change(screen.getByLabelText(/In your own words/), { target: { value: 'The first week after an invitation' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Short, 2 minutes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Write it for me' }));
    expect(await screen.findByText('I am already writing three things.')).toBeTruthy();
    expect((screen.getByLabelText(/In your own words/) as HTMLTextAreaElement).value).toBe('The first week after an invitation');
    expect(writer.start).toHaveBeenCalledWith({ words: 'The first week after an invitation', ways: ['post'], audience: 'applicants', length: 'short', idea: undefined });
  });
});

describe('What comes next', () => {
  const idea = { uuid: 'i1', title: 'Can my spouse work while we wait?', audience: 'applicants', formats: ['blog'], why: 'Asked 23 times.', status: 'idea', skip_reason: null, planned_for: null, post_uuid: null };

  it('puts days in order, a last day among them, and ideas beside', async () => {
    const today = new Date();
    const at = new Date(today.getFullYear(), today.getMonth(), 15, 9).toISOString();
    const last = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-28`;
    answers = {
      'GET plan/calendar': { items: [{ kind: 'campaign', date: null, at, title: 'Your month', href: 'newsletter/c1' }, { kind: 'signal', date: null, at, title: 'News', href: 'plan?tab=radar' }] },
      'GET audience/lapsing': { lapsing: { by_date: [{ date: last, subscribed: 17, pending: 1 }] } }, 'GET plan/ideas': { month: '', plan_due: '', accepted: 0, ideas: [idea] },
    };
    mount(<ComesNextPage />);
    expect(await screen.findByText(/18 people’s permission to be written to ends/)).toBeTruthy();
    const rows = within(screen.getByRole('list', { name: 'Everything with a day' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Your month. Newsletter');
    expect(await screen.findByText('Can my spouse work while we wait?')).toBeTruthy();
  });

  it('an idea gets a day', async () => {
    answers = { 'GET plan/ideas/i1': { idea }, 'POST plan/ideas/i1/accept': {}, 'POST plan/ideas/i1/schedule': {} };
    mount(<IdeaPage uuid="i1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Put it on a day' }));
    const win = await screen.findByRole('dialog', { name: 'Put it on a day' });
    fireEvent.change(within(win).getByLabelText(/Day/), { target: { value: '2027-01-22' } });
    fireEvent.click(within(win).getByRole('button', { name: 'Put it there' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'plan/ideas/i1/schedule', { planned_for: '2027-01-22' }));
    expect(go).toHaveBeenCalledWith('/g/plan');
  });

  it('a month becomes a calendar file', () => {
    const file = calendarFile([{ key: 'a', at: '2027-01-15', title: 'Parents, and the lottery', says: 'Idea' }]);
    expect(file).toContain('DTSTART;VALUE=DATE:20270115');
    expect(file).toContain('SUMMARY:Parents\\, and the lottery');
  });
});

describe('Written', () => {
  const item = { by: null, audience: null, slug: 'x', at: '2026-12-03T10:00:00Z' };
  const list = { items: [{ ...item, kind: 'post', uuid: 'p1', title: 'Biometrics', state: 'live', people: 412 }, { ...item, kind: 'newsletter', uuid: 'c1', title: 'November', state: 'sent', people: 212, opened: 103 }], more: true, counts: { post: 78, newsletter: 9, notice: 0, page: 4 } };

  it('says how each stands, and takes a post off the blog only after a yes', async () => {
    answers = { 'GET everyday/written': list, 'POST blog/posts/p1/unpublish': {} };
    mount(<WrittenPage kind={null} onKind={vi.fn()} />);
    expect(await screen.findByText(/read by 412 people/)).toBeTruthy();
    expect(screen.getByText(/opened by 103 of 212/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Everything, 91' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More for: Biometrics' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Take it off the blog' }));
    expect(request).not.toHaveBeenCalledWith('POST', 'blog/posts/p1/unpublish', {});
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Take it off' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'blog/posts/p1/unpublish', {}));
  });

  it('helps when there is none of a kind', async () => {
    answers = { 'GET everyday/written': { ...list, items: [], more: false } };
    mount(<WrittenPage kind="notice" onKind={vi.fn()} />);
    expect((await screen.findByRole('link', { name: 'Write a notice' })).getAttribute('href')).toBe('/g/notice_new');
  });
});

describe('Days and hours', () => {
  it('are said the same way everywhere', () => {
    const now = new Date(2026, 11, 29);
    expect(day('2027-01-02', now)).toBe('2 January 2027');
    expect(day('2026-12-02', now)).toBe('2 December');
    const at = new Date(2026, 11, 31, 9, 5).toISOString();
    expect(clock(at)).toBe('9:05 AM');
    expect(moment(at, now)).toBe('Thursday, 31 December, 9:05 AM');
  });
});
