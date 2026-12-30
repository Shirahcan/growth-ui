import { useEffect, useRef, type RefObject } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { Acts, Field, FIELD, Press, Row, Rows, Say } from '../parts';

/** One thing that was said; nothing is kept from it by itself. */
export interface Said {
  who: 'you' | 'assistant';
  words: string;
  /** It could not be done, and why. */
  not?: boolean;
}

/** What the assistant wrote, before anybody took it. */
export interface Offered {
  /** The page would change: both stand on it. */
  page: boolean;
  /** What would change beside the page: the title, the line under it. */
  details: { name: string; was: string; will: string }[];
}

/**
 * The last part of the panel beside a page: asking the assistant to change it. It writes only because somebody pressed,
 * and what it wrote is taken or left by the person. The product runs it and shows both versions on the page.
 */
export function AskAboutIt({ noun, about, onWhole, said, working, offered, using, words, onWords, onAsk, onStop, onUse, onLeave, files, box }: {
  /** "post", "email". */
  noun: string;
  /** The part that is chosen, by name; null: all of it. */
  about: string | null;
  onWhole: () => void;
  said: Said[];
  /** What it does now, in its own words. */
  working: { step: string | null; stopping: boolean } | null;
  offered: Offered | null;
  using: boolean;
  words: string;
  onWords: (words: string) => void;
  onAsk: () => void;
  onStop: () => void;
  onUse: () => void;
  onLeave: () => void;
  files?: { accept: string; most: number; given: { id: string; name: string }[]; giving: boolean; onGive: (file: File) => void; onTakeAway: (id: string) => void };
  box?: RefObject<HTMLTextAreaElement | null>;
}) {
  const { words: named } = useGrowth();
  const assistant = named.assistant;
  const pick = useRef<HTMLInputElement>(null);
  const news = useRef<HTMLDivElement>(null);
  const waiting = offered !== null;
  useEffect(() => {
    if (waiting) news.current?.scrollIntoView?.({ block: 'nearest' });
  }, [waiting]);

  return (
    <div className="ge-panel">
      <h2 className="ge-h">What should I change?</h2>
      <p className="ge-sub">
        {about !== null ? <>About what you chose: <b>{about}</b>. <Press look="text" disabled={working !== null} onClick={onWhole}>Look at all of it instead</Press></> : `I look at the whole ${noun}. Press a part on the page, and I look at that one only.`}
      </p>
      {said.length > 0 ? (
        <div className="ge-talk" role="log" aria-label={`You and ${assistant}`}>
          {said.map((one, i) => <Say key={i} title={one.who === 'you' ? 'You' : assistant} tone={one.not ? 'warn' : undefined}><span className="ge-lines">{one.words}</span></Say>)}
        </div>
      ) : null}
      {working !== null ? (
        <div role="status">
          <Say title={assistant}>{working.stopping ? 'I am stopping.' : working.step ?? 'I am reading it.'} You can leave this page: I go on, and it is here when you come back.</Say>
          <div className="ge-bone" style={{ width: '60%' }} />
          <Acts><Press look="text" disabled={working.stopping} onClick={onStop}>Stop</Press></Acts>
        </div>
      ) : null}
      {offered !== null ? (
        <div ref={news}>
          {offered.details.length > 0 ? <Rows label="What would change">{offered.details.map((d) => <Row key={d.name} name={d.name} says={<><span className="ge-was">Now: {d.was || 'nothing'}</span><span className="ge-will">It would be: {d.will || 'nothing'}</span></>} />)}</Rows> : null}
          {offered.page ? <p className="ge-sub">Both stand on the page, one under the other.</p> : null}
          <Acts>
            <Press look="go" busy={using} onClick={onUse}>Use the new words</Press>
            <Press look="text" disabled={using} onClick={onLeave}>Leave it as it was</Press>
          </Acts>
        </div>
      ) : null}
      {working === null ? (
        <>
          <Field label={said.length > 0 ? 'Something else' : 'Say it in your own words'} hint={offered !== null ? 'Ask again, and I begin from the words as they are now.' : undefined}>
            {(id) => (
              <textarea
                ref={box}
                id={id}
                rows={3}
                maxLength={2000}
                className={FIELD}
                value={words}
                placeholder="For example: say it more simply"
                onChange={(e) => onWords(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || words.trim() === '') return;
                  e.preventDefault();
                  onAsk();
                }}
              />
            )}
          </Field>
          {files && files.given.length > 0 ? <Rows label="What you gave me">{files.given.map((f) => <Row key={f.id} name={f.name}><Press look="text" onClick={() => files.onTakeAway(f.id)}>Take away<span className="ge-hidden"> {f.name}</span></Press></Row>)}</Rows> : null}
          <Acts>
            <Press look={offered === null ? 'go' : 'line'} disabled={words.trim() === '' || using || files?.giving === true} onClick={onAsk}>Ask</Press>
            {files && files.given.length < files.most ? (
              <>
                <Press look="text" busy={files.giving} onClick={() => pick.current?.click()}>{files.giving ? 'I am taking it in' : 'Give me a file or a picture'}</Press>
                <input
                  ref={pick}
                  type="file"
                  hidden
                  aria-label="A file or a picture"
                  accept={files.accept}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) files.onGive(file);
                  }}
                />
              </>
            ) : null}
          </Acts>
        </>
      ) : null}
    </div>
  );
}
