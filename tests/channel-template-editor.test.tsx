import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthProvider } from '../src/GrowthProvider';
import { ChannelTemplateEditor } from '../src/templates/ChannelTemplateEditor';

/** Growth templates mirror F4 (owner 2026-12-13): a LinkedIn, Google or Medium template is edited in its own frame. */
const layout = {
  key: 'google-employers',
  kind: 'google_post',
  name: 'Google Business update: Employers',
  version: 1,
  status: 'active',
  definition: {
    key: 'google-employers', name: 'Google Business update: Employers', kind: 'google_post', allowed_formats: [], parts: [],
    library: { category: 'Google Business update', channel: { kind: 'Update', title: 'Hiring a worker from abroad?', text: 'Hiring a worker from abroad in {{city}}?\n\nCheck the LMIA wage before you post the job.', button: 'Book', link: 'https://portify.example/marketplace/intake' } },
  },
};
const checks = { channel: 'google_post', score: 92, pass: 85, verify_open: false, groups: [{ name: 'Google', errors: 0, items: [{ label: 'Has a button with a link', ok: true, weight: 10, field: 'link' }] }] };

function mount(request: ReturnType<typeof vi.fn>) {
  const notify = vi.fn();
  const onError = vi.fn();
  render(
    <GrowthProvider product="portify" request={request as never} hrefFor={(() => '#') as never} onError={onError} onNotice={notify} words={{ audiences: {}, product: 'Portify' }}>
      <ChannelTemplateEditor templateKey="google-employers" />
    </GrowthProvider>,
  );

  return { notify, onError };
}

describe('the channel template editor', () => {
  it('draws the piece in its frame with its checks, and saves edited words and its own link as the next version', async () => {
    const request = vi.fn(async (method: string, path: string) => {
      if (method === 'GET' && path === 'layouts/google-employers') return { data: { layout, checks } };
      if (method === 'PUT') return { data: { layout: { ...layout, version: 2 } } };

      throw new Error('no');
    });
    const { notify } = mount(request);

    expect(await screen.findByText('92/100')).toBeTruthy();
    // Google shows the opening before "More", as the frame draws it.
    expect(screen.getByLabelText('Google Business update preview').textContent).toContain('Hiring a worker from abroad in');

    // The template's own link is its to write (a piece made from a post takes the post's).
    const link = screen.getByLabelText(/^Button link \(https\)/) as HTMLInputElement;
    expect(link.value).toBe('https://portify.example/marketplace/intake');
    fireEvent.change(link, { target: { value: 'https://portify.example/employers' } });
    expect(screen.getByText('Save to check the changed words.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save for new pieces' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('Saved. New pieces made from this template use these words.'));
    const put = request.mock.calls.find((c) => c[0] === 'PUT') as unknown as [string, string, { definition: typeof layout.definition }];
    expect(put[1]).toBe('layouts/google-employers');
    const sent = put[2].definition;
    expect(sent.library.channel.link).toBe('https://portify.example/employers');
    expect(sent.library.channel.text).toBe(layout.definition.library.channel.text);
    expect(sent.library.category).toBe('Google Business update');
    expect(sent.parts).toEqual([]);
  });

  it('says so when the template cannot be opened, and tries again', async () => {
    let calls = 0;
    const request = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error('There is no layout with that key.');

      return { data: { layout, checks } };
    });
    mount(request);

    expect(await screen.findByText('There is no layout with that key.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('92/100')).toBeTruthy();
  });
});
