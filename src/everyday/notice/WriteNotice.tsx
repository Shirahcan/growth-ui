import { useEffect, useState } from 'react';
import type { Announcement } from '../../announcements/AnnouncementsView';
import type { Pick } from '../../audience/TargetPicker';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, useRead } from '../host';
import { LetterView } from '../newsletter/LetterView';
import type { Letter } from '../newsletter/types';
import { DayHour, dayHourOf, momentOf, today } from '../newsletter/WhenStep';
import { Find, nameOf, Taken } from '../newsletter/WhoStep';
import { Acts, Bones, Card, Chips, Field, FIELD, NotLoaded, Picks, Press, Say, Steps, Win } from '../parts';
import { count, number } from '../words';
import { bodyOf, missing, targetOf, wordsOf, type Draft, type Where } from './types';

export type NoticeStep = 'who' | 'words' | 'last';
export const NOTICE_STEPS: NoticeStep[] = ['who', 'words', 'last'];

/** How many people it reaches, counted by the product for a choice nobody has kept yet. */
function useReach(target: unknown): { reach: number | null; counting: boolean; failed: boolean; again: () => void } {
  const { request, onError } = useGrowth();
  const [turn, setTurn] = useState(0);
  const body = JSON.stringify({ target });
  const [got, setGot] = useState<{ body: string; reach: number | null } | null>(null);
  useEffect(() => {
    let live = true;
    request<Envelope<{ reach: number }>>('POST', 'announcements/estimate', JSON.parse(body))
      .then((res) => live && setGot({ body, reach: unwrap(res).reach }))
      .catch((e) => {
        if (!live) return;
        onError(e);
        setGot({ body, reach: null });
      });

    return () => {
      live = false;
    };
  }, [request, onError, body, turn]);
  const current = got?.body === body;

  return { reach: current ? got.reach : null, counting: !current, failed: current && got.reach === null, again: () => { setGot(null); setTurn((t) => t + 1); } };
}

/** "184 clients see it", or people when it is not one group. */
function whomOf(d: Draft, groups: { key: string; label: string }[], reach: number): string {
  const only = d.picks.length === 1 ? d.picks[0] : null;
  if (only?.type === 'user') return nameOf(only);
  const group = only?.type === 'segment' ? groups.find((g) => g.key === only.segment) : undefined;
  if (group && reach !== 1) return `${number(reach)} ${group.label.toLowerCase()}`;

  return count(reach, 'person', 'people');
}

/** Three steps: who sees it, what it says, and the last look. Nothing is kept until the last one says so. */
export function WriteNotice({ uuid, was, draft: d, onDraft, step, onStep, onDone }: {
  uuid: string | null;
  /** How it was kept before. */
  was: Record<string, unknown> | null;
  draft: Draft;
  onDraft: (d: Draft) => void;
  step: NoticeStep;
  onStep: (step: NoticeStep) => void;
  onDone: (uuid: string, how: 'shown' | 'kept') => void;
}) {
  const { notices } = useEveryday();
  const groups = notices?.groups ?? [];
  const lacks = missing(d);
  // The address can name a later step than there are words for.
  const at: NoticeStep = step === 'last' && Object.keys(lacks).length > 0 ? 'words' : step;

  return (
    <Card>
      <Steps at={NOTICE_STEPS.indexOf(at) + 1} of={3} />
      {at === 'who' ? <Who d={d} groups={groups} onDraft={onDraft} onDone={() => onStep('words')} /> : null}
      {at === 'words' ? <Words d={d} onDraft={onDraft} onDone={() => onStep('last')} onBack={() => onStep('who')} /> : null}
      {at === 'last' ? <Last uuid={uuid} was={was} d={d} groups={groups} onDraft={onDraft} onBack={() => onStep('words')} onDone={onDone} /> : null}
    </Card>
  );
}

function Who({ d, groups, onDraft, onDone }: { d: Draft; groups: { key: string; label: string }[]; onDraft: (d: Draft) => void; onDone: () => void }) {
  const counts = useRead<{ groups: { key: string; count: number }[] }>('audience/platform-groups');
  const { reach, counting, failed, again } = useReach(targetOf(d, groups));
  const [finding, setFinding] = useState(false);
  const only = d.picks.length === 1 && d.picks[0]!.type === 'segment' ? d.picks[0]!.segment : null;
  const chip = d.picks.length === 0 ? '' : only !== null && groups.some((g) => g.key === only) ? only : null;
  const of = (key: string) => counts.data?.groups.find((g) => g.key === key)?.count;
  const withCount = (label: string, n: number | undefined) => (n === undefined ? label : `${label}, ${number(n)}`);
  const all = groups.map((g) => of(g.key));

  return (
    <>
      <h2 className="ge-h">Who should see it?</h2>
      <p className="ge-sub">Only people with an account, where they work already.</p>
      <div className="ge-choose">
        <Chips label="Who should see it" value={chip} onChange={(v) => onDraft({ ...d, picks: v === '' ? [] : [{ type: 'segment', segment: v, label: groups.find((g) => g.key === v)?.label }] })} options={[
          { value: '', label: withCount('Everybody', all.length > 0 && all.every((n) => n !== undefined) ? all.reduce<number>((a, n) => a + n!, 0) : undefined) },
          ...groups.map((g) => ({ value: g.key, label: withCount(g.label, of(g.key)) })),
        ]} />
      </div>
      {chip === null ? <Taken label="Only these" picks={d.picks} onLess={(p: Pick) => onDraft({ ...d, picks: d.picks.filter((x) => x !== p) })} /> : null}
      {d.out.length > 0 ? <Taken label="Left out" picks={d.out} onLess={(p: Pick) => onDraft({ ...d, out: d.out.filter((x) => x !== p) })} /> : null}
      <Acts><Press look="text" onClick={() => setFinding(true)}>{chip === null ? 'Add a group or a person' : 'One group or one person'}</Press></Acts>
      <div aria-live="polite" aria-busy={counting}>
        {failed ? <NotLoaded what="The people" says="Nothing is shown to anybody yet." again={again} />
          : counting ? <Say>Counting…</Say>
            : reach === 0 ? <Say title="Nobody sees it" tone="warn">Nobody with an account belongs to these.</Say>
              : <Say>{count(reach!, 'person sees', 'people see')} it.</Say>}
      </div>
      <Acts><Press look="go" disabled={counting || failed || reach === 0} onClick={onDone}>Go on</Press></Acts>
      {finding ? <Find accounts choice={{ audience: null, picks: d.picks, out: d.out }} onChoice={(c) => onDraft({ ...d, picks: c.picks })} onClose={() => setFinding(false)} /> : null}
    </>
  );
}

/** Title, message and button: the same fields while it is written and while it shows. */
export function WordFields({ d, onDraft, said }: { d: Draft; onDraft: (d: Draft) => void; said: ReturnType<typeof missing> }) {
  return (
    <>
      <Field label="Title" need refused={said.title}>{(id) => <input id={id} className={FIELD} maxLength={200} value={d.title} onChange={(e) => onDraft({ ...d, title: e.target.value })} />}</Field>
      <Field label="Message" need refused={said.words}>{(id) => <textarea id={id} className={FIELD} maxLength={5000} value={d.words} onChange={(e) => onDraft({ ...d, words: e.target.value })} />}</Field>
      <Field label="Button, if there is something to press">{(id) => <input id={id} className={FIELD} maxLength={80} value={d.button} onChange={(e) => onDraft({ ...d, button: e.target.value })} placeholder="See how" />}</Field>
      {d.button.trim() !== '' ? <Field label="Where the button leads" need refused={said.link} hint="A page here, such as /client/documents, or a whole address">{(id) => <input id={id} className={FIELD} maxLength={500} value={d.link} onChange={(e) => onDraft({ ...d, link: e.target.value })} />}</Field> : null}
    </>
  );
}

function Words({ d, onDraft, onDone, onBack }: { d: Draft; onDraft: (d: Draft) => void; onDone: () => void; onBack: () => void }) {
  const { notices } = useEveryday();
  const [tried, setTried] = useState(false);
  const [telling, setTelling] = useState(false);
  const lacks = missing(d);
  const said = tried ? lacks : {};

  return (
    <>
      <h2 className="ge-h">What does it say?</h2>
      <WordFields d={d} onDraft={onDraft} said={said} />
      <p className="ge-label">Where it shows<span className="ge-star" title="Needed"> *</span></p>
      <Picks<Where> label="Where it shows" taken={d.where ? [d.where] : []} onTake={(where) => onDraft({ ...d, where })} options={[
        { value: 'top', label: 'On top of the page', says: 'Until they close it' },
        { value: 'messages', label: 'In their messages', says: 'It stays there. Also as an email, to those who accept them' },
        { value: 'must', label: 'They must say they read it', says: 'Only for something they have to know' },
      ]} />
      {said.where ? <p className="ge-refused" role="alert">{said.where}</p> : null}
      <Acts>
        <Press look="go" onClick={() => (Object.keys(lacks).length > 0 ? setTried(true) : onDone())}>Go on</Press>
        {notices?.write ? <Press onClick={() => setTelling(true)}>Write it for me</Press> : null}
        <Press look="text" onClick={onBack}>Go back</Press>
      </Acts>
      {telling && notices?.write ? <Tell title="What should they know?" example="They can now sign their papers on the phone, with a finger" write={notices.write} onClose={() => setTelling(false)} onGot={(w) => {
        onDraft({ ...d, title: w.title || d.title, words: w.words || d.words, button: w.button || d.button, link: w.link || d.link });
        setTelling(false);
      }} /> : null}
    </>
  );
}

/** What it is about, in the person's own words; the assistant writes from them. */
export function Tell<T>({ title, example, write, onGot, onClose }: { title: string; example: string; write: (about: string) => Promise<T>; onGot: (got: T) => void; onClose: () => void }) {
  const { onError } = useGrowth();
  const [about, setAbout] = useState('');
  const [busy, setBusy] = useState(false);

  async function go() {
    setBusy(true);
    try {
      onGot(await write(about.trim()));
    } catch (e) {
      onError(e);
      setBusy(false);
    }
  }

  return (
    <Win title={title} onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={about.trim().length < 5} onClick={() => void go()}>{busy ? 'Writing…' : 'Write it for me'}</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="In your own words" need hint="You read it and change it before anybody sees it.">{(id) => <textarea id={id} className={FIELD} maxLength={2000} value={about} onChange={(e) => setAbout(e.target.value)} placeholder={example} />}</Field>
    </Win>
  );
}

function Last({ uuid, was, d, groups, onDraft, onBack, onDone }: {
  uuid: string | null; was: Record<string, unknown> | null; d: Draft; groups: { key: string; label: string }[];
  onDraft: (d: Draft) => void; onBack: () => void; onDone: (uuid: string, how: 'shown' | 'kept') => void;
}) {
  const { request, onError } = useGrowth();
  const { reach, counting, failed, again } = useReach(targetOf(d, groups));
  const [from, setFrom] = useState<'now' | 'day'>('now');
  const [{ date, time }, setDay] = useState(() => dayHourOf(null));
  const [busy, setBusy] = useState<'show' | 'keep' | 'letter' | null>(null);
  const [refused, setRefused] = useState<{ at: 'day' | 'until' | null; why: string } | null>(null);
  const [letter, setLetter] = useState<Letter | null>(null);
  // Kept by a press that was then refused: the next press goes on with the same one.
  const [saved, setSaved] = useState(uuid);
  const mail = d.where === 'messages';

  if (counting && !failed) return <Bones what="the last look" />;
  if (failed) return <NotLoaded what="The people" says="Nothing is shown to anybody yet." again={again} />;

  async function press(how: 'show' | 'keep') {
    const at = momentOf(date, time);
    if (how === 'show' && from === 'day') {
      if (at === null) return setRefused({ at: 'day', why: 'Choose a day.' });
      if (at.getTime() < Date.now()) return setRefused({ at: 'day', why: 'That time has passed. Choose a later one.' });
      if (!mail && d.until !== '' && d.until < date) return setRefused({ at: 'until', why: 'That is before the day it begins.' });
    }
    if (!mail && d.until !== '' && d.until < today()) return setRefused({ at: 'until', why: 'That day has passed. Choose a later one.' });
    setBusy(how);
    setRefused(null);
    try {
      const body = bodyOf(d, groups, was);
      const kept = unwrap(await (saved === null
        ? request<Envelope<{ announcement: Announcement }>>('POST', 'announcements', body)
        : request<Envelope<{ announcement: Announcement }>>('PUT', `announcements/${saved}`, body))).announcement.uuid;
      setSaved(kept);
      if (how === 'show') await (from === 'now' ? request('POST', `announcements/${kept}/publish`, {}) : request('POST', `announcements/${kept}/schedule`, { scheduled_at: at!.toISOString() }));
      onDone(kept, how === 'show' ? 'shown' : 'kept');
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused({ at: null, why });
      setBusy(null);
    }
  }
  async function read() {
    setBusy('letter');
    setRefused(null);
    try {
      const got = unwrap(await request<Envelope<{ letter: Omit<Letter, 'text'> }>>('POST', 'everyday/notices/letter', wordsOf(d))).letter;
      setLetter({ ...got, text: `${d.words.trim()}${d.button.trim() ? `\n\n${d.button.trim()}: ${d.link.trim()}` : ''}` });
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused({ at: null, why });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <h2 className="ge-h">This is what {whomOf(d, groups, reach!)} {reach === 1 ? 'sees' : 'see'}</h2>
      <Say title={d.title.trim()}>
        <span className="ge-words">{d.words.trim()}</span>
        {d.button.trim() ? <b className="ge-choose">{d.button.trim()}</b> : null}
        {d.where === 'must' ? <span className="ge-soft">It stays until they press that they read it.</span> : null}
      </Say>
      <Field label={mail ? 'It goes out' : 'From'}>{(id) => <select id={id} className={FIELD} value={from} onChange={(e) => { setFrom(e.target.value as 'now' | 'day'); setRefused(null); }}><option value="now">As soon as I press</option><option value="day">On a day I choose</option></select>}</Field>
      {from === 'day' ? <DayHour date={date} time={time} refused={refused?.at === 'day' ? refused.why : null} onChange={(nd, t) => { setDay({ date: nd, time: t }); setRefused(null); }} /> : null}
      {mail ? <Say>It cannot be called back once it is in their messages.</Say> : <Until d={d} onDraft={(n) => { onDraft(n); setRefused(null); }} refused={refused?.at === 'until' ? refused.why : null} />}
      {refused?.at === null ? <Say tone="warn">{refused.why}</Say> : null}
      <Acts>
        <Press look="go" busy={busy === 'show'} disabled={busy !== null || reach === 0} onClick={() => void press('show')}>{mail ? 'Send it' : 'Show it'}</Press>
        {mail ? <Press busy={busy === 'letter'} disabled={busy !== null} onClick={() => void read()}>Read the email</Press> : null}
        <Press look="text" busy={busy === 'keep'} disabled={busy !== null} onClick={() => void press('keep')}>Keep it for later</Press>
        <Press look="text" disabled={busy !== null} onClick={onBack}>Go back</Press>
      </Acts>
      {letter ? <Win title="The email they get" onClose={() => setLetter(null)} acts={<Press look="go" onClick={() => setLetter(null)}>Go back</Press>}><LetterView letter={letter} /></Win> : null}
    </>
  );
}

export function Until({ d, onDraft, refused }: { d: Draft; onDraft: (d: Draft) => void; refused: string | null }) {
  const [first] = useState(today);

  return <Field label="Until" refused={refused} hint={d.until === '' ? 'Without a day, it shows until somebody stops it.' : undefined}>{(id) => <input id={id} type="date" className={FIELD} min={first} value={d.until} onChange={(e) => onDraft({ ...d, until: e.target.value })} />}</Field>;
}
