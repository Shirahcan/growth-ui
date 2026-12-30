import { useCallback, useEffect, useRef, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday } from '../host';
import { Acts, Go, Press, Row, Rows, Say } from '../parts';
import { count, moment } from '../words';

/** Who writes in a page now, when it is not this window. */
export interface WhoWrites {
  name: string;
  /** Their own other window. */
  you: boolean;
  since: string;
  last_word: string | null;
  may_take: boolean;
}
export type PageKind = 'post' | 'newsletter' | 'page' | 'template';
/** Tells the service that the page is open here. It fails quietly: nobody is kept from writing because of it. */
export type SaysItIsOpen = (page: { kind: PageKind; id: string; window: string; wrote?: boolean; take?: boolean; leave?: boolean }) => Promise<{ mine: boolean; by: WhoWrites | null }>;

const EVERY = 25_000;
const KEPT = 'growth.this-window';
let known: string | null = null;

/**
 * This window's own name, the same after it is loaded again: until 2026-12-30 a reload was told "you are writing here in
 * another window". It is put aside only while the page is going away, so a second window opened from this one, which gets
 * a copy of what is kept, never takes the same name.
 */
function thisWindow(): string {
  if (known !== null) return known;
  if (typeof window === 'undefined') return crypto.randomUUID();
  const kept = (write?: string) => {
    try {
      const was = sessionStorage.getItem(KEPT);
      if (write === undefined) sessionStorage.removeItem(KEPT);
      else sessionStorage.setItem(KEPT, write);

      return was;
    } catch {
      return null; // A browser that keeps nothing: the reload has a new name, as before.
    }
  };
  const mine = kept() ?? crypto.randomUUID();
  known = mine;
  window.addEventListener('pagehide', () => void kept(mine));
  window.addEventListener('pageshow', () => void kept());

  return mine;
}

/**
 * One person at a time writes in a page. While somebody else does, `by` says who, and the page is only read; once they
 * have closed it, `onFree` is called, so the page can be opened anew with their words in it.
 */
export function useWritingIn(kind: PageKind, id: string, wrote: number | null, onFree: () => void): { by: WhoWrites | null; taking: boolean; take: () => void } {
  const say = useEveryday().writingIn;
  const [by, setBy] = useState<WhoWrites | null>(null);
  const [taking, setTaking] = useState(false);
  const [window_] = useState(thisWindow);
  const free = useRef(onFree);
  const words = useRef({ wrote, told: wrote });
  const held = useRef(false);
  useEffect(() => {
    free.current = onFree;
    words.current.wrote = wrote;
  });

  const tell = useCallback(
    async (take = false) => {
      if (!say) return;
      const { wrote: now, told } = words.current;
      const answer = await say({ kind, id, window: window_, ...(now !== told ? { wrote: true } : {}), ...(take ? { take: true } : {}) }).catch(() => null);
      if (answer === null) return;
      words.current.told = now;
      const was = held.current;
      held.current = !answer.mine;
      setBy(answer.mine ? null : answer.by);
      if (was && answer.mine) free.current();
    },
    [say, kind, id, window_],
  );

  useEffect(() => {
    if (!say) return;
    void Promise.resolve().then(() => tell());
    const every = window.setInterval(() => void tell(), EVERY);
    // A phone that slept, or another tab: it is asked at once, not in half a minute.
    const back = () => document.visibilityState === 'visible' && void tell();
    document.addEventListener('visibilitychange', back);

    return () => {
      window.clearInterval(every);
      document.removeEventListener('visibilitychange', back);
      void say({ kind, id, window: window_, leave: true }).catch(() => undefined);
    };
  }, [say, tell, kind, id, window_]);

  const take = useCallback(() => {
    setTaking(true);
    void tell(true).finally(() => setTaking(false));
  }, [tell]);

  return { by, taking, take };
}

const minutesAgo = (iso: string): number => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));

/** The panel while somebody else writes in the page. */
export function SomebodyWrites({ by, taking, onTake }: { by: WhoWrites; taking: boolean; onTake: () => void }) {
  const { canEdit } = useGrowth();
  // Read once when it is drawn, and drawn again each time the service answers.
  const [quiet, setQuiet] = useState(() => minutesAgo(by.last_word ?? by.since));
  const [seen, setSeen] = useState(by);
  if (seen !== by) {
    setSeen(by);
    setQuiet(minutesAgo(by.last_word ?? by.since));
  }

  return (
    <div className="ge-panel" role="status">
      <h2 className="ge-h">{by.you ? 'You are writing here in another window' : `${by.name} is writing here`}</h2>
      <p className="ge-sub">Since {moment(by.since)}. Two at once would undo each other’s words, so you can read it for now.</p>
      <Rows label="What you can do">
        <Row
          wide
          name={by.last_word === null ? 'Nothing was written yet' : quiet === 0 ? 'The last word came just now' : `It is ${count(quiet, 'minute', 'minutes')} since the last word`}
          says={by.may_take ? `${by.you ? 'You can go on here.' : 'You can take over.'} What was kept stays.` : 'Once it is quiet for 5 minutes, you can take over.'}
        >
          {by.may_take && canEdit ? <Press look="text" busy={taking} onClick={onTake}>{by.you ? 'Write here' : 'Take over'}</Press> : null}
        </Row>
      </Rows>
    </div>
  );
}

/** What changed since an earlier version, next to the two versions on the page. */
export function EarlierBeside({ day, by, changed, more = 0, busy = false, refused, onBring, backTo }: {
  /** When these words were kept; null for one older than days were kept. */
  day: string | null;
  by: string | null;
  changed: { label: string; how: 'added' | 'changed' | 'removed' }[];
  /** How many more parts changed than `changed` names. */
  more?: number;
  busy?: boolean;
  refused?: string | null;
  /** Unset: they cannot come back now, and `refused` says why. */
  onBring?: () => void;
  /** Where the list of earlier words is. */
  backTo: string;
}) {
  const { canEdit } = useGrowth();
  const total = changed.length + more;
  const HOWS = { added: 'Came since', changed: 'Written anew since', removed: 'Taken out since' } as const;

  return (
    <div className="ge-panel">
      <h2 className="ge-h">What changed since</h2>
      <p className="ge-sub">{total === 0 ? 'Nothing. The words are the same.' : `${count(total, 'part', 'parts')}. These are the words of ${day ? moment(day) : 'before days were kept'}${by ? `, by ${by}` : ''}.`}</p>
      {total > 0 ? <Rows label="What changed since">{changed.map((c, i) => <Row key={`${c.how}${i}`} name={c.label} says={HOWS[c.how]} />)}</Rows> : null}
      {more > 0 ? <p className="ge-sub">And {count(more, 'more part', 'more parts')}.</p> : null}
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Acts>
        {canEdit && total > 0 && onBring ? <Press look="go" busy={busy} onClick={onBring}>Bring these back</Press> : null}
        <Go look="text" to={backTo}>Keep today’s</Go>
      </Acts>
      {canEdit && total > 0 ? <p className="ge-sub">What stands in it now is kept too, under Earlier words.</p> : null}
    </div>
  );
}
