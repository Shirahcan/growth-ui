import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { Acts, Pill, Press, Row, Rows, Say } from '../parts';
import { saidOf, type Finding } from './types';

/** What the checks of a page's design said last. While it is looked at again, what they said before stays. */
export interface LookedOver {
  findings: Finding[] | null;
  /** How many things must change first; null until it was looked at once. */
  things: number | null;
  looking: boolean;
  failed: boolean;
  again: () => void;
}

/** Where on the page, or in which words, a finding stands. */
export type Where = { path: number[] | null; field: string | null; words: string | null; rule: string | null; /** On another page of the same sign-up page. */ page?: string | null };

/** Looks when the page opens, and again whenever `turn` changes: once its words were kept. `path`: the check of that design. */
export function useLookedOver(path: string, turn: string | number): LookedOver {
  const { request, onError } = useGrowth();
  const [last, setLast] = useState<{ findings: Finding[]; key: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const key = `${path}|${turn}|${tries}`;

  useEffect(() => {
    let here = true;
    request<Envelope<{ findings?: Finding[] }>>('POST', path, {})
      .then((body) => {
        if (!here) return;
        setLast({ findings: unwrap(body).findings ?? [], key });
        setFailed(null);
      })
      .catch((e) => {
        if (!here) return;
        onError(e);
        setFailed(key);
      });

    return () => {
      here = false;
    };
  }, [request, onError, path, key]);

  const findings = last?.findings ?? null;

  return {
    findings,
    things: findings && findings.filter((f) => f.severity === 'block').length,
    looking: failed !== key && last?.key !== key,
    failed: failed === key,
    again: useCallback(() => setTries((n) => n + 1), []),
  };
}

/** One thing that was found, as the person who writes it would say it. */
export function OneFound({ finding: f, pill, onShow }: { finding: Finding; pill?: ReactNode; onShow: (where: Where) => void }) {
  const said = saidOf(f);

  return (
    <Row name={said.name} says={said.says} pill={pill}>
      {f.excerpt || f.page ? <Press look="text" onClick={() => onShow({ path: null, field: null, words: f.excerpt ?? null, rule: f.rule, page: f.page ?? null })}>Show me<span className="ge-hidden"> {said.name}</span></Press> : null}
    </Row>
  );
}

const things = (n: number): string => (n === 1 ? 'One thing' : `${n} things`);

/** What could be better, folded away: it stands in nobody's way. */
export function CouldBeBetter({ findings, onShow }: { findings: Finding[]; onShow: (where: Where) => void }) {
  const [all, setAll] = useState(false);
  if (findings.length === 0) return null;
  const shown = all ? findings : findings.slice(0, 6);

  return (
    <details className="ge-fold">
      <summary>{things(findings.length)} could be better</summary>
      <Rows label="What could be better">{shown.map((f, i) => <OneFound key={`${f.rule}-${i}`} finding={f} onShow={onShow} />)}</Rows>
      {shown.length < findings.length ? <Press look="text" onClick={() => setAll(true)}>Show the other {findings.length - shown.length}</Press> : null}
    </details>
  );
}

/** While it is looked at for the first time, or when it could not be. Null: there is something to say. */
export function NotLookedYet({ title, failed, again }: { title: string; failed: boolean; again: () => void }) {
  return failed
    ? <div className="ge-panel"><h2 className="ge-h">It could not be looked at</h2><p className="ge-sub">What you wrote is safe.</p><Acts><Press look="go" onClick={again}>Try again</Press></Acts></div>
    : <div className="ge-panel" role="status" aria-label="Looking at it"><h2 className="ge-h">{title}</h2><p className="ge-sub">One moment.</p><div className="ge-bone" /><div className="ge-bone" /><div className="ge-bone" style={{ width: '60%' }} /></div>;
}

/** The Check part of a sign-up page or a template: what must change first, what could be better, and the one button. */
export function LookItOver({ looked, title, good, waiting = false, does, onShow, onDo }: {
  looked: LookedOver;
  title: string;
  /** Said when nothing stands in its way. */
  good: string;
  /** The last words are not kept yet. */
  waiting?: boolean;
  /** What the button does; null when there is nothing to do. */
  does: string | null;
  onShow: (where: Where) => void;
  onDo: () => void;
}) {
  const { canEdit } = useGrowth();
  if (looked.findings === null) return <NotLookedYet title={title} failed={looked.failed} again={looked.again} />;
  const stops = looked.findings.filter((f) => f.severity === 'block');

  return (
    <div className="ge-panel">
      <h2 className="ge-h">{title}</h2>
      <p className="ge-sub">{stops.length > 0 ? `${things(stops.length)} to change first.` : good}</p>
      <Rows label="What was looked at">
        {stops.map((f, i) => <OneFound key={`${f.rule}-${i}`} finding={f} onShow={onShow} pill={<Pill tone="act">To change</Pill>} />)}
        {stops.length === 0 ? <Row name="Nothing stands in its way" pill={<Pill tone="good">Good</Pill>} /> : null}
      </Rows>
      <CouldBeBetter findings={looked.findings.filter((f) => f.severity !== 'block')} onShow={onShow} />
      {looked.failed ? <Say tone="warn">Your last change could not be looked at. <Press look="text" onClick={looked.again}>Try again</Press></Say> : null}
      {canEdit && does !== null ? <Acts><Press look="go" disabled={stops.length > 0 || waiting || looked.looking} onClick={onDo}>{does}</Press></Acts> : null}
    </div>
  );
}
