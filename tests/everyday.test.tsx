import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComesNextPage, EarlierWords, EverydayProvider, GrowthProvider, IdeaPage, MakePage, NewsPage, OlderNews, OldNumberPage, PostPage, SharePost, StartPost, type PostOnTheBlog, NewsletterBecame, SendNewsletter, type SendStep, ThisWeek, WelcomeEmail, WelcomeOne,WritingPage, WrittenPage, type EverydayHost, type Writing } from '../src';
import { useState } from 'react';
import { calendarFile } from '../src/everyday/ComesNext';
import { Dots, Row, Rows } from '../src/everyday/parts';
import { choiceOf, kept } from '../src/everyday/newsletter/types';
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

const POST: PostOnTheBlog = {
  uuid: 'p1', title: 'How much money you must show', status: 'published', since: '2026-06-03T09:00:00Z', off_since: null, address: 'https://x/blog/a', changed: false, fields_version: 4,
  author: { id: 1, name: 'Ada' }, subject: { id: 3, name: 'Money' }, offer: { kind: 'booking', ref: null }, did: { people: 1412, to_the_end: 803, asked: 41, clients: 3 },
  true: { old: null, numbers: 3, dates: 0, sources: [{ label: 'canada.ca', url: 'https://canada.ca/x' }], links: 5, links_looked_at: '2026-12-29T09:00:00Z', links_broken: [{ url: 'https://gone.example/page', moved_to: null }] },
  led_by: { posts: 2, newsletters: 1 }, newest: { uuid: 'p9', title: 'Proof of funds' },
};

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
  vi.useRealTimers();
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

const LETTER = {
  uuid: 'c1', kind: 'regular', subject: 'Your month', subject_b: null, subject_test: null, preheader: null, status: 'draft', designed: true, audience: 'applicants', topic: null, target: null, at: null as string | null,
  sent_at: null, held: null as string | null, stopped: false, sent: 0, failed: 0, of: 0, left: null as number | null, a_day: 500, subjects: { each: 10, hours: 4, least: 200 }, ended_at: null, read: null as { by: string; at: string; still: boolean } | null,
};
const WHO = { reach: 828, everybody: 1240, groups: { applicants: 870 }, left: [{ why: 'had_theirs', people: 31, day: '2026-12-11T09:00:00Z' }, { why: 'paused', people: 11, day: null }] };
const MAIL = { letter: { html: '<p>Hello</p>', text: 'Hello', subject: 'Your month', from: 'Portify' } };
const ARRIVES = { checks: [{ key: 'casl_footer', label: 'x', pass: true, blocking: true, detail: '' }], links: { tried: 2, broken: [] as string[], unsure: [] as string[] }, pictures: [] as string[], known: { overall: 'green', at: '2026-12-29T09:00:00Z' } };
const refusal = (message: string) => Object.assign(new Error(message), { response: { status: 422, data: { message } } });

function Sending({ from }: { from: SendStep }) {
  const [step, setStep] = useState<SendStep>(from);

  return <SendNewsletter uuid="c1" step={step} onStep={setStep} />;
}

describe('Sending a newsletter', () => {
  const campaign = (over: Partial<typeof LETTER> = {}) => ({ campaign: { ...LETTER, ...over } });

  it('goes from who to its last look, and nothing is kept or sent before the press that says so', async () => {
    answers = {
      'GET everyday/campaigns/c1/letter': MAIL, 'GET everyday/campaigns/c1/arrives': { arrives: ARRIVES }, 'GET everyday/campaigns/c1': campaign({ read: { by: 'Ada', at: '2026-12-30T09:00:00Z', still: true } }),
      'POST everyday/campaigns/c1/who': { who: WHO }, 'POST everyday/campaigns/c1/right': campaign(), 'POST everyday/campaigns/c1/leave': campaign(), 'PUT campaigns/c1': campaign(), 'GET everyday/opens-by-hour': { letters: 0, hours: [] },
    };
    mount(<Sending from="who" />);

    expect(await screen.findByText('828 people get it')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Who does not get it, and why' }));
    expect(await screen.findByText('31 asked for few emails')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Everybody, 1,240' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'everyday/campaigns/c1/who', { audience: null, target: null }));
    expect(request).not.toHaveBeenCalledWith('PUT', expect.anything(), expect.anything());
    await waitFor(() => expect((screen.getByRole('button', { name: 'Go on' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('PUT', 'campaigns/c1', { audience: null, target: null }));

    fireEvent.click(await screen.findByRole('button', { name: 'It is right' }));
    expect(await screen.findByText('Our name and postal address stand in it')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    expect((await screen.findByRole('button', { name: 'Go on' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /^Now/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    expect(await screen.findByRole('heading', { name: '828 people get it, 10 minutes after you press' })).toBeTruthy();
    expect(screen.getByText(/It takes 2 days: 500 leave each day/)).toBeTruthy();
    expect(request).not.toHaveBeenCalledWith('POST', 'everyday/campaigns/c1/leave', expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Send it' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'everyday/campaigns/c1/leave', {}));
  });

  it('cannot leave without a time, and says when nobody said it is right', async () => {
    answers = { 'GET everyday/campaigns/c1': campaign(), 'POST everyday/campaigns/c1/who': { who: WHO } };
    mount(<Sending from="last" />);
    expect((await screen.findByRole('button', { name: 'Send it' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Nobody has said yet that it is right')).toBeTruthy();
  });

  it('a link that does not open stops it until it is changed, or somebody says it opens', async () => {
    answers = { 'GET everyday/campaigns/c1/arrives': { arrives: { ...ARRIVES, links: { tried: 2, broken: ['https://gone.example/a'], unsure: [] } } }, 'GET everyday/campaigns/c1': campaign(), 'POST everyday/campaigns/c1/link': refusal('Write the whole address, starting with https://'), 'GET everyday/opens-by-hour': { letters: 0, hours: [] } };
    mount(<Sending from="arrive" />);
    expect(await screen.findByRole('heading', { name: 'It cannot go out yet' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Go on' })).toBeNull();
    fireEvent.change(screen.getByLabelText(/The right address/), { target: { value: 'portify' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use it, check again' }));
    expect(await screen.findByText('Write the whole address, starting with https://')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'It opens for me, go on' }));
    expect(await screen.findByRole('button', { name: 'Go on' })).toBeTruthy();
  });

  it('is taken back while it waits, and says so when it has just left', async () => {
    answers = { 'GET everyday/campaigns/c1': campaign({ status: 'scheduled', at: new Date(Date.now() + 8.5 * 60_000).toISOString() }), 'POST everyday/campaigns/c1/take-back': refusal('It has just left, so it cannot be taken back.') };
    mount(<Sending from="last" />);
    expect(await screen.findByRole('heading', { name: 'It leaves in 9 minutes' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Wait, take it back' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Take it back' }));
    expect(await screen.findByText('It has just left, so it cannot be taken back.')).toBeTruthy();
  });

  it('one that stopped goes on by itself, and is left there only after a yes', async () => {
    answers = { 'GET everyday/campaigns/c1': campaign({ status: 'sending', stopped: true, held: 'The email service does not answer.', sent: 310, of: 828, left: 518 }), 'POST everyday/campaigns/c1/leave-it-there': campaign() };
    mount(<Sending from="last" />);
    expect(await screen.findByRole('heading', { name: 'It stopped after 310 people' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Leave it there' }));
    const win = within(await screen.findByRole('dialog'));
    expect(win.getByText('The 518 who are left do not get it. 310 people have it already.')).toBeTruthy();
    expect(request).not.toHaveBeenCalledWith('POST', 'everyday/campaigns/c1/leave-it-there', {});
    fireEvent.click(win.getByRole('button', { name: 'Leave it there' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'everyday/campaigns/c1/leave-it-there', {}));
  });

  it('says what became of it, unknown as unknown, and writes to those who did not open it', async () => {
    answers = {
      'GET campaigns/c1/stats': { stats: { sent: 828, recipients: 828, failed: 0, delivered: 819, bounced: { hard: 9, soft: 4 }, opened: 403, clicked: 96, unsubscribed: 4, complaints: 0, links: [{ url: 'https://x/a', title: 'What an invitation asks', people: 61 }], booked: 3, detail: true } },
      'GET everyday/campaigns/c1': campaign({ status: 'sent', sent: 828, of: 828 }), 'POST everyday/campaigns/c1/again': { campaign: { uuid: 'c9' } },
    };
    const { unmount } = mount(<NewsletterBecame uuid="c1" bookedMeans="opened a case" />);
    expect(await screen.findByRole('heading', { name: 'It did not reach 13 people' })).toBeTruthy();
    expect(screen.getByText('What an invitation asks')).toBeTruthy();
    expect(screen.getByText('3 people opened a case after pressing a link in it.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Write to those who did not open it' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/newsletter_send/c9'));
    unmount();

    answers = { 'GET campaigns/c1/stats': { stats: { sent: 212, delivered: 212, bounced: null, opened: 103, clicked: 9, unsubscribed: null, complaints: null, links: [], detail: false } }, 'GET everyday/campaigns/c1': campaign({ status: 'sent', sent: 212 }) };
    mount(<NewsletterBecame uuid="c1" />);
    expect(await screen.findByText('Not known')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Write to those who did not open it' })).toBeNull();
  });

  it('keeps an audience with somebody left out as one pick, and reads it back the same', () => {
    const out = [{ type: 'mailed' as const, days: 7, label: 'Lately' }];
    const c = { audience: 'applicants', picks: [], out };
    expect(kept(c)).toEqual({ audience: null, target: { mode: 'specific', include: [{ type: 'audience', audience: 'applicants' }], exclude: out } });
    expect(choiceOf(kept(c))).toEqual(c);
    expect(kept({ audience: null, picks: [], out })).toEqual({ audience: null, target: { mode: 'all', include: [], exclude: out } });
  });
});

describe('Welcome emails', () => {
  const email = (n: number, hours: number, subject: string) => ({ n, hours, subject, preheader: null, html: '<p>Hello there.</p>', sent: 100, seen: 90, opened: 60 });
  const series = { uuid: 'w1', name: 'For everybody new', on: true, for: { kind: 'any', value: null, label: null }, inside: 74, done: 3, emails: [email(1, 0, 'Welcome'), email(2, 72, 'Which way'), email(3, 168, 'Ask us')] };

  it('says what somebody gets and when, and is switched off only after a yes', async () => {
    answers = { 'GET everyday/welcome/w1': { series }, 'POST everyday/welcome/w1/turn': { series } };
    mount(<WelcomeOne uuid="w1" />);
    expect(await screen.findByText('At once: Welcome')).toBeTruthy();
    expect(screen.getByText('After 10 days: Ask us')).toBeTruthy();
    expect(screen.getAllByText('Opened by 60 of 90')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Switch it off' }));
    const win = within(await screen.findByRole('dialog'));
    expect(win.getByText(/74 people are in the middle/)).toBeTruthy();
    fireEvent.click(win.getByRole('button', { name: 'Switch it off' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'everyday/welcome/w1/turn', { on: false }));
  });

  it('one email is changed by itself, its wait in days', async () => {
    answers = { 'GET everyday/welcome/w1': { series }, 'PUT everyday/welcome/w1/emails/2': { series } };
    mount(<WelcomeEmail uuid="w1" n={2} />);
    fireEvent.change(await screen.findByLabelText(/Days after the one before/), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('PUT', 'everyday/welcome/w1/emails/2', expect.objectContaining({ subject: 'Which way', hours: 120 })));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/welcome_one/w1'));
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

  it('keeps three dots for the end of a line: on a card the rest is a button that says More, and one thing left has its own name', () => {
    const act = vi.fn();
    const two = [{ label: 'Copy it', act }, { label: 'Delete it', red: true, act }];
    mount(<><Rows label="Lines"><Row name="A line"><Dots about="a line" items={two} /></Row></Rows><Dots about="a card" items={two} /><Dots about="one thing" items={[{ label: 'Take it out', red: true, act }, { label: 'Hidden', hidden: true, act }]} /></>);
    expect(screen.getByRole('button', { name: 'More for: a line' }).textContent).toBe('');
    expect(screen.getByRole('button', { name: 'More for: a card' }).textContent).toBe('More');
    expect(screen.queryByRole('button', { name: 'More for: one thing' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Take it out' }));
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('says how each stands, and takes a post off the blog only after a yes', async () => {
    answers = { 'GET everyday/written': list, 'GET everyday/posts/p1': { post: POST }, 'POST everyday/posts/p1/off': {} };
    mount(<WrittenPage kind={null} onKind={vi.fn()} />);
    expect(await screen.findByText(/read by 412 people/)).toBeTruthy();
    expect(screen.getByText(/opened by 103 of 212/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Everything, 91' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More for: Biometrics' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Take it off the blog' }));
    // Who read it and what leads to it is said before the yes.
    expect(await screen.findByText(/1,412 people read it since .*2 other posts and 1 newsletter lead to it\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'To the blog' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Take it off' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'everyday/posts/p1/off', { lead: 'blog' }));
  });

  it('opens a post readers have on how it does, and one being written where it is written', async () => {
    answers = { 'GET everyday/written': { ...list, items: [list.items[0], { ...item, kind: 'post', uuid: 'p2', title: 'Fees', state: 'draft', people: null }] } };
    mount(<WrittenPage kind={null} onKind={vi.fn()} />);
    expect((await screen.findAllByRole('link', { name: /^Open\s+\S/ })).map((a) => a.getAttribute('href'))).toEqual(['/g/post_live/p1', '/g/post/p2']);
  });

  it('helps when there is none of a kind', async () => {
    answers = { 'GET everyday/written': { ...list, items: [], more: false } };
    mount(<WrittenPage kind="notice" onKind={vi.fn()} />);
    expect((await screen.findByRole('link', { name: 'Write a notice' })).getAttribute('href')).toBe('/g/notice_new');
  });
});

describe('A post on the blog', () => {
  it('says how it does and that it is still true', async () => {
    answers = { 'GET everyday/posts/p1': { post: POST } };
    mount(<PostPage uuid="p1" />);
    expect(await screen.findByText('1,412')).toBeTruthy();
    expect(screen.getByText('3 numbers')).toBeTruthy();
    expect(screen.getByText('A link does not open')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Change the words' }).getAttribute('href')).toBe('/g/post/p1');
    expect(screen.queryByRole('button', { name: 'Put the new words on the blog' })).toBeNull();
  });

  it('never shows 0 for clients it could not count, and leads to what is old', async () => {
    answers = { 'GET everyday/posts/p1': { post: { ...POST, did: { ...POST.did, clients: null }, true: { ...POST.true, old: 'It names $14,690.' } } } };
    mount(<PostPage uuid="p1" />);
    expect(await screen.findByText('Not known')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Look at it' }).getAttribute('href')).toBe('/g/post_old/p1');
  });

  it('puts changed words on the blog, and says thing by thing why it cannot', async () => {
    answers = { 'GET everyday/posts/p1': { post: { ...POST, changed: true } }, 'POST blog/posts/p1/publish': Object.assign(new Error('x'), { response: { status: 422, data: { message: 'Not ready.', errors: { readiness: ['It has no picture.'] } } } }) };
    mount(<PostPage uuid="p1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Put the new words on the blog' }));
    expect(await screen.findByText('It has no picture.')).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });

  it('changes who wrote it, with the version it was read at', async () => {
    answers = { 'GET everyday/posts/p1': { post: POST }, 'GET blog/authors': { authors: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Bo' }] }, 'PUT blog/posts/p1': {} };
    mount(<PostPage uuid="p1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change who wrote it' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Bo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('PUT', 'blog/posts/p1', { author_id: 2, if_fields_version: 4 }));
  });

  it('puts it back when it was taken off', async () => {
    answers = { 'GET everyday/posts/p1': { post: { ...POST, status: 'unpublished', off_since: inDays(-1) } }, 'POST blog/posts/p1/publish': {} };
    mount(<PostPage uuid="p1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Put it back on the blog' }));
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('It is on the blog again.'));
  });
});

describe('An old number', () => {
  const N = { number: 0, text: '$14,690', state: 'changed', label: 'For one person', was: '$14,690', now: '$15,263', as_of: '2026-07-01', look_by: null, source: { label: 'canada.ca', url: 'https://canada.ca/x' }, places: [{ where: 'Under “How much”', before: 'You show $14,690.', after: 'You show $15,263.' }] };

  it('shows what I would change, puts it right, and names the email that said it too', async () => {
    answers = { 'GET everyday/posts/p1/old': { asked: true, unfinished: false, numbers: [N] }, 'GET everyday/posts/p1': { post: POST }, 'POST everyday/posts/p1/old/use': { said_too: [{ uuid: 'c1', title: 'Your month', at: '2026-12-12T09:00:00Z', opened: 361 }] } };
    mount(<OldNumberPage uuid="p1" />);
    expect(await screen.findByText('I would change this one place')).toBeTruthy();
    answers['GET everyday/posts/p1/old'] = { asked: true, unfinished: false, numbers: [] };
    fireEvent.click(screen.getByRole('button', { name: 'Use the new number' }));
    expect(await screen.findByText('“Your month” said the old one too')).toBeTruthy();
    expect(request).toHaveBeenCalledWith('POST', 'everyday/posts/p1/old/use', { number: 0, now: '$15,263' });
    expect(screen.queryByText('Nothing is old in it')).toBeNull();
  });

  it('leaves it only with a reason, and never offers a press that would take unfinished words along', async () => {
    answers = { 'GET everyday/posts/p1/old': { asked: true, unfinished: true, numbers: [N] }, 'GET everyday/posts/p1': { post: POST }, 'POST everyday/posts/p1/old/leave': {} };
    mount(<OldNumberPage uuid="p1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'It is right as it is' }));
    expect(screen.queryByRole('button', { name: 'Use the new number' })).toBeNull();
    const yes = await screen.findByRole('button', { name: 'Leave it' });
    expect((yes as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Why/), { target: { value: 'About 2026 on purpose' } });
    fireEvent.click(yes);
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'everyday/posts/p1/old/leave', { number: 0, why: 'About 2026 on purpose' }));
  });

  it('says so when the official numbers could not be read, never that all is well', async () => {
    answers = { 'GET everyday/posts/p1/old': { asked: false, unfinished: false, numbers: [] }, 'GET everyday/posts/p1': { post: POST } };
    mount(<OldNumberPage uuid="p1" />);
    expect(await screen.findByText('The official numbers could not be read just now')).toBeTruthy();
    expect(screen.queryByText('Nothing is old in it')).toBeNull();
  });
});

describe('Sharing a post', () => {
  const piece = (channel: string, over = {}) => ({ channel, saved: false, fields: {}, ai_used: null, made_by: null, updated_at: null, copied_at: null, copied_by: null, checks: { ready: true, items: [], verify_open: false }, ...over });

  it('offers the words, and says where it was posted', async () => {
    // The year of a day is said once it is another year.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T15:00:00Z') });
    answers = {
      'GET blog/posts/p1/channels': { post_url: 'https://x/blog/a', channels: [piece('linkedin_post', { saved: true, fields: { hook: 'You are invited.', pain: 'Now you have 60 days.' } }), piece('google_post', { shared_at: '2026-12-29T09:00:00Z', shared_by: 'Ada' }), piece('medium'), piece('linkedin_article')] },
      'GET everyday/posts/p1': { post: POST }, 'POST blog/posts/p1/channels/linkedin_post/shared': { channel: piece('linkedin_post', { shared_at: '2026-12-30T09:00:00Z' }) },
    };
    mount(<SharePost uuid="p1" />);
    expect(await screen.findByText(/Now you have 60 days\./)).toBeTruthy();
    expect(screen.getByText('Posted by Ada, 29 December')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'I posted it: LinkedIn' })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Google' }));
    expect(screen.getByRole('button', { name: 'Write them for me' })).toBeTruthy();
  });
});

describe('Earlier words', () => {
  it('says what changed, and brings words back only after a yes', async () => {
    const v = { title: 'A', elements: 9, by_name: 'Ada' };
    answers = {
      'GET blog/posts/p1/versions': { keep: 50, versions: [{ ...v, id: 'v2', kind: 'published', changes: null, created_at: inDays(0), current: true }, { ...v, id: 'v1', kind: 'published', changes: { total: 1, changes: [{ uid: 'a', label: 'the heading “Money”', how: 'changed' }] }, created_at: inDays(-1), current: false }] },
      'GET blog/posts/p1/document': { revision: 'r9' }, 'GET blog/posts/p1': { post: { title: 'Biometrics' } }, 'POST blog/posts/p1/versions/v1/restore': {},
    };
    mount(<EarlierWords uuid="p1" />);
    fireEvent.click((await screen.findAllByRole('button', { name: /^More for: the words of/ }))[0]!);
    expect((await screen.findByRole('menuitem', { name: 'See it beside today' })).querySelector('a')?.getAttribute('href')).toBe('/g/post_beside/p1|v1');
    fireEvent.click(await screen.findByRole('menuitem', { name: 'What changed then' }));
    expect(await screen.findByText('the heading “Money”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Good' }));
    fireEvent.click(screen.getAllByRole('button', { name: /^More for: the words of/ })[0]!);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Bring these back' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Bring them back' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'blog/posts/p1/versions/v1/restore', { revision: 'r9' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/post/p1'));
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
