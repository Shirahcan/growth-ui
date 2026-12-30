import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EverydayProvider, GrowthProvider, StartFromFile, StartNewsletter, type FilesHost } from '../src';

let answers: Record<string, unknown>;
let request: ReturnType<typeof vi.fn>;
let go: ReturnType<typeof vi.fn>;
let files: FilesHost;
const onNotice = vi.fn();
const onError = vi.fn();

const T = (key: string, kind: string) => ({ key, kind, name: `Template ${key}`, version: 1, status: 'active', parts: 4, used: 0 });
const refusal = (message: string) => Object.assign(new Error(message), { response: { status: 422, data: { message } } });
const word = (name = 'fees.docx', bytes = 10) => new File([new Uint8Array(bytes)], name);
const calls = (method: string, path: string) => request.mock.calls.filter(([m, p]) => m === method && p === path).map((c) => c[2]);

function mount(ui: React.ReactNode, given: FilesHost | undefined = files) {
  return render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/g/${t}`) as never} onError={onError} onNotice={onNotice} words={{ assistant: 'Porter', audiences: {}, product: 'Portify' }}>
      <EverydayProvider host={{ href: (place, ref) => `/g/${place}${ref ? `/${ref}` : ''}`, go, writer: null, files: given }}>{ui}</EverydayProvider>
    </GrowthProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  go = vi.fn();
  files = { keep: vi.fn(async (f: File) => ({ id: 'f1', name: f.name })), picture: vi.fn(async () => 'https://x/cover.png'), accept: '.pdf,.docx', mostMb: 1, template: 'full-guide' };
  answers = {
    'GET layouts': { layouts: [T('guide', 'post'), T('week', 'email'), T('alert', 'email')] },
    'POST blog/posts': { post: { uuid: 'p1', fields_version: 3 } }, 'PUT blog/posts/p1/document/fields/cover': {},
    'POST campaigns': { campaign: { uuid: 'c1' } }, 'PUT campaigns/c1': {},
  };
  request = vi.fn(async (method: string, path: string) => {
    const a = answers[`${method} ${path}`];
    if (a === undefined) throw new Error(`No answer for ${method} ${path}`);
    if (a instanceof Error) throw a;

    return { success: true, data: a };
  });
});

describe('A post from a file', () => {
  it('puts the words on a page, with the picture at the top', async () => {
    mount(<StartFromFile />);
    const put = screen.getByRole('button', { name: 'Put it on a page' });
    expect((put as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/The file/), { target: { files: [word()] } });
    fireEvent.change(screen.getByLabelText(/A picture for the top/), { target: { files: [word('a.png')] } });
    fireEvent.click(put);
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/post_from_file/p1|f1|fees.docx'));
    expect(calls('POST', 'blog/posts')).toEqual([{ layout_key: 'full-guide' }]);
    expect(calls('PUT', 'blog/posts/p1/document/fields/cover')).toEqual([{ value: { url: 'https://x/cover.png' }, revision: 3 }]);
  });

  it('does not take a file that is too large', () => {
    mount(<StartFromFile />);
    fireEvent.change(screen.getByLabelText(/The file/), { target: { files: [word('big.pdf', 2 * 1024 * 1024)] } });
    expect(screen.getByRole('alert').textContent).toContain('larger than 1 MB');
    expect((screen.getByRole('button', { name: 'Put it on a page' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps the file once, however often it is tried', async () => {
    answers['POST blog/posts'] = refusal('That template is put away.');
    mount(<StartFromFile />);
    fireEvent.change(screen.getByLabelText(/The file/), { target: { files: [word()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a page' }));
    expect(await screen.findByText('That template is put away.')).toBeTruthy();
    answers['POST blog/posts'] = { post: { uuid: 'p1', fields_version: 3 } };
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a page' }));
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect(files.keep).toHaveBeenCalledTimes(1);
  });

  it('goes on without a picture that was not taken, and says so', async () => {
    files.picture = vi.fn(async () => { throw new Error('no'); });
    mount(<StartFromFile />);
    fireEvent.change(screen.getByLabelText(/The file/), { target: { files: [word()] } });
    fireEvent.change(screen.getByLabelText(/A picture for the top/), { target: { files: [word('a.png')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Put it on a page' }));
    await waitFor(() => expect(go).toHaveBeenCalled());
    expect(onNotice).toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });
});

describe('A newsletter', () => {
  it('is begun with its subject and how it looks', async () => {
    mount(<StartNewsletter template="alert" />);
    fireEvent.change(await screen.findByLabelText(/Its subject/), { target: { value: ' Your month ' } });
    expect((screen.getByLabelText(/How it looks/) as HTMLSelectElement).value).toBe('alert');
    expect(screen.queryByRole('option', { name: 'Template guide' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/newsletter/c1'));
    expect(calls('POST', 'campaigns')).toEqual([{ kind: 'regular', subject: 'Your month', layout_key: 'alert' }]);
    expect(calls('PUT', 'campaigns/c1')).toEqual([]);
  });

  it('for a list never opens before it is for that list, and is made only once', async () => {
    answers['PUT campaigns/c1'] = refusal('That list was deleted.');
    mount(<StartNewsletter forWhom={{ pick: { type: 'list', list: 'l1', label: 'Students' } }} />);
    fireEvent.change(await screen.findByLabelText(/Its subject/), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    expect(await screen.findByText('That list was deleted.')).toBeTruthy();
    expect(go).not.toHaveBeenCalled();
    answers['PUT campaigns/c1'] = {};
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/newsletter/c1'));
    expect(calls('POST', 'campaigns')).toHaveLength(1);
    expect(calls('PUT', 'campaigns/c1')[1]).toEqual({ audience: null, target: { mode: 'specific', include: [{ type: 'list', list: 'l1', label: 'Students' }], exclude: [] } });
  });

  it('takes its words from a file', async () => {
    mount(<StartNewsletter />);
    fireEvent.change(await screen.findByLabelText(/Its subject/), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('radio', { name: 'I have them in a file' }));
    expect((screen.getByRole('button', { name: 'Go on' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/The file/), { target: { files: [word()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Go on' }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/g/newsletter_from_file/c1|f1|fees.docx'));
  });
});
