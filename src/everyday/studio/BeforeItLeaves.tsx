import { useEffect, useRef, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, useRead } from '../host';
import { Broken, Checked, IN_THE_WORDS, PictureWords, wrong, type Arrives } from '../newsletter/ArriveStep';
import { Acts, Go, Pill, Press, Row, Rows, Say } from '../parts';
import { CouldBeBetter, NotLookedYet, OneFound, useLookedOver, type LookedOver, type Where } from './LookedOver';

/** A newsletter looked at: its words, and whether it would arrive. */
export interface LookedLetter {
  words: LookedOver;
  arrives: Arrives | null;
  /** Links that do not open from here, and somebody says they do. */
  fine: string[];
  letThrough: (url: string) => void;
  things: number | null;
  looking: boolean;
  failed: boolean;
  again: () => void;
}

/** What stops the sending and is not said by the words' own findings already. */
const others = (l: { words: LookedOver; arrives: Arrives | null }) => {
  const said = (l.words.findings ?? []).some((f) => f.severity === 'block');

  return (l.arrives?.checks ?? []).filter((k) => !k.pass && k.blocking && !(said && IN_THE_WORDS.includes(k.key)));
};

/** Read when the newsletter opens, and again whenever `turn` changes: once its words were kept. */
export function useBeforeItLeaves(uuid: string, turn: string | number): LookedLetter {
  const id = encodeURIComponent(uuid);
  const words = useLookedOver(`campaigns/${id}/document/check`, turn);
  const { data, failed, again } = useRead<{ arrives: Arrives }>(`everyday/campaigns/${id}/arrives`);
  const [last, setLast] = useState<{ arrives: Arrives; turn: string | number } | null>(null);
  if (data !== null && data.arrives !== last?.arrives) setLast({ arrives: data.arrives, turn });
  const [fine, setFine] = useState<string[]>([]);
  const seen = useRef(turn);
  useEffect(() => {
    if (seen.current === turn) return;
    seen.current = turn;
    again();
  }, [turn, again]);
  const arrives = last?.arrives ?? null;
  const known = words.things !== null && arrives !== null;

  return {
    words,
    arrives,
    fine,
    letThrough: (url) => setFine((all) => [...all, url]),
    things: known ? words.things! + others({ words, arrives }).length + arrives.links.broken.filter((url) => !fine.includes(url)).length : null,
    looking: words.looking || (!failed && last?.turn !== turn),
    failed: words.failed || failed,
    again: () => {
      words.again();
      again();
    },
  };
}

/**
 * The Check part of a newsletter's page. A link or a picture put right here is changed in the email itself: what was
 * written last is kept `first`, and the page is opened anew after (`onChanged`).
 */
export function BeforeItLeaves({ uuid, looked, first, onChanged, onShow, onDone }: {
  uuid: string;
  looked: LookedLetter;
  first: () => Promise<boolean>;
  onChanged: () => void;
  onShow: (where: Where) => void;
  /** On to who gets it, and when. */
  onDone: () => void;
}) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const [picture, setPicture] = useState<string | null>(null);
  const { words, arrives, fine } = looked;
  if (words.findings === null || arrives === null) return <NotLookedYet title="Before it leaves" failed={looked.failed} again={looked.again} />;
  const stops = words.findings.filter((f) => f.severity === 'block');
  const broken = arrives.links.broken.filter((url) => !fine.includes(url));
  const more = others(looked);
  const things = looked.things ?? 0;

  return (
    <div className="ge-panel">
      <h2 className="ge-h">Before it leaves</h2>
      <p className="ge-sub">{things > 0 ? `${things === 1 ? 'One thing' : `${things} things`} to change first.` : 'Nothing stands in its way.'}</p>
      {canEdit ? broken.map((url) => (
        <Broken key={url} url={url} uuid={uuid} first={first} onDone={onChanged} onFine={() => looked.letThrough(url)} onShow={() => onShow({ path: null, field: null, words: url, rule: 'link' })} />
      )) : null}
      <Rows label="What was looked at">
        {stops.map((f, i) => <OneFound key={`${f.rule}-${i}`} finding={f} onShow={onShow} pill={<Pill tone="act">To change</Pill>} />)}
        {more.map((k) => <Row key={k.key} name={wrong(k)} says={k.detail} pill={<Pill tone="act">To change</Pill>}>{IN_THE_WORDS.includes(k.key) ? null : <Go look="text" to={href('sender')}>How we send</Go>}</Row>)}
        <Checked arrives={arrives} fine={fine} onPicture={setPicture} />
      </Rows>
      <CouldBeBetter findings={words.findings.filter((f) => f.severity !== 'block')} onShow={onShow} />
      {looked.failed ? <Say tone="warn">Your last change could not be looked at. <Press look="text" onClick={looked.again}>Try again</Press></Say> : null}
      <Acts><Press look="go" onClick={onDone}>Go on to sending</Press></Acts>
      {picture ? <PictureWords uuid={uuid} src={picture} first={first} onClose={() => setPicture(null)} onDone={() => { setPicture(null); onChanged(); }} /> : null}
    </div>
  );
}
