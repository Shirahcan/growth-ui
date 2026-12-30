import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { monthLabel, shiftMonth, thisMonth } from '../plan/dates';
import type { PlanCalendarItem, PlanIdea, PlanIdeas, SkipReason } from '../plan/types';
import { refusalOf, useEveryday, usePlace, useRead } from './host';
import { Acts, Bones, Card, Chips, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from './parts';
import { count, moment, number, weekday } from './words';

const REASONS: { value: SkipReason; label: string }[] = [
  { value: 'already_covered', label: 'We told it already' },
  { value: 'not_our_audience', label: 'Not our readers' },
  { value: 'wrong_timing', label: 'Not now' },
  { value: 'other', label: 'Something else' },
];

const WHAT = { idea: 'Idea', post: 'Post', campaign: 'Newsletter' } as const;

interface Ends {
  by_date: { date: string; subscribed: number; pending: number }[];
}

interface Dated {
  key: string;
  at: string;
  says: string;
  title: string;
  to: string;
  verb: string;
  pill: { tone: 'good' | 'act' | 'plain'; words: string };
}

/** Everything with a day in one month, the first day on top. */
function inOrder(items: PlanCalendarItem[], ends: Ends | null, month: string, place: ReturnType<typeof useEveryday>['href']): Dated[] {
  const rows: Dated[] = items.filter((i) => i.kind !== 'signal').map((i) => {
    const kind = i.kind as keyof typeof WHAT;
    const ref = i.href.split('/')[1] ?? '';

    return {
      key: `${i.kind}-${i.href}-${i.title}`, at: i.at ?? i.date ?? '', title: i.title || 'Without a title', says: WHAT[kind],
      to: kind === 'campaign' ? place('newsletter_send', ref) : i.href.startsWith('blog/') ? place('post', ref) : place('plan'), verb: 'Open',
      pill: kind === 'idea' ? (i.href.startsWith('blog/') ? { tone: 'act', words: 'Being written' } : { tone: 'plain', words: 'Not written' }) : { tone: 'good', words: 'Goes out by itself' },
    };
  });
  for (const e of ends?.by_date ?? []) {
    const people = e.subscribed + e.pending;
    rows.push({ key: `ends-${e.date}`, at: e.date, title: `${count(people, 'person’s permission', 'people’s permission')} to be written to ends`, says: 'After that day we may not write to them', to: place('permission_ends'), verb: 'Look at it', pill: { tone: 'act', words: 'A last day' } });
  }

  // The service sends a day on either side of the month, for readers in other time zones.
  return rows.filter((r) => r.at !== '' && localMonth(r.at) === month).sort((a, b) => a.at.localeCompare(b.at));
}

const localMonth = (at: string) => {
  const d = at.length === 10 ? new Date(`${at}T12:00:00`) : new Date(at);

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const said = (at: string) => (at.length === 10 ? weekday(at) : moment(at));

/** One month as a calendar file. */
export function calendarFile(rows: { key: string; at: string; title: string; says: string }[]): string {
  const clean = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\s*\n\s*/g, ' ');
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const events = rows.flatMap((r) => {
    const start = r.at.length === 10 ? `DTSTART;VALUE=DATE:${r.at.replace(/-/g, '')}` : `DTSTART:${stamp(new Date(r.at))}`;

    return ['BEGIN:VEVENT', `UID:${encodeURIComponent(r.key)}@growth`, `DTSTAMP:${stamp(new Date())}`, start, `SUMMARY:${clean(r.title)}`, `DESCRIPTION:${clean(r.says)}`, 'END:VEVENT'];
  });

  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//growth//everyday//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}

export function ComesNextPage() {
  const { request, onError, canEdit } = useGrowth();
  const { href } = useEveryday();
  const now = thisMonth();
  const [month, setMonth] = useState(now);
  const calendar = useRead<{ items: PlanCalendarItem[] }>(`plan/calendar?month=${month}`);
  const ends = useRead<{ lapsing: Ends }>('audience/lapsing');
  const ideas = useRead<PlanIdeas>(`plan/ideas?month=${now}`);
  const [busy, setBusy] = useState(false);
  usePlace('What comes next', 'Everything with a day, and ideas without one', { label: 'This week', href: href('week') });

  // While ideas are being written the page asks again; the writing never happens inside a request.
  const writing = ideas.data?.writing === true;
  const { again } = ideas;
  useEffect(() => {
    if (!writing) return;
    const timer = setTimeout(again, 4000);

    return () => clearTimeout(timer);
  }, [writing, again, ideas.data]);

  const rows = calendar.data === null ? [] : inOrder(calendar.data.items, ends.data?.lapsing ?? null, month, href);
  const open = ideas.data?.ideas.filter((i) => i.status === 'idea') ?? [];
  const undated = ideas.data?.ideas.filter((i) => i.status === 'accepted' && i.planned_for === null) ?? [];
  const left = ideas.data?.ideas.filter((i) => i.status === 'skipped').length ?? 0;

  function save() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([calendarFile(rows)], { type: 'text/calendar' }));
    link.download = `growth-${month}.ics`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function more() {
    setBusy(true);
    try {
      await request('POST', 'plan/ideas/more', { month: now });
      again();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ge-two">
      {calendar.data === null ? (calendar.failed ? <NotLoaded what="The days" again={calendar.again} /> : <Bones what="the days" />) : (
        <Card title={monthLabel(month).split(' ')[0]} says={rows.length === 0 ? 'Nothing has a day in this month.' : undefined}>
          <Rows label="Everything with a day">
            {rows.map((r) => <Row key={r.key} name={said(r.at)} says={`${r.title}. ${r.says}`} pill={<Pill tone={r.pill.tone}>{r.pill.words}</Pill>}><Go look="text" to={r.to}>{r.verb}</Go></Row>)}
          </Rows>
          <Acts>
            {month !== now ? <Press onClick={() => setMonth(shiftMonth(month, -1))}>{monthLabel(shiftMonth(month, -1)).split(' ')[0]}</Press> : null}
            <Press onClick={() => setMonth(shiftMonth(month, 1))}>{monthLabel(shiftMonth(month, 1)).split(' ')[0]}</Press>
            {rows.length > 0 ? <Press look="text" onClick={save}>Copy into my calendar</Press> : null}
          </Acts>
        </Card>
      )}
      {ideas.data === null ? (ideas.failed ? <NotLoaded what="The ideas" again={again} /> : <Bones what="the ideas" />) : (
        <Card title="Ideas, from what people asked" says={writing ? 'I am looking for more. They come here in a moment.' : open.length === 0 && undated.length === 0 ? 'No idea waits for a decision.' : 'Questions people typed, and news from the official pages. No names.'}>
          <Rows label="Ideas">
            {undated.map((i) => <Row key={i.uuid} wide name={i.title} says="You took it. It has no day yet"><Go to={href('idea', i.uuid)}>Look at it</Go></Row>)}
            {open.map((i) => <Row key={i.uuid} wide name={i.title} says={<span className="ge-short">{i.why}</span>}><Go to={href('idea', i.uuid)}>Look at it</Go></Row>)}
          </Rows>
          {(ideas.data.notices ?? []).map((n) => <Say key={n} tone="warn">{n}</Say>)}
          <Acts>
            {canEdit ? <Press busy={busy || writing} onClick={() => void more()}>Find more ideas</Press> : null}
            {left > 0 ? <Go look="text" to={href('ideas_out')}>Left out, {number(left)}</Go> : null}
          </Acts>
        </Card>
      )}
    </div>
  );
}

const isMove = (idea: PlanIdea) => idea.status === 'idea' || idea.status === 'accepted';

export function IdeaPage({ uuid }: { uuid: string }) {
  const { request, notify, onError, words, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const { data, failed, again } = useRead<{ idea: PlanIdea }>(`plan/ideas/${encodeURIComponent(uuid)}`);
  const [asking, setAsking] = useState<'day' | 'no' | null>(null);
  const idea = data?.idea ?? null;
  usePlace(idea?.title ?? 'An idea', idea ? 'An idea' : undefined, { label: 'What comes next', href: href('plan') });

  if (idea === null) return <Mid>{failed ? <NotLoaded what="This idea" again={again} /> : <Bones what="the idea" />}</Mid>;
  const whom = words.audiences[idea.audience];

  const change = async (what: () => Promise<unknown>, done: string) => {
    try {
      await what();
      notify(done);
      go(href('plan'));
    } catch (e) {
      onError(e);
    }
  };

  return (
    <Mid>
      <Card title={idea.title} says={idea.why}>
        {whom || idea.planned_for ? <Say>{[whom ? `For: ${whom}.` : null, idea.planned_for ? `Its day is ${weekday(idea.planned_for)}.` : null].filter(Boolean).join(' ')}</Say> : null}
        <Acts>
          {idea.post_uuid ? <Go look="go" to={href('post', idea.post_uuid)}>Open the post</Go> : canEdit && isMove(idea) ? <Go look="go" to={href('start', idea.uuid)}>Write it</Go> : null}
          {canEdit && isMove(idea) ? <Press onClick={() => setAsking('day')}>{idea.planned_for ? 'Another day' : 'Put it on a day'}</Press> : null}
          {canEdit && isMove(idea) && !idea.post_uuid ? <Press look="text" onClick={() => setAsking('no')}>Not for us</Press> : null}
          {canEdit && idea.status === 'skipped' ? <Press look="go" onClick={() => void change(() => request('POST', `plan/ideas/${idea.uuid}/undo`, {}), 'It stands under ideas again.')}>Bring it back</Press> : null}
        </Acts>
      </Card>
      {asking === 'day' ? <DayWindow idea={idea} onClose={() => setAsking(null)} onDone={(d) => change(async () => {
        if (idea.status === 'idea') await request('POST', `plan/ideas/${idea.uuid}/accept`, { planned_for: d });
        await request('POST', `plan/ideas/${idea.uuid}/schedule`, { planned_for: d });
      }, `It stands on ${weekday(d)}.`)} /> : null}
      {asking === 'no' ? <NoWindow onClose={() => setAsking(null)} onDone={(reason, note) => change(() => request('POST', `plan/ideas/${idea.uuid}/skip`, { reason, note }), 'Left out. I learn from it.')} /> : null}
    </Mid>
  );
}

function DayWindow({ idea, onClose, onDone }: { idea: PlanIdea; onClose: () => void; onDone: (day: string) => Promise<void> }) {
  const [day, setDay] = useState(idea.planned_for ?? '');
  const [busy, setBusy] = useState(false);

  return (
    <Win title="Put it on a day" says="It stands under What comes next. Nothing goes out by itself." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={day === ''} onClick={() => { setBusy(true); void onDone(day).finally(() => setBusy(false)); }}>Put it there</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="Day" need>{(at) => <input id={at} type="date" className={FIELD} value={day} onChange={(e) => setDay(e.target.value)} />}</Field>
    </Win>
  );
}

function NoWindow({ onClose, onDone }: { onClose: () => void; onDone: (reason: SkipReason, note: string | null) => Promise<void> }) {
  const [reason, setReason] = useState<SkipReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <Win title="Not for us?" says="I learn from this: I bring fewer of that kind." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={reason === null} onClick={() => { setBusy(true); void onDone(reason!, note.trim() || null).finally(() => setBusy(false)); }}>Leave it out</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <p className="ge-label">Why<span className="ge-star" title="Needed"> *</span></p>
      <Chips label="Why" value={reason} options={REASONS} onChange={setReason} />
      <Field label="A word about it, if you like">{(at) => <input id={at} className={FIELD} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
    </Win>
  );
}

export function IdeasLeftOut() {
  const { request, notify, onError, canEdit } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<PlanIdeas>(`plan/ideas?month=${thisMonth()}`);
  const [busy, setBusy] = useState<string | null>(null);
  usePlace('Ideas we left out', undefined, { label: 'What comes next', href: href('plan') });
  if (data === null) return <Mid>{failed ? <NotLoaded what="The ideas" again={again} /> : <Bones what="the ideas" />}</Mid>;
  const out = data.ideas.filter((i) => i.status === 'skipped');
  if (out.length === 0) return <Mid><Card title="Nothing is left out" says="Ideas you do not want stand here for the month."><Acts><Go to={href('plan')}>Back to what comes next</Go></Acts></Card></Mid>;

  async function bringBack(idea: PlanIdea) {
    setBusy(idea.uuid);
    try {
      await request('POST', `plan/ideas/${idea.uuid}/undo`, {});
      notify('It stands under ideas again.');
      again();
    } catch (e) {
      const why = refusalOf(e);
      if (why) notify(why);
      else onError(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Mid>
      <Card>
        <Rows label="Ideas we left out">
          {out.map((i) => (
            <Row key={i.uuid} name={i.title} says={`Left out: ${(REASONS.find((r) => r.value === i.skip_reason)?.label ?? 'Something else').toLowerCase()}`}>
              {canEdit ? <Press look="text" busy={busy === i.uuid} onClick={() => void bringBack(i)}>Bring it back</Press> : null}
            </Row>
          ))}
        </Rows>
      </Card>
    </Mid>
  );
}
