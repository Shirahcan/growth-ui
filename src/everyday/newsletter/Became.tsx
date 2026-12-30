import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { copyText } from '../../ui/primitives';
import { refusalOf, useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Dots, Go, Mid, NotLoaded, Numbers, Press, Row, Rows, Say } from '../parts';
import { clock, count, moment, number, when } from '../words';
import { LetterView } from './LetterView';
import type { Letter, Newsletter } from './types';

interface Stats {
  sent: number;
  recipients?: number;
  failed?: number;
  delivered?: number;
  bounced?: { hard: number; soft: number } | null;
  opened?: number;
  clicked?: number;
  unsubscribed?: number | null;
  complaints?: number | null;
  links?: { url: string; title?: string | null; people: number }[];
  booked?: number | null;
  detail?: boolean;
}

/** An address as a person says it: no https, no end slash. */
const said = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/[?#].*$/, '').replace(/\/$/, '');

/** `bookedMeans`: what the product counts after a press, "opened a case". Unset: it is not said. */
export function NewsletterBecame({ uuid, bookedMeans }: { uuid: string; bookedMeans?: string }) {
  const { request, onError, notify, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const at = encodeURIComponent(uuid);
  const mail = useRead<{ campaign: Newsletter }>(`everyday/campaigns/${at}`);
  const did = useRead<{ stats: Stats }>(`campaigns/${at}/stats`);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [read] = useState(() => new Date().toISOString());
  const c = mail.data?.campaign ?? null;
  usePlace(c?.subject || 'A newsletter', c?.sent_at ? `Newsletter, sent on ${moment(c.sent_at)}` : 'Newsletter', { label: 'Written', href: href('written', 'newsletter') });

  if (c === null || did.data === null) return <Mid>{mail.failed || did.failed ? <NotLoaded what="What became of it" says="The newsletter went out as you saw it." again={() => { mail.again(); did.again(); }} /> : <Bones what="what became of it" cards={2} />}</Mid>;
  const s = did.data.stats;
  if (s.sent === 0) return <Mid><Card title="Nobody has it yet" says="What becomes of it stands here once it has left."><Acts><Go look="go" to={href('newsletter_send', uuid)}>Look at where it is</Go></Acts></Card></Mid>;

  const links = s.links ?? [];
  const most = Math.max(1, ...links.map((l) => l.people));
  const lost = [
    { n: s.bounced?.hard ?? 0, one: 'address does not exist', many: 'addresses do not exist', says: 'We do not write to them again' },
    { n: s.bounced?.soft ?? 0, one: 'mailbox did not take it', many: 'mailboxes did not take it', says: 'Often it is full. They get the next one' },
    { n: s.failed ?? 0, one: 'could not leave', many: 'could not leave', says: 'Our email service refused the address' },
  ].filter((l) => l.n > 0);
  const missing = lost.reduce((n, l) => n + l.n, 0);

  async function again(to: 'same' | 'unopened' | 'opened') {
    setBusy(true);
    setRefused(null);
    try {
      const res = unwrap(await request<Envelope<{ campaign: { uuid: string } }>>('POST', `everyday/campaigns/${uuid}/again`, { to }));
      notify(to === 'same' ? 'The copy is a new draft.' : 'It is a new draft for these people. Change the subject before you send it.');
      go(href(to === 'same' ? 'newsletter' : 'newsletter_send', res.campaign.uuid));
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ge-two">
      <div className="ge-stack">
        <Card title="What became of it" says={`Read today, ${clock(read)}`}>
          {c.status === 'sending' ? <Say title={c.stopped ? 'It stopped half way' : 'It is still on its way'}>{number(c.sent)} have left. <Go look="text" to={href('newsletter_send', uuid)}>Look at where it is</Go></Say> : null}
          {c.ended_at && s.recipients && s.recipients > s.sent ? <Say>Somebody left it there {when(c.ended_at)}: {number(s.sent)} of {number(s.recipients)} got it.</Say> : null}
          <Numbers items={[{ n: s.delivered ?? null, says: 'arrived' }, { n: s.opened ?? null, says: 'opened it' }, { n: s.clicked ?? null, says: 'went on to read' }, { n: s.unsubscribed ?? null, says: 'stopped our emails' }]} />
          {bookedMeans && s.booked ? <p className="ge-sub">{count(s.booked, 'person', 'people')} {bookedMeans} after pressing a link in it.</p> : null}
        </Card>
        <Card title="What they pressed" says={links.length === 0 ? (s.detail === false ? 'It was not counted when this one went out.' : 'Nobody has pressed a link yet.') : undefined}>
          {links.length > 0 ? (
            <ul className="ge-bars" aria-label="What they pressed">
              {links.map((l) => <li key={l.url}><span className="ge-grow">{l.title ?? <a className="ge-link" href={l.url} target="_blank" rel="noopener noreferrer">{said(l.url)}</a>}</span><b>{number(l.people)}</b><div className="ge-bar" aria-hidden="true"><i style={{ width: `${Math.round((l.people / most) * 100)}%` }} /></div></li>)}
            </ul>
          ) : null}
        </Card>
      </div>
      <div className="ge-stack">
        <Card title="What they got" says={c.subject_b ? `Two subjects were tried: “${c.subject}” and “${c.subject_b}”.${c.subject_test?.winner ? ` ${c.subject_test.winner === 'b' ? 'The second' : 'The first'} did better.` : ''}` : 'Kept as it left.'}><Acts><Go to={href('newsletter_letter', uuid)}>Read the email</Go></Acts></Card>
        <Card title={missing > 0 ? `It did not reach ${count(missing, 'person', 'people')}` : s.bounced === null ? 'Whom it did not reach' : 'It reached everybody'} says={s.bounced === null ? 'That was not kept when this one went out.' : undefined}>
          {missing > 0 || (s.complaints ?? 0) > 0 ? (
            <Rows label="Whom it did not reach">
              {lost.map((l) => <Row key={l.one} name={count(l.n, l.one, l.many)} says={l.says} />)}
              {(s.complaints ?? 0) > 0 ? <Row name={count(s.complaints!, 'said it was unwanted', 'said it was unwanted')} says="They got it. We do not write to them again" /> : null}
            </Rows>
          ) : null}
          <Say>Opened is a little more than read: some phones open everything by themselves.</Say>
        </Card>
        {canEdit ? (
          <Card title="Go on from here">
            {refused ? <Say tone="warn">{refused}</Say> : null}
            <Acts>
              {s.detail !== false && c.status === 'sent' ? <Press busy={busy} onClick={() => void again('unopened')}>Write to those who did not open it</Press> : null}
              <Press look="text" disabled={busy} onClick={() => void again('same')}>Make a copy</Press>
              <Dots about={c.subject} items={[
                { label: 'Write to those who opened it', hidden: s.detail === false || c.status !== 'sent', act: () => void again('opened') },
                { label: 'Copy its number', act: () => void copyText(uuid).then((ok) => (ok ? notify('Its number is copied.') : onError(new Error('This browser did not let me copy it. Mark it and copy it by hand.')))) },
              ]} />
            </Acts>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

/** The email by itself: as it left, or as it would leave. */
export function NewsletterLetter({ uuid }: { uuid: string }) {
  const { href } = useEveryday();
  const at = encodeURIComponent(uuid);
  const mail = useRead<{ campaign: Newsletter }>(`everyday/campaigns/${at}`);
  const { data, failed, again } = useRead<{ letter: Letter }>(`everyday/campaigns/${at}/letter`);
  const c = mail.data?.campaign ?? null;
  const gone = c?.status === 'sent' || c?.status === 'sending';
  const back = href(c?.status === 'sent' ? 'newsletter_results' : 'newsletter_send', uuid);
  usePlace(gone ? 'What they got' : 'What they get', c ? `${c.subject}${gone && c.sent > 0 ? `, ${count(c.sent, 'person', 'people')}` : ''}` : undefined, { label: 'The newsletter', href: back });

  if (data === null) return <Mid>{failed ? <NotLoaded what="The email" says="Its words are safe." again={again} /> : <Bones what="the email" />}</Mid>;

  return <Mid><Card><LetterView letter={data.letter} /><Acts><Go look="go" to={back}>Go back</Go></Acts></Card></Mid>;
}
