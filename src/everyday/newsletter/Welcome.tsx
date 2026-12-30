import { RichTextEditor } from '@shirahcan/ai-ui/editor';
import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Chips, Dots, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { count, number } from '../words';
import { LetterView } from './LetterView';
import { SendOne } from './ReadStep';
import type { Letter } from './types';

type For = 'any' | 'topic' | 'landing';
interface AnEmail { n: number; hours: number; subject: string; preheader: string | null; html: string; sent: number; seen: number; opened: number }
export interface Welcome {
  uuid: string;
  name: string;
  on: boolean;
  for: { kind: For; value: string | null; label: string | null };
  inside: number;
  done: number;
  emails: AnEmail[];
}

const days = (hours: number) => Math.round(hours / 24);
/** Days after saying yes on which this one is due. */
const dueOn = (s: Welcome, n: number) => days(s.emails.filter((e) => e.n <= n).reduce((sum, e) => sum + e.hours, 0));
const forWhom = (s: Welcome) => (s.for.kind === 'topic' ? `Who follows ${s.for.label ?? 'a subject'}` : s.for.kind === 'landing' ? `Who comes by ${s.for.label ? `“${s.for.label}”` : 'a sign-up page'}` : 'Everybody new');
const sayIt = (e: unknown, onError: (e: unknown) => void, set: (why: string) => void) => {
  const why = refusalOf(e);
  if (why === null) onError(e);
  else set(why);
};

/** What somebody new gets by itself. */
export function WelcomePage() {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ series: Welcome[] }>('everyday/welcome');
  const [starting, setStarting] = useState(false);
  usePlace('Welcome emails', 'What somebody new gets by itself, after saying yes', { label: 'Written', href: href('written', 'newsletter') });

  if (data === null) return <Mid>{failed ? <NotLoaded what="The welcome emails" says="They go out as before." again={again} /> : <Bones what="the welcome emails" />}</Mid>;

  return (
    <Mid>
      {data.series.length === 0 ? (
        <Card title="Nobody new gets an email yet" says="A few emails in the first days, so that they know who we are and what we do. They go out by themselves.">
          {canEdit ? <Acts><Press look="go" onClick={() => setStarting(true)}>Write the first</Press></Acts> : null}
        </Card>
      ) : (
        <Card>
          <Rows label="Welcome emails">
            {data.series.map((s) => (
              <Row key={s.uuid} name={s.name} pill={<Pill tone={s.on ? 'good' : 'plain'}>{s.on ? 'On' : 'Off'}</Pill>} says={[
                forWhom(s),
                s.emails.length === 0 ? 'nothing written yet' : `${count(s.emails.length, 'email', 'emails')}${dueOn(s, s.emails.length) > 0 ? ` in ${count(dueOn(s, s.emails.length), 'day', 'days')}` : ''}`,
              ].join(', ') + (s.inside > 0 ? `. ${count(s.inside, 'person is', 'people are')} in it now` : s.done === 0 ? '. Never sent' : '')}>
                <Go to={href('welcome_one', s.uuid)}>Open<span className="ge-hidden"> {s.name}</span></Go>
              </Row>
            ))}
          </Rows>
          {canEdit ? <Acts><Press look="go" onClick={() => setStarting(true)}>Write another</Press></Acts> : null}
        </Card>
      )}
      {starting ? <Start onClose={() => setStarting(false)} /> : null}
    </Mid>
  );
}

function Start({ onClose }: { onClose: () => void }) {
  const { request, onError } = useGrowth();
  const { href, go } = useEveryday();
  const topics = useRead<{ audience: { topics: { key: string; label: string }[] | null } }>('settings/audience');
  const pages = useRead<{ pages: { uuid: string; name: string }[] }>('landing-pages');
  const [kind, setKind] = useState<For>('any');
  const [value, setValue] = useState('');
  const [name, setName] = useState('For everybody new');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const some = kind === 'topic' ? (topics.data?.audience.topics ?? []).map((t) => ({ value: t.key, label: t.label })) : (pages.data?.pages ?? []).map((p) => ({ value: p.uuid, label: p.name }));

  async function start() {
    setBusy(true);
    setRefused(null);
    try {
      const res = unwrap(await request<Envelope<{ series: Welcome }>>('POST', 'everyday/welcome', { name: name.trim(), for: kind, value: kind === 'any' ? null : value }));
      go(href('welcome_email', `${res.series.uuid}/new`));
    } catch (e) {
      sayIt(e, onError, setRefused);
      setBusy(false);
    }
  }

  return (
    <Win title="Who gets them?" says="Only people who say yes from the day you switch it on. Nobody who is here already." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={name.trim() === '' || (kind !== 'any' && value === '')} onClick={() => void start()}>Write the first email</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <div className="ge-choose"><Chips<For> label="Who gets them" value={kind} onChange={(k) => { setKind(k); setValue(''); }} options={[{ value: 'any', label: 'Everybody new' }, { value: 'topic', label: 'Who follows a subject' }, { value: 'landing', label: 'Who comes by a sign-up page' }]} /></div>
      {kind !== 'any' ? (
        <Field label={kind === 'topic' ? 'The subject' : 'The sign-up page'} need hint={some.length === 0 ? 'There is none yet.' : undefined}>
          {(id) => <select id={id} className={FIELD} value={value} onChange={(e) => setValue(e.target.value)}><option value="">Choose one</option>{some.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
        </Field>
      ) : null}
      <Field label="What we call it" need refused={refused} hint="Only we see it.">{(id) => <input id={id} className={FIELD} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
    </Win>
  );
}

export function WelcomeOne({ uuid }: { uuid: string }) {
  const { request, onError, notify, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const { data, failed, again } = useRead<{ series: Welcome }>(`everyday/welcome/${encodeURIComponent(uuid)}`);
  const [asking, setAsking] = useState<'off' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const s = data?.series ?? null;
  usePlace(s?.name ?? 'Welcome emails', 'Welcome emails', { label: 'Welcome emails', href: href('welcome') });

  if (s === null) return <Mid>{failed ? <NotLoaded what="The welcome emails" says="They go out as before." again={again} /> : <Bones what="the welcome emails" />}</Mid>;

  async function act(call: () => Promise<unknown>, done: string, then: () => void = again) {
    setBusy(true);
    setRefused(null);
    try {
      await call();
      notify(done);
      then();
    } catch (e) {
      sayIt(e, onError, setRefused);
    } finally {
      setBusy(false);
      setAsking(null);
    }
  }
  const turn = (on: boolean) => act(() => request('POST', `everyday/welcome/${uuid}/turn`, { on }), on ? 'It is on. Whoever says yes from now on gets them.' : 'It is off.');

  return (
    <Mid>
      <Card title="What they get, and when" says="Not within a day of a newsletter: nobody gets two emails from us on one day.">
        <Acts><Pill tone={s.on ? 'good' : 'plain'}>{s.on ? 'On' : 'Off'}</Pill><span className="ge-sub">{forWhom(s)}. {s.inside > 0 ? `${count(s.inside, 'person is', 'people are')} in it now` : 'Nobody is in it now'}.</span></Acts>
        {s.emails.length === 0 ? <Say>No email is written yet.</Say> : (
          <Rows label="The emails">
            {s.emails.map((e) => {
              const due = dueOn(s, e.n);

              return <Row key={e.n} wide name={`${due === 0 ? 'At once' : `After ${count(due, 'day', 'days')}`}: ${e.subject}`} says={e.seen > 0 ? `Opened by ${number(e.opened)} of ${number(e.seen)}` : e.sent > 0 ? `Sent to ${count(e.sent, 'person', 'people')}, before we counted who opens it` : 'Never sent'}><Go look="text" to={href('welcome_email', `${uuid}/${e.n}`)}>{canEdit ? 'Read and change' : 'Read'}</Go></Row>;
            })}
          </Rows>
        )}
        {refused ? <Say tone="warn">{refused}</Say> : null}
        {canEdit ? (
          <Acts>
            {!s.on && s.emails.length > 0 ? <Press look="go" busy={busy} onClick={() => void turn(true)}>Switch it on</Press> : null}
            {s.emails.length < 10 ? <Go look={s.emails.length === 0 ? 'go' : 'line'} to={href('welcome_email', `${uuid}/new`)}>Add an email</Go> : null}
            {s.on ? <Press look="text" onClick={() => setAsking('off')}>Switch it off</Press> : null}
            <Dots about={s.name} items={[{ label: 'Delete it', red: true, act: () => setAsking('delete') }]} />
          </Acts>
        ) : null}
      </Card>
      {asking === 'off' ? (
        <Win title="Switch it off?" says={`${s.inside > 0 ? `${count(s.inside, 'person is', 'people are')} in the middle, and ${s.inside === 1 ? 'gets' : 'get'} no more of these while it is off. ` : ''}New people get none.`} onClose={() => setAsking(null)} acts={<><Press look="danger" busy={busy} onClick={() => void turn(false)}>Switch it off</Press><Press look="text" onClick={() => setAsking(null)}>Leave it on</Press></>} />
      ) : null}
      {asking === 'delete' ? (
        <Win title="Delete it?" says={`Its ${count(s.emails.length, 'email goes', 'emails go')} with it, for good.${s.inside > 0 ? ` ${count(s.inside, 'person is', 'people are')} in the middle, and ${s.inside === 1 ? 'gets' : 'get'} no more of them.` : ''}`} onClose={() => setAsking(null)} acts={<><Press look="danger" busy={busy} onClick={() => void act(() => request('DELETE', `welcome-series/${uuid}`), 'It is deleted.', () => go(href('welcome')))}>Delete it</Press><Press look="text" onClick={() => setAsking(null)}>Go back</Press></>} />
      ) : null}
    </Mid>
  );
}

const TH = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
const OF = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** One of them; `n` null is a new one, at the end. */
export function WelcomeEmail({ uuid, n }: { uuid: string; n: number | null }) {
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ series: Welcome }>(`everyday/welcome/${encodeURIComponent(uuid)}`);
  const s = data?.series ?? null;
  const e = n === null ? null : s?.emails.find((x) => x.n === n) ?? null;
  const due = s && e ? dueOn(s, e.n) : null;
  usePlace(e?.subject || (n === null ? 'A new email' : 'A welcome email'), s && e ? `${TH[e.n - 1]} of ${OF[s.emails.length - 1]}, ${due === 0 ? 'at once after saying yes' : `${count(due ?? 0, 'day', 'days')} after saying yes`}` : 'Welcome emails', { label: s?.name ?? 'Welcome emails', href: href('welcome_one', uuid) });

  if (s === null) return <Mid>{failed ? <NotLoaded what="The email" says="It goes out as before." again={again} /> : <Bones what="the email" />}</Mid>;
  if (n !== null && e === null) return <Mid><Card title="This email is not in it any more" says="Somebody took it out."><Acts><Go look="go" to={href('welcome_one', uuid)}>See the others</Go></Acts></Card></Mid>;

  return <Mid><Words key={n ?? 'new'} s={s} e={e} /></Mid>;
}

function Words({ s, e }: { s: Welcome; e: AnEmail | null }) {
  const { request, onError, notify, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const first = e ? e.n === 1 : s.emails.length === 0;
  const [subject, setSubject] = useState(e?.subject ?? '');
  const [after, setAfter] = useState(String(e ? days(e.hours) : first ? 0 : 3));
  const [html, setHtml] = useState(e?.html ?? '');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [asking, setAsking] = useState<'test' | 'out' | null>(null);
  const [letter, setLetter] = useState<Letter | null>(null);
  const back = href('welcome_one', s.uuid);
  const wait = Number(after);
  const empty = subject.trim() === '' || html.replace(/<(?!img)[^>]+>/gi, '').replace(/&nbsp;/g, ' ').trim() === '';
  const right = !empty && after.trim() !== '' && Number.isInteger(wait) && wait >= 0 && wait <= 90;
  // Hours somebody chose elsewhere stay as they are while the days are not changed.
  const words = { subject: subject.trim(), preheader: e?.preheader ?? null, html, hours: e && days(e.hours) === wait ? e.hours : wait * 24 };

  async function act(call: () => Promise<unknown>, then: () => void) {
    setBusy(true);
    setRefused(null);
    try {
      await call();
      then();
    } catch (x) {
      sayIt(x, onError, setRefused);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Field label="Subject" need>{(id) => <input id={id} className={FIELD} maxLength={255} disabled={!canEdit} value={subject} onChange={(x) => setSubject(x.target.value)} />}</Field>
      <Field label={first ? 'Days after saying yes' : 'Days after the one before'} need hint={first ? '0 sends it at once.' : undefined}>{(id) => <input id={id} type="number" inputMode="numeric" min={0} max={90} className={FIELD} disabled={!canEdit} value={after} onChange={(x) => setAfter(x.target.value)} />}</Field>
      <p className="ge-label">The words<span className="ge-star" title="Needed"> *</span></p>
      <RichTextEditor variant="email" value={html} onChange={canEdit ? setHtml : () => undefined} controls={['format', 'headings', 'lists', 'link']} placeholder="Hello, there are more ways than most people think." contentClassName="min-h-[180px]" />
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Acts>
        {canEdit ? <Press look="go" busy={busy} disabled={!right} onClick={() => void act(() => request(e ? 'PUT' : 'POST', `everyday/welcome/${s.uuid}/emails${e ? `/${e.n}` : ''}`, words), () => { notify('It is kept.'); go(back); })}>Keep it</Press> : null}
        <Press disabled={empty || busy} onClick={() => void act(async () => setLetter(unwrap(await request<Envelope<{ letter: Letter }>>('POST', 'everyday/welcome/letter', words)).letter), () => undefined)}>See it as they do</Press>
        {canEdit ? <Press look="text" disabled={empty} onClick={() => setAsking('test')}>Send me one</Press> : null}
        {canEdit && e ? <Dots about={e.subject} items={[{ label: 'Take it out', red: true, act: () => setAsking('out') }]} /> : null}
      </Acts>
      {e && s.on ? <Say>Whoever is in the middle gets the new words from now on.</Say> : null}
      {letter ? <Win title="What they get" onClose={() => setLetter(null)} acts={<Press look="go" onClick={() => setLetter(null)}>Go back</Press>}><LetterView letter={letter} /></Win> : null}
      {asking === 'test' ? <SendOne onClose={() => setAsking(null)} send={(to) => request('POST', 'everyday/welcome/test', { ...words, to })} /> : null}
      {asking === 'out' && e ? (
        <Win title="Take it out?" says="Its words are gone for good. The emails after it move up." onClose={() => setAsking(null)} acts={<><Press look="danger" busy={busy} onClick={() => void act(() => request('DELETE', `everyday/welcome/${s.uuid}/emails/${e.n}`), () => { notify('It is out.'); go(back); }).finally(() => setAsking(null))}>Take it out</Press><Press look="text" onClick={() => setAsking(null)}>Leave it in</Press></>} />
      ) : null}
    </Card>
  );
}
