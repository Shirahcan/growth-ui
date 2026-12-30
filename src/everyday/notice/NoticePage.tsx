import { useEffect, useState } from 'react';
import type { Announcement } from '../../announcements/AnnouncementsView';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, usePlace, useRead, type NoticeNumbers } from '../host';
import { nameOf } from '../newsletter/WhoStep';
import { today } from '../newsletter/WhenStep';
import { Acts, Bones, Card, Go, Mid, NotLoaded, Numbers, Press, Say, Win } from '../parts';
import { count, day, moment, when } from '../words';
import { blank, draftOf, endOf, missing, whereOf, wordsOf, type Draft } from './types';
import { NOTICE_STEPS, Until, WordFields, WriteNotice, type NoticeStep } from './WriteNotice';

/**
 * One notice, new (no `uuid`) or kept: written in three steps, waiting for its day, showing, or over. The step is the
 * host's to keep in the address, so going back works; for one that shows, `words` is where it is changed.
 */
export function NoticePage({ uuid, step, onStep }: { uuid: string | null; step: NoticeStep | null; onStep: (step: NoticeStep | null) => void }) {
  const { href, go, notices } = useEveryday();
  const { canEdit, notify } = useGrowth();
  const { data, failed, again } = useRead<{ announcement: Announcement }>(uuid ? `announcements/${encodeURIComponent(uuid)}` : null);
  const [changed, setChanged] = useState<Draft | null>(null);
  const [fresh] = useState(blank);
  const a = data?.announcement ?? null;
  const groups = notices?.groups ?? [];
  const writing = uuid === null || a?.state === 'draft';
  const at = step ?? 'who';
  const d = changed ?? (a ? draftOf(a, groups) : fresh);
  usePlace(
    a && !writing ? a.subject : 'A notice',
    writing ? `Step ${NOTICE_STEPS.indexOf(at) + 1} of 3` : a ? `A notice for ${whom(d, groups)}` : undefined,
    uuid === null ? { label: 'Write something', href: href('make') } : { label: 'Written', href: href('written', 'notice') },
  );

  if (uuid !== null && a === null) return <Mid>{failed ? <NotLoaded what="The notice" says="It is safe." again={again} /> : <Bones what="the notice" />}</Mid>;
  if (writing && !canEdit) return <Mid><Card title="It is not finished" says="Somebody who may write notices finishes it."><Acts><Go look="go" to={href('written', 'notice')}>Go back</Go></Acts></Card></Mid>;
  if (writing) {
    return (
      <Mid>
        <WriteNotice uuid={uuid} was={a?.presentation ?? null} draft={d} onDraft={setChanged} step={at} onStep={onStep} onDone={(kept, how) => {
          if (how === 'kept') {
            notify('It is kept. Nobody sees it yet.');
            go(href('written', 'notice'));
          } else {
            setChanged(null);
            if (uuid === null) go(href('notice', kept));
            else {
              onStep(null);
              again();
            }
          }
        }} />
      </Mid>
    );
  }
  if (step === 'words' && canEdit && (a!.state === 'scheduled' || a!.state === 'live')) {
    return <Mid><ChangeIt a={a!} d={d} onDraft={setChanged} onDone={() => { setChanged(null); onStep(null); again(); }} onBack={() => { setChanged(null); onStep(null); }} /></Mid>;
  }

  return <Mid><Standing a={a!} d={d} again={again} onChange={() => onStep('words')} onTakenBack={() => { onStep('last'); again(); }} /></Mid>;
}

function whom(d: Draft, groups: { key: string; label: string }[]): string {
  if (d.picks.length === 0) return 'everybody';

  return d.picks.map((p) => (p.type === 'segment' ? (groups.find((g) => g.key === p.segment)?.label ?? nameOf(p)).toLowerCase() : nameOf(p))).join(', ');
}

function useNumbers(uuid: string, on: boolean): { numbers: NoticeNumbers | null; ready: boolean } {
  const { notices } = useEveryday();
  const { onError } = useGrowth();
  const [got, setGot] = useState<{ uuid: string; numbers: NoticeNumbers | null } | null>(null);
  useEffect(() => {
    if (!on || !notices) return;
    let live = true;
    notices.numbers(uuid).then((numbers) => live && setGot({ uuid, numbers })).catch((e) => {
      if (!live) return;
      onError(e);
      setGot({ uuid, numbers: null });
    });

    return () => {
      live = false;
    };
  }, [uuid, on, notices, onError]);

  return { numbers: got?.uuid === uuid ? got.numbers : null, ready: !on || !notices || got?.uuid === uuid };
}

function Standing({ a, d, again, onChange, onTakenBack }: { a: Announcement; d: Draft; again: () => void; onChange: () => void; onTakenBack: () => void }) {
  const { request, onError, canEdit, notify } = useGrowth();
  const { href, go } = useEveryday();
  const { numbers, ready } = useNumbers(a.uuid, a.state !== 'scheduled');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const messages = whereOf(a.presentation) === 'messages';
  const must = a.presentation?.requires_ack === true;
  const left = numbers?.should === null || numbers === null ? 0 : Math.max(0, numbers.should - numbers.saw);

  async function press(call: () => Promise<unknown>, then: (got: unknown) => void) {
    setBusy(true);
    setRefused(null);
    try {
      then(await call());
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else {
        setRefused(why);
        again();
      }
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }
  const writeAgain = <Press look={a.state === 'ended' ? 'go' : 'text'} busy={busy} onClick={() => void press(() => request<Envelope<{ notice: { uuid: string } }>>('POST', `everyday/notices/${a.uuid}/again`, {}), (got) => go(href('notice', unwrap(got as Envelope<{ notice: { uuid: string } }>).notice.uuid)))}>Write it again</Press>;
  const said = refused ? <Say tone="warn">{refused}</Say> : null;
  const words = <Say title={a.subject}><span className="ge-words">{d.words}</span>{d.button ? <b className="ge-choose">{d.button}</b> : null}</Say>;

  if (a.state === 'scheduled') {
    return (
      <Card title={`It ${messages ? 'goes out' : 'shows from'} ${messages ? 'on ' : ''}${a.scheduled_at ? moment(a.scheduled_at) : 'its day'}`} says="Until then you can change it or take it back.">
        {words}
        {said}
        {canEdit ? <Acts><Press look="go" onClick={onChange}>Change it</Press><Press look="text" busy={busy} onClick={() => void press(() => request('POST', `everyday/notices/${a.uuid}/take-back`, {}), () => { notify('It is taken back. It stays here, not finished.'); onTakenBack(); })}>Take it back</Press></Acts> : null}
      </Card>
    );
  }

  const over = a.state === 'ended';
  const title = messages ? `It went to their messages ${a.published_at ? when(a.published_at) : ''}`.trim() : over ? 'It is over' : a.expires_at ? `It shows until ${day(a.expires_at)}` : 'It shows until somebody stops it';

  return (
    <>
      <Card title={title} says={over && !messages ? `It showed until ${day(a.ended_at ?? a.expires_at ?? '')}.` : undefined}>
        {!ready ? <Say>Counting…</Say> :numbers === null ? <Say>{a.recipients_total > 0 ? `${count(a.recipients_total, 'person', 'people')} should see it. What they did with it is not known yet.` : 'What became of it stands here in a minute.'}</Say> : (
          <Numbers items={[
            { n: numbers.should, says: 'should see it' },
            { n: numbers.saw, says: messages ? 'opened the message' : 'saw it' },
            ...(numbers.pressed !== null && d.button !== '' ? [{ n: numbers.pressed, says: 'pressed the button' }] : []),
            ...(messages ? [] : [{ n: numbers.said ?? 0, says: must ? 'said they read it' : 'said they read it, not asked' }]),
          ]} />
        )}
        {a.emailed ? <Say>{a.emailed.done ? `${count(a.emailed.sent, 'person', 'people')} got it as an email too.` : `The emails are leaving: ${count(a.emailed.sent, 'person has', 'people have')} theirs.`}</Say> : null}
        {words}
        {said}
        {canEdit ? (
          <Acts>
            {over || messages ? writeAgain : <><Press look="go" onClick={onChange}>Change it</Press><Press look="text" onClick={() => setAsking(true)}>Stop showing it</Press>{writeAgain}</>}
          </Acts>
        ) : null}
      </Card>
      {asking ? (
        <Win title="Stop showing it now?" says={`${left > 0 ? `${count(left, 'person has', 'people have')} not seen it yet. ` : ''}It stays under Written.`} onClose={() => setAsking(false)} acts={<>
          <Press look="danger" busy={busy} onClick={() => void press(() => request('POST', `announcements/${a.uuid}/end`, {}), () => { notify('Nobody sees it any more.'); again(); })}>Stop showing it</Press>
          <Press look="text" onClick={() => setAsking(false)}>Leave it</Press>
        </>} />
      ) : null}
    </>
  );
}

/** One that shows or waits: its words and its last day. Who sees it was chosen before. */
function ChangeIt({ a, d, onDraft, onDone, onBack }: { a: Announcement; d: Draft; onDraft: (d: Draft) => void; onDone: () => void; onBack: () => void }) {
  const { request, onError, notify } = useGrowth();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const lacks = missing(d);
  const messages = d.where === 'messages';
  const past = d.until !== '' && d.until < today() ? 'That day has passed. Choose a later one.' : null;

  async function keep() {
    setTried(true);
    if (Object.keys(lacks).length > 0 || (!messages && past)) return;
    setBusy(true);
    setRefused(null);
    try {
      await request('PUT', `everyday/notices/${a.uuid}`, { ...wordsOf(d), ...(messages ? {} : { expires_at: endOf(d.until) }) });
      notify(a.state === 'live' ? 'Changed. People see the new words the next time they open a page.' : 'Changed.');
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <Card title="Change it" says={a.state === 'live' ? 'Whoever closed it already does not see it again.' : undefined}>
      <WordFields d={d} onDraft={onDraft} said={tried ? lacks : {}} />
      {messages ? null : <Until d={d} onDraft={onDraft} refused={tried ? past : null} />}
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Acts><Press look="go" busy={busy} onClick={() => void keep()}>Keep it</Press><Press look="text" onClick={onBack}>Go back</Press></Acts>
    </Card>
  );
}
