import { useGrowth } from '../../GrowthProvider';
import { useEveryday } from '../host';
import { Acts, Go, Press, Row, Rows, Say } from '../parts';
import { count, day, moment } from '../words';

/** What is known about a post beside its words, as the service names it. */
export type PostDetails = Record<string, unknown>;

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const many = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'object' && x !== null) : []) as Record<string, unknown>[];

/** The first day one of its numbers is looked at again. */
function lookAgain(facts: Record<string, unknown>[]): string {
  if (facts.length === 0) return 'No number is kept with its day yet';
  const days = facts.map((f) => text(f.review_by)).filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d)).sort();
  const without = facts.length - days.length;
  if (days[0] === undefined) return `${count(facts.length, 'number', 'numbers')} without a day`;

  return `${day(days[0].slice(0, 10))}${facts.length > 1 ? `, the first of ${facts.length} numbers` : ''}${without > 0 ? `. ${without} without a day` : ''}`;
}

/**
 * The middle part of the panel beside a post: everything about it that does not stand among its words. Each row opens
 * its own few fields (`onFields`); what stands on the page itself is shown there (`onPlace`).
 */
export function AboutPost({ uuid, details, failed, again, inWords, stands, onFields, onPlace, onOrder, more, onMore, phone, post }: {
  uuid: string;
  /** Null while it is read. */
  details: PostDetails | null;
  failed: boolean;
  again: () => void;
  /** The words behind a choice: the writer's name, not a number. */
  inWords: (name: string) => string;
  /** What the page itself holds already. */
  stands: { offer: boolean; questions: number };
  onFields: (names: string[], name: string, says?: string) => void;
  onPlace: (what: 'offer' | 'questions') => void;
  onOrder: () => void;
  /** The other things one can set, each a group of its own. */
  more: { key: string; label: string }[];
  onMore: (key: string) => void;
  phone: boolean;
  post: { live: boolean; changed: boolean; at: string | null };
}) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const press = (does: string, about: string, onClick: () => void) => (canEdit ? <Press look="text" onClick={onClick}>{does}<span className="ge-hidden"> {about}</span></Press> : null);

  return (
    <div className="ge-panel">
      <h2 className="ge-h">{phone ? 'On a phone' : 'This post'}</h2>
      <p className="ge-sub">{phone ? 'This is how somebody with a phone gets it. You can change words here too.' : canEdit ? 'Press anything on the page to change it.' : 'You can read it. Changing it is for somebody else on the team.'}</p>
      {post.live ? (
        <Say title={post.changed ? 'Readers still see it from before' : 'Readers see it now'}>
          {post.changed ? 'What you change here is kept, and goes out when you put it on the blog.' : 'What you change here stays with us until you put it on the blog.'} <Go look="text" to={href('post_live', uuid)}>How it does</Go>
        </Say>
      ) : post.at ? <Say title="It has its day">It goes on the blog by itself on {moment(post.at)}.</Say> : null}
      {details === null ? (
        failed
          ? <Say tone="warn">What we know about the post did not load. Its words are safe. <Press look="text" onClick={again}>Try again</Press></Say>
          : <div role="status" aria-label="Loading what we know about the post"><div className="ge-bone" /><div className="ge-bone" /><div className="ge-bone" style={{ width: '60%' }} /></div>
      ) : (
        <Rows label="About this post">
          <Row name="Title and picture" says={text(details.title) || 'It has no title yet'}>{press('Change', 'the title and the picture', () => onFields(['title', 'dek', 'cover'], 'The title and the picture', 'Also shown where the post is shared.'))}</Row>
          <Row name="The short answer" says={text(details.answer) ? <span className="ge-short">{text(details.answer)}</span> : 'None yet. Google and the assistants quote it'}>{press(text(details.answer) ? 'Change' : 'Write', 'the short answer', () => onFields(['answer'], 'The short answer', 'What the post says, in 15 to 60 words. Google and the assistants quote it.'))}</Row>
          <Row name="Who reads it" says={inWords('audience') || 'Everybody'}>{press('Change', 'who reads it', () => onFields(['audience'], 'Who reads it'))}</Row>
          <Row name="Who wrote it" says={inWords('author_id') || text(details.author_name) || 'Nobody is named'}>{press('Change', 'who wrote it', () => onFields(['author_id', 'author_name'], 'Who wrote it', 'A named person is trusted more.'))}</Row>
          <Row name="Its subject" says={text(details.category_id) ? inWords('category_id') : 'None yet'}>{press('Change', 'its subject', () => onFields(['category_id', 'tags'], 'Its subject', 'People look through the blog by subject.'))}</Row>
          <Row name="What we offer at the end" says={stands.offer ? 'It stands on the page' : inWords('cta_kind') || 'Nothing'}>
            {stands.offer ? press('Show me', 'what we offer', () => onPlace('offer')) : press('Change', 'what we offer', () => onFields(['cta_kind', 'cta_ref'], 'What we offer at the end'))}
          </Row>
          <Row name="Questions and answers" says={stands.questions > 0 ? `${stands.questions} on the page` : many(details.reader_questions).length > 0 ? count(many(details.reader_questions).length, 'question', 'questions') : 'None yet. Google likes to show them'}>
            {stands.questions > 0 ? press('Show me', 'the questions', () => onPlace('questions')) : press(many(details.reader_questions).length > 0 ? 'Change' : 'Add', 'questions', () => onFields(['reader_questions'], 'Questions and answers', 'What people ask, each with a short answer. Google likes to show them.'))}
          </Row>
          <Row name="When to look at it again" says={lookAgain(many(details.facts))}>{press('Change', 'when to look at it again', () => onFields(['facts'], 'Its numbers, and when to look again', 'Fees and times change. We remind you on the day, and as soon as the page a number is from changes.'))}</Row>
        </Rows>
      )}
      {canEdit ? <Acts><Press onClick={onOrder}>The order of the parts</Press></Acts> : null}
      {canEdit && more.length > 0 ? (
        <details className="ge-fold">
          <summary>Everything else about it</summary>
          <Rows label="Everything else about it">{more.map((m) => <Row key={m.key} name={m.label}>{press('Open', m.label, () => onMore(m.key))}</Row>)}</Rows>
        </details>
      ) : null}
    </div>
  );
}
