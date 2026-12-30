import { useEffect, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { refusalOf, useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Steps, Win } from '../parts';
import { clock, count, moment, number, when } from '../words';
import { ArriveStep } from './ArriveStep';
import { ReadStep } from './ReadStep';
import { choiceOf, type Choice, type Newsletter } from './types';
import { WhenStep, type Leaves } from './WhenStep';
import { nameOf, useWho, WhoStep } from './WhoStep';

export type SendStep = 'who' | 'read' | 'arrive' | 'when' | 'last';
const STEPS: SendStep[] = ['who', 'read', 'arrive', 'when'];
/** Up to here "it leaves in some minutes" is said instead of a day. */
const SOON_MS = 15 * 60_000;
const LOOK_EVERY_MS = 20_000;

/** From "who gets it" to "on its way". The step is the host's to keep in the address, so going back works. */
export function SendNewsletter({ uuid, step, onStep }: { uuid: string; step: SendStep; onStep: (step: SendStep) => void }) {
  const { href } = useEveryday();
  const { canEdit } = useGrowth();
  const { data, failed, again } = useRead<{ campaign: Newsletter }>(`everyday/campaigns/${encodeURIComponent(uuid)}`);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [leaves, setLeaves] = useState<Leaves | null>(null);
  const c = data?.campaign ?? null;
  const at = STEPS.indexOf(step);
  usePlace(c?.subject || 'A newsletter', c === null || c.status !== 'draft' || at < 0 ? 'Newsletter' : `Newsletter, step ${at + 1} of 4`, { label: 'Written', href: href('written', 'newsletter') });

  if (c === null) return <Mid>{failed ? <NotLoaded what="The newsletter" says="It is safe, and nothing has left." again={again} /> : <Bones what="the newsletter" />}</Mid>;
  if (c.status === 'sent') return <Mid><Card title="It has gone out" says={c.sent_at ? `It left ${when(c.sent_at)}, ${clock(c.sent_at)}.` : undefined}><Acts><Go look="go" to={href('newsletter_results', uuid)}>See what became of it</Go></Acts></Card></Mid>;
  if (c.status !== 'draft') return <Mid><OnTheWay c={c} again={again} onBack={() => onStep('last')} /></Mid>;
  if (!canEdit) return <Mid><Card title="It is not sent yet" says="Somebody who may write newsletters sends it."><Acts><Go to={href('newsletter_letter', uuid)}>Read the email</Go></Acts></Card></Mid>;

  const now = choice ?? choiceOf(c);
  if (step === 'last') return <Mid><LastLook c={c} leaves={leaves} onStep={onStep} again={again} /></Mid>;

  return (
    <Mid>
      <Card>
        <Steps at={at + 1} of={4} />
        {step === 'who' ? <WhoStep letter={c} choice={now} onChoice={setChoice} onDone={() => { again(); onStep('read'); }} /> : null}
        {step === 'read' ? <ReadWith c={c} again={again} onStep={onStep} /> : null}
        {step === 'arrive' ? <ArriveStep letter={c} onDone={() => onStep('when')} onBack={() => onStep('read')} /> : null}
        {step === 'when' ? <WhenStep leaves={leaves} onLeaves={setLeaves} onDone={() => onStep('last')} onBack={() => onStep('arrive')} /> : null}
      </Card>
    </Mid>
  );
}

function ReadWith({ c, again, onStep }: { c: Newsletter; again: () => void; onStep: (step: SendStep) => void }) {
  const { who } = useWho(c.uuid, choiceOf(c));

  return <ReadStep letter={c} reach={who?.reach ?? null} again={again} onDone={() => onStep('arrive')} onBack={() => onStep('who')} />;
}

/** Who it goes to, in a few words. */
export function whom(c: Newsletter, audiences: Record<string, string>): string {
  const w = choiceOf(c);
  const to = w.picks.length > 0 ? w.picks.map(nameOf).join(', ') : w.audience ? audiences[w.audience] ?? w.audience : 'Everybody';

  return w.out.length > 0 ? `${to}, without ${w.out.map(nameOf).join(' and ')}` : to;
}

function LastLook({ c, leaves, onStep, again }: { c: Newsletter; leaves: Leaves | null; onStep: (step: SendStep) => void; again: () => void }) {
  const { request, onError, words } = useGrowth();
  const { href } = useEveryday();
  const { who, failed, again: countAgain } = useWho(c.uuid, choiceOf(c));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  if (who === null) return failed ? <NotLoaded what="The people" says="The newsletter is safe, and nothing has left." again={countAgain} /> : <Bones what="the last look" />;

  const left = who.left.reduce((n, l) => n + l.people, 0);
  const days = c.a_day > 0 ? Math.ceil(who.reach / c.a_day) : 1;
  const read = c.read;

  async function send() {
    setBusy(true);
    setRefused(null);
    try {
      await request('POST', `everyday/campaigns/${c.uuid}/leave`, leaves === 'now' ? {} : { at: leaves });
      again();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Pill tone="new">Not sent yet</Pill>
      <h2 className="ge-h ge-choose">{who.reach === 0 ? 'Nobody gets it' : `${count(who.reach, 'person gets', 'people get')} it${leaves === null ? '' : leaves === 'now' ? ', 10 minutes after you press' : ` ${on(leaves)}`}`}</h2>
      <Rows label="Before it leaves">
        <Row name="Who" says={`${whom(c, words.audiences)}${left > 0 ? `. ${number(left)} ${left === 1 ? 'does' : 'do'} not get it now` : ''}`}><Press look="text" aria-label="Change who" onClick={() => onStep('who')}>Change</Press></Row>
        <Row name={c.subject_b ? 'Two subjects are tried' : 'Subject'} says={c.subject_b ? `“${c.subject}” and “${c.subject_b}”` : c.subject}><Press look="text" aria-label="Change the subject" onClick={() => onStep('read')}>Change</Press></Row>
        <Row wide name="What they get" says={read === null ? 'Nobody has said yet that it is right' : read.still ? `Read by ${read.by ?? 'somebody of us'} ${when(read.at)}, ${clock(read.at)}` : `Changed since ${read.by ?? 'somebody of us'} read it`} pill={read?.still ? undefined : <Pill tone="act">Read it first</Pill>}><Press onClick={() => onStep('read')}>Read the email</Press></Row>
        <Row name="When" says={leaves === null ? 'Not chosen yet' : leaves === 'now' ? '10 minutes after you press' : `${moment(leaves)}, by your clock`}><Press look="text" aria-label="Change when" onClick={() => onStep('when')}>{leaves === null ? 'Choose' : 'Change'}</Press></Row>
      </Rows>
      {days > 1 ? <Say>It takes {number(days)} days: {number(c.a_day)} leave each day, so that they arrive.</Say> : null}
      {refused ? <Say title="It cannot go out yet" tone="warn">{refused}</Say> : null}
      <Acts>
        <Press look="go" busy={busy} disabled={leaves === null || who.reach === 0} onClick={() => void send()}>{leaves === null || leaves === 'now' ? 'Send it' : `Send it ${on(leaves)}`}</Press>
        <Go look="text" to={href('written', 'newsletter')}>Keep it for later</Go>
      </Acts>
    </Card>
  );
}

/** "on Friday, 2 January, 9:00 AM" */
const on = (at: string) => `on ${moment(at)}`;

/** Waiting for its minute or its day, leaving, or stopped half way. */
function OnTheWay({ c, again, onBack }: { c: Newsletter; again: () => void; onBack: () => void }) {
  const { request, onError, canEdit } = useGrowth();
  const { href } = useEveryday();
  const [now, setNow] = useState(() => Date.now());
  const [asking, setAsking] = useState<'back' | 'there' | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState !== 'hidden') again();
    }, LOOK_EVERY_MS);

    return () => clearInterval(timer);
  }, [again]);

  async function press(what: 'at-once' | 'take-back' | 'leave-it-there', then?: () => void) {
    setBusy(true);
    setRefused(null);
    try {
      await request('POST', `everyday/campaigns/${c.uuid}/${what}`, {});
      then?.();
      again();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else {
        setRefused(why);
        again();
      }
    } finally {
      setBusy(false);
      setAsking(null);
    }
  }
  const said = refused ? <Say tone="warn">{refused}</Say> : null;
  const week = <Go to={href('week')}>Back to this week</Go>;

  if (c.status === 'scheduled') {
    const ms = c.at ? new Date(c.at).getTime() - now : 0;
    const minutes = Math.ceil(ms / 60_000);
    const soon = ms < SOON_MS;

    return (
      <>
        {soon ? (
          <Card title={c.held ? 'It waits' : minutes <= 0 ? 'It leaves within a minute' : `It leaves in ${count(minutes, 'minute', 'minutes')}`} says={c.held ?? `${c.at ? `At ${clock(c.at)}. ` : ''}After that it cannot be called back.`}>
            {said}
            {canEdit ? <Acts><Press look="go" busy={busy} onClick={() => setAsking('back')}>Wait, take it back</Press>{minutes > 0 ? <Press look="text" disabled={busy} onClick={() => void press('at-once')}>Send it at once</Press> : null}<Go look="text" to={href('newsletter_letter', c.uuid)}>Read it once more</Go></Acts> : null}
          </Card>
        ) : (
          <Card title={`It goes out ${on(c.at!)}`} says="Until then you can change it or take it back. Whoever stops our emails before does not get it.">
            {said}
            <Acts><Go look="go" to={href('week')}>Back to this week</Go><Go to={href('newsletter_letter', c.uuid)}>Read it once more</Go>{canEdit ? <Press look="text" onClick={() => setAsking('back')}>Take it back</Press> : null}</Acts>
          </Card>
        )}
        {asking === 'back' ? (
          <Win title="Take it back?" says={`It does not go out${soon ? '' : ` ${on(c.at!)}`}. It stays under Written, as it is.`} onClose={() => setAsking(null)} acts={<>
            <Press look="go" busy={busy} onClick={() => void press('take-back', onBack)}>Take it back</Press>
            <Press look="text" onClick={() => setAsking(null)}>Leave it</Press>
          </>} />
        ) : null}
      </>
    );
  }
  if (c.status === 'failed') return <Card title="It did not go out" says={c.held ?? 'Something stopped it.'}><Acts>{week}</Acts></Card>;

  const left = c.left ?? Math.max(0, c.of - c.sent - c.failed);
  const total = Math.max(c.of, c.sent + c.failed + left, 1);
  if (c.stopped) {
    return (
      <>
        <Card title={c.sent === 0 ? 'It has not started' : `It stopped after ${count(c.sent, 'person', 'people')}`} says={c.held ?? undefined}>
          {said}
          <Say>It goes on by itself with the {number(left)} who are left, as soon as it can.</Say>
          <Acts><Press look="go" onClick={again}>Look again</Press>{canEdit ? <Press look="text" onClick={() => setAsking('there')}>Leave it there</Press> : null}<Go look="text" to={href('sender')}>Look at how we send</Go></Acts>
        </Card>
        {asking === 'there' ? (
          <Win title="Leave it there?" says={`The ${number(left)} who are left do not get it. ${count(c.sent, 'person has', 'people have')} it already.`} onClose={() => setAsking(null)} acts={<>
            <Press look="danger" busy={busy} onClick={() => void press('leave-it-there')}>Leave it there</Press>
            <Press look="text" onClick={() => setAsking(null)}>Let it go on</Press>
          </>} />
        ) : null}
      </>
    );
  }
  const waits = c.subject_test?.phase === 'waiting' && c.subject_test.test_sent_at
    ? new Date(new Date(c.subject_test.test_sent_at).getTime() + (c.subject_test.wait_hours ?? c.subjects.hours) * 3_600_000).toISOString() : null;

  return (
    <Card title="On its way" says={waits ? `Both subjects have gone to a small group. The better one goes to the rest ${when(waits)}, after ${clock(waits)}.` : `${number(c.sent)} of ${number(total)} have left. We send them slowly, so that they arrive.`}>
      <div className="ge-bar" role="img" aria-label={`${number(c.sent)} of ${number(total)} have left`}><i style={{ width: `${Math.round((c.sent / total) * 100)}%` }} /></div>
      {left > c.a_day ? <Say>{number(c.a_day)} leave each day.</Say> : <Say>You can close this page. What becomes of it stands here.</Say>}
      <Acts>{week}<Go look="text" to={href('newsletter_results', c.uuid)}>See what became of it so far</Go></Acts>
    </Card>
  );
}
