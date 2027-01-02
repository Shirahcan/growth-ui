import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BringList, EverydayProvider, GroupPage, GrowthProvider, EverydayPeople as PeoplePage, LastQuestion, ListPage, ListsPage, PersonPage, type EverydayHost } from '../src';
import { listCsv } from '../src/audience/listFile';

const P = (over = {}) => ({ uuid: 'p1', email: 'ada@example.com', name: 'Ada', audience: 'applicants', state: 'gets', basis: 'express_double_opt_in', at: '2026-11-12T15:20:00Z', came: { source: 'landing:x', kind: 'page', title: 'The checklist' }, ...over });
const COUNTS = { gets: 1240, groups: { applicants: 860 }, untold: 0, waiting: 38, stopped: 0 };
const L = (over = {}) => ({ uuid: 'l1', name: 'Clients of 2024', note: null, came: 'brought', at: '2026-11-12T09:00:00Z', people: 236, gets: 151, asking_now: false, said_yes: 151, waiting: 67, said_no: 18, ask_again: { people: 18, first: '2027-01-31' }, asked_again: 0, page: null, asking: null, ...over });
const LETTER = { letter: { subject: 'May we still write to you?', html: '<p>Hello</p>', text: 'Hello', from: 'Portify' } };

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
const go = vi.fn();
const onError = vi.fn();
const onNotice = vi.fn();
const refuse = (message: string) => Object.assign(new Error(message), { status: 422, response: { status: 422, data: { message, errors: { x: [message] } } } });

function mount(ui: React.ReactNode, host: Partial<EverydayHost> = {}, describeAudience?: unknown) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={onError} onNotice={onNotice} describeAudience={describeAudience as never} words={{ assistant: 'Porter', audiences: { applicants: 'Moving to Canada' }, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer: null, ...host }}>{ui}</EverydayProvider>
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
    // The longest match answers, so a list's own page is not answered by the page of all lists.
    const key = Object.keys(answers).filter((k) => `${method} ${path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) throw new Error(`No answer for ${method} ${path}`);
    const said = answers[key];
    if (said instanceof Error) throw said;

    return { success: true, data: said };
  });
});

describe('People', () => {
  it('says how many get our emails, who each one is, and finds more', async () => {
    answers['GET everyday/people'] = { counts: COUNTS, people: [P(), P({ uuid: 'p2', email: 'mei@example.com', name: null, state: 'waiting' })], meta: { current_page: 1, last_page: 2, total: 1240 } };
    mount(<PeoplePage />);
    expect(await screen.findByRole('heading', { name: '1,240 people get our emails' })).toBeTruthy();
    expect(screen.getByText(/Asked with “The checklist”, 12 November/)).toBeTruthy();
    expect(screen.getByText(/Nothing is sent until then/)).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /Stopped/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Not answered yet, 38' }));
    await waitFor(() => expect(calls('GET').some(([p]) => p === 'everyday/people?who=waiting')).toBe(true));
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(calls('GET').some(([p]) => p === 'everyday/people?who=waiting&page=2')).toBe(true));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull());
  });

  it('asks for a reason before it stops somebody, and never offers it twice', async () => {
    answers['GET everyday/people'] = { counts: COUNTS, people: [P(), P({ uuid: 'p3', email: 'no@example.com', state: 'stopped' })], meta: { current_page: 1, last_page: 1, total: 2 } };
    answers['POST audience/subscribers/p1/suppress'] = {};
    mount(<PeoplePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'More for: no@example.com' }));
    expect(await screen.findByRole('menuitem', { name: 'Copy the proof' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Stop our emails to them' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More for: no@example.com' }));
    fireEvent.click(screen.getByRole('button', { name: 'More for: ada@example.com' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Stop our emails to them' }));
    const stop = await screen.findByRole('button', { name: 'Stop them' });
    expect((stop as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Why/), { target: { value: 'asked on the phone' } });
    fireEvent.click(stop);
    await waitFor(() => expect(calls('POST')).toEqual([['audience/subscribers/p1/suppress', { detail: 'asked on the phone' }]]));
  });

  it('says why people stopped, in their own answer', async () => {
    answers['GET everyday/people'] = { counts: { ...COUNTS, stopped: 12 }, people: [P()], meta: { current_page: 1, last_page: 1, total: 1 } };
    answers['GET everyday/people?who=stopped'] = { ...(answers['GET everyday/people'] as object), why: { said: { too_often: 3, never_signed_up: 1 }, silent: 8 } };
    const all = mount(<PeoplePage />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Stopped, 12' }));
    expect(await screen.findByText('The emails came too often: 3')).toBeTruthy();
    expect(screen.getByText(/8 did not say\. Look where those who never signed up came from/)).toBeTruthy();
    all.unmount();

    answers['GET everyday/people/p1'] = { person: { ...P({ state: 'stopped' }), why: { basis: null, may: false, since: null, until: null, words: null }, stopped: { reason: 'unsubscribed', at: null, detail: null, everywhere: false, said: 'too_often', note: 'Every day!' }, changes: [], chose: { often: null, topics: [], paused_until: null }, lists: [], sent: [] } };
    mount(<PersonPage uuid="p1" />);
    expect(await screen.findByText(/They told us why: The emails came too often\. “Every day!” Only they/)).toBeTruthy();
  });

  it('shows the people of one list, and an empty beginning', async () => {
    answers['GET everyday/people?list=l1'] = { counts: COUNTS, people: [P()], meta: { current_page: 1, last_page: 1, total: 1 } };
    const one = mount(<PeoplePage from={{ list: 'l1', name: 'Clients of 2024' }} />);
    expect(await screen.findByRole('heading', { name: '1 person on “Clients of 2024”' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Show everybody' })).toBeTruthy();
    one.unmount();
    answers['GET everyday/people'] = { counts: { gets: 0, groups: {}, untold: 0, waiting: 0, stopped: 0 }, people: [], meta: { current_page: 1, last_page: 1, total: 0 } };
    mount(<PeoplePage />);
    expect(await screen.findByRole('heading', { name: 'Nobody yet' })).toBeTruthy();
  });

  it('tells about one person why we may write, what they got, and what the product knows', async () => {
    answers['GET everyday/people/p1'] = { person: { ...P(), why: { basis: 'implied_purchase', may: true, since: null, until: '2027-06-01', words: null }, stopped: null, changes: [{ at: '2026-11-12T15:20:00Z', event: 'given', basis: null, source: 'import' }], chose: { often: 'every_update', topics: ['a'], paused_until: null }, lists: [{ uuid: 'l1', name: 'Clients of 2024' }], sent: [{ what: 'newsletter', title: 'December', ref: 'c1', at: '2026-12-28T09:00:00Z', opened: true, pressed: false }, { what: 'asked', title: null, ref: null, at: null, opened: false, pressed: false }] } };
    answers['GET settings/audience'] = { audience: { topics: [{ key: 'a', label: 'Study permits' }] } };
    answers['GET everyday/question'] = LETTER;
    answers['DELETE audience/lists/l1/members/p1'] = {};
    const withUs = vi.fn(async () => ({ name: 'Ada Okafor', says: 'Has an account', rows: [{ name: 'Study permit', says: 'A case', to: '/c/1' }] }));
    mount(<PersonPage uuid="p1" />, { people: { withUs } });
    expect(await screen.findByText(/They paid for something/)).toBeTruthy();
    expect(screen.getByText(/It ends on 1 June 2027, unless they say yes/)).toBeTruthy();
    expect(await screen.findByText('Study permits')).toBeTruthy();
    expect(await screen.findByText('Ada Okafor')).toBeTruthy();
    expect(withUs).toHaveBeenCalledWith('ada@example.com');
    expect(screen.getByRole('link', { name: 'See it December' }).getAttribute('href')).toBe('/g/newsletter_letter/c1');
    fireEvent.click(screen.getByRole('button', { name: /See it The question/ }));
    expect(await screen.findByText('May we still write to you?')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Go back' }));
    fireEvent.click(screen.getByRole('button', { name: 'Take them off Clients of 2024' }));
    await waitFor(() => expect(calls('DELETE')).toHaveLength(1));
  });
});

describe('Lists and groups', () => {
  it('shows how a list stands, and whom we may ask again', async () => {
    answers['GET everyday/lists/l1'] = { list: L() };
    answers['POST audience/lists/l1/members'] = { added: 1, already: 0, not_found: ['new@example.com'] };
    mount(<ListPage uuid="l1" />);
    expect(await screen.findByRole('heading', { name: '151 of 236 said yes' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ask them again' }).getAttribute('href')).toBe('/g/list_again/l1');
    expect(screen.getByRole('link', { name: 'Write to the 151' }).getAttribute('href')).toBe('/g/write_to/list:l1|Clients of 2024');
    fireEvent.click(screen.getByRole('button', { name: 'Add people' }));
    fireEvent.change(await screen.findByLabelText(/Email addresses/), { target: { value: 'ada@example.com\nnew@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add the 2' }));
    expect(await screen.findByRole('heading', { name: '1 address is not with us yet' })).toBeTruthy();
  });

  it('shows how far the asking is, and stops it', async () => {
    answers['GET everyday/lists/l1'] = { list: L({ waiting: 85, said_yes: 151, asking: { ref: 'i1', state: 'going', held: 'The postal address is not set.', asked: 60, left: 176, a_day: 100, began: null, deletes_after_days: 30, deletes_on: null, deleted: 0 } }) };
    answers['POST audience/imports/i1/stop'] = {};
    mount(<ListPage uuid="l1" />);
    expect(await screen.findByText('60 of 236 have left. The rest go within 2 days.')).toBeTruthy();
    expect(screen.getByText('The postal address is not set.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Ask them again' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop asking' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Stop asking' }));
    await waitFor(() => expect(calls('POST')[0]?.[0]).toBe('audience/imports/i1/stop'));
  });

  it('deletes a list and says its people stay', async () => {
    answers['GET everyday/lists'] = { lists: [L()] };
    answers['GET audience/segments'] = { segments: [{ uuid: 'g1', name: 'Employers', description: null, definition: {}, reach: null, updated_at: null }] };
    answers['DELETE audience/lists/l1'] = {};
    mount(<ListsPage />);
    expect(await screen.findByText('I cannot count them just now')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'More for: Clients of 2024' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete the list' }));
    expect(await screen.findByText(/The 236 people stay/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete the list' }));
    await waitFor(() => expect(calls('DELETE')).toHaveLength(1));
  });

  it('finds a group by words, counts it, and keeps the words with it', async () => {
    answers['POST audience/estimate'] = { reach: 41, left_out: [] };
    answers['POST audience/segments'] = { segment: { uuid: 'g2' } };
    const describe = vi.fn(async () => ({ target: { mode: 'specific', include: [{ type: 'segment', segment: 'employers', name: 'Employers' }], exclude: [] }, unresolved: [] }));
    mount(<GroupPage />, {}, describe);
    fireEvent.change(await screen.findByLabelText(/Its name/), { target: { value: 'Employers' } });
    fireEvent.change(screen.getByLabelText(/in your words/), { target: { value: 'Employers of ours' } });
    expect((screen.getByRole('button', { name: 'Keep the group' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Find them' }));
    expect(await screen.findByText('41 people today')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep the group' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/lists'));
    expect(calls('POST').at(-1)).toEqual(['audience/segments', { name: 'Employers', description: 'Employers of ours', definition: { target: { mode: 'specific', include: [{ type: 'segment', segment: 'employers', label: 'Employers' }], exclude: [] } } }]);
  });

  it('keeps a cell that looks like a formula as words', () => {
    expect(listCsv({ name: 'x', total: 1, complete: true, rows: [{ email: '=cmd()@x.co', status: 'a"b' }] }).split('\r\n')[1]).toBe('"\'=cmd()@x.co","a""b","","",""');
  });
});

describe('Bringing a list', () => {
  it('goes through its four steps, names the lines to look at, and asks only on the last press', async () => {
    answers['POST audience/imports/preview'] = { counts: { can_ask: 1, already_subscribed: 0, suppressed: 0, duplicates: 0, invalid_email: 1, no_consent: 0 }, reasons: {}, incomplete: [{ row: 1, why: 'address' }] };
    answers['POST audience/imports'] = { import: { uuid: 'i1' } };
    answers['POST audience/imports/i1/rows'] = {};
    answers['POST audience/imports/i1/start'] = { import: { uuid: 'i1', imported_count: 1, list_uuid: 'l9' } };
    mount(<BringList />);
    // A name and a birthday are never taken for the day somebody paid.
    const file = new File(['Email,Last name,Birthday,Paid on\nada@example.com,Ada,1990-01-01,2025-06-01\n\nnope,Al,1991-01-01,2025-06-01\n'], 'clients.csv', { type: 'text/csv' });
    fireEvent.change(await screen.findByLabelText(/The file/), { target: { files: [file] } });
    expect(await screen.findByText(/2 lines with people/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    const on = await screen.findByRole('button', { name: 'Go on' });
    expect((on as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'All of them paid' }));
    expect((screen.getByLabelText(/Day they paid/) as HTMLSelectElement).value).toBe('Paid on');
    fireEvent.change(screen.getByLabelText('Who they are'), { target: { value: 'applicants' } });
    fireEvent.click(on);
    expect((screen.getByRole('radio', { name: /yes in writing/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(await screen.findByRole('radio', { name: /They paid or asked/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Look who we may ask' }));
    expect(await screen.findByRole('heading', { name: 'We may ask 1 of 2' })).toBeTruthy();
    expect(screen.getByText('Line 4')).toBeTruthy();
    expect(calls('POST')).toEqual([['audience/imports/preview', expect.objectContaining({ rows: [{ email: 'ada@example.com', name: 'Ada', type: 'purchase', date: '2025-06-01', audience: 'applicants' }, expect.anything()] })]]);
    fireEvent.click(screen.getByRole('button', { name: 'Ask this person' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/list/l9'));
  });
});

describe('The last question', () => {
  it('shows it as it arrives, asks everybody whose permission ends, or lets it end', async () => {
    answers['GET everyday/ending'] = { ending: { people: 18, first: '2027-01-31', last: '2027-01-31', lists: [{ uuid: 'l1', name: 'Clients of 2024', people: 18 }] } };
    answers['GET everyday/question?last=1'] = LETTER;
    answers['POST everyday/ending/ask'] = { people: 18 };
    mount(<LastQuestion />, { people: { changeQuestion: async (last) => `/words/${last}` } });
    expect(await screen.findByText('May we still write to you?')).toBeTruthy();
    expect((await screen.findByRole('link', { name: 'Change these words' })).getAttribute('href')).toBe('/words/true');
    expect(screen.getByRole('button', { name: 'Let it end' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ask the 18' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/week'));
  });

  it('says why the question cannot be shown, and stays when asking is refused', async () => {
    answers['GET everyday/lists/l1'] = { list: L() };
    answers['GET everyday/question?last=1'] = refuse('The words of this email are not set yet.');
    answers['POST everyday/lists/l1/ask-again'] = refuse('Sending is switched off.');
    mount(<LastQuestion list="l1" />);
    expect(await screen.findByText('The words of this email are not set yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ask the 18' }));
    expect(await screen.findByText('Sending is switched off.')).toBeTruthy();
    expect(go).not.toHaveBeenCalled();
  });
});
