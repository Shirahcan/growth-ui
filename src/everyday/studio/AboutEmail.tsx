import { useEffect, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, useRead } from '../host';
import { SendOne } from '../newsletter/ReadStep';
import { Acts, Bones, Field, FIELD, Go, Press, Row, Rows, Say, Win } from '../parts';
import { count, day } from '../words';
import type { PostDetails } from './AboutPost';

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** A post that can stand in a newsletter, with the part it becomes there. The parts are the page's to put in. */
export interface PostForLetter {
  uuid: string;
  title: string;
  says: string;
  since: string | null;
  nodes: unknown[];
}

/** The middle part of the panel beside a newsletter: everything about it that does not stand among its words. */
export function AboutEmail({ uuid, details, failed, again, inWords, onFields, onOrder, onBring, first, more, onMore, phone, record }: {
  uuid: string;
  /** Null while it is read. */
  details: PostDetails | null;
  failed: boolean;
  again: () => void;
  inWords: (name: string) => string;
  onFields: (names: string[], name: string, says?: string) => void;
  onOrder: () => void;
  /** Puts a post in as a part of it. */
  onBring: (post: PostForLetter) => void;
  /** Keeps the last words before one is sent to look at. False: they are not kept. */
  first: () => Promise<boolean>;
  more: { key: string; label: string }[];
  onMore: (key: string) => void;
  phone: boolean;
  /** Why it is only read now: it has its day, or it went out. */
  record: string | null;
}) {
  const growth = useGrowth();
  const { href } = useEveryday();
  const canEdit = growth.canEdit && record === null;
  const [open, setOpen] = useState<'bring' | 'one' | null>(null);
  const press = (does: string, about: string, onClick: () => void) => (canEdit ? <Press look="text" onClick={onClick}>{does}<span className="ge-hidden"> {about}</span></Press> : null);
  const signer = [text(details?.signer_name), text(details?.signer_title)].filter(Boolean).join(', ');

  async function sendOne(email: string) {
    if (!(await first())) throw new Error('Your last words are not kept yet, so they would be missing. Try again in a moment.');

    return growth.request('POST', `campaigns/${uuid}/test`, { email });
  }

  return (
    <div className="ge-panel">
      <h2 className="ge-h">{phone ? 'On a phone' : 'This email'}</h2>
      <p className="ge-sub">{phone ? 'This is how somebody with a phone gets it. You can change words here too.' : 'An email can hold less than a page: no film, no form.'}</p>
      {record !== null ? <Say title="It is only read now">{record} <Go look="text" to={href('newsletter_send', uuid)}>Where it stands</Go></Say> : null}
      {details === null ? (
        failed
          ? <Say tone="warn">What we know about the email did not load. Its words are safe. <Press look="text" onClick={again}>Try again</Press></Say>
          : <Bones what="what we know about the email" />
      ) : (
        <Rows label="About this email">
          <Row name="Subject" says={text(details.subject) || 'It has none yet'}>{press('Change', 'the subject', () => onFields(['subject', 'subject_b'], 'The subject', 'What they read before they open it. With a second one, a few people get each, and the better one goes to the rest.'))}</Row>
          <Row name="The line beside it in the inbox" says={text(details.preheader) || 'Nothing yet. The inbox shows the first words instead'}>{press(text(details.preheader) ? 'Change' : 'Write', 'the line beside the subject', () => onFields(['preheader'], 'The line beside the subject', 'About 90 letters show in the inbox.'))}</Row>
          <Row name="Who signs it" says={signer || 'Nobody is named'}>{press('Change', 'who signs it', () => onFields(['signer_name', 'signer_title'], 'Who signs it', 'It stands where the email is signed.'))}</Row>
          <Row name="Who gets it" says={inWords('target') || inWords('audience') || 'Everybody who said yes'}><Go look="text" to={`${href('newsletter_send', uuid)}?step=who`}>{canEdit ? 'Change' : 'Look'}<span className="ge-hidden"> who gets it</span></Go></Row>
          <Row name="In Gmail, Outlook and Apple Mail" says="It is made only of parts they all can show"><Go look="text" to={href('newsletter_letter', uuid)}>See it<span className="ge-hidden"> as it arrives</span></Go></Row>
        </Rows>
      )}
      {canEdit ? (
        <Acts>
          <Press onClick={() => setOpen('bring')}>Bring in a post</Press>
          <Press onClick={() => setOpen('one')}>Send me one</Press>
          <Press onClick={onOrder}>The order of the parts</Press>
        </Acts>
      ) : null}
      {canEdit && more.length > 0 ? (
        <details className="ge-fold">
          <summary>Everything else about it</summary>
          <Rows label="Everything else about it">{more.map((m) => <Row key={m.key} name={m.label}>{press('Open', m.label, () => onMore(m.key))}</Row>)}</Rows>
        </details>
      ) : null}
      {open === 'bring' ? <BringInPost onClose={() => setOpen(null)} onBring={(post) => { setOpen(null); onBring(post); }} /> : null}
      {open === 'one' ? <SendOne onClose={() => setOpen(null)} send={sendOne} /> : null}
    </div>
  );
}

function BringInPost({ onClose, onBring }: { onClose: () => void; onBring: (post: PostForLetter) => void }) {
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const wait = setTimeout(() => setAsked(typed.trim()), 350);

    return () => clearTimeout(wait);
  }, [typed]);
  const { data, failed, again } = useRead<{ posts: PostForLetter[] }>(`everyday/posts-for-letters${asked ? `?q=${encodeURIComponent(asked)}` : ''}`);

  return (
    <Win title="Bring in a post" says="Its title, what it says, and a button to it. You can change the words after." onClose={onClose} acts={<Press look="text" onClick={onClose}>Go back</Press>}>
      <Field label="Look for a post">{(id) => <input id={id} type="search" className={FIELD} maxLength={120} value={typed} onChange={(e) => setTyped(e.target.value)} />}</Field>
      {failed ? <Say tone="warn">The posts did not load. <Press look="text" onClick={again}>Try again</Press></Say>
        : data === null ? <Bones what="the posts" />
          : data.posts.length === 0 ? <Say>{asked ? 'No post has these words in its title.' : 'No post is on the blog yet.'}</Say>
            : (
              <Rows label={asked ? count(data.posts.length, 'post', 'posts') : 'The latest posts'}>
                {data.posts.map((p) => <Row key={p.uuid} name={p.title} says={p.since ? day(p.since.slice(0, 10)) : undefined}><Press onClick={() => onBring(p)}>Bring it in<span className="ge-hidden">: {p.title}</span></Press></Row>)}
              </Rows>
            )}
    </Win>
  );
}
