import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EverydayMakeTemplate, EverydayProvider, GrowthProvider, PickTemplate, SeeTemplate, TemplatesHome } from '../src';

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
let go: ReturnType<typeof vi.fn>;
let onNotice: ReturnType<typeof vi.fn>;

function mount(ui: React.ReactNode, channels = true) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={vi.fn()} onNotice={onNotice} words={{ assistant: 'Porter', audiences: {}, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer: null, templates: { channels } }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}
const calls = (method: string, path: string) => request.mock.calls.filter(([m, p]) => m === method && p === path);

const T = (key: string, over: object = {}) => ({ key, kind: 'post', name: `Template ${key}`, version: 1, status: 'active', parts: 4, used: 0, ...over });
const ACTIVE = [T('draw', { used: 31, library: { description: 'A new draw.', examples_as_of: '2026-11-22' } }), T('fee'), T('week', { kind: 'email' }), T('list', { kind: 'page', used: undefined }), T('li', { kind: 'linkedin_post' })];

beforeEach(() => {
  go = vi.fn();
  onNotice = vi.fn();
  answers = {
    'GET layouts': { layouts: ACTIVE },
    'GET layouts?status=retired': { layouts: [T('old', { status: 'retired', used: 3, updated_at: '2026-12-01T10:00:00Z' })] },
    'GET layouts/': { preview: { kind: 'post', html: '<p>Words</p>' } },
    'POST layouts/draw/retire': {}, 'POST layouts/old/restore': {},
    'POST layouts': { layout: T('new') },
    'POST layouts/from-post/p1': { layout: T('from') },
    'POST blog/posts': { post: { uuid: 'np' } },
    'GET blog/posts': { posts: [{ uuid: 'p1', title: '500 were invited', live: true }] },
  };
  request = vi.fn(async (method: string, path: string) => {
    const key = Object.keys(answers).filter((k) => `${method} ${path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (key === undefined) throw new Error(`No answer for ${method} ${path}`);

    return { success: true, data: answers[key] };
  });
});

describe('The templates', () => {
  it('shows each kind with its number, and puts one away', async () => {
    mount(<TemplatesHome />);
    expect(await screen.findByText('Template draw')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Newsletters, 1' }));
    expect(screen.queryByText('Template draw')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'All, 5' }));

    fireEvent.click(screen.getByRole('button', { name: /Template draw/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Put it away' }));
    const win = await screen.findByRole('dialog');
    expect(within(win).getByText(/The 31 posts stay, and you can bring it back/)).toBeTruthy();
    fireEvent.click(within(win).getByRole('button', { name: 'Put it away' }));
    await waitFor(() => expect(calls('POST', 'layouts/draw/retire')).toHaveLength(1));
    expect(onNotice).toHaveBeenCalled();
  });

  it('brings one back', async () => {
    mount(<TemplatesHome />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Put away, 1' }));
    expect(screen.getByText(/What was written with them stays/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Bring it back/ }));
    await waitFor(() => expect(calls('POST', 'layouts/old/restore')).toHaveLength(1));
  });

  it('leaves the LinkedIn ones out where they are not used', async () => {
    mount(<TemplatesHome />, false);
    expect(await screen.findByRole('radio', { name: 'All, 4' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /LinkedIn/ })).toBeNull();
  });

  it('shows eight first, then all with a field to find one', async () => {
    answers['GET layouts'] = { layouts: Array.from({ length: 12 }, (_, i) => T(`t${i}`)) };
    mount(<TemplatesHome />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show all 12' }));
    expect(screen.getByText('Template t11')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 't11' } });
    expect(screen.queryByText('Template t2')).toBeNull();
  });
});

describe('One template', () => {
  it('starts nothing until it is pressed, and says when its numbers were right', async () => {
    mount(<SeeTemplate templateKey="draw" />);
    expect(await screen.findByText(/Used by 31 posts/)).toBeTruthy();
    expect(screen.getByText(/right on 22 November 2026/)).toBeTruthy();
    expect(calls('POST', 'blog/posts')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /Write with it/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/post/np'));
    expect(calls('POST', 'blog/posts')[0]?.[2]).toEqual({ layout_key: 'draw' });
    fireEvent.click(screen.getByRole('button', { name: /next template/ }));
    expect(go).toHaveBeenLastCalledWith('/g/template/fee');
  });

  it('that is put away can only come back', async () => {
    mount(<SeeTemplate templateKey="old" />);
    expect(await screen.findByRole('button', { name: 'Bring it back' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Write with it/ })).toBeNull();
  });

  it('that does not exist says so', async () => {
    mount(<SeeTemplate templateKey="gone" />);
    expect(await screen.findByText('This template is not here')).toBeTruthy();
  });
});

describe('Making one', () => {
  it('copies the one it was asked from', async () => {
    mount(<EverydayMakeTemplate from={{ copy: 'week' }} />);
    expect(await screen.findByDisplayValue('Template week, a copy')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    await waitFor(() => expect(calls('POST', 'layouts')[0]?.[2]).toEqual({ name: 'Template week, a copy', kind: 'email', from: 'week' }));
    expect(go).toHaveBeenCalledWith('/g/template_edit/new');
  });

  it('takes something we wrote', async () => {
    mount(<EverydayMakeTemplate />);
    fireEvent.click(await screen.findByRole('radio', { name: /Something we wrote/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Take it/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Make it' }));
    await waitFor(() => expect(calls('POST', 'layouts/from-post/p1')[0]?.[2]).toEqual({ name: '500 were invited', words: 'guidance' }));
  });
});

it('A post can begin on an empty page', async () => {
  mount(<PickTemplate />);
  fireEvent.click(await screen.findByRole('button', { name: 'An empty page' }));
  await waitFor(() => expect(calls('POST', 'blog/posts')[0]?.[2]).toEqual({ empty: true }));
  expect(screen.queryByText('Template week')).toBeNull();
});
