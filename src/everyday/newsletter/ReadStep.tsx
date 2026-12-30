import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { refusalOf, useEveryday, useRead } from '../host';
import { Acts, Bones, Field, FIELD, Go, NotLoaded, Press, Say, Win } from '../parts';
import { count, number } from '../words';
import { LetterView } from './LetterView';
import type { Letter, Newsletter } from './types';

/** Exactly what they get, before anybody gets it. */
export function ReadStep({ letter: c, reach, again, onDone, onBack }: { letter: Newsletter; reach: number | null; again: () => void; onDone: () => void; onBack: () => void }) {
  const { request, onError, notify } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again: readAgain } = useRead<{ letter: Letter }>(`everyday/campaigns/${c.uuid}/letter`);
  const [asking, setAsking] = useState<'two' | 'test' | null>(null);
  const [busy, setBusy] = useState(false);

  if (data === null) return failed ? <NotLoaded what="The email" says="Its words are safe." again={readAgain} /> : <Bones what="the email" />;

  async function right() {
    setBusy(true);
    try {
      await request('POST', `everyday/campaigns/${c.uuid}/right`, {});
      again();
      onDone();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="ge-h">What they get</h2>
      <p className="ge-sub">Exactly this. We do not know their names, so everybody is greeted the same.</p>
      {c.subject_b ? <Say title="Two subjects are tried">The other one: “{c.subject_b}”</Say> : null}
      <LetterView letter={data.letter} />
      <Acts>
        <Press look="go" busy={busy} onClick={() => void right()}>It is right</Press>
        <Go to={href('newsletter', c.uuid)}>Change the words</Go>
        {c.kind === 'regular' ? <Press look="text" onClick={() => setAsking('two')}>{c.subject_b ? 'Change the two subjects' : 'Try two subjects'}</Press> : null}
        <Press look="text" onClick={() => setAsking('test')}>Send me one to look at</Press>
        <Press look="text" onClick={onBack}>Go back</Press>
      </Acts>
      {asking === 'two' ? <TwoSubjects c={c} reach={reach} onClose={() => setAsking(null)} onDone={(words) => { setAsking(null); notify(words); again(); readAgain(); }} /> : null}
      {asking === 'test' ? <SendOne onClose={() => setAsking(null)} send={(email) => request('POST', `campaigns/${c.uuid}/test`, { email })} /> : null}
    </>
  );
}

function TwoSubjects({ c, reach, onClose, onDone }: { c: Newsletter; reach: number | null; onClose: () => void; onDone: (words: string) => void }) {
  const { request, onError } = useGrowth();
  const [first, setFirst] = useState(c.subject);
  const [second, setSecond] = useState(c.subject_b ?? '');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const few = reach !== null && reach < c.subjects.least;
  const each = reach === null ? null : Math.max(1, Math.ceil((reach * c.subjects.each) / 100));

  async function keep(subject: string, other: string | null, words: string) {
    setBusy(true);
    setRefused(null);
    try {
      await request('PUT', `campaigns/${c.uuid}`, { subject, subject_b: other });
      onDone(words);
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <Win title="Try two subjects" says={`Half of a small group gets each. After ${count(c.subjects.hours, 'hour', 'hours')} the one that led more people on to read goes to the rest.`} onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={few || first.trim() === '' || second.trim() === '' || first.trim() === second.trim()} onClick={() => void keep(first.trim(), second.trim(), 'Both subjects are tried.')}>Try both</Press>
      <Press look="text" disabled={busy || first.trim() === ''} onClick={() => (c.subject_b || first.trim() !== c.subject ? void keep(first.trim(), null, 'One subject goes to everybody.') : onClose())}>Only the first</Press>
    </>}>
      <Field label="First" need>{(id) => <input id={id} className={FIELD} maxLength={255} value={first} onChange={(e) => setFirst(e.target.value)} />}</Field>
      <Field label="Second" need refused={refused}>{(id) => <input id={id} className={FIELD} maxLength={255} value={second} onChange={(e) => setSecond(e.target.value)} />}</Field>
      {few ? <Say title="Too few people for this" tone="warn">It takes {number(c.subjects.least)} to say anything, and {count(reach ?? 0, 'person gets', 'people get')} this one. Send it with one subject.</Say>
        : each !== null ? <Say>{number(each)} people get the first and {number(each)} the second. {number(Math.max(0, (reach ?? 0) - 2 * each))} wait {count(c.subjects.hours, 'hour', 'hours')}.</Say> : null}
    </Win>
  );
}

/** One copy to one address, marked as a test. */
export function SendOne({ onClose, send }: { onClose: () => void; send: (to: string) => Promise<unknown> }) {
  const { onError, notify } = useGrowth();
  const { me } = useEveryday();
  const [to, setTo] = useState(me ?? '');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setRefused(null);
    try {
      await send(to.trim());
      notify(`Sent to ${to.trim()}.`);
      onClose();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <Win title="Send me one to look at" says="Only this address gets it. It says “Test”, and is not counted." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={!/^\S+@\S+\.\S+$/.test(to.trim())} onClick={() => void go()}>Send it</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="To" need refused={refused}>{(id) => <input id={id} type="email" className={FIELD} maxLength={190} value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
    </Win>
  );
}
