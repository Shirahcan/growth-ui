import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { usePlace, useRead } from '../host';
import { useCopy, usePress } from '../people/Windows';
import { Acts, Bones, Card, Field, FIELD, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { clock, count, number, when } from '../words';
import { useBackToMadeOf } from './MadeOf';

interface Check {
  key: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'not_configured';
  says: string;
  fix: string | null;
  n?: number;
  of?: number;
  /** Too few went out to judge by. */
  few?: boolean;
  record?: { at: string; line: string };
}

interface Arrives {
  domain: string | null;
  overall: 'green' | 'amber' | 'red';
  checked_at: string;
  checks: Check[];
  settings: { complaint_rate_max_percent: number; bounce_rate_max_percent: number };
}

interface TwoSubjects {
  subject_test_split_percent: number;
  subject_test_wait_hours: number;
  subject_test_min_audience: number;
}

/** What is wrong, in words for somebody who never saw a mail server. */
const WRONG: Record<string, string> = {
  domain: 'We have no address of our own to send from',
  spf: 'Nothing says which computers may send for us',
  dkim: 'Our emails are not signed',
  dmarc: 'Outlook cannot tell that it is us',
  one_click: 'People cannot leave with one press',
  warm_up: 'We are new to Gmail and Outlook',
};
const SIGNS = ['domain', 'spf', 'dkim', 'dmarc'];

const good = <Pill tone="good">Good</Pill>;
const look = <Pill tone="act">Look at it</Pill>;
/** 0.3 as "3 in 1,000". */
const perThousand = (percent: number) => Math.round(percent * 100) / 10;

/** Whether what we send reaches people, and the lines it is judged by. */
export function ArrivesPage() {
  const { canEdit, request } = useGrowth();
  const first = useRead<Arrives>('deliverability');
  const two = useRead<{ audience: TwoSubjects }>('settings/audience');
  const [now, setNow] = useState<Arrives | null>(null);
  const [changing, setChanging] = useState(false);
  const { busy, press } = usePress();
  const copy = useCopy();
  const a = now ?? first.data;
  usePlace('Do our emails arrive?', a ? `Looked at ${when(a.checked_at)}, ${clock(a.checked_at)}` : undefined, useBackToMadeOf());
  if (a === null) return first.failed ? <NotLoaded what="It" again={first.again} /> : <Mid><Bones what="whether our emails arrive" cards={2} /></Mid>;

  const of = (key: string) => a.checks.find((c) => c.key === key);
  const signs = a.checks.filter((c) => SIGNS.includes(c.key));
  const signed = signs.filter((c) => c.status === 'pass').length;
  const wrong = a.checks.filter((c) => c.status !== 'pass' && WRONG[c.key] !== undefined);
  const spam = of('complaints');
  const lost = of('bounces');
  const lookAgain = () => press(async () => setNow((await request<{ data: Arrives }>('GET', 'deliverability?refresh=1')).data));
  const again = (
    <Acts>
      <Press busy={busy} onClick={() => void lookAgain()}>{busy ? 'Looking…' : 'Look again'}</Press>
    </Acts>
  );
  const rate = (c: Check | undefined, none: string, some: string) => (!c?.n && !c?.of ? none : !c.of ? `${some}: ${number(c.n ?? 0)}` : c.n === undefined ? none : `${some}: ${c.n === 0 ? 'nobody' : number(c.n)} of ${number(c.of)}`);
  const s = two.data?.audience;

  return (
    <Mid>
      <Card title={a.overall === 'red' ? 'Some may not' : wrong.length > 0 || a.overall !== 'green' ? 'Yes, with something to look at' : 'Yes'}>
        {wrong.map((c) => (
          <Say key={c.key} tone="warn" title={WRONG[c.key]}>
            {c.key === 'warm_up' ? 'Send to the people who open our emails first, and to more each day. A big one from a quiet sender looks wrong to them.'
              : c.key === 'one_click' ? 'Whoever looks after our site sets where that press leads, in Settings.'
                : c.key === 'domain' ? 'Set it in Settings first. Without it nothing can be looked at.'
                  : <>One line is missing or not right where our address is kept. Whoever looks after {a.domain ?? 'our address'} can put it right with this:</>}
            {SIGNS.includes(c.key) && c.key !== 'domain' && c.fix ? (
              <>
                {c.record ? <><span className="ge-soft">Under {c.record.at}</span><code className="ge-line-to-add">{c.record.line}</code></> : <span className="ge-soft">{c.fix}</span>}
                <Acts><Press look="go" onClick={() => void copy(c.record ? `${c.record.at}\n${c.record.line}` : c.fix ?? '', 'It is copied.')}>Copy it</Press></Acts>
              </>
            ) : null}
          </Say>
        ))}
        <Rows label="What was looked at">
          {signs.length > 0 && signed > 0 ? <Row name={signed === signs.length ? 'Gmail, Outlook and Yahoo know that it is us' : 'Part of what tells them that it is us is right'} says={count(signed, 'sign on our address', 'signs on our address')} pill={signed === signs.length ? good : look} /> : null}
          <Row wide name={rate(spam, 'Not wanted: none counted yet', 'Not wanted')} says={spam?.few ? 'Too few went out in 30 days to judge by' : `More than ${number(perThousand(a.settings.complaint_rate_max_percent))} in 1,000 is where they begin to doubt us. Counted over 30 days`} pill={spam?.status === 'pass' ? good : look}>
            {canEdit ? <Press look="text" onClick={() => setChanging(true)}>Change the line</Press> : null}
          </Row>
          <Row name={rate(lost, 'Not reached: none counted yet', 'Not reached')} says={lost?.few ? 'Too few went out in 30 days to judge by' : `More than ${number(a.settings.bounce_rate_max_percent)} in 100 is too much. Counted over 30 days`} pill={lost?.status === 'pass' ? good : look} />
          {of('one_click')?.status === 'pass' ? <Row name="People can leave with one press" says="Gmail and Yahoo ask for it" pill={good} /> : null}
        </Rows>
        {again}
      </Card>
      <Card title="When one asks two subjects">
        {s ? (
          <Rows label="Two subjects">
            <Row name={`${number(s.subject_test_split_percent * 2)} in 100 get one of the two, for ${count(s.subject_test_wait_hours, 'hour', 'hours')}`} says={`Only when at least ${number(s.subject_test_min_audience)} people get it`}>
              {canEdit ? <Press look="text" onClick={() => setChanging(true)}>Change<span className="ge-hidden">: two subjects</span></Press> : null}
            </Row>
          </Rows>
        ) : two.failed ? <Say>I could not read it. <Press look="text" onClick={two.again}>Try again</Press></Say> : <p className="ge-sub" role="status">One moment…</p>}
      </Card>
      {changing && s ? <LinesWin lines={a.settings} two={s} onClose={() => setChanging(false)} onDone={(fresh) => { setChanging(false); if (fresh) setNow(fresh); two.again(); }} /> : null}
    </Mid>
  );
}

function LinesWin({ lines, two, onClose, onDone }: { lines: Arrives['settings']; two: TwoSubjects; onClose: () => void; onDone: (fresh: Arrives | null) => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();
  const [d, setD] = useState({ spam: String(perThousand(lines.complaint_rate_max_percent)), lost: String(lines.bounce_rate_max_percent), share: String(two.subject_test_split_percent * 2), hours: String(two.subject_test_wait_hours), least: String(two.subject_test_min_audience) });
  const field = (key: keyof typeof d, label: string, hint?: string) => <Field label={label} need hint={hint}>{(id) => <input id={id} inputMode="decimal" className={FIELD} value={d[key]} onChange={(e) => setD({ ...d, [key]: e.target.value.trim() })} />}</Field>;
  const between = (v: string, min: number, max: number) => /^\d+(\.\d+)?$/.test(v) && Number(v) >= min && Number(v) <= max;
  const whole = (v: string, min: number, max: number) => /^\d+$/.test(v) && between(v, min, max);
  const ok = between(d.spam, 0.1, 50) && between(d.lost, 0.1, 20) && whole(d.share, 2, 90) && Number(d.share) % 2 === 0 && whole(d.hours, 1, 72) && whole(d.least, 2, 1_000_000);

  return (
    <Win title="Our lines" onClose={onClose} acts={
      <>
        <Press look="go" busy={busy} disabled={!ok} onClick={() => void press(async () => {
          const spam = Number(d.spam) / 10;
          const lost = Number(d.lost);
          const changed = spam !== lines.complaint_rate_max_percent || lost !== lines.bounce_rate_max_percent;
          await request('PUT', 'settings/audience', { subject_test_split_percent: Number(d.share) / 2, subject_test_wait_hours: Number(d.hours), subject_test_min_audience: Number(d.least) });
          const fresh = changed ? (await request<{ data: Arrives }>('PUT', 'settings/deliverability', { complaint_rate_max_percent: spam, bounce_rate_max_percent: lost })).data : null;
          notify('They are kept.');
          onDone(fresh);
        })}>Keep them</Press>
        <Press look="text" onClick={onClose}>Go back</Press>
      </>
    }>
      {field('spam', 'Too many do not want it, in 1,000')}
      {field('lost', 'Too many are not reached, in 100')}
      {field('share', 'Two subjects: how many of 100 try them', 'An even number: half of them get each subject')}
      {field('hours', 'Hours before the better one goes')}
      {field('least', 'Only when at least so many people get it')}
      {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
    </Win>
  );
}
