import { useEffect, useState } from 'react';
import { asPick, type Pick } from '../../audience/TargetPicker';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useRead } from '../host';
import { Acts, Bones, Chips, Field, FIELD, NotLoaded, Press, Row, Rows, Say, Win } from '../parts';
import { count, number } from '../words';
import { kept, samePick, whyNot, type Choice, type Newsletter, type Who } from './types';

interface Group { key: string; label: string; count: number }
interface AList { uuid: string; name: string; reachable: number }
interface Person { user_type: string; user_id: string; name: string; email_masked: string | null }

const LATELY: Pick = { type: 'mailed', days: 7, label: 'People who got one this week' };

export const nameOf = (p: Pick): string => ('label' in p && p.label) || (p.type === 'audience' ? p.audience : p.type === 'topic' ? p.topic : 'Somebody chosen');

/** Counts who would get it, for a choice nobody has kept yet. */
export function useWho(uuid: string, choice: Choice): { who: Who | null; counting: boolean; failed: boolean; again: () => void } {
  const { request, onError } = useGrowth();
  const [turn, setTurn] = useState(0);
  const body = JSON.stringify(kept(choice));
  const [got, setGot] = useState<{ body: string; who: Who | null } | null>(null);
  useEffect(() => {
    let live = true;
    request<Envelope<{ who: Who }>>('POST', `everyday/campaigns/${uuid}/who`, JSON.parse(body))
      .then((res) => live && setGot({ body, who: unwrap(res).who }))
      .catch((e) => {
        if (!live) return;
        onError(e);
        setGot({ body, who: null });
      });

    return () => {
      live = false;
    };
  }, [request, onError, uuid, body, turn]);
  // The numbers before stay while the next are counted, so the page does not jump.
  const [last, setLast] = useState<Who | null>(null);
  if (got?.who && got.who !== last) setLast(got.who);
  const current = got?.body === body;

  return { who: current ? got.who : last, counting: !current, failed: current && got.who === null, again: () => { setGot(null); setTurn((t) => t + 1); } };
}

export function WhoStep({ letter, choice, onChoice, onDone }: { letter: Newsletter; choice: Choice; onChoice: (c: Choice) => void; onDone: () => void }) {
  const { request, words, onError, describeAudience } = useGrowth();
  const [asking, setAsking] = useState<'find' | 'say' | 'left' | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { who, counting, failed, again } = useWho(letter.uuid, choice);

  if (who === null) return failed ? <NotLoaded what="The people" says="The newsletter is safe." again={again} /> : <Bones what="the people" />;

  const left = who.left.reduce((n, l) => n + l.people, 0);
  const chosen = choice.picks.length > 0;

  async function goOn() {
    setBusy(true);
    setRefused(null);
    try {
      if (JSON.stringify(kept(choice)) !== JSON.stringify({ audience: letter.audience, target: letter.target })) await request('PUT', `campaigns/${letter.uuid}`, kept(choice));
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="ge-h">Who gets it?</h2>
      {letter.kind === 'alert' ? <p className="ge-sub">A quick update goes only to people who asked for every update.</p> : null}
      <div className="ge-choose">
        <Chips label="Who gets it" value={chosen ? null : choice.audience ?? ''} onChange={(v) => onChoice({ ...choice, audience: v === '' ? null : v, picks: [] })} options={[
          { value: '', label: `Everybody, ${number(who.everybody)}` },
          ...Object.entries(words.audiences).map(([value, label]) => ({ value, label: `${label}, ${number(who.groups[value] ?? 0)}` })),
        ]} />
      </div>
      {chosen ? <Taken label="Only these" picks={choice.picks} onLess={(p) => onChoice({ ...choice, picks: choice.picks.filter((x) => !samePick(x, p)) })} /> : null}
      {choice.out.length > 0 ? <Taken label="Left out" picks={choice.out} onLess={(p) => onChoice({ ...choice, out: choice.out.filter((x) => !samePick(x, p)) })} /> : null}
      <Acts>
        <Press look="text" onClick={() => setAsking('find')}>{chosen ? 'Add a list, a group or a person' : 'A list, a group or a person'}</Press>
        {describeAudience ? <Press look="text" onClick={() => setAsking('say')}>Tell me who, in words</Press> : null}
      </Acts>
      <div aria-live="polite" aria-busy={counting}>
        {failed ? <NotLoaded what="The people" says="The newsletter is safe." again={again} /> : who.reach === 0
          ? <Say title="Nobody gets it" tone="warn">{left > 0 ? `${count(left, 'person belongs', 'people belong')} to these, and cannot get it now.` : 'Nobody belongs to these yet.'}</Say>
          : <Say title={counting ? 'Counting…' : `${count(who.reach, 'person gets', 'people get')} it`}>{left > 0 ? `${number(left)} more ${left === 1 ? 'belongs' : 'belong'} to these people, and ${left === 1 ? 'does' : 'do'} not get it now.` : null}</Say>}
      </div>
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Acts>
        <Press look="go" busy={busy} disabled={counting || failed || who.reach === 0} onClick={() => void goOn()}>Go on</Press>
        {left > 0 ? <Press look="text" onClick={() => setAsking('left')}>Who does not get it, and why</Press> : null}
      </Acts>
      {asking === 'left' ? (
        <Win title="Who does not get it" onClose={() => setAsking(null)} acts={<Press look="go" onClick={() => setAsking(null)}>Go back</Press>}>
          <Rows label="Who does not get it">{who.left.map((l) => <Row key={l.why} {...whyNot(l)} />)}</Rows>
        </Win>
      ) : null}
      {asking === 'find' ? <Find choice={choice} onChoice={onChoice} onClose={() => setAsking(null)} /> : null}
      {asking === 'say' ? <SayWho uuid={letter.uuid} onClose={() => setAsking(null)} onTake={(c) => { onChoice(c); setAsking(null); }} /> : null}
    </>
  );
}

export function Taken({ label, picks, onLess }: { label: string; picks: Pick[]; onLess: (p: Pick) => void }) {
  return (
    <>
      <p className="ge-label">{label}</p>
      <Rows label={label}>
        {picks.map((p) => <Row key={JSON.stringify(p)} name={nameOf(p)}><Press look="text" aria-label={`Take ${nameOf(p)} away`} onClick={() => onLess(p)}>Take away</Press></Row>)}
      </Rows>
    </>
  );
}

/**
 * `accounts`: only people who have an account, for something shown inside the product (no lists, nobody left out).
 * `forGroup`: for a group being made, which is never made of other groups somebody kept.
 */
export function Find({ choice, onChoice, onClose, accounts = false, forGroup = false }: { choice: Choice; onChoice: (c: Choice) => void; onClose: () => void; accounts?: boolean; forGroup?: boolean }) {
  const { words } = useGrowth();
  const lists = useRead<{ lists: AList[] }>(accounts ? null : 'audience/lists');
  const mine = useRead<{ segments: { uuid: string; name: string; reach: number | null }[] }>(accounts || forGroup ? null : 'audience/segments');
  const groups = useRead<{ groups: Group[] }>('audience/platform-groups');
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(typed.trim()), 300);

    return () => clearTimeout(timer);
  }, [typed]);
  const people = useRead<{ people: Person[] }>(asked.length >= 2 ? `audience/people?q=${encodeURIComponent(asked)}&limit=8` : null);

  const has = (name: string) => typed.trim() === '' || name.toLowerCase().includes(typed.trim().toLowerCase());
  const found: { pick: Pick; name: string; says: string }[] = [
    // A list somebody brought is kept with a word before the name they gave it.
    ...(lists.data?.lists ?? []).map((l) => ({ ...l, name: l.name.replace(/^Imported: /, '') })).filter((l) => has(l.name)).map((l) => ({ pick: { type: 'list' as const, list: l.uuid, label: l.name }, name: l.name, says: `A list, ${count(l.reachable, 'person', 'people')}` })),
    ...(mine.data?.segments ?? []).filter((g) => has(g.name)).map((g) => ({ pick: { type: 'saved' as const, segment_uuid: g.uuid, label: g.name }, name: g.name, says: g.reach === null ? 'A group you made' : `A group you made, ${count(g.reach, 'person', 'people')} today` })),
    ...(groups.data?.groups ?? []).filter((g) => has(g.label)).map((g) => ({ pick: { type: 'segment' as const, segment: g.key, label: g.label }, name: g.label, says: `A group, ${count(g.count, 'person', 'people')} today` })),
    ...(people.data?.people ?? []).map((p) => ({ pick: { type: 'user' as const, user_type: p.user_type, user_id: p.user_id, label: p.name }, name: p.name, says: ['One person', p.email_masked].filter(Boolean).join(', ') })),
  ];
  const outs: { pick: Pick; name: string }[] = [
    ...(groups.data?.groups ?? []).filter((g) => g.key === 'clients').map((g) => ({ pick: { type: 'segment' as const, segment: g.key, label: g.label }, name: `${g.label} of ours` })),
    { pick: LATELY, name: nameOf(LATELY) },
  ];
  const isIn = (all: Pick[], p: Pick) => all.some((x) => samePick(x, p));
  const flip = (side: 'picks' | 'out', p: Pick) => onChoice({
    ...choice,
    ...(side === 'picks' ? { audience: null } : {}),
    [side]: isIn(choice[side], p) ? choice[side].filter((x) => !samePick(x, p)) : [...choice[side], p],
  });
  const reading = (!accounts && lists.data === null && !lists.failed) || (groups.data === null && !groups.failed) || (!accounts && !forGroup && mine.data === null && !mine.failed);

  return (
    <Win title={accounts ? 'One group or one person' : 'A list, a group or a person'} onClose={onClose} acts={<Press look="go" onClick={onClose}>Done</Press>}>
      <Field label="Find">{(id) => <input id={id} type="search" className={FIELD} maxLength={120} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="A name" />}</Field>
      {lists.failed ? <Say tone="warn">Our lists could not be read just now.</Say> : null}
      {mine.failed ? <Say tone="warn">The groups you made could not be read just now.</Say> : null}
      {groups.failed ? <Say tone="warn">{words.product}’s groups could not be read just now.</Say> : null}
      {reading ? <Bones what={accounts ? 'the groups' : 'lists and groups'} /> : found.length === 0 ? <Say>{typed.trim() ? `${accounts ? 'Nobody' : 'Nothing'} here is called “${typed.trim()}”.` : accounts ? 'Write a name.' : 'There is no list yet.'}</Say> : (
        <Rows label="What we found">
          {found.map((f) => {
            const taken = isIn(choice.picks, f.pick);

            return <Row key={JSON.stringify(f.pick)} name={f.name} says={f.says}><Press look={taken ? 'text' : 'line'} aria-label={`${taken ? 'Take away' : 'Take'} ${f.name}`} onClick={() => flip('picks', f.pick)}>{taken ? 'Take away' : 'Take them'}</Press></Row>;
          })}
        </Rows>
      )}
      {accounts ? null : (
        <>
          <p className="ge-label">Leave out</p>
          <div className="ge-chips" role="group" aria-label="Leave out">
            {outs.map((o) => <button key={o.name} type="button" role="checkbox" aria-checked={isIn(choice.out, o.pick)} className={`ge-chip${isIn(choice.out, o.pick) ? ' ge-on' : ''}`} onClick={() => flip('out', o.pick)}>{o.name}</button>)}
          </div>
        </>
      )}
    </Win>
  );
}

function SayWho({ uuid, onClose, onTake }: { uuid: string; onClose: () => void; onTake: (c: Choice) => void }) {
  const { describeAudience, onError } = useGrowth();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState<{ choice: Choice; unknown: string[] } | null>(null);

  async function read() {
    if (!describeAudience) return;
    setBusy(true);
    try {
      const out = await describeAudience(text.trim());
      const picks = (side: unknown[]) => side.map(asPick).filter((p): p is Pick => p !== null);
      setGot({ choice: { audience: null, picks: out.target.mode === 'all' ? [] : picks(out.target.include), out: picks(out.target.exclude) }, unknown: out.unresolved });
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  const nobody = got !== null && got.choice.picks.length === 0 && got.choice.out.length === 0 && got.unknown.length > 0;

  return (
    <Win title="Who should get it?" onClose={onClose} acts={got && !nobody ? <>
      <Press look="go" onClick={() => onTake(got.choice)}>Use this</Press>
      <Press look="text" onClick={() => setGot(null)}>Say it differently</Press>
    </> : <>
      <Press look="go" busy={busy} disabled={text.trim().length < 3} onClick={() => void read()}>{busy ? 'Reading…' : 'Go on'}</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="In your own words" need>{(id) => <textarea id={id} className={FIELD} maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); setGot(null); }} placeholder="Employers, but not those who are our clients" />}</Field>
      {got && !nobody ? <Understood uuid={uuid} choice={got.choice} /> : null}
      {got && got.unknown.length > 0 ? <Say tone="warn" title="Nobody here is called so">{got.unknown.join(', ')}</Say> : null}
    </Win>
  );
}

function Understood({ uuid, choice }: { uuid: string; choice: Choice }) {
  const { who, counting } = useWho(uuid, choice);
  const said = [choice.picks.length > 0 ? choice.picks.map(nameOf).join(' and ') : 'Everybody', choice.out.length > 0 ? `without ${choice.out.map(nameOf).join(' and ')}` : null].filter(Boolean).join(', ');

  return <Say title="I understood">{said}{counting || who === null ? '.' : `: ${count(who.reach, 'person gets', 'people get')} it.`}</Say>;
}
