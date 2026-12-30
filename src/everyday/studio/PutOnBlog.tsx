import { useId, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, useRead } from '../host';
import { DayHour, dayHourOf, momentOf } from '../newsletter/WhenStep';
import { Acts, Go, Press, Say, Win } from '../parts';
import { count, moment } from '../words';
import type { GoingPost } from './types';

const said = (address: string) => address.replace(/^https?:\/\/(www\.)?/i, '');

/**
 * The last question before readers see a post: now or on a day, and whether its one email goes with it. The email is
 * asked about in the same window, because it cannot be called back once it has left.
 */
export function PutOnBlog({ uuid, onDay = false, revision, onClose, onDone, onChanged }: {
  uuid: string;
  onDay?: boolean;
  /** The words that were read. Changed since, by somebody else: they are read again first. */
  revision?: string | null;
  onClose: () => void;
  onDone: (going: GoingPost) => void;
  onChanged?: () => void;
}) {
  const { request, onError } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ going: GoingPost }>(`everyday/posts/${encodeURIComponent(uuid)}/going`);
  const g = data?.going ?? null;
  const [day, setDay] = useState(onDay);
  const [picked, setPicked] = useState<{ date: string; time: string } | null>(null);
  const [tick, setTick] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [wrongDay, setWrongDay] = useState<string | null>(null);
  const id = useId();

  if (g === null) {
    return (
      <Win title={onDay ? 'On which day?' : 'Put it on the blog now?'} onClose={onClose} acts={<Press look="text" onClick={onClose}>Go back</Press>}>
        {failed ? <Say tone="warn">I could not read who gets its email. <Press look="text" onClick={again}>Try again</Press></Say> : <div role="status" aria-label="Loading who gets its email"><div className="ge-bone" /><div className="ge-bone" /></div>}
      </Win>
    );
  }

  const { date, time } = picked ?? dayHourOf(g.at);
  const can = g.email.went === null && g.email.people > 0 && g.email.stops === null;
  // Offered ticked only the first time readers see it: a post that was changed is not news.
  const mails = can && (tick ?? (g.status === 'scheduled' ? g.email.goes_with : g.since === null));
  const people = count(g.email.people, 'person', 'people');

  async function go() {
    let at: Date | null = null;
    if (day) {
      at = momentOf(date, time);
      if (at === null) return setWrongDay('Choose a day.');
      if (at.getTime() < Date.now()) return setWrongDay('That time has passed. Choose a later one.');
    }
    setBusy(true);
    setRefused(null);
    try {
      const res = await request<Envelope<{ going: GoingPost }>>('POST', `everyday/posts/${uuid}/go`, { revision: revision ?? null, at: at?.toISOString() ?? null, email: mails });
      onDone(unwrap(res).going);
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      if ((e as { response?: { status?: number } }).response?.status === 409) onChanged?.();
      setBusy(false);
    }
  }

  return (
    <Win
      title={day ? 'On which day?' : 'Put it on the blog now?'}
      says={day ? 'It goes on the blog by itself at that time, if nothing stops it then.' : `Everybody can read it at once${g.address ? `, at ${said(g.address)}` : ''}.`}
      onClose={onClose}
      acts={<>
        <Press look="go" busy={busy} onClick={() => void go()}>{day ? 'Put it on that day' : mails ? 'Put it on the blog, send the email' : 'Put it on the blog'}</Press>
        <Press look="text" disabled={busy} onClick={() => { if (day && !onDay) setDay(false); else onClose(); }}>{day ? 'Go back' : 'Not yet'}</Press>
      </>}
    >
      {day ? <DayHour date={date} time={time} refused={wrongDay} onChange={(d, t) => { setPicked({ date: d, time: t }); setWrongDay(null); }} /> : null}
      {g.email.went !== null ? <Say title="Its email has gone out already">A post has one email, however often it is changed. Nobody is written to again.</Say>
        : g.email.people === 0 ? <Say title="No email goes with it">Nobody it is for has asked for every update.</Say>
        : g.email.stops !== null ? <Say tone="warn" title="Its email cannot leave">{g.email.stops}</Say>
        : (
          <>
            <Say title="One email goes with it">To the {people} who asked for every update.</Say>
            <Acts><Go to={href('post_email', uuid)}>Read that email</Go></Acts>
            <label htmlFor={id} className="ge-tick"><input id={id} type="checkbox" checked={mails} onChange={(e) => setTick(e.target.checked)} /><span>{g.email.people === 1 ? 'Send this person that email too' : 'Send them that email too'}</span></label>
          </>
        )}
      {day ? <Say title="If something stops it">An amount changed or a link broke: it waits, and we tell you.</Say>
        : g.status === 'scheduled' && g.at ? <Say>It was to go on {moment(g.at)}. Now it goes at once.</Say> : null}
      {refused ? <Say tone="warn">{refused}</Say> : null}
    </Win>
  );
}

/** A post nobody ever read goes for good. */
export function DeletePost({ uuid, ...rest }: { uuid: string; title: string; onClose: () => void; onDone: () => void }) {
  return <DeleteIt path={`blog/posts/${uuid}`} ask="Delete this post?" says="It was never on the blog. This cannot be undone." {...rest} />;
}

export function DeleteNewsletter({ uuid, ...rest }: { uuid: string; title: string; onClose: () => void; onDone: () => void }) {
  return <DeleteIt path={`campaigns/${uuid}`} ask="Delete this newsletter?" says="Nobody got it. This cannot be undone." {...rest} />;
}

function DeleteIt({ path, ask, says, title, onClose, onDone }: { path: string; ask: string; says: string; title: string; onClose: () => void; onDone: () => void }) {
  const { request, onError, notify } = useGrowth();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setRefused(null);
    try {
      await request('DELETE', path);
      notify('It is deleted.');
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <Win title={ask} says={says} onClose={onClose} acts={<>
      <Press look="danger" busy={busy} onClick={() => void remove()}>Delete it</Press>
      <Press look="text" onClick={onClose}>Keep it</Press>
    </>}>
      <p className="ge-label">{title || 'Without a title'}</p>
      {refused ? <Say tone="warn">{refused}</Say> : null}
    </Win>
  );
}
