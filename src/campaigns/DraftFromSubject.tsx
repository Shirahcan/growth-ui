import { useEffect, useRef, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { fieldError } from '../settings/SourceDialog';
import { Button, Notice } from '../ui/primitives';
import type { CampaignFlow } from './useCampaignFlow';

/**
 * "Draft it from the subject" on the content step (G5d5): the service writes a body from the subject with the
 * product's own facts, on THIS click only (never ahead of time). The words on the button are the host's, because
 * they name its assistant ("Ask Porter to draft it from the subject").
 *
 * ⚠ A draft REPLACES the body, so what the admin had written is kept and "Put back what I wrote" restores it. A
 * refusal (no subject, no AI connected, the writer down) is said here, next to the button that caused it.
 *
 * ⚠ WHAT A PERSON MUST CONFIRM is listed beside the draft, never marked inside the email (owner rule): the service's
 * `draft.checks` ("VERIFY: ..." lines, a figure or a claim to confirm) are shown as "Before you send, check:". Dropping
 * them would send unchecked statements to every reader.
 */
/** How often the step asks again while the service drafts, and for how long at most (about three and a half minutes). */
const DRAFT_POLL_MS = 3000;
const DRAFT_TRIES = 70;

export function DraftFromSubject({ flow, label }: { flow: CampaignFlow; label: string }) {
  const { request, onError } = useGrowth();
  // The step may close while the service is still drafting: stop asking then.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
    };
  }, []);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [previous, setPrevious] = useState<string | null>(null);
  const [checks, setChecks] = useState<string[]>([]);
  const d = flow.draft;
  const hasBody = d.bodyHtml.replace(/<[^>]+>/g, '').trim() !== '';

  async function draft() {
    if (d.subject.trim() === '') {
      setRefusal('Write the subject first; the draft is written from it.');

      return;
    }
    setBusy(true);
    setRefusal(null);
    try {
      // The service drafts in a queued job (AI never inside a request, 2026-12-18): the same ask answers `writing` until
      // it is done, then the draft once. Asking again never starts a second model call.
      const body = { subject: d.subject.trim(), kind: d.kind, topic: flow.topics.find((t) => t.key === d.topic)?.label ?? null, preheader: d.preheader.trim() || null };
      type Answer = { draft: { body_html: string; preheader: string; checks?: string[] }; writing?: boolean };
      let res = unwrap(await request<Envelope<Answer>>('POST', 'campaigns/draft', body));
      for (let tries = 0; res.writing === true; tries++) {
        if (tries >= DRAFT_TRIES || !alive.current) {
          if (alive.current) throw new Error('Drafting it is taking longer than it should. Try again in a minute, or write it yourself.');
          return;
        }
        await new Promise((r) => setTimeout(r, DRAFT_POLL_MS));
        res = unwrap(await request<Envelope<Answer>>('POST', 'campaigns/draft', body));
      }
      const out = res.draft;
      setPrevious(hasBody ? d.bodyHtml : null);
      flow.set({ bodyHtml: out.body_html, preheader: out.preheader ?? d.preheader });
      setChecks((out.checks ?? []).map((c) => String(c).replace(/^\s*VERIFY:\s*/i, '').trim()).filter((c) => c !== ''));
    } catch (e) {
      const why = fieldError(e);
      if (why) setRefusal(why);
      else onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gr-stack">
      <div className="gr-pills">
        <Button disabled={busy} onClick={() => void draft()}>{busy ? 'Drafting…' : label}</Button>
        {previous !== null ? (
          <Button onClick={() => { flow.set({ bodyHtml: previous }); setPrevious(null); setChecks([]); }}>Put back what I wrote</Button>
        ) : null}
      </div>
      {hasBody && previous === null && !busy ? <p className="gr-hint">A draft replaces the email below; you can put yours back afterwards.</p> : null}
      {refusal ? <Notice>{refusal}</Notice> : null}
      {checks.length > 0 ? (
        <div className="gr-notice" role="status">
          <p className="gr-row-title">Before you send, check:</p>
          <ul aria-label="Before you send, check">
            {checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
