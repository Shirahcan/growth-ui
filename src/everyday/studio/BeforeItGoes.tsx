import { useEffect, useRef, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, useRead } from '../host';
import { Acts, Field, FIELD, Go, Pill, Press, Row, Rows, Say } from '../parts';
import { count, moment, quoted } from '../words';
import { saidOf, type BeforeTheBlog, type Finding, type NotToSay } from './types';

const MOST = 6;

const list = (items: string[]): string => (items.length < 2 ? items[0] ?? '' : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** What Google shows, in one line: the first thing worth doing about it, or that it is good. */
export function googleSays(g: BeforeTheBlog['google']): { good: boolean; says: string } {
  if (g.title.trim() === '') return { good: false, says: 'It has no title yet' };
  if (g.title.length > g.limits.title_max) return { good: false, says: 'The title is longer than Google shows' };
  if (g.line.trim() === '') return { good: false, says: 'There is no line under the title yet' };
  if (g.line.length < g.limits.meta_min || g.line.length > g.limits.meta_max) return { good: false, says: `The line under the title is too ${g.line.length < g.limits.meta_min ? 'short' : 'long'}` };
  const first = g.asked[0];
  if (first === undefined) return { good: false, says: 'Nobody has said yet what people type to find it' };
  if (!first.title) return { good: false, says: `${quoted(first.words)} is not in the title yet` };

  return { good: true, says: 'The title and the line fit, and say what people type' };
}

/** What was looked at last. While it is looked at again, what it said before stays. */
export interface Looked {
  before: BeforeTheBlog | null;
  /** How many things must change first; null until it was looked at once. */
  things: number | null;
  /** The last words are being looked at now. */
  looking: boolean;
  failed: boolean;
  again: () => void;
}

/** Read when the post opens, and again whenever `turn` changes: once its words were kept. One reading for a page's button and its Check part. */
export function useBeforeTheBlog(uuid: string, turn: string | number): Looked {
  const { data, failed, again } = useRead<{ before: BeforeTheBlog }>(`everyday/posts/${encodeURIComponent(uuid)}/before`);
  const [last, setLast] = useState<{ before: BeforeTheBlog; turn: string | number } | null>(null);
  if (data !== null && data.before !== last?.before) setLast({ before: data.before, turn });
  const seen = useRef(turn);
  useEffect(() => {
    if (seen.current === turn) return;
    seen.current = turn;
    again();
  }, [turn, again]);
  const before = last?.before ?? null;

  return { before, things: before && before.findings.filter((f) => f.severity === 'block').length + before.said.length, looking: !failed && last?.turn !== turn, failed, again };
}

/**
 * The Check part of a post's page. What stands in the way comes first and says where it is; nothing here is a score.
 * The page itself is the product's, so it does the changing: `onSwap` puts other words in place of a sentence, and
 * answers false when it does not stand in one piece.
 */
export function BeforeItGoes({ uuid, looked, waiting = false, at, onShow, onSwap, onPut }: {
  uuid: string;
  looked: Looked;
  /** The last words are not kept yet: it may not go on the blog. */
  waiting?: boolean;
  /** The day it goes by itself. */
  at?: string | null;
  onShow: (where: { path: number[] | null; field: string | null; words: string | null; rule: string | null }) => void;
  onSwap: (said: NotToSay, instead: string | null) => boolean | Promise<boolean>;
  onPut: (onDay: boolean) => void;
}) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const { before: b, failed, again, looking } = looked;
  if (b === null) {
    return failed
      ? <div className="ge-panel"><h2 className="ge-h">It could not be looked at</h2><p className="ge-sub">What you wrote is safe.</p><Acts><Press look="go" onClick={again}>Try again</Press></Acts></div>
      : <div className="ge-panel" role="status" aria-label="Looking at the post"><h2 className="ge-h">Before it goes on the blog</h2><p className="ge-sub">I read every sentence and open every link.</p><div className="ge-bone" /><div className="ge-bone" /><div className="ge-bone" style={{ width: '60%' }} /></div>;
  }

  const stops = b.findings.filter((f) => f.severity === 'block');
  const better = b.findings.filter((f) => f.severity !== 'block');
  const things = looked.things ?? 0;
  const without = b.numbers.all - b.numbers.with_page;
  const google = googleSays(b.google);

  return (
    <div className="ge-panel">
      {b.said[0] !== undefined ? <NotSaid key={b.said[0].words} said={b.said[0]} more={b.said.length - 1} canEdit={canEdit} onShow={onShow} onSwap={onSwap} /> : null}
      <h2 className="ge-h">Before it goes on the blog</h2>
      <p className="ge-sub">{things > 0 ? `${things === 1 ? 'One thing' : `${things} things`} to change first.` : at ? `It goes by itself on ${moment(at)}.` : 'Nothing stands in its way.'}</p>
      <Rows label="What was looked at">
        {stops.map((f, i) => <OneFinding key={`${f.rule}-${i}`} finding={f} onShow={onShow} pill={<Pill tone="act">To change</Pill>} />)}
        <Row
          name={b.numbers.all === 0 ? 'No number is kept with its page' : without === 0 ? 'Every number has its page' : `${count(without, 'number has', 'numbers have')} no page behind ${without === 1 ? 'it' : 'them'}`}
          says={b.numbers.all === 0 ? 'Write a fee or a time with the page it is from, and we tell you when it changes' : `${count(b.numbers.all, 'number', 'numbers')}${b.numbers.pages.length > 0 ? `, from ${list(b.numbers.pages.slice(0, 3))}` : ''}`}
          pill={b.numbers.all > 0 && without === 0 ? <Pill tone="good">Good</Pill> : <Pill tone="new">Could be better</Pill>}
        >
          {b.numbers.all > 0 && without === 0 ? null : <Press look="text" onClick={() => onShow({ path: null, field: 'facts', words: null, rule: null })}>Look<span className="ge-hidden"> at the numbers</span></Press>}
        </Row>
        {b.links.broken.map((url) => (
          <Row key={url} name="A link does not open" says={host(url)} pill={<Pill tone="new">Could be better</Pill>}><Press look="text" onClick={() => onShow({ path: null, field: null, words: url, rule: 'link' })}>Show me<span className="ge-hidden"> {host(url)}</span></Press></Row>
        ))}
        {b.links.broken.length === 0 ? (
          <Row name={b.links.all === 0 ? 'It has no links' : b.links.unsure.length > 0 ? 'Most links work' : 'The links work'} pill={<Pill tone={b.links.unsure.length > 0 ? 'plain' : 'good'}>{b.links.unsure.length > 0 ? 'Look yourself' : 'Good'}</Pill>}
            says={b.links.unsure.length > 0 ? `${list(b.links.unsure.slice(0, 2).map(host))} did not let me look` : b.links.all > 0 ? count(b.links.all, 'link', 'links') : undefined} />
        ) : null}
        {b.said.length === 0 ? <Row name="No sentence promises a result" pill={<Pill tone="good">Good</Pill>} /> : (
          <Row name={b.said.length === 1 ? 'One sentence promises too much' : `${b.said.length} sentences promise too much`} says={quoted(b.said[0]!.words)} pill={<Pill tone="act">To change</Pill>} />
        )}
        <Row name="How Google shows it" says={google.says} pill={google.good ? <Pill tone="good">Good</Pill> : <Pill tone="new">Could be better</Pill>}><Go look="text" to={href('post_google', uuid)}>See it</Go></Row>
      </Rows>
      {better.length > 0 ? (
        <details className="ge-fold">
          <summary>{better.length === 1 ? 'One thing' : `${better.length} things`} could be better</summary>
          <Rows label="What could be better">{better.slice(0, MOST).map((f, i) => <OneFinding key={`${f.rule}-${i}`} finding={f} onShow={onShow} />)}</Rows>
        </details>
      ) : null}
      {failed ? <Say tone="warn">I could not look at your last change. <Press look="text" onClick={again}>Try again</Press></Say> : null}
      {canEdit ? (
        <Acts>
          <Press look="go" disabled={things > 0 || waiting || looking} onClick={() => onPut(false)}>{things > 0 ? 'Put it on the blog' : 'I read it, put it on the blog'}</Press>
          {things > 0 ? null : <Press look="text" disabled={waiting} onClick={() => onPut(true)}>{at ? 'On another day' : 'On a day I choose'}</Press>}
        </Acts>
      ) : null}
    </div>
  );
}

function OneFinding({ finding: f, pill, onShow }: { finding: Finding; pill?: React.ReactNode; onShow: (where: { path: null; field: string | null; words: string | null; rule: string }) => void }) {
  const said = saidOf(f);
  const field = f.rule.startsWith('readiness.') ? FIELDS[f.rule.slice(10)] ?? null : null;

  return (
    <Row name={said.name} says={said.says} pill={pill}>
      {field !== null || f.excerpt || f.part ? <Press look="text" onClick={() => onShow({ path: null, field, words: f.excerpt ?? null, rule: f.rule })}>Show me<span className="ge-hidden"> {said.name}</span></Press> : null}
    </Row>
  );
}

/** Which detail of the post each check is about. */
const FIELDS: Record<string, string> = { title: 'title', title_question: 'title', answer_length: 'answer', author: 'author_id', facts_dated: 'facts', meta_length: 'meta_description', reader_questions: 'reader_questions', next_step: 'cta_kind', category: 'category_id' };

function NotSaid({ said, more, canEdit, onShow, onSwap }: { said: NotToSay; more: number; canEdit: boolean; onShow: (where: { path: number[] | null; field: string | null; words: string; rule: string }) => void; onSwap: (said: NotToSay, instead: string | null) => boolean | Promise<boolean> }) {
  const [instead, setInstead] = useState('');
  const [busy, setBusy] = useState(false);
  const [by, setBy] = useState(false);
  const show = () => onShow({ path: said.path, field: said.field, words: said.words, rule: said.rule });

  async function swap(words: string | null) {
    setBusy(true);
    const done = await onSwap(said, words);
    setBusy(false);
    if (!done) {
      setBy(true);
      show();
    }
  }

  return (
    <section className="ge-notsaid" aria-label="One sentence may not be said">
      <h2 className="ge-h">One sentence may not be said</h2>
      <Say tone="warn" title={quoted(said.words)}>{/government/i.test(said.rule) ? 'We are not the government, and nothing we write may sound as if we were.' : 'Nobody can promise a time or an answer. The College does not allow it.'}</Say>
      {by ? <Say>Part of it is written in another way, such as a bold word. Change it on the page: I show you where it stands.</Say> : null}
      {canEdit ? (
        <>
          <Field label="Instead">{(id) => <textarea id={id} rows={3} maxLength={600} className={FIELD} value={instead} onChange={(e) => setInstead(e.target.value)} placeholder="For example: Most permits took about 8 weeks last month. The government decides." />}</Field>
          <Acts>
            <Press look="go" busy={busy} disabled={instead.trim() === ''} onClick={() => void swap(instead)}>Use these words</Press>
            <Press look="text" disabled={busy} onClick={() => void swap(null)}>Take the sentence out</Press>
            <Press look="text" onClick={show}>Show me<span className="ge-hidden"> the sentence</span></Press>
          </Acts>
        </>
      ) : null}
      {more > 0 ? <p className="ge-sub">{count(more, 'more sentence', 'more sentences')} after this one.</p> : null}
    </section>
  );
}
