import { useState } from 'react';
import { receiptText } from '../../audience/PersonSheet';
import type { PersonSheet as Receipt } from '../../audience/types';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { copyText } from '../../ui/primitives';
import { refusalOf, useRead } from '../host';
import { Bones, Chips, Dots, Field, FIELD, NotLoaded, Press, Row, Rows, Say, Win } from '../parts';
import { count } from '../words';
import type { AList, Person } from './types';

type Asking = 'list' | 'who' | 'stop' | null;

/** Saves something once, says a refusal beside it, and leaves everything else to the host's error surface. */
export function usePress(): { busy: boolean; refused: string | null; press: (call: () => Promise<void>) => Promise<void> } {
  const { onError } = useGrowth();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function press(call: () => Promise<void>) {
    setBusy(true);
    setRefused(null);
    try {
      await call();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
    } finally {
      setBusy(false);
    }
  }

  return { busy, refused, press };
}

export function useCopy(): (text: string, done: string) => Promise<void> {
  const { notify, onError } = useGrowth();

  return async (text, done) => {
    if (await copyText(text)) notify(done);
    else onError(new Error('This browser did not let me copy it. Mark it and copy it by hand.'));
  };
}

/** The proof that somebody said yes, as plain text for whoever asks for it. */
export function useProof(): (uuid: string) => Promise<void> {
  const { request, onError, words } = useGrowth();
  const copy = useCopy();

  return async (uuid) => {
    try {
      const { person } = unwrap(await request<Envelope<{ person: Receipt }>>('GET', `audience/subscribers/${encodeURIComponent(uuid)}?with=evidence`));
      await copy(receiptText(person, words.product), 'The proof is copied.');
    } catch (e) {
      onError(e);
    }
  };
}

/** What can be done with one person, the same beside their line and on their page. */
export function PersonDots({ person, onChanged }: { person: Person; onChanged: () => void }) {
  const { canEdit } = useGrowth();
  const copy = useCopy();
  const proof = useProof();
  const [asking, setAsking] = useState<Asking>(null);
  const over = person.state === 'stopped';
  const done = () => {
    setAsking(null);
    onChanged();
  };

  return (
    <>
      <Dots about={person.email} items={[
        { label: 'Copy the address', act: () => void copy(person.email, 'The address is copied.') },
        { label: 'Put on a list', hidden: !canEdit || over || person.state === 'unreachable', act: () => setAsking('list') },
        { label: 'Change who they are', hidden: !canEdit, act: () => setAsking('who') },
        { label: 'Copy the proof', act: () => void proof(person.uuid) },
        { label: 'Stop our emails to them', red: true, hidden: !canEdit || over, act: () => setAsking('stop') },
      ]} />
      {asking === 'list' ? <PutOnList person={person} onClose={() => setAsking(null)} onDone={done} /> : null}
      {asking === 'who' ? <WhoTheyAre person={person} onClose={() => setAsking(null)} onDone={done} /> : null}
      {asking === 'stop' ? <StopThem person={person} onClose={() => setAsking(null)} onDone={done} /> : null}
    </>
  );
}

function StopThem({ person, onClose, onDone }: { person: Person; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();
  const [why, setWhy] = useState('');

  return (
    <Win title="Stop our emails to this person?" says="No more news. What belongs to a case still arrives. Only they can start it again." onClose={onClose} acts={<>
      <Press look="danger" busy={busy} disabled={why.trim() === ''} onClick={() => void press(async () => {
        await request('POST', `audience/subscribers/${person.uuid}/suppress`, { detail: why.trim() });
        notify('They get no more news from us.');
        onDone();
      })}>Stop them</Press>
      <Press look="text" onClick={onClose}>Leave it</Press>
    </>}>
      <Field label="Why" need refused={refused}>{(id) => <input id={id} className={FIELD} maxLength={255} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="For example: asked on the phone" />}</Field>
    </Win>
  );
}

function WhoTheyAre({ person, onClose, onDone }: { person: Person; onClose: () => void; onDone: () => void }) {
  const { request, notify, words } = useGrowth();
  const { busy, refused, press } = usePress();
  const [who, setWho] = useState(person.audience ?? '');

  return (
    <Win title="Who are they?" says="It decides which news they get." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={who === (person.audience ?? '')} onClick={() => void press(async () => {
        await request('PUT', `audience/subscribers/${person.uuid}/audience`, { audience: who === '' ? null : who });
        notify('Changed.');
        onDone();
      })}>Change it</Press>
      <Press look="text" onClick={onClose}>Leave it</Press>
    </>}>
      <Chips label="Who they are" value={who} onChange={setWho} options={[...Object.entries(words.audiences).map(([value, label]) => ({ value, label })), { value: '', label: 'Not told us' }]} />
      {refused ? <Say tone="warn">{refused}</Say> : null}
    </Win>
  );
}

function PutOnList({ person, onClose, onDone }: { person: Person; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { data, failed, again } = useRead<{ lists: AList[] }>('everyday/lists');
  const { busy, refused, press } = usePress();
  const [making, setMaking] = useState(false);
  const put = (uuid: string, name: string) => press(async () => {
    const res = unwrap(await request<Envelope<{ added: number }>>('POST', `audience/lists/${uuid}/members`, { emails: [person.email] }));
    notify(res.added > 0 ? `They are on “${name}”.` : `They were on “${name}” already.`);
    onDone();
  });

  if (making) return <ListWindow list={null} onClose={() => setMaking(false)} onDone={(l) => void put(l.uuid, l.name)} />;

  return (
    <Win title="Put them on a list" onClose={onClose} acts={<><Press onClick={() => setMaking(true)}>Make a new list</Press><Press look="text" onClick={onClose}>Go back</Press></>}>
      {refused ? <Say tone="warn">{refused}</Say> : null}
      {data === null ? (failed ? <NotLoaded what="The lists" says="They are safe." again={again} /> : <Bones what="the lists" />) : data.lists.length === 0 ? <Say>There is no list yet.</Say> : (
        <Rows label="Lists">
          {data.lists.map((l) => <Row key={l.uuid} name={l.name} says={count(l.people, 'person', 'people')}><Press busy={busy} aria-label={`Put them on ${l.name}`} onClick={() => void put(l.uuid, l.name)}>Put on it</Press></Row>)}
        </Rows>
      )}
    </Win>
  );
}

/** Makes a list, or changes its name and its note. */
export function ListWindow({ list, onClose, onDone }: { list: { uuid: string; name: string; note: string | null } | null; onClose: () => void; onDone: (l: { uuid: string; name: string }) => void }) {
  const { request } = useGrowth();
  const { busy, refused, press } = usePress();
  const [name, setName] = useState(list?.name ?? '');
  const [note, setNote] = useState(list?.note ?? '');

  return (
    <Win title={list ? 'Its name' : 'A list'} onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={name.trim() === ''} onClick={() => void press(async () => {
        const body = { name: name.trim(), description: note.trim() || null };
        const res = unwrap(await request<Envelope<{ list: { uuid: string; name: string } }>>(list ? 'PUT' : 'POST', list ? `audience/lists/${list.uuid}` : 'audience/lists', body));
        onDone(res.list);
      })}>{list ? 'Keep it' : 'Make it'}</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="Its name" need refused={refused}>{(id) => <input id={id} className={FIELD} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Evening about work permits, March" />}</Field>
      <Field label="A note for the team">{(id) => <input id={id} className={FIELD} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
    </Win>
  );
}
