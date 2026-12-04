import { useId, useState, type FormEvent, type ReactNode } from 'react';

export interface SubscribeFormWords {
  placeholder: string;
  label: string;
  button: string;
  sending: string;
  invalid: string;
  pending: string;
  subscribed: string;
}

export const DEFAULT_SUBSCRIBE_FORM_WORDS: SubscribeFormWords = {
  placeholder: 'Enter your email',
  label: 'Email address for the newsletter',
  button: 'Subscribe',
  sending: 'Subscribing...',
  invalid: 'Please enter a valid email address.',
  pending: 'Almost there. Check your inbox to confirm your subscription.',
  subscribed: "You're subscribed. Welcome aboard.",
};

export interface SubscribeFormProps {
  /** Sends the address to the product (double opt-in). `pending` = a confirmation email went out. */
  subscribe: (email: string, token: string | null) => Promise<{ status: 'subscribed' | 'pending' | string }>;
  /** The product's human check (e.g. Turnstile), drawn when it has one; it hands back a token. */
  humanCheck?: (onToken: (token: string) => void) => ReactNode;
  /** A refusal the product could not show itself (its own error surface takes API failures). */
  onError?: (error: unknown) => void;
  /** `inline`: centred inside a post (field at a reading width, button under it); `stacked`: full width (a footer). */
  layout?: 'stacked' | 'inline';
  /** The small print under the form: what the list is and the product's privacy link. */
  finePrint?: ReactNode;
  words?: Partial<SubscribeFormWords>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The newsletter signup on public pages (G8b, moved from Portify's NewsletterSignupForm). Double opt-in: on success
 * it says to check the inbox. A bad address is told inline, beside the field; a failure the product reports through
 * its own error surface (`onError`), never a generic message here.
 */
export function SubscribeForm({ subscribe, humanCheck, onError, layout = 'stacked', finePrint = null, words }: SubscribeFormProps) {
  const w = { ...DEFAULT_SUBSCRIBE_FORM_WORDS, ...(words ?? {}) };
  const inline = layout === 'inline';
  // Unique per form: a footer draws one on every page, and a page may draw a second in its body.
  const inputId = `gr-subscribe-${useId()}`;
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'pending' | 'subscribed'>('idle');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFieldError(null);
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setFieldError(w.invalid);

      return;
    }
    setStatus('sending');
    try {
      const res = await subscribe(value, token || null);
      setStatus(res.status === 'subscribed' ? 'subscribed' : 'pending');
      setEmail('');
    } catch (error) {
      setStatus('idle');
      onError?.(error);
    }
  }

  if (status === 'pending' || status === 'subscribed') {
    return (
      <div className="gr-subscribe-done" role="status">
        {status === 'pending' ? w.pending : w.subscribed}
      </div>
    );
  }

  const check = humanCheck ? humanCheck(setToken) : null;

  return (
    <form className={`gr-subscribe${inline ? ' gr-subscribe-inline' : ''}`} onSubmit={onSubmit} noValidate>
      <div className="gr-subscribe-row">
        <input
          id={inputId}
          name="email"
          type="email"
          placeholder={w.placeholder}
          aria-label={w.label}
          aria-invalid={fieldError !== null}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="gr-landing-input gr-subscribe-input"
        />
        {!inline && fieldError ? <p className="gr-landing-problem">{fieldError}</p> : null}
        {!inline ? check : null}
        <button type="submit" disabled={status === 'sending'} className="gr-landing-submit gr-subscribe-submit">
          {status === 'sending' ? w.sending : w.button}
        </button>
      </div>
      {inline && fieldError ? <p className="gr-landing-problem gr-subscribe-centre">{fieldError}</p> : null}
      {inline ? check : null}
      {finePrint ? <p className="gr-subscribe-fine">{finePrint}</p> : null}
    </form>
  );
}
