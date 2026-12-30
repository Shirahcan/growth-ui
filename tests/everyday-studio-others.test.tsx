import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AboutEmail, AboutSignUp, AboutTemplate, BeforeItLeaves, EverydayProvider, FormOnThePage, GrowthProvider, KeepForNew, LookItOver, templateStands, useBeforeItLeaves, useLookedOver } from '../src';

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;

function mount(ui: React.ReactNode) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={vi.fn()} onNotice={vi.fn()} words={{ assistant: 'Porter', audiences: {}, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go: vi.fn(), writer: null, me: 'me@x.test' }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}
const calls = (method: string, path: string) => request.mock.calls.filter(([m, p]) => m === method && p === path);

beforeEach(() => {
  answers = {};
  request = vi.fn(async (method: string, path: string) => {
    const key = Object.keys(answers).filter((k) => `${method} ${path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) throw new Error(`No answer for ${method} ${path}`);

    return { success: true, data: answers[key] };
  });
});

const ARRIVES = (over = {}) => ({
  checks: [{ key: 'design', label: '', pass: true, blocking: true, detail: '' }, { key: 'casl_footer', label: '', pass: true, blocking: true, detail: '' }],
  links: { tried: 2, broken: ['https://x.test/gone'], unsure: [] }, pictures: [], known: { overall: 'green', at: '2026-12-30T00:00:00Z' }, ...over,
});

function Letter({ first, onChanged, onShow = vi.fn() }: { first: () => Promise<boolean>; onChanged: () => void; onShow?: () => void }) {
  return <BeforeItLeaves uuid="c1" looked={useBeforeItLeaves('c1', 0)} first={first} onChanged={onChanged} onShow={onShow} onDone={vi.fn()} />;
}

describe('A newsletter', () => {
  const about = { uuid: 'c1', details: { subject: 'December', preheader: '', signer_name: 'Ada', signer_title: 'RCIC' }, failed: false, again: vi.fn(), inWords: () => '', onFields: vi.fn(), onOrder: vi.fn(), onMore: vi.fn(), more: [], phone: false };

  it('brings a post in, and keeps the last words before one is sent to look at', async () => {
    answers = { 'GET everyday/posts-for-letters': { posts: [{ uuid: 'p1', title: '500 were invited', says: 'With 518 points.', since: '2026-12-28T10:00:00Z', nodes: [{ primitive: 'heading' }] }] }, 'POST campaigns/c1/test': {} };
    const onBring = vi.fn();
    const first = vi.fn(async () => true);
    mount(<AboutEmail {...about} record={null} first={first} onBring={onBring} />);
    expect(screen.getByText('Ada, RCIC')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bring in a post' }));
    fireEvent.click(await screen.findByRole('button', { name: /Bring it in/ }));
    expect(onBring.mock.calls[0]![0].nodes).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Send me one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send it' }));
    await waitFor(() => expect(calls('POST', 'campaigns/c1/test')[0]?.[2]).toEqual({ email: 'me@x.test' }));
    expect(first).toHaveBeenCalledOnce();
  });

  it('is only read once it has its day', () => {
    mount(<AboutEmail {...about} record="It leaves on Friday." first={vi.fn()} onBring={vi.fn()} />);
    expect(screen.getByText(/It leaves on Friday/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Change/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bring in a post' })).toBeNull();
  });

  it('says what stops it, and puts a link right only after the last words were kept', async () => {
    answers = {
      'POST campaigns/c1/document/check': { may_send: false, findings: [{ source: 'layout', severity: 'block', rule: 'layout.sample', message: '', excerpt: 'An example' }] },
      'GET everyday/campaigns/c1/arrives': { arrives: ARRIVES({ checks: [{ key: 'design', label: '', pass: false, blocking: true, detail: 'x' }] }) },
      'POST everyday/campaigns/c1/link': {},
    };
    const onChanged = vi.fn();
    const first = vi.fn(async () => true);
    mount(<Letter first={first} onChanged={onChanged} />);
    // The design's own finding is said once, not again as "Something in it is not finished".
    expect(await screen.findByText('2 things to change first.')).toBeTruthy();
    expect(screen.queryByText('Something in it is not finished')).toBeNull();
    fireEvent.change(screen.getByLabelText(/The right address/), { target: { value: 'https://x.test/here' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use it, check again' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(first.mock.invocationCallOrder[0]).toBeLessThan(request.mock.invocationCallOrder.at(-1)!);
  });
});

describe('A sign-up page', () => {
  it('says what its form asks and what a yes is to', async () => {
    answers = { 'GET landing-pages/l1': { page: { uuid: 'l1', asks: ['name'], question_label: null, button_label: 'Send it to me', consent_label: 'Send me news.', set: { after_send: null, starts_at: null, ends_at: null } } } };
    const onAfter = vi.fn();
    mount(<AboutSignUp uuid="l1" turn={0} onAfter={onAfter} onOrder={vi.fn()} more={[]} onMore={vi.fn()} phone={false} page={{ live: true, changed: true, another: null }} />);
    expect(await screen.findByText('Email and first name')).toBeTruthy();
    expect(screen.getByText(/“Send me news.”/)).toBeTruthy();
    expect(screen.getByText('People see the page from before')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /what they see after/ }));
    expect(onAfter).toHaveBeenCalled();
  });

  it('draws the form as it is asked, and leads to a page of it that is not ready', async () => {
    answers = {
      'GET landing-pages/l1': { page: { uuid: 'l1', asks: ['name'], question_label: 'When do you travel?', button_label: 'Send it to me', consent_label: 'Send me news.' } },
      'POST landing-pages/l1/document/check': { findings: [{ source: 'design', severity: 'block', rule: 'page_not_ready', message: '"Steps" is still a draft. Mark it ready.', page: 'pp1', excerpt: null }] },
    };
    const onShow = vi.fn();
    const Look = () => <LookItOver looked={useLookedOver('landing-pages/l1/document/check', 0)} title="Before it goes online" good="Good" does={null} onShow={onShow} onDo={vi.fn()} />;
    mount(<><FormOnThePage uuid="l1" waiting="Not yet" /><Look /></>);
    expect(screen.getByText('Not yet')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Send it to me' })).toBeTruthy();
    expect(screen.getByText('When do you travel?')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Show me The page Steps is not ready yet' }));
    expect(onShow.mock.calls[0]![0]).toMatchObject({ page: 'pp1', rule: 'page_not_ready' });
  });

  it('cannot go online while something stands in its way', async () => {
    answers = { 'POST landing-pages/l1/document/check': { findings: [{ source: 'design', severity: 'block', rule: 'no_form', message: 'x' }] } };
    const Look = () => <LookItOver looked={useLookedOver('landing-pages/l1/document/check', 0)} title="Before it goes online" good="Good" does="Put it online" onShow={vi.fn()} onDo={vi.fn()} />;
    mount(<Look />);
    expect(await screen.findByText('There is nowhere to sign up')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Put it online' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('A template', () => {
  it('says how often it was used, and what new ones begin with', () => {
    expect(templateStands('post', 31)).toBe('A template for posts. Used 31 times');
    expect(templateStands('email', 1)).toBe('A template for newsletters. Used once');
    expect(templateStands('page', null)).toBe('A template for sign-up pages');
    const onPart = vi.fn();
    mount(<AboutTemplate kind="post" name="Short news" used={31} retired={false} waiting={{ by: 'Ada' }} parts={[{ key: 'what', label: 'What changed', required: true }]} phone={false} onName={vi.fn()} onPart={onPart} onOrder={vi.fn()} onThrowAway={vi.fn()} />);
    expect(screen.getByText('New posts still begin with the one from before')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Show me/ }));
    expect(onPart).toHaveBeenCalledWith('what');
  });

  it('asks before it is kept for new ones', () => {
    const onKeep = vi.fn();
    mount(<KeepForNew kind="post" used={31} busy={false} onKeep={onKeep} onClose={vi.fn()} />);
    expect(screen.getByText('The 31 posts written with it stay as they are. New ones start with this.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(onKeep).toHaveBeenCalled();
  });
});
