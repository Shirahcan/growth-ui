import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { EverydayProvider, GrowthProvider, StoriesPage, StoryPage, type StoriesHost } from '../src';

const ANA = { id: 'case-1', title: 'Family for the Reis', client: 'Ana Reis', about: 'Family sponsorship', names: { full: 'Ana Reis', first: 'Ana', where: 'A client from Brazil' } };
const STORY = (over: object = {}) => ({ id: 7, words: 'They answered every question.', about: 'Family sponsorship', name_as: 'first', said_by: 'Ana', host_ref: 'case-1', ours: false, state: 'needs_yes', yes_at: null, yes_how: null, proof: null, no_at: null, added_by: 'Ada', looked_by: null, looked_at: null, posts: 0, ...over });

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
let go: ReturnType<typeof vi.fn>;
let host: { [K in keyof Required<StoriesHost>]: ReturnType<typeof vi.fn> };

function mount(ui: React.ReactNode) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={vi.fn()} onNotice={vi.fn()} words={{ assistant: 'Porter', audiences: {}, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer: null, stories: host as unknown as StoriesHost }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}
const sent = (method: string, path: string) => request.mock.calls.filter(([m, p]) => m === method && p === path).map((c) => c[2]);
const type = (name: RegExp, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });

beforeEach(() => {
  go = vi.fn();
  answers = { 'GET everyday/stories': { stories: [] }, 'POST everyday/stories': { story: STORY() }, 'GET everyday/stories/7': { story: STORY() }, 'PUT everyday/stories/7': { story: STORY() } };
  request = vi.fn(async (method: string, path: string) => ({ success: true, data: answers[`${method} ${path}`] ?? {} }));
  host = {
    find: vi.fn(async () => [ANA]), one: vi.fn(async () => ANA), uploadProof: vi.fn(async () => 'ref:a.pdf'), ask: vi.fn(async () => undefined), Asked: vi.fn(() => <p>What became of the question</p>),
    email: vi.fn(async () => ({ to: 'Ana Reis', letter: { from: 'Portify', subject: 'May we tell your story?', html: '<p>Hello Ana,</p>', text: '' } })),
  };
});

it('nothing is there until a client really said something', async () => {
  mount(<StoriesPage />);
  expect(await screen.findByRole('heading', { name: 'No story yet' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Add a story' }).getAttribute('href')).toBe('/g/story/new');
});

it('a new one is kept, its email is read, and only then the client is asked', async () => {
  mount(<StoryPage id="new" />);
  const ask = screen.getByRole('button', { name: 'Ask the client for a yes' });
  expect((ask as HTMLButtonElement).disabled).toBe(true);
  type(/Which case/, 'ana');
  fireEvent.click(await screen.findByRole('button', { name: /^Choose it.*Ana Reis/ }));
  expect((screen.getByLabelText(/The name under it/) as HTMLInputElement).value).toBe('Ana');
  expect((screen.getByLabelText(/What it was about/) as HTMLInputElement).value).toBe('Family sponsorship');
  fireEvent.click(screen.getByRole('radio', { name: 'Only where from' }));
  expect((screen.getByLabelText(/The name under it/) as HTMLInputElement).value).toBe('A client from Brazil');
  type(/What the client said/, 'They answered every question.');
  fireEvent.click(ask);
  expect(await screen.findByText('May we tell your story?')).toBeTruthy();
  expect(sent('POST', 'everyday/stories')).toEqual([{ words: 'They answered every question.', name_as: 'where', said_by: 'A client from Brazil', about: 'Family sponsorship', host_ref: 'case-1', proof: null }]);
  expect(host.ask).not.toHaveBeenCalled();
  expect(screen.queryByRole('radio', { name: 'In plain words' })).toBeNull();

  // Back on the form it is the same story, not a second one.
  fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ask the client for a yes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Send it' }));
  await waitFor(() => expect(go).toHaveBeenCalledWith('/g/stories'));
  expect(host.ask).toHaveBeenCalledWith(7);
  expect([sent('POST', 'everyday/stories').length, sent('PUT', 'everyday/stories/7').length]).toEqual([1, 1]);
});

it('a signed paper takes the place of the email, and needs no case', async () => {
  mount(<StoryPage id="new" />);
  type(/What the client said/, 'Thank you all.');
  type(/The name under it/, 'Leo');
  type(/What it was about/, 'Work permit');
  fireEvent.change(screen.getByLabelText(/Their yes in writing/), { target: { files: [new File(['x'], 'yes.pdf', { type: 'application/pdf' })] } });
  expect(await screen.findByText('Somebody else looks at it next')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Ask the client for a yes' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Keep it' }));
  await waitFor(() => expect(sent('POST', 'everyday/stories')[0]).toMatchObject({ proof: 'ref:a.pdf', host_ref: null }));
});

it('new words lose the yes that was given to the old ones', async () => {
  answers['GET everyday/stories/7'] = { story: STORY({ state: 'usable', proof: 'ref:old.pdf', yes_at: '2026-12-01T10:00:00Z', looked_by: 'Bo', looked_at: '2026-12-02T10:00:00Z', posts: 2 }) };
  mount(<StoryPage id="7" />);
  expect(await screen.findByText('Posts can show it')).toBeTruthy();
  expect(screen.getByText('What became of the question')).toBeTruthy();
  type(/What the client said/, 'Better words.');
  expect(screen.getByRole('alert').textContent).toContain('2 posts stop showing it until then.');
  fireEvent.click(screen.getByRole('button', { name: 'Keep it for later' }));
  await waitFor(() => expect(sent('PUT', 'everyday/stories/7')[0]).toMatchObject({ words: 'Better words.', proof: null }));
});

it('somebody else looks at it, and whoever wrote it down is told why they cannot', async () => {
  answers['GET everyday/stories'] = { stories: [STORY({ state: 'needs_look', yes_at: '2026-12-01T10:00:00Z' }), STORY({ id: 8, said_by: 'Leo', state: 'said_no' })] };
  request.mockImplementation(async (method: string, path: string) => {
    if (path.endsWith('/looked')) throw Object.assign(new Error('409'), { response: { status: 409, data: { message: 'You wrote it down, so somebody else of the team has to look at it.' } } });

    return { success: true, data: answers[`${method} ${path}`] ?? {} };
  });
  mount(<StoriesPage />);
  expect(await screen.findByText('They said no')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'More for: Ana, Family sponsorship' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'I looked at it' }));
  expect((await screen.findByRole('alert')).textContent).toContain('somebody else of the team');
});
