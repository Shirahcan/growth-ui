import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingForm } from '../src';
import { PublicLandingFrame } from '../src/public';

describe('Landing page (G8b)', () => {
  it('a paused page shows its own words instead of the form', () => {
    render(<PublicLandingFrame headline="Guide" paused notice="This offer has ended."><p>form</p></PublicLandingFrame>);
    expect(screen.getByText('This offer has ended.')).toBeTruthy();
    expect(screen.queryByText('form')).toBeNull();
  });

  it('sends the fields through the product port, consent unticked by default, and opens the thank-you page', async () => {
    const submit = vi.fn(async () => ({ outcome: 'confirm', after_send: { page: 'thanks' } }));
    const onAfterSend = vi.fn();
    render(<LandingForm questionLabel={null} buttonLabel="Send it" consentLabel="Email me updates" submit={submit} onAfterSend={onAfterSend} />);

    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send it' }));

    await waitFor(() => expect(screen.getByText('Check your inbox')).toBeTruthy());
    expect(submit).toHaveBeenCalledWith({ full_name: 'Ada', email: 'ada@example.com', answer: null, consent: false, turnstile_token: null });
    expect(onAfterSend).toHaveBeenCalledWith('thanks', 'confirm');
  });

  it('shows the refusal in words and waits for the human check', async () => {
    const submit = vi.fn(async () => { throw new Error('That email cannot receive mail.'); });
    render(<LandingForm questionLabel="Your question" buttonLabel="Send" consentLabel="ok" submit={submit} humanCheck={(onToken) => <button type="button" onClick={() => onToken('t1')}>verify</button>} />);

    const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByText('verify'));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.click(send);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('That email cannot receive mail.'));
  });

  it('the outlined look shows each label inside its field and keeps it for screen readers (mirror F2c)', () => {
    const { container } = render(<LandingForm look="outlined" questionLabel="What do you need help with?" buttonLabel="Join" consentLabel="ok" submit={vi.fn()} />);

    expect(container.querySelector('form')!.className).toContain('gr-landing-form--outlined');
    expect(screen.getByLabelText('Full name').getAttribute('placeholder')).toBe('Full name');
    expect(screen.getByLabelText('What do you need help with?').getAttribute('placeholder')).toBe('What do you need help with?');
    expect(screen.getByLabelText('What do you need help with?').getAttribute('rows')).toBe('1');
  });

  it('the default look keeps visible labels and no placeholders', () => {
    render(<LandingForm questionLabel={null} buttonLabel="Join" consentLabel="ok" submit={vi.fn()} />);
    expect(screen.getByLabelText('Email').getAttribute('placeholder')).toBeNull();
  });
});
