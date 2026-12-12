import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GrowthProvider } from '../src';
import { EmailCheckPanel, EmailCheckScore } from '../src/campaigns/EmailCheckPanel';

const CHECK = {
  score: 72,
  pass: 85,
  check_name: 'Email check',
  limits: { subject_max: 50, preheader_min: 40, preheader_max: 90 },
  groups: [
    { name: 'Inbox', errors: 1, items: [{ label: 'Subject 50 characters or fewer (38)', ok: true, weight: 12, field: 'subject' }, { label: 'Audience chosen', ok: false, weight: 6, field: 'audience' }] },
    { name: 'Content', errors: 0, items: [{ label: '3 to 5 tips (3)', ok: true, weight: 12, part: 'tips' }] },
  ],
};

function mount(request: ReturnType<typeof vi.fn>, onJump = vi.fn()) {
  const onError = vi.fn();
  render(
    <GrowthProvider product="portify" request={request as never} hrefFor={((t: string) => `/admin/growth/${t}`) as never} onError={onError} onNotice={vi.fn()}
      words={{ audiences: {}, assistant: 'Porter', product: 'Portify' }}>
      <EmailCheckPanel uuid="c1" onJump={onJump} />
    </GrowthProvider>,
  );

  return { onError, onJump };
}

/** The email check (growth templates mirror B2b): the reference studio's Email check beside a newsletter. */
describe('the email check panel', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the score, the template’s check name, the pass mark and the grouped checks, each opening where it is fixed', async () => {
    const request = vi.fn(async (method: string, path: string) => {
      if (method === 'GET' && path === 'campaigns/c1/document/score') return { data: CHECK };
      throw new Error(`unexpected ${method} ${path}`);
    });
    const { onJump } = mount(request);

    expect(await screen.findByText('72/100')).toBeTruthy();
    expect(screen.getByText('Email check')).toBeTruthy();
    expect(screen.getByText('The pass mark is 85.')).toBeTruthy();
    fireEvent.click(screen.getByText('Audience chosen'));
    expect(onJump).toHaveBeenCalledWith({ field: 'audience' });
  });

  it('a failed read says so and offers to try again, never a blank panel', async () => {
    const request = vi.fn(async () => {
      throw new Error('down');
    });
    const { onError } = mount(request);

    expect(await screen.findByText('Try again')).toBeTruthy();
    expect(onError).toHaveBeenCalled();
  });

  it('the chip names the check and opens the panel', () => {
    const onOpen = vi.fn();
    render(<EmailCheckScore score={90} name="Email check" onOpen={onOpen} />);

    fireEvent.click(screen.getByLabelText('Email check 90 out of 100. Open the email checks.'));
    expect(onOpen).toHaveBeenCalled();
  });
});
