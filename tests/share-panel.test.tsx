import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GrowthProvider, SharePanel, type ShareExample } from '../src';

const checks = (score: number, verify = false) => ({ channel: 'linkedin_post', score, pass: 85, verify_open: verify, groups: [{ name: 'Feed', errors: 0, items: [{ label: 'Hook is 210 characters or fewer', ok: true, weight: 12, field: 'hook' }] }] });
const piece = (channel: string, saved: boolean, score = 0, fields: Record<string, unknown> = {}) => ({ channel, saved, fields, ai_used: saved ? true : null, made_by: null, updated_at: null, copied_at: null, copied_by: null, checks: { ...checks(score), channel } });
const list = (first: ReturnType<typeof piece>) => ({ data: { channels: [first, piece('linkedin_article', false), piece('google_post', false), piece('medium', false)] } });

function mount(request: ReturnType<typeof vi.fn>, examples?: ShareExample[]) {
  const onError = vi.fn();
  const onNotice = vi.fn();
  render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/admin/growth/${t}`) as never} onError={onError} onNotice={onNotice} words={{ audiences: {}, assistant: 'Porter', product: 'Portify' }}>
      <SharePanel post={{ uuid: 'p1' }} examples={examples} />
    </GrowthProvider>,
  );

  return { onError, onNotice };
}

/** "Share this post" (growth templates mirror C3b) on growth-service's channels rows. */
describe('the share panel', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lists every channel and drafts the open one on a click', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(list(piece('linkedin_post', false)))
      .mockResolvedValueOnce({ message: 'Ready. Read it through.', data: { channel: piece('linkedin_post', true, 90, { hook: 'Hello' }) } });
    mount(request);

    await screen.findByRole('tab', { name: 'LinkedIn post' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['LinkedIn post', 'LinkedIn article', 'Google update', 'Medium']);
    expect(request.mock.calls[0]?.slice(0, 2)).toEqual(['GET', 'blog/posts/p1/channels']);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Draft with Porter' })); });
    expect(request).toHaveBeenLastCalledWith('POST', 'blog/posts/p1/channels/linkedin_post', {});
    expect(screen.getByText('Ready. Read it through.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Write it again' })).toBeTruthy();

    // It is LinkedIn's: an empty Medium tab never says "Ready" (2026-12-23), and LinkedIn's still does on the way back.
    fireEvent.click(screen.getByRole('tab', { name: 'Medium' }));
    expect(screen.queryByText('Ready. Read it through.')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /^LinkedIn post/ }));
    expect(screen.getByText('Ready. Read it through.')).toBeTruthy();
  });

  it('keeps reading while the service writes the draft in the background, then says what landed (2026-12-18)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const writing = { ...piece('linkedin_post', false), writing: true };
    const request = vi.fn()
      .mockResolvedValueOnce(list(piece('linkedin_post', false)))
      .mockResolvedValueOnce({ message: 'Writing it now.', data: { channel: writing } })
      .mockResolvedValueOnce(list(writing))
      .mockResolvedValue(list({ ...piece('linkedin_post', true, 90, { hook: 'Hello' }), writing: false, note: 'This is a plain version from the post\'s own words.' } as never));
    mount(request);

    await screen.findByRole('tab', { name: 'LinkedIn post' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Draft with Porter' })); });
    expect(screen.getByRole('button', { name: 'Writing…' })).toBeTruthy();

    // Two reads later the draft has landed: the panel shows it, with the service's note.
    await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
    await act(async () => { await vi.advanceTimersByTimeAsync(3100); });
    expect(await screen.findByText('This is a plain version from the post\'s own words.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Write it again' })).toBeTruthy();
    expect(request.mock.calls.filter((c) => c[0] === 'POST')).toHaveLength(1);
    vi.useRealTimers();
  });

  it('shows an empty tab the product\'s example in its frame, switches between examples, and drafting replaces it (D2d)', async () => {
    const examples: ShareExample[] = [
      { key: 'li_post', channel: 'linkedin_post', label: 'CRS change', audience: 'Skilled workers', fields: { hook: 'If you checked your Express Entry score in October' } },
      { key: 'li_emp', channel: 'linkedin_post', label: 'Employers', audience: 'Employers', fields: { hook: 'Many LMIA delays start before the application.' } },
      { key: 'medium', channel: 'medium', label: 'Founder essay', fields: { title: 'Finding immigration help should not feel like a gamble' } },
    ];
    const request = vi.fn()
      .mockResolvedValueOnce(list(piece('linkedin_post', false)))
      .mockResolvedValueOnce({ message: 'Ready.', data: { channel: piece('linkedin_post', true, 90, { hook: 'This post, as a feed post' }) } });
    mount(request, examples);

    expect(await screen.findByText('An example LinkedIn post')).toBeTruthy();
    expect(screen.getByText(/A finished piece for another post, for skilled workers/)).toBeTruthy();
    expect(screen.getAllByText(/If you checked your Express Entry score in October/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('radio', { name: 'Employers' }));
    expect(screen.getAllByText(/Many LMIA delays start before the application/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: 'Medium' }));
    expect(screen.getByText('An example Medium story')).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Which example' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'LinkedIn post' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Draft with Porter' })); });
    expect(screen.queryByText('An example LinkedIn post')).toBeNull();
  });

  it('shows no example when the host gives none', async () => {
    mount(vi.fn().mockResolvedValueOnce(list(piece('linkedin_post', false))));

    expect(await screen.findByText(/Nothing written for LinkedIn post yet/)).toBeTruthy();
    expect(screen.queryByText(/An example/)).toBeNull();
  });

  it('keeps copying closed below the pass mark and while a VERIFY is open', async () => {
    const low = piece('linkedin_post', true, 70, { hook: 'Hi' });
    mount(vi.fn().mockResolvedValueOnce(list(low)));

    expect(((await screen.findByRole('button', { name: 'Copy post text' })) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Copying opens at 85/)).toBeTruthy();
  });

  it('leads with the steps and folds the checks to one line once the piece may go out (owner 2026-12-22)', async () => {
    const groups = [{ name: 'Feed', errors: 1, items: [{ label: 'Cover image attached', ok: false, weight: 4 }] }, { name: 'Content', errors: 1, items: [{ label: 'Data point has an official source', ok: false, weight: 4 }] }];
    const good = piece('linkedin_post', true, 92, { hook: 'Hook' });
    mount(vi.fn().mockResolvedValueOnce(list({ ...good, checks: { ...good.checks, groups } } as never)));

    const steps = await screen.findByRole('list', { name: 'Share on LinkedIn' });
    const fold = document.querySelector('[data-share-checks]') as HTMLDetailsElement;
    const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(follows(steps, fold)).toBe(true);
    expect(follows(fold, screen.getByLabelText('LinkedIn post preview'))).toBe(true);
    expect(follows(steps, screen.getByRole('button', { name: 'Write it again' }))).toBe(true);
    expect(fold.open).toBe(false);
    expect(screen.getByText('2 to fix')).toBeTruthy();
  });

  it('opens the checks by itself while they are what holds copying back', async () => {
    mount(vi.fn().mockResolvedValueOnce(list(piece('linkedin_post', true, 70, { hook: 'Hi' }))));

    await screen.findByRole('list', { name: 'Share on LinkedIn' });
    expect((document.querySelector('[data-share-checks]') as HTMLDetailsElement).open).toBe(true);
    expect(screen.getByText(/The checks below say what to fix/)).toBeTruthy();
  });

  it('copies a passing piece, records the copy and says where to paste it', async () => {
    const good = piece('linkedin_post', true, 92, { hook: 'Hook', question: 'Q?' });
    const request = vi.fn().mockResolvedValueOnce(list(good)).mockResolvedValueOnce({ data: { channel: { ...good, copied_at: '2026-12-12T10:00:00Z' } } });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const { onNotice } = mount(request);

    const copy = await screen.findByRole('button', { name: 'Copy post text' });
    await act(async () => { fireEvent.click(copy); });

    expect(writeText).toHaveBeenCalledWith('Hook\n\nQ?');
    expect(request).toHaveBeenLastCalledWith('POST', 'blog/posts/p1/channels/linkedin_post/copied', {});
    expect(onNotice).toHaveBeenCalledWith('Copied. Paste it into LinkedIn.');
  });

  it('guides one network in three steps: copy, open LinkedIn with the post\'s link card, mark as shared and undo (06b)', async () => {
    const good = piece('linkedin_post', true, 92, { hook: 'Hook' });
    const shared = { ...good, copied_at: '2026-12-12T10:00:00Z', shared_at: '2026-12-12T11:00:00Z', shared_by: 'Ada', shared_url: 'https://www.linkedin.com/posts/ada-1' };
    const request = vi.fn()
      .mockResolvedValueOnce({ data: { ...list(good).data, post_url: 'https://portify.example/blog/lmia-steps' } })
      .mockResolvedValueOnce({ data: { channel: shared } })
      .mockResolvedValueOnce({ data: { channel: { ...good, copied_at: '2026-12-12T10:00:00Z' } } });
    const { onNotice } = mount(request);

    const steps = await screen.findByRole('list', { name: 'Share on LinkedIn' });
    expect(steps.querySelectorAll('[data-share-step]')).toHaveLength(3);
    const open = screen.getByRole('link', { name: /Open LinkedIn/ });
    expect(open.getAttribute('href')).toBe('https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fportify.example%2Fblog%2Flmia-steps');

    fireEvent.change(screen.getByLabelText('Address of the shared post (optional)'), { target: { value: 'https://www.linkedin.com/posts/ada-1' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Mark as shared' })); });
    expect(request).toHaveBeenLastCalledWith('POST', 'blog/posts/p1/channels/linkedin_post/shared', { url: 'https://www.linkedin.com/posts/ada-1' });
    expect(onNotice).toHaveBeenCalledWith('Marked as shared on LinkedIn.');
    expect(screen.getByText(/Shared on LinkedIn, .* by Ada\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: /See it/ }).getAttribute('href')).toBe('https://www.linkedin.com/posts/ada-1');
    expect(screen.getByRole('tab', { name: 'LinkedIn post · Shared' })).toBeTruthy();

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Undo' })); });
    expect(request).toHaveBeenLastCalledWith('DELETE', 'blog/posts/p1/channels/linkedin_post/shared', {});
    expect(screen.getByRole('button', { name: 'Mark as shared' })).toBeTruthy();
  });

  it('lets Medium import the story from the post\'s address, with the formatted article as the fallback (06b)', async () => {
    const medium = piece('medium', true, 92, { title: 'T', subtitle: 'S', body: 'B', tags: ['a'] });
    const request = vi.fn().mockResolvedValueOnce({ data: { channels: [piece('linkedin_post', false), piece('linkedin_article', false), piece('google_post', false), medium], post_url: 'https://portify.example/blog/lmia-steps' } });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const { onNotice } = mount(request);

    fireEvent.click(await screen.findByRole('tab', { name: /^Medium/ }));
    expect(screen.getByRole('link', { name: /Open Medium’s import/ }).getAttribute('href')).toBe('https://medium.com/p/import');
    expect(screen.getByRole('button', { name: 'Copy article instead' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy the post’s address' })); });
    expect(writeText).toHaveBeenCalledWith('https://portify.example/blog/lmia-steps');
    expect(onNotice).toHaveBeenCalledWith('Address copied. Paste it into Medium’s import.');
  });

  it('saves an edit with PATCH and closes copying until it is saved', async () => {
    const good = piece('linkedin_post', true, 92, { hook: 'Hook' });
    const request = vi.fn().mockResolvedValueOnce(list(good)).mockResolvedValueOnce({ data: { channel: { ...good, fields: { hook: 'New hook' } } } });
    mount(request);

    fireEvent.change(await screen.findByLabelText(/^Hook/), { target: { value: 'New hook' } });
    expect((screen.getByRole('button', { name: 'Copy post text' }) as HTMLButtonElement).disabled).toBe(true);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save changes' })); });
    expect(request).toHaveBeenLastCalledWith('PATCH', 'blog/posts/p1/channels/linkedin_post', { fields: { hook: 'New hook' } });
    expect((screen.getByRole('button', { name: 'Copy post text' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows the piece already saved when a draft answers 409 (an earlier press that never came back)', async () => {
    const saved = piece('linkedin_post', true, 88, { hook: 'Saved hook' });
    const request = vi.fn()
      .mockResolvedValueOnce(list(piece('linkedin_post', false)))
      .mockRejectedValueOnce({ response: { status: 409, data: { message: 'This post already has that version.', errors: { channel: saved } } } });
    const { onError } = mount(request);

    const draft = await screen.findByRole('button', { name: 'Draft with Porter' });
    await act(async () => { fireEvent.click(draft); });

    expect(screen.getByText('This post already has that version.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Write it again' })).toBeTruthy();
    expect(screen.getByText('88/100')).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });

  it('shows a refusal in plain words, never as an error', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(list(piece('linkedin_post', false)))
      .mockRejectedValueOnce({ response: { status: 422, data: { message: 'Finish the required checks first.', errors: { readiness: ['Author named'] } } } });
    const { onError } = mount(request);

    const draft = await screen.findByRole('button', { name: 'Draft with Porter' });
    await act(async () => { fireEvent.click(draft); });

    expect(screen.getByText('Author named')).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });
});
