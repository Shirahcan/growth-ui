import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReadMarkers, SubscribeForm, guestReadingStore } from '../src';

const KEY = 'test.blog.read';

describe('ReadMarkers (G8b)', () => {
  afterEach(() => window.localStorage.clear());

  it('marks the cards a guest read and offers the last one', () => {
    act(() => guestReadingStore(KEY).record('first-post', 'First post'));
    render(
      <>
        <ul>
          <li data-blog-slug="first-post">First</li>
          <li data-blog-slug="other-post">Other</li>
        </ul>
        <ReadMarkers storageKey={KEY} />
      </>,
    );

    expect((document.querySelector('[data-blog-slug="first-post"]') as HTMLElement).dataset.read).toBe('true');
    expect((document.querySelector('[data-blog-slug="other-post"]') as HTMLElement).dataset.read).toBe('false');
    expect(screen.getByRole('link', { name: 'First post' }).getAttribute('href')).toBe('/blog/first-post');
  });

  it('says nothing to a guest who has read nothing', () => {
    const { container } = render(<ReadMarkers storageKey="test.empty" />);
    expect(container.textContent).toBe('');
  });
});

describe('SubscribeForm (G8b)', () => {
  it('refuses a bad address beside the field and never calls the product', () => {
    const subscribe = vi.fn();
    render(<SubscribeForm subscribe={subscribe} />);
    fireEvent.change(screen.getByLabelText('Email address for the newsletter'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));

    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it('sends the address with the human check token and asks the reader to confirm', async () => {
    const subscribe = vi.fn(async () => ({ status: 'pending' }));
    render(<SubscribeForm subscribe={subscribe} humanCheck={(onToken) => <button type="button" onClick={() => onToken('t1')}>verify</button>} finePrint="Unsubscribe anytime." />);
    fireEvent.click(screen.getByText('verify'));
    fireEvent.change(screen.getByLabelText('Email address for the newsletter'), { target: { value: ' ada@example.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Check your inbox'));
    expect(subscribe).toHaveBeenCalledWith('ada@example.com', 't1');
  });

  it('hands a failure to the product and lets the reader try again', async () => {
    const onError = vi.fn();
    const subscribe = vi.fn(async () => { throw new Error('down'); });
    render(<SubscribeForm subscribe={subscribe} onError={onError} />);
    fireEvent.change(screen.getByLabelText('Email address for the newsletter'), { target: { value: 'ada@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));

    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Subscribe' })).toBeTruthy();
  });
});
