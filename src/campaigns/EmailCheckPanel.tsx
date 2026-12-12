import { useCallback, useEffect, useState } from 'react';

import { useGrowth } from '../GrowthProvider';
import { seoScoreColor, type SeoGroup, type SeoJump } from '../blog/PostSeoPanel';
import { SeoChecksList } from '../blog/seo/SeoChecksList';
import { unwrap, type Envelope } from '../plan/types';
import { Button } from '../ui/primitives';

/**
 * growth-service `GET campaigns/{uuid}/document/score` (growth templates mirror B2b): the reference studio's "Email
 * check", scored on the newsletter's template's own numbers. A quality score; the send checks still decide sending.
 */
export interface EmailCheckResult {
  score: number;
  pass: number;
  /** The template's own name for its check ("Email check"); null = no name of its own. */
  check_name: string | null;
  limits: { subject_max: number; preheader_min: number; preheader_max: number };
  groups: SeoGroup[];
}

/** A newsletter's email check, read again whenever `refreshKey` changes (the host bumps it after each save). */
export function useEmailCheck(uuid: string, refreshKey: unknown): { check: EmailCheckResult | null; failed: boolean; reload: () => void } {
  const { request, onError } = useGrowth();
  const [check, setCheck] = useState<EmailCheckResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [reads, setReads] = useState(0);

  useEffect(() => {
    let alive = true;

    request<Envelope<EmailCheckResult>>('GET', `campaigns/${uuid}/document/score`)
      .then((res) => {
        if (!alive) return;
        setCheck(unwrap(res));
        setFailed(false);
      })
      .catch((e) => {
        if (!alive) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      alive = false;
    };
  }, [request, onError, uuid, refreshKey, reads]);

  return { check, failed, reload: useCallback(() => setReads((n) => n + 1), []) };
}

/** The score chip for the host's bar ("74/100"), opening the panel. */
export function EmailCheckScore({ score, name, onOpen }: { score: number; name?: string | null; onOpen: () => void }) {
  const label = name || 'Email check';

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${label} ${score} out of 100. Open the email checks.`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #E4E4EF', borderRadius: 7, padding: '4px 10px 4px 5px', fontWeight: 700, fontSize: 12, background: '#fff', whiteSpace: 'nowrap', outline: 'none', cursor: 'pointer' }}
    >
      <span style={{ borderRadius: 5, padding: '2px 6px', color: '#fff', background: seoScoreColor(score), fontVariantNumeric: 'tabular-nums' }}>{score}</span>/100
    </button>
  );
}

export interface EmailCheckPanelProps {
  uuid: string;
  /** Changes after each save of the design, so the checks are read again. */
  refreshKey?: unknown;
  /** Where a check is fixed: a part of the design (the host scrolls to it) or a field (subject, preview text, audience). */
  onJump?: (to: SeoJump) => void;
}

/** The email check's content, for the host's slide-in panel: the score against its pass mark, then the grouped checks. */
export function EmailCheckPanel({ uuid, refreshKey, onJump }: EmailCheckPanelProps) {
  const { check, failed, reload } = useEmailCheck(uuid, refreshKey);

  if (!check) {
    return failed ? (
      <p className="gr-notice" role="alert">
        The email check could not be read. <Button onClick={reload}>Try again</Button>
      </p>
    ) : (
      <p className="gr-hint">Reading the email check…</p>
    );
  }

  return (
    <div className="gr-stack">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 800, borderRadius: 6, padding: '3px 9px', color: '#fff', background: seoScoreColor(check.score), fontVariantNumeric: 'tabular-nums' }}>{check.score}/100</span>
        <b style={{ fontSize: 13 }}>{check.check_name || 'Email check'}</b>
        <span className="gr-hint">{check.score >= check.pass ? `At or above the pass mark (${check.pass}).` : `The pass mark is ${check.pass}.`}</span>
      </div>
      <SeoChecksList groups={check.groups} onJump={onJump} />
    </div>
  );
}
