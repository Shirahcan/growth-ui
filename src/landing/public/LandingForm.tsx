import React, { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

/** What the visitor typed, as the product's submit port receives it. */
export interface LandingFormFields {
  /** Empty on a page that does not ask for it. */
  full_name: string;
  email: string;
  /** Only from a page that asks for it. */
  country?: string | null;
  answer: string | null;
  consent: boolean;
  turnstile_token: string | null;
}

/** The product's answer: what happened, and the landing page's own thank-you page when it has one (G7j). */
export interface LandingFormResult {
  outcome: string;
  after_send?: { page: string } | null;
}

export interface LandingFormWords {
  name: string;
  /** A page that says what it asks (`asks`) asks for the first name only. */
  firstName: string;
  country: string;
  email: string;
  sending: string;
  preview: string;
  results: Record<string, { title: string; body: string }>;
}

export const DEFAULT_LANDING_FORM_WORDS: LandingFormWords = {
  name: 'Full name',
  firstName: 'First name',
  country: 'Country',
  email: 'Email',
  sending: 'Sending...',
  preview: 'This is a preview, so nothing was sent.',
  results: {
    confirm: { title: 'Check your inbox', body: 'We sent you a link to confirm. What you asked for follows as soon as you do.' },
    delivered: { title: 'It is on its way', body: 'Check your inbox for what you asked for.' },
    lead: { title: 'Thanks, we will be in touch', body: 'Someone from our team will reply by email.' },
    thanks: { title: 'Thanks', body: 'We have your request.' },
  },
};

export interface LandingFormProps {
  questionLabel: string | null;
  /** What it asks beside the email ("name", "country"). Null or unset, a page from before, asks for the full name. */
  asks?: string[] | null;
  buttonLabel: string;
  consentLabel: string;
  /** Sends the fields to the product (its public submit route); a refusal throws with the reason to show. */
  submit: (fields: LandingFormFields) => Promise<LandingFormResult>;
  /** Opens the landing page's thank-you page when the product names one. */
  onAfterSend?: (page: string, outcome: string) => void;
  /** The product's human check (e.g. Turnstile), drawn when it has one; it hands back a token. */
  humanCheck?: (onToken: (token: string) => void) => ReactNode;
  /** Turns a thrown refusal into the words the visitor reads (a visitor has nowhere else to read it). */
  reasonFor?: (error: unknown) => string | null;
  /** The admin's preview: the real form, which sends nothing. */
  preview?: boolean;
  words?: Partial<LandingFormWords>;
  /**
   * How the fields are drawn (growth templates mirror F2c). `outlined` is the reference waitlist page's: tall square
   * fields with a thin outline and their label shown inside them, centred, over a tall square button in the template's
   * display serif. The labels stay in the form for screen readers. The outline colour is `--gr-field-border`.
   */
  look?: 'default' | 'outlined';
}

/** What was in the form when it unmounted. Module scope: it has to outlive the component. */
let carried: { values: [string, string][]; consent: boolean; focused: string | null } | null = null;

const plainReason = (error: unknown): string | null => (error instanceof Error ? error.message : null);

/**
 * The form on a landing page (G8b, moved from Portify's GrowthForm). The updates box is UNTICKED by default: CASL needs a
 * real yes, and the thing the visitor came for does not depend on it.
 *
 * ⚠ THE FIELDS ARE UNCONTROLLED, READ AT SUBMIT, AND SURVIVE A REMOUNT. Most visitors arrive from an in-app browser on a
 * phone, where the form is usable before the page settles; a host that remounts its tree once it is ready would lose
 * what was typed and the cursor. The fields are copied out as the form unmounts and put back as it mounts.
 */
export function LandingForm({ questionLabel, asks = null, buttonLabel, consentLabel, submit, onAfterSend, humanCheck, reasonFor = plainReason, preview = false, words, look = 'default' }: LandingFormProps): React.JSX.Element {
  const w = { ...DEFAULT_LANDING_FORM_WORDS, ...(words ?? {}) };
  const outlined = look === 'outlined';
  const asksName = asks === null || asks.includes('name');
  const asksCountry = asks !== null && asks.includes('country');
  const nameLabel = asks === null ? w.name : w.firstName;
  // Outlined fields show their label inside them, so it is also the placeholder.
  const hint = (label: string): string | undefined => (outlined ? label : undefined);
  const needsToken = Boolean(humanCheck) && !preview;
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Layout effect: the cleanup runs while the old form is still in the document.
  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form || preview) return undefined;
    if (carried) {
      for (const [name, value] of carried.values) {
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
      }
      const consentBox = form.elements.namedItem('consent');
      if (consentBox instanceof HTMLInputElement) consentBox.checked = carried.consent;
      const focused = carried.focused ? form.elements.namedItem(carried.focused) : null;
      if (focused instanceof HTMLElement) focused.focus();
      carried = null;
    }

    return () => {
      const fields = new FormData(form);
      const active = document.activeElement;
      carried = {
        values: ['full_name', 'email', 'country', 'answer'].map((name) => [name, String(fields.get(name) ?? '')]),
        consent: fields.get('consent') === 'on',
        focused: active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement ? active.name || null : null,
      };
    };
  }, [preview]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (preview) {
      setProblem(w.preview);

      return;
    }
    const fields = new FormData(e.currentTarget);
    setBusy(true);
    setProblem(null);
    try {
      const res = await submit({
        full_name: String(fields.get('full_name') ?? ''),
        email: String(fields.get('email') ?? ''),
        ...(asksCountry ? { country: String(fields.get('country') ?? '') || null } : {}),
        answer: String(fields.get('answer') ?? '') || null,
        consent: fields.get('consent') === 'on',
        turnstile_token: token || null,
      });
      setOutcome(res.outcome);
      if (res.after_send?.page && onAfterSend) onAfterSend(res.after_send.page, res.outcome);
    } catch (error) {
      setProblem(reasonFor(error) ?? plainReason(error));
    } finally {
      setBusy(false);
    }
  }

  if (outcome) {
    const r = w.results[outcome] ?? w.results.thanks ?? { title: 'Thanks', body: 'We have your request.' };

    return (
      <div className="gr-landing-done" role="status">
        <p className="gr-landing-done-title">{r.title}</p>
        <p className="gr-landing-done-body">{r.body}</p>
      </div>
    );
  }

  return (
    <form ref={formRef} id="sign-up" onSubmit={onSubmit} className={outlined ? 'gr-landing-form gr-landing-form--outlined' : 'gr-landing-form'} data-page-signup>
      {asksName ? (
        <div className="gr-landing-field">
          <label htmlFor="go-name" className="gr-landing-label">{nameLabel}</label>
          <input id="go-name" name="full_name" required autoComplete={asks === null ? 'name' : 'given-name'} placeholder={hint(nameLabel)} className="gr-landing-input" />
        </div>
      ) : null}
      <div className="gr-landing-field">
        <label htmlFor="go-email" className="gr-landing-label">{w.email}</label>
        <input id="go-email" name="email" type="email" required autoComplete="email" placeholder={hint(w.email)} className="gr-landing-input" />
      </div>
      {asksCountry ? (
        <div className="gr-landing-field">
          <label htmlFor="go-country" className="gr-landing-label">{w.country}</label>
          <input id="go-country" name="country" autoComplete="country-name" maxLength={80} placeholder={hint(w.country)} className="gr-landing-input" />
        </div>
      ) : null}
      {questionLabel ? (
        <div className="gr-landing-field">
          <label htmlFor="go-answer" className="gr-landing-label">{questionLabel}</label>
          <textarea id="go-answer" name="answer" rows={outlined ? 1 : 3} placeholder={hint(questionLabel)} className="gr-landing-input" />
        </div>
      ) : null}
      <label className="gr-landing-consent">
        <input type="checkbox" name="consent" />
        <span>{consentLabel}</span>
      </label>
      {needsToken && humanCheck ? humanCheck(setToken) : null}
      {problem ? <p role="alert" className="gr-landing-problem">{problem}</p> : null}
      <button type="submit" disabled={busy || (needsToken && !token)} className="gr-landing-submit">
        {busy ? w.sending : buttonLabel}
      </button>
    </form>
  );
}

/**
 * Counts one view of a public page (G8b, moved from Portify's ViewBeacon), with no cookie. sendBeacon outlives the page
 * and never blocks it; a failure is nobody's problem, so it is not reported. ONCE PER PAGE LOAD, held at module scope: a
 * host that remounts its tree would otherwise count a visit several times.
 */
const sent = new Set<string>();

export function ViewBeacon({ kind, slug, endpoint }: { kind: 'blog' | 'go'; slug: string; endpoint: string }): null {
  React.useEffect(() => {
    const key = `${kind}:${slug}`;
    if (sent.has(key) || typeof navigator.sendBeacon !== 'function') return;
    sent.add(key);
    const utmSource = new URLSearchParams(window.location.search).get('utm_source');
    const body = new Blob([JSON.stringify({ kind, slug, referrer: document.referrer || null, utm_source: utmSource })], { type: 'application/json' });
    navigator.sendBeacon(endpoint, body);
  }, [kind, slug, endpoint]);

  return null;
}
