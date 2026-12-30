import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AboutPost, AskAboutIt, BeforeItGoes, useBeforeTheBlog, DeletePost, EverydayProvider, GrowthProvider, PostEmail, PostGoogle, PostUp, PutOnBlog, EarlierBeside, SomebodyWrites, useWritingIn, swapSentence, type EverydayHost, type GoingPost } from '../src';
import { googleSays } from '../src/everyday/studio/BeforeItGoes';
import type { BeforeTheBlog } from '../src/everyday/studio/types';

const GOING = (over: Partial<GoingPost> = {}, email: Partial<GoingPost['email']> = {}): GoingPost => ({
  uuid: 'p1', title: 'What an invitation asks of you', status: 'draft', address: 'https://x.test/blog/invitation', says: 'You have 60 days & more.', audience: 'applicants', since: null, at: null, held: null, ...over,
  email: { uuid: 'c1', subject: 'What an invitation asks of you', people: 402, went: null, goes_with: false, stops: null, ...email },
});
const BEFORE = (over: Partial<BeforeTheBlog> = {}): BeforeTheBlog => ({
  numbers: { all: 6, with_page: 6, pages: ['canada.ca'] }, links: { all: 9, broken: [], unsure: [] }, said: [], findings: [], ready: true,
  google: { address: 'https://x.test/blog/invitation', title: 'What an invitation asks of you', line: 'You have 60 days. This is what to have ready, in the order it is asked, and what each of them costs you today.', limits: { title_max: 60, meta_min: 80, meta_max: 155 }, asked: [{ words: 'invitation', title: true, start: true, text: true }, { words: 'ita 60 days', title: false, start: false, text: false }] }, ...over,
});

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
const onError = vi.fn();
const onNotice = vi.fn();
const go = vi.fn();
const refusal = (status: number, message: string) => Object.assign(new Error(message), { response: { status, data: { message } } });

function mount(ui: React.ReactNode, host: Partial<EverydayHost> = {}) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={onError} onNotice={onNotice} words={{ assistant: 'Porter', audiences: {}, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer: null, ...host }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}
const calls = (method: string) => request.mock.calls.filter(([m]) => m === method).map(([, path, body]) => [path, body]);

beforeEach(() => {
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

describe('Put it on the blog', () => {
  it('sends the one email with it, unless the tick is taken out', async () => {
    answers = { 'GET everyday/posts/p1/going': { going: GOING() }, 'POST everyday/posts/p1/go': { going: GOING({ status: 'published' }) } };
    const onDone = vi.fn();
    mount(<PutOnBlog uuid="p1" revision="r7" onClose={vi.fn()} onDone={onDone} />);
    expect(await screen.findByText(/402 people who asked for every update/)).toBeTruthy();
    expect(screen.getByText(/at x\.test\/blog\/invitation/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Put it on the blog, send the email' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Put it on the blog' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls('POST')).toEqual([['everyday/posts/p1/go', { revision: 'r7', at: null, email: false }]]);
  });

  it('asks nobody twice, and leaves a changed post without a tick', async () => {
    answers = { 'GET everyday/posts/p1/going': { going: GOING({ status: 'published', since: '2026-12-01T10:00:00Z' }) } };
    const { unmount } = mount(<PutOnBlog uuid="p1" onClose={vi.fn()} onDone={vi.fn()} />);
    expect((await screen.findByRole('checkbox') as HTMLInputElement).checked).toBe(false);
    unmount();
    answers = { 'GET everyday/posts/p1/going': { going: GOING({}, { went: { status: 'sent', at: null } }) } };
    mount(<PutOnBlog uuid="p1" onClose={vi.fn()} onDone={vi.fn()} />);
    expect(await screen.findByText('Its email has gone out already')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('takes a day, and says a refusal in the window', async () => {
    answers = { 'GET everyday/posts/p1/going': { going: GOING() }, 'POST everyday/posts/p1/go': refusal(409, 'Somebody changed it since you read it. Read it once more.') };
    const onChanged = vi.fn();
    mount(<PutOnBlog uuid="p1" onDay onClose={vi.fn()} onDone={vi.fn()} onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Put it on that day' }));
    expect(screen.getByText('Choose a day.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Day/), { target: { value: '2090-01-06' } });
    fireEvent.click(screen.getByRole('button', { name: 'Put it on that day' }));
    expect(await screen.findByText(/Read it once more/)).toBeTruthy();
    expect(onChanged).toHaveBeenCalled();
    expect(calls('POST')[0]![1]).toMatchObject({ email: true, at: new Date('2090-01-06T09:00:00').toISOString() });
  });

  it('deletes a draft for good', async () => {
    answers = { 'DELETE blog/posts/p1': {} };
    const onDone = vi.fn();
    mount(<DeletePost uuid="p1" title="Draft" onClose={vi.fn()} onDone={onDone} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete it' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });
});

describe('Its email, and after', () => {
  it('shows the email, and makes it one to change', async () => {
    answers = { 'GET everyday/posts/p1/going': { going: GOING() }, 'GET everyday/posts/p1/going/letter': { letter: { html: '<p>Hello</p>', text: 'Hello', subject: 'What an invitation asks', from: 'Portify' } }, 'POST everyday/posts/p1/going/words': { campaign: { uuid: 'c9' } } };
    mount(<PostEmail uuid="p1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change these words' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/newsletter/c9'));
  });

  it('says where the email is, and puts the post into the next newsletter', async () => {
    answers = { 'GET everyday/posts/p1/going': { going: GOING({ status: 'published', since: '2026-12-30T10:00:00Z' }, { went: { status: 'scheduled', at: new Date(Date.now() + 600_000).toISOString() } }) }, 'POST everyday/letters': { campaign: { uuid: 'n1', subject: 'Your month' } } };
    mount(<PostUp uuid="p1" />);
    expect(await screen.findByText(/Until then you can still stop it/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Look at it' }).getAttribute('href')).toBe('/g/newsletter_send/c1');
    fireEvent.click(screen.getByRole('button', { name: 'Put it in' }));
    expect(await screen.findByText('It stands in “Your month”')).toBeTruthy();
    expect(calls('POST')[0]![1]).toMatchObject({ into: 'next', audience: 'applicants', html: '<p>You have 60 days &amp; more.</p><p><a href="https://x.test/blog/invitation">Read it</a></p>' });
  });

  it('names what kept a post back on its day', async () => {
    answers = { 'GET everyday/posts/p1/going': { going: GOING({ status: 'scheduled', at: '2026-12-29T14:00:00Z', held: 'A link does not open any more: https://x.test/a' }) } };
    mount(<PostUp uuid="p1" />);
    expect(await screen.findByText(/A link does not open any more/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Look at it' }).getAttribute('href')).toBe('/g/post/p1');
  });
});

describe('Beside the page', () => {
  it('says what is known about the post, and opens the few fields of each row', () => {
    const onFields = vi.fn();
    const onPlace = vi.fn();
    mount(
      <AboutPost
        uuid="p1"
        details={{ title: 'What an invitation asks of you', facts: [{ text: '$1,525', review_by: '2027-06-01' }, { text: '27 weeks', review_by: '' }], reader_questions: [], category_id: '' }}
        failed={false}
        again={() => 0}
        inWords={(name) => ({ audience: 'Moving to Canada', author_id: 'Ada Okafor' })[name] ?? ''}
        stands={{ offer: true, questions: 0 }}
        onFields={onFields}
        onPlace={onPlace}
        onOrder={() => 0}
        more={[{ key: 'sharing', label: 'When it is shared' }]}
        onMore={() => 0}
        phone={false}
        post={{ live: false, changed: false, at: null }}
      />,
    );
    expect(screen.getByText('Ada Okafor')).toBeTruthy();
    expect(screen.getByText(/1 June.*the first of 2 numbers\. 1 without a day/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change its subject' }));
    expect(onFields.mock.calls[0]![0]).toEqual(['category_id', 'tags']);
    fireEvent.click(screen.getByRole('button', { name: 'Show me what we offer' }));
    expect(onPlace).toHaveBeenCalledWith('offer');
  });

  it('shows what was written before it is taken', () => {
    const does = { onUse: vi.fn(), onLeave: vi.fn(), onAsk: vi.fn(), onStop: vi.fn(), onWhole: vi.fn(), onWords: vi.fn() };
    mount(
      <AskAboutIt
        noun="post"
        about="Words"
        said={[{ who: 'you', words: 'Make it shorter' }, { who: 'assistant', words: 'I took out one sentence.' }]}
        working={null}
        offered={{ page: true, details: [{ name: 'The title', was: 'Old', will: 'New' }] }}
        using={false}
        words=""
        {...does}
      />,
    );
    expect(screen.getByText('It would be: New')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Ask' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Use the new words' }));
    expect(does.onUse).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Look at all of it instead' }));
    expect(does.onWhole).toHaveBeenCalled();
  });
});

type CheckProps = Omit<Parameters<typeof BeforeItGoes>[0], 'looked'> & { turn: number };
function Check({ turn, ...props }: CheckProps) {
  return <BeforeItGoes {...props} looked={useBeforeTheBlog(props.uuid, turn)} />;
}

describe('The Check part', () => {
  const props = { uuid: 'p1', turn: 1, onShow: vi.fn(), onSwap: vi.fn(() => true), onPut: vi.fn() };

  it('says what is good, and lets it go', async () => {
    answers = { 'GET everyday/posts/p1/before': { before: BEFORE() } };
    mount(<Check {...props} />);
    expect(await screen.findByText('Every number has its page')).toBeTruthy();
    expect(screen.getByText('6 numbers, from canada.ca')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'I read it, put it on the blog' }));
    expect(props.onPut).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: 'On a day I choose' }));
    expect(props.onPut).toHaveBeenLastCalledWith(true);
  });

  it('holds it for a sentence nobody may say, and swaps it', async () => {
    const said = { path: [1, 0], field: null, words: 'You will get your permit in 8 weeks.', rule: 'outcome_guarantee' };
    answers = { 'GET everyday/posts/p1/before': { before: BEFORE({ said: [said], ready: false, findings: [{ source: 'layout', severity: 'block', rule: 'layout.verify_note', message: 'x', excerpt: 'VERIFY: the fee' }] }) } };
    mount(<Check {...props} />);
    expect(await screen.findByRole('heading', { name: 'One sentence may not be said' })).toBeTruthy();
    expect(screen.getByText('2 things to change first.')).toBeTruthy();
    expect(screen.getByText('the fee')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Put it on the blog' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Instead'), { target: { value: 'The government decides.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use these words' }));
    await waitFor(() => expect(props.onSwap).toHaveBeenCalledWith(said, 'The government decides.'));
    props.onSwap.mockReturnValueOnce(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Take the sentence out' }));
    expect(await screen.findByText(/Change it on the page/)).toBeTruthy();
    expect(props.onShow).toHaveBeenCalledWith({ path: [1, 0], field: null, words: said.words, rule: said.rule });
  });

  it('reads again once other words were kept, and keeps the page while it does', async () => {
    answers = { 'GET everyday/posts/p1/before': { before: BEFORE() } };
    const ui = (turn: number) => (
      <GrowthProvider product="portify" request={request as never} hrefFor={(() => '#') as never} onError={onError}>
        <EverydayProvider host={{ href: () => '#', go, writer: null }}><Check {...props} turn={turn} /></EverydayProvider>
      </GrowthProvider>
    );
    const { rerender } = render(ui(1));
    await screen.findByText('The links work');
    answers = { 'GET everyday/posts/p1/before': { before: BEFORE({ links: { all: 9, broken: ['https://www.canada.ca/gone'], unsure: [] } }) } };
    rerender(ui(2));
    expect(screen.getByText('Every number has its page')).toBeTruthy();
    expect(await screen.findByText('canada.ca/gone', { selector: '.ge-soft' })).toBeTruthy();
  });

  it('names the first thing to do about Google', () => {
    const g = BEFORE().google;
    expect(googleSays(g).good).toBe(true);
    expect(googleSays({ ...g, asked: [g.asked[1]!] }).says).toBe('“ita 60 days” is not in the title yet');
    expect(googleSays({ ...g, line: 'Short' }).says).toBe('The line under the title is too short');
  });
});

describe('Two people at once', () => {
  const by = { name: 'Lead Admin', you: false, since: '2026-12-30T14:04:00Z', last_word: null, may_take: true };
  function Page({ wrote, onFree }: { wrote: number | null; onFree: () => void }) {
    const writing = useWritingIn('post', 'p1', wrote, onFree);

    return writing.by ? <SomebodyWrites by={writing.by} taking={writing.taking} onTake={writing.take} /> : <p>Write here</p>;
  }

  it('reads while a colleague writes, and may take over once it is quiet', async () => {
    const writingIn = vi.fn(async (page: { take?: boolean; leave?: boolean }) => (page.take || page.leave ? { mine: true, by: null } : { mine: false, by }));
    const onFree = vi.fn();
    const { unmount } = mount(<Page wrote={null} onFree={onFree} />, { writingIn });
    expect(await screen.findByRole('heading', { name: 'Lead Admin is writing here' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Take over' }));
    expect(await screen.findByText('Write here')).toBeTruthy();
    // The page is opened anew: the colleague's last words are in it.
    expect(onFree).toHaveBeenCalledTimes(1);
    unmount();
    expect(writingIn.mock.lastCall?.[0]).toMatchObject({ kind: 'post', id: 'p1', leave: true });
  });

  it('is the same window after it is loaded again, and never lends its name to a second one', async () => {
    const writingIn = vi.fn(async (_: { window: string }) => ({ mine: true, by: null }));
    mount(<Page wrote={null} onFree={vi.fn()} />, { writingIn });
    await waitFor(() => expect(writingIn).toHaveBeenCalled());
    const name = writingIn.mock.calls[0]![0].window;
    expect(Object.values({ ...sessionStorage })).not.toContain(name);
    window.dispatchEvent(new Event('pagehide'));
    expect(Object.values({ ...sessionStorage })).toContain(name);
    // Back from the browser's own memory: it is open again, so nothing lies about.
    window.dispatchEvent(new Event('pageshow'));
    expect(Object.values({ ...sessionStorage })).not.toContain(name);
  });

  it('keeps nobody from writing when it cannot be asked', async () => {
    const writingIn = vi.fn(async () => { throw new Error('No connection'); });
    mount(<Page wrote={null} onFree={vi.fn()} />, { writingIn });
    await waitFor(() => expect(writingIn).toHaveBeenCalled());
    expect(screen.getByText('Write here')).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });

  it('says what changed since, and brings the earlier words back', () => {
    const onBring = vi.fn();
    mount(<EarlierBeside day="2026-12-29T21:30:00Z" by="Ada Admin" changed={[{ label: 'What it costs', how: 'changed' }]} more={2} onBring={onBring} backTo="/g/post_earlier/p1" />);
    expect(screen.getByText(/3 parts\. These are the words of .*, by Ada Admin\./)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bring these back' }));
    expect(onBring).toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Keep today’s' }).getAttribute('href')).toBe('/g/post_earlier/p1');
  });
});

describe('Other words in place of a sentence', () => {
  it('leaves the rest as it was', () => {
    expect(swapSentence('<p>It is quick. You will get it &amp; more.</p>', 'You will get it & more.', 'The <government> decides.')).toBe('<p>It is quick. The &lt;government&gt; decides.</p>');
    expect(swapSentence('<p>Quick.</p><p>You will get it.</p>', 'You will get it.', null)).toBe('<p>Quick.</p>');
    expect(swapSentence('A & B. You will get it.', 'You will get it.', 'Maybe & maybe.')).toBe('A & B. Maybe & maybe.');
    expect(swapSentence('<p>You <b>will</b> get it.</p>', 'You will get it.', 'x')).toBeNull();
  });
});

describe('How Google shows it', () => {
  it('keeps the two lines one after the other, and leads to the assistant with the ask', async () => {
    answers = { 'GET everyday/posts/p1/before': { before: BEFORE() }, 'GET blog/posts/p1/document/fields': { values: { title: 'An invitation', meta_title: '', meta_description: '', focus_keyword: 'invitation', secondary_keywords: 'ita 60 days' }, revision: 4 }, 'PUT blog/posts/p1/document/fields/meta_title': { revision: 5 }, 'PUT blog/posts/p1/document/fields/meta_description': { revision: 6 }, 'PUT blog/posts/p1/document/fields/secondary_keywords': { revision: 7 } };
    mount(<PostGoogle uuid="p1" />);
    fireEvent.change(await screen.findByLabelText(/Title in Google/), { target: { value: 'What an Express Entry invitation asks of you' } });
    expect(screen.getByText('44 of about 60 letters')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(calls('PUT')).toHaveLength(2));
    expect(calls('PUT').map(([p, b]) => [p, (b as { revision: number }).revision])).toEqual([['blog/posts/p1/document/fields/meta_title', 4], ['blog/posts/p1/document/fields/meta_description', 5]]);
    expect(screen.getByRole('link', { name: 'Add it ita 60 days' }).getAttribute('href')).toContain('/g/post_ask/p1|Say “ita 60 days”');
    fireEvent.change(await screen.findByLabelText('Something else they type'), { target: { value: 'police certificate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep these words' }));
    await waitFor(() => expect(calls('PUT')[2]).toEqual(['blog/posts/p1/document/fields/secondary_keywords', { value: 'ita 60 days, police certificate', revision: 4 }]));
  });
});
