import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EverydayProvider, GrowthProvider, LandingForm, MakeSignUp, NoticePage, SignUpPage, type NoticeStep, type SignUpStep } from '../src';
import { bodyOf, draftOf } from '../src/everyday/notice/types';
import { bodyOfPage, draftOfPage } from '../src/everyday/signup/types';

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const GROUPS = [{ key: 'clients', label: 'Clients' }, { key: 'employers', label: 'Employers' }];
const NOTICE = {
  uuid: 'n1', subject: 'Sign on the phone', body_html: '<p>You can now.</p>', state: 'live' as const, target: { mode: 'specific', include: [{ type: 'segment', segment: 'clients', label: 'Clients' }], exclude: [] },
  presentation: { surfaces: ['banner'], theme: 'feature', channels: {}, cta_label: 'See how', cta_url: '/client/documents' } as Record<string, unknown>, scheduled_at: null as string | null, published_at: inDays(-1), expires_at: inDays(9), ended_at: null, recipients_total: 184,
};
const PAGE = {
  uuid: 's1', slug: 'checklist', name: 'The checklist', headline: 'The checklist', intro: '14 papers.', question_label: null, asks: null, button_label: 'Send it to me', consent_label: 'Send me the news.', audience: 'applicants', tags: ['study'],
  deliverable_kind: 'file' as const, deliverable_media_id: null, has_file: true, booking_url: null, creates_lead: false, status: 'draft' as const, search_exposure: 'search' as const, layout: 'form' as const, has_design: false, public_url: null, signups: 0, confirmed: 0, updated_at: null,
};
const READ = {
  uuid: 's1', title: 'The checklist', headline: 'The checklist', status: 'live', since: '2026-12-01T09:00:00Z', address: 'https://x.test/go/checklist', slug: 'checklist', found: 'search', designed: false, gives: 'file',
  month: { came: 214, left: 39, yes: 28, clients: 1 }, waiting: 11, ask_again_days: 3, list: 'l1', people: 28, links: [{ uuid: 'k1', word: 'card', address: 'https://x.test/go/card', where: 'On our card', keyword: null, people: 9 }],
};

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
const go = vi.fn();
const onError = vi.fn();
const uploadFile = vi.fn(async () => undefined);
const numbers = vi.fn(async () => ({ should: 184, saw: 141, pressed: 52, said: null }));
const refusal = (message: string) => Object.assign(new Error(message), { response: { status: 422, data: { message } } });

beforeEach(() => {
  vi.clearAllMocks();
  answers = { 'GET audience/platform-groups': { groups: [{ key: 'clients', label: 'Clients', count: 184 }, { key: 'employers', label: 'Employers', count: 34 }] }, 'POST announcements/estimate': { reach: 184 }, 'GET landing-pages': { base_url: 'https://x.test/go', pages: [] } };
  request = vi.fn(async (method: string, path: string) => {
    const key = Object.keys(answers).filter((k) => `${method} ${path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) throw new Error(`No answer for ${method} ${path}`);
    const a = answers[key];
    if (a instanceof Error) throw a;

    return { data: a };
  });
});

const mount = (ui: React.ReactNode) => render(
  <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={onError} words={{ assistant: 'Porter', audiences: { applicants: 'Moving to Canada', employers: 'Employers' }, product: 'Portify' }}>
    <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer: null, notices: { groups: GROUPS, numbers }, signUp: { consent: 'Send me the news.', mostMb: 20, design: true, uploadFile, emails: async () => [{ when: 'At once', subject: 'Is it you?', from: 'Portify', html: '<p>x</p>', text: 'x' }] } }}>{ui}</EverydayProvider>
  </GrowthProvider>,
);
function Notice({ uuid, from }: { uuid: string | null; from: NoticeStep | null }) {
  const [step, setStep] = useState(from);

  return <NoticePage uuid={uuid} step={step} onStep={setStep} />;
}
function SignUp({ uuid, from }: { uuid: string | null; from: SignUpStep }) {
  const [step, setStep] = useState(from);

  return <MakeSignUp uuid={uuid} step={step} onStep={setStep} />;
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const sent = (method: string, path: string) => request.mock.calls.find((c) => c[0] === method && c[1] === path)?.[2];

describe('a notice', () => {
  it('is written in three steps and shown; everybody is every group together', async () => {
    answers['POST announcements'] = { announcement: { ...NOTICE, uuid: 'n9' } };
    answers['POST announcements/n9/publish'] = {};
    mount(<Notice uuid={null} from="who" />);
    expect(await screen.findByRole('radio', { name: 'Everybody, 218' })).toBeTruthy();
    await screen.findByText('184 people see it.');
    press('Go on');
    press('Go on');
    expect(screen.getByText('Write a title.')).toBeTruthy();
    expect(screen.getByText('Choose where it shows.')).toBeTruthy();
    type(/^Title/, 'Closed on Friday');
    type(/^Message/, 'We are back on Monday.');
    fireEvent.click(screen.getByRole('radio', { name: /They must say they read it/ }));
    press('Go on');
    await screen.findByText(/This is what 184 people see/);
    press('Show it');
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/notice/n9'));
    const body = sent('POST', 'announcements') as { target: { include: { segment: string }[] }; presentation: object; expires_at: string };
    expect(body.target.include.map((p) => p.segment)).toEqual(['clients', 'employers']);
    expect(body.presentation).toMatchObject({ surfaces: ['banner'], requires_ack: true });
    expect(new Date(body.expires_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('goes on with the one it kept when showing it is refused', async () => {
    answers['GET announcements/n1'] = { announcement: { ...NOTICE, state: 'draft' } };
    answers['PUT announcements/n1'] = { announcement: NOTICE };
    answers['POST announcements/n1/publish'] = refusal('Nobody would see it.');
    mount(<Notice uuid="n1" from="last" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show it' }));
    expect(await screen.findByText('Nobody would see it.')).toBeTruthy();
    expect(request.mock.calls.some((c) => c[0] === 'POST' && c[1] === 'announcements')).toBe(false);
  });

  it('says what became of it, and stops showing it only after a question', async () => {
    answers['GET announcements/n1'] = { announcement: NOTICE };
    answers['POST announcements/n1/end'] = {};
    mount(<Notice uuid="n1" from={null} />);
    expect(await screen.findByText('141')).toBeTruthy();
    press('Stop showing it');
    const win = await screen.findByRole('dialog');
    expect(within(win).getByText(/43 people have not seen it yet/)).toBeTruthy();
    fireEvent.click(within(win).getByRole('button', { name: 'Stop showing it' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('POST', 'announcements/n1/end', {}));
  });

  it('is changed where it shows, and keeps what these choices do not name', async () => {
    answers['GET announcements/n1'] = { announcement: NOTICE };
    answers['PUT everyday/notices/n1'] = {};
    mount(<Notice uuid="n1" from={null} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change it' }));
    type(/^Title/, 'Sign with your finger');
    press('Keep it');
    await waitFor(() => expect(sent('PUT', 'everyday/notices/n1')).toMatchObject({ subject: 'Sign with your finger', cta_url: '/client/documents' }));
    const d = draftOf(NOTICE, GROUPS);
    expect(bodyOf(d, GROUPS, NOTICE.presentation).presentation).toMatchObject({ theme: 'feature', surfaces: ['banner'] });
    expect(bodyOf({ ...d, where: 'messages' }, GROUPS, NOTICE.presentation)).toMatchObject({ expires_at: null, presentation: { surfaces: [], channels: { inbox: true, email: true } } });
  });
});

describe('a sign-up page', () => {
  it('is made in three steps, its file sent after the page is kept, and opened', async () => {
    answers['POST landing-pages'] = { page: { ...PAGE, uuid: 's9' } };
    answers['POST landing-pages/s9/publish'] = {};
    mount(<SignUp uuid={null} from="gives" />);
    fireEvent.click(await screen.findByRole('radio', { name: /A file/ }));
    press('Go on');
    expect(screen.getByText('Choose the PDF they get.')).toBeTruthy();
    const file = new File(['x'], 'list.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/^The file/), { target: { files: [file] } });
    press('Go on');
    type(/^Title/, 'The study permit checklist');
    type(/^A line or two/, '14 papers.');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Country' }));
    press('Go on');
    expect((screen.getByLabelText(/^Its address/) as HTMLInputElement).value).toBe('the-study-permit-checklist');
    press('Open the page');
    expect(screen.getByText('Choose who can find it.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Everybody/ }));
    press('Open the page');
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/page/s9'));
    expect(sent('POST', 'landing-pages')).toMatchObject({ asks: ['country'], deliverable_kind: 'file', button_label: 'Send it to me', consent_label: 'Send me the news.', layout: 'form' });
    expect(uploadFile).toHaveBeenCalledWith('s9', file);
  });

  it('keeps what a page from before had, and knows a place on a list again', () => {
    const d = draftOfPage(PAGE);
    expect(d.asks).toEqual(['name']);
    expect(bodyOfPage(d, PAGE, false)).toMatchObject({ slug: 'checklist', tags: ['study'], question_label: null });
    const place = bodyOfPage({ ...d, gives: 'place' }, PAGE, false);
    expect(draftOfPage({ ...PAGE, deliverable_kind: 'none', tags: place.tags as string[], button_label: place.button_label as string })).toMatchObject({ gives: 'place', button: null, tags: ['study'] });
  });

  it('says what it brings, and makes a short link that a refusal explains', async () => {
    answers['GET everyday/pages/s1'] = { page: READ };
    answers['POST everyday/pages/s1/links'] = refusal('Another short link has this word already. Choose another word.');
    mount(<SignUpPage uuid="s1" />);
    expect(await screen.findByText('became a client')).toBeTruthy();
    expect(screen.getByText(/They get one reminder after 3 days/)).toBeTruthy();
    press('Make a short link');
    type(/^Its word/, 'Card');
    type(/^Where you use it/, 'On our card');
    press('Keep it');
    expect(await screen.findByText(/Another short link has this word/)).toBeTruthy();
    expect(sent('POST', 'everyday/pages/s1/links')).toEqual({ word: 'card', where: 'On our card' });
  });
});

describe('the form a visitor fills', () => {
  it('asks only what the page says, and the full name on a page from before', async () => {
    const submit = vi.fn(async () => ({ outcome: 'confirm' }));
    const form = { questionLabel: null, buttonLabel: 'Send it', consentLabel: 'Yes', submit };
    const { unmount } = render(<LandingForm {...form} asks={['country']} />);
    expect(screen.queryByLabelText(/name/i)).toBeNull();
    type('Email', 'ana@example.com');
    type('Country', 'Ghana');
    press('Send it');
    await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ full_name: '', country: 'Ghana' })));
    unmount();
    render(<LandingForm {...form} />);
    expect(screen.getByLabelText('Full name')).toBeTruthy();
  });
});
