import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArrivesPage, AuthorPage, AuthorsPage, BrandPage, EverydayProvider, GrowthProvider, MadeOf, OfferPage, OffersPage, ReadPageForm, ReadPages, SubjectsPage } from '../src';

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
let go: ReturnType<typeof vi.fn>;

function mount(ui: React.ReactNode) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={vi.fn()} onNotice={vi.fn()} words={{ assistant: 'Porter', audiences: { applicants: 'Moving to Canada', employers: 'Employers' }, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer: null, madeOf: { countries: [{ code: 'NG', name: 'Nigeria' }, { code: 'GH', name: 'Ghana' }], leads: [{ label: 'A consultant', kind: 'match', ref: '/marketplace/intake' }] } }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}
const sent = (method: string, path: string) => request.mock.calls.filter(([m, p]) => m === method && p === path).map((c) => c[2]);

const OFFER = (id: number, over: object = {}) => ({ id, headline: `Offer ${id}`, eyebrow: null, body: null, stage: 'awareness', variant: 'inline', category: null, category_name: null, button_label: 'Go', action_kind: 'subscribe', action_ref: null, secondary_label: null, secondary_action_kind: null, secondary_action_ref: null, active: true, posts: 44, pressed: 9, instead: 'Offer 2', ...over });
const AUTHOR = (id: number, name: string, over: object = {}) => ({ id, slug: name, name, role_line: null, bio: null, photo_url: null, photo_alt: null, profile_url: null, is_default: false, sort: 0, archived: false, posts: 12, ...over });
const PAGE = (id: number, over: object = {}) => ({ id, name: `Page ${id}`, url: 'https://www.canada.ca/a', public_url: 'https://www.canada.ca/a', audience: 'applicants', below: null, every_minutes: 360, on: true, built_in: false, kind: 'html_page', read_at: '2026-12-30T06:10:00Z', problem: null, changed_at: null, news: 2, posts: 9, ...over });
const CHECK = (key: string, over: object = {}) => ({ key, label: key, status: 'pass', says: '', fix: null, ...over });
const ARRIVES = (checks: object[], overall = 'green') => ({ domain: 'x.test', overall, checked_at: '2026-12-30T06:10:00Z', checks, settings: { complaint_rate_max_percent: 0.3, bounce_rate_max_percent: 5 } });
const BRAND = { name: 'Portify', logo_url: null, colours: { accent: '#4361EE', on_accent: '#FFFFFF', surface: null, text: null, strong: null, on_strong: null }, fonts: { heading: null, body: null }, legal: { privacy_url: null, terms_url: null }, contact: { phone: null, city: null, linkedin_url: null, instagram_url: null, review_url: null, maps_url: null }, sender: { from_name: 'Portify', from_address: 'news@x.test' }, missing: [] };

beforeEach(() => {
  go = vi.fn();
  answers = {
    'GET layouts': { layouts: [] },
    'GET everyday/offers': { offers: [OFFER(1), OFFER(2, { stage: 'decision', action_kind: 'match', action_ref: '/marketplace/intake', posts: 0, pressed: 0, instead: null })] },
    'GET blog/categories': { categories: [{ id: 1, slug: 'work', name: 'Work', description: null, audience: null, sort: 0, is_active: true, posts: 18 }, { id: 2, slug: 'study', name: 'Study', description: null, audience: null, sort: 0, is_active: true, posts: 0 }] },
    'GET landing-pages': { pages: [{ uuid: 'u', slug: 'checklist', name: 'The checklist', status: 'live' }] },
    'GET blog/authors': { authors: [AUTHOR(1, 'Ada'), AUTHOR(2, 'Bea', { posts: 0 })] },
    'GET everyday/official-pages': { on: true, read_at: '2026-12-30T06:10:00Z', pages: [PAGE(1), PAGE(2, { built_in: true }), PAGE(3, { problem: 'This page does not let itself be read' })] },
    'GET settings/radar': { radar: { enabled: true, tracked_countries: ['NG'], min_change_days: 14, post_within_hours: 120, plan_cadence_days: 14 } },
    'GET settings/audience': { audience: { subject_test_split_percent: 10, subject_test_wait_hours: 4, subject_test_min_audience: 500 } },
    'GET settings/brand': { brand: BRAND },
  };
  request = vi.fn(async (method: string, path: string) => {
    const key = Object.keys(answers).filter((k) => `${method} ${path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];

    return { success: true, data: key === undefined ? {} : answers[key] };
  });
});

const dots = async (name: string, item: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `More for: ${name}` }));
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
};

it('What our writing is made of names every part', async () => {
  answers['GET everyday/made-of'] = { made_of: { offers: { count: 3, example: 'Ask a consultant' }, stories: { count: 0, usable: 0 }, authors: 3, subjects: { count: 8, examples: ['Work', 'Family'] }, pages: 14, arrives: null } };
  mount(<MadeOf />);
  expect(await screen.findByText('3, for example “Ask a consultant”')).toBeTruthy();
  expect(screen.getByText('8, for example “Work” and “Family”')).toBeTruthy();
  expect(screen.getByText('Not looked at yet')).toBeTruthy();
});

describe('What we offer', () => {
  it('says where one stands, and what stands there without it', async () => {
    mount(<OffersPage />);
    expect(await screen.findByText(/For who only reads. Leads to our news. Under 44 posts, pressed 9 times this month/)).toBeTruthy();
    expect(screen.getByText(/Leads to a consultant. Under no post now/)).toBeTruthy();
    await dots('Offer 1', 'Delete it');
    const win = await screen.findByRole('dialog');
    expect(within(win).getByText(/44 posts show the next best one instead: “Offer 2”/)).toBeTruthy();
    fireEvent.click(within(win).getByRole('button', { name: 'Delete it' }));
    await waitFor(() => expect(sent('DELETE', 'ctas/1')).toHaveLength(1));
  });

  it('keeps one that leads to a sign-up page', async () => {
    mount(<OfferPage id="new" />);
    fireEvent.change(await screen.findByLabelText(/The words/), { target: { value: 'Get the checklist' } });
    fireEvent.change(screen.getByLabelText(/On the button/), { target: { value: 'Send it' } });
    expect((screen.getByRole('button', { name: 'Keep it' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText(/It leads to/), { target: { value: 'landing_form' } });
    expect((screen.getByRole('button', { name: 'Keep it' }) as HTMLButtonElement).disabled).toBe(true);
    await screen.findByRole('option', { name: 'The checklist' });
    fireEvent.change(screen.getByLabelText(/Which sign-up page/), { target: { value: 'checklist' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(sent('POST', 'ctas')[0]).toMatchObject({ headline: 'Get the checklist', action_kind: 'landing_form', action_ref: 'checklist', secondary_label: null, secondary_action_kind: null }));
    expect(go).toHaveBeenCalledWith('/g/offers');
  });
});

describe('Who writes, and the subjects', () => {
  it('gives the posts to somebody else before a name goes', async () => {
    mount(<AuthorPage id="1" />);
    fireEvent.click(await screen.findByRole('button', { name: /give the posts to somebody else/ }));
    const win = await screen.findByRole('dialog');
    const press = within(win).getByRole('button', { name: 'Delete it' }) as HTMLButtonElement;
    expect(press.disabled).toBe(true);
    fireEvent.change(within(win).getByRole('combobox'), { target: { value: '2' } });
    fireEvent.click(press);
    await waitFor(() => expect(sent('POST', 'everyday/authors/1/give')[0]).toEqual({ to: 2 }));
  });

  it('deletes a name no post has at once', async () => {
    mount(<AuthorsPage />);
    await dots('Bea', 'Delete it');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete it' }));
    await waitFor(() => expect(sent('DELETE', 'blog/authors/2')).toHaveLength(1));
  });

  it('gives a new subject its own address, and an older one keeps its', async () => {
    mount(<SubjectsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add a subject' }));
    fireEvent.change(await screen.findByLabelText(/Its name/), { target: { value: 'Québec, été' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(sent('POST', 'blog/categories')[0]).toMatchObject({ name: 'Québec, été', slug: 'quebec-ete' }));
    fireEvent.click(await screen.findByRole('button', { name: /^Change.*Work/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(sent('PUT', 'blog/categories/1')[0]).toEqual({ name: 'Work', description: null }));
  });
});

describe('Our name, logo and colours', () => {
  it('says when words on the colour are hard to read, and sends only what changed', async () => {
    mount(<BrandPage />);
    expect(await screen.findByText('White words on it are easy to read')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: /Main colour/ }), { target: { value: '#FFE066' } });
    expect(screen.getByText(/hard to read/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(sent('PUT', 'settings/brand')[0]).toEqual({ colours: { accent: '#FFE066' } }));
  });
});

describe('The pages that are read', () => {
  it('says which could not be read, and keeps ours from being taken out', async () => {
    mount(<ReadPages />);
    expect(await screen.findByText(/This page does not let itself be read/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Look yourself' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More for: Page 2' }));
    expect(screen.queryByRole('menuitem', { name: 'Take it out' })).toBeNull();
    expect(await screen.findByText('A waiting time changed by 14 days or more')).toBeTruthy();
  });

  it('keeps the rule, and the hours nobody touched', async () => {
    mount(<ReadPages />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
    fireEvent.change(await screen.findByLabelText(/Which countries/), { target: { value: 'GH' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(sent('PUT', 'settings/radar')[0]).toEqual({ min_change_days: 14, tracked_countries: ['NG', 'GH'] }));
  });

  it('tries a new one first, and takes it away again when one goes back', async () => {
    answers['POST watched-sources'] = { source: { id: 7 } };
    answers['POST watched-sources/7/check'] = { source: { id: 7, last_error: 'It answered 404.' } };
    mount(<ReadPageForm id="new" />);
    fireEvent.change(screen.getByLabelText(/Its address/), { target: { value: 'https://www.canada.ca/x' } });
    fireEvent.change(screen.getByLabelText(/What you call it/), { target: { value: 'Fees' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try it, then keep it' }));
    expect(await screen.findByText('It could not be read')).toBeTruthy();
    expect(go).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(sent('DELETE', 'watched-sources/7')).toHaveLength(1));
  });
});

describe('Whether our emails arrive', () => {
  it('gives the line to add when one is missing', async () => {
    answers['GET deliverability'] = ARRIVES([CHECK('spf'), CHECK('dkim'), CHECK('dmarc', { status: 'fail', fix: 'Add', record: { at: '_dmarc.x.test', line: 'v=DMARC1; p=none' } }), CHECK('complaints', { n: 1, of: 2000 }), CHECK('bounces', { n: 13, of: 828 })], 'red');
    mount(<ArrivesPage />);
    expect(await screen.findByText('Some may not')).toBeTruthy();
    expect(screen.getByText('Outlook cannot tell that it is us')).toBeTruthy();
    expect(screen.getByText('v=DMARC1; p=none')).toBeTruthy();
    expect(screen.getByText('Not reached: 13 of 828')).toBeTruthy();
    expect(screen.getByText(/More than 3 in 1,000/)).toBeTruthy();
  });

  it('says how many were not reached, even when nobody knows of how many', async () => {
    answers['GET deliverability'] = ARRIVES([CHECK('complaints', { n: 0, of: 0 }), CHECK('bounces', { n: 2, of: 0, status: 'warn' })]);
    mount(<ArrivesPage />);
    expect(await screen.findByText('Not reached: 2')).toBeTruthy();
    expect(screen.getByText('Not wanted: none counted yet')).toBeTruthy();
  });

  it('keeps the lines, and says the two halves as one number', async () => {
    answers['GET deliverability'] = ARRIVES([CHECK('spf'), CHECK('complaints', { n: 0, of: 20, few: true })]);
    answers['PUT settings/deliverability'] = ARRIVES([CHECK('spf')]);
    mount(<ArrivesPage />);
    expect(await screen.findByText('20 in 100 get one of the two, for 4 hours')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change the line' }));
    fireEvent.change(await screen.findByLabelText(/in 1,000/), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/how many of 100 try them/), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Keep them' }));
    await waitFor(() => expect(sent('PUT', 'settings/deliverability')[0]).toEqual({ complaint_rate_max_percent: 0.1, bounce_rate_max_percent: 5 }));
    expect(sent('PUT', 'settings/audience')[0]).toMatchObject({ subject_test_split_percent: 15 });
  });
});
