import { useGrowth } from '../../GrowthProvider';
import { Acts, Press, Row, Rows, Say, Win } from '../parts';
import { count } from '../words';

/** What a template makes, in the words of the page. */
const MADE = {
  post: { one: 'post', many: 'posts' },
  email: { one: 'newsletter', many: 'newsletters' },
  page: { one: 'sign-up page', many: 'sign-up pages' },
} as const;
export type TemplateMakes = keyof typeof MADE;

export const makes = (kind: TemplateMakes) => MADE[kind];

/** "A template for posts. Used 31 times". Nobody counts sign-up pages, so nothing is said there. */
export function templateStands(kind: TemplateMakes, used: number | null | undefined): string {
  const what = `A template for ${MADE[kind].many}`;

  return used === null || used === undefined ? what : `${what}. ${used === 0 ? 'Not used yet' : `Used ${used === 1 ? 'once' : `${used.toLocaleString('en-US')} times`}`}`;
}

/** The middle part of the panel beside a template: what it is, and what new ones begin with. */
export function AboutTemplate({ kind, name, used, retired, waiting, parts, phone, onName, onPart, onOrder, onThrowAway }: {
  kind: TemplateMakes;
  name: string;
  used?: number | null;
  /** Put away: nobody is offered it. */
  retired: boolean;
  /** Something changed that new ones do not begin with yet, and who changed it. */
  waiting: { by: string | null } | null;
  parts: { key: string; label: string; required: boolean }[];
  phone: boolean;
  onName: () => void;
  /** Shows a part on the page. */
  onPart: (key: string) => void;
  onOrder: () => void;
  onThrowAway?: () => void;
}) {
  const { canEdit } = useGrowth();
  const made = MADE[kind];

  return (
    <div className="ge-panel">
      <h2 className="ge-h">{phone ? 'On a phone' : 'This template'}</h2>
      <p className="ge-sub">{phone ? 'This is how somebody with a phone gets it. You can change words here too.' : `What a new ${made.one} begins with. Press a part to say what belongs in it.`}</p>
      {retired ? <Say title="It is put away" tone="warn">Nobody is offered it for a new {made.one}. Bring it back from Templates.</Say> : null}
      {waiting ? (
        <Say title={`New ${made.many} still begin with the one from before`}>
          {waiting.by ? `${waiting.by} changed it last. ` : ''}Keep it for new {made.many} when it is right.
          {canEdit && onThrowAway ? <> <Press look="text" onClick={onThrowAway}>Throw the changes away</Press></> : null}
        </Say>
      ) : null}
      <Rows label="About this template">
        <Row name="Its name" says={name}>{canEdit ? <Press look="text" onClick={onName}>Change<span className="ge-hidden"> its name</span></Press> : null}</Row>
        {used !== null && used !== undefined ? <Row name="How often it was used" says={used === 0 ? 'Not yet' : count(used, made.one, made.many)} /> : null}
      </Rows>
      {parts.length > 0 ? (
        <>
          <h3 className="ge-label">Its parts</h3>
          <Rows label="Its parts">
            {parts.map((p) => <Row key={p.key} name={p.label} says={p.required ? `Every ${made.one} has it` : 'It can be taken out'}><Press look="text" onClick={() => onPart(p.key)}>Show me<span className="ge-hidden"> {p.label}</span></Press></Row>)}
          </Rows>
        </>
      ) : null}
      {canEdit ? <Acts><Press onClick={onOrder}>The order of the parts</Press></Acts> : null}
    </div>
  );
}

/** Asked before a template is kept: what was made with it is not touched. */
export function KeepForNew({ kind, used, busy, onKeep, onClose }: { kind: TemplateMakes; used?: number | null; busy: boolean; onKeep: () => void; onClose: () => void }) {
  const made = MADE[kind];
  const before = used === null || used === undefined || used === 0 ? `What was made with it stays as it is.` : used === 1 ? `The one ${made.one} written with it stays as it is.` : `The ${used.toLocaleString('en-US')} ${made.many} written with it stay as they are.`;

  return (
    <Win title={`Keep it for new ${made.many}?`} says={used === 0 ? `New ${made.many} start with this.` : `${before} New ones start with this.`} onClose={onClose} acts={<>
      <Press look="go" busy={busy} onClick={onKeep}>Keep it</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>} />
  );
}

/** Asked before changes nobody begins with yet are thrown away. */
export function ThrowAway({ kind, busy, onThrow, onClose }: { kind: TemplateMakes; busy: boolean; onThrow: () => void; onClose: () => void }) {
  return (
    <Win title="Throw the changes away?" says={`The template goes back to what new ${MADE[kind].many} begin with now. This cannot be undone.`} onClose={onClose} acts={<>
      <Press look="danger" busy={busy} onClick={onThrow}>Throw them away</Press>
      <Press look="text" onClick={onClose}>Keep them</Press>
    </>} />
  );
}
