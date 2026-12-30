import { useEffect, useMemo, useState } from 'react';
import type { SavedAudience } from '../../audience/SegmentsView';
import { asPick, type Pick } from '../../audience/TargetPicker';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { useEveryday, usePlace, useRead } from '../host';
import { Find, nameOf, Taken } from '../newsletter/WhoStep';
import { choiceOf, samePick, type Choice } from '../newsletter/types';
import { Acts, Bones, Card, Field, FIELD, Go, Mid, NotLoaded, Press, Say } from '../parts';
import { count } from '../words';
import { DeleteGroup } from './Lists';
import { usePress } from './Windows';

const EMPTY: Choice = { audience: null, picks: [], out: [] };

/** A group is a rule, not a list: its people are found new each time it is used. */
export function GroupPage({ uuid }: { uuid?: string }) {
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ segments: SavedAudience[] }>(uuid ? 'audience/segments' : null);
  const group = data?.segments.find((g) => g.uuid === uuid) ?? null;
  usePlace(group?.name ?? (uuid ? 'A group' : 'A new group'), 'Its people are found new each time you use it', { label: 'Lists and groups', href: href('lists') });
  if (!uuid) return <Mid><Group group={null} /></Mid>;
  if (data === null) return <Mid>{failed ? <NotLoaded what="The group" says="It is safe." again={again} /> : <Bones what="the group" />}</Mid>;
  if (group === null) return <Mid><Card title="This group is gone" says="Somebody deleted it. Its people are still with us."><Acts><Go look="go" to={href('lists')}>Go back</Go></Acts></Card></Mid>;

  return <Mid><Group key={group.uuid} group={group} /></Mid>;
}

function Group({ group }: { group: SavedAudience | null }) {
  const { request, notify, onError, words, describeAudience, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const { busy, refused, press } = usePress();
  const [name, setName] = useState(group?.name ?? '');
  const [text, setText] = useState(group?.description ?? '');
  const [choice, setChoice] = useState<Choice>(() => (group ? startOf(group) : EMPTY));
  const [unknown, setUnknown] = useState<string[]>([]);
  // The words the picks were read from: other words are read again before they are kept.
  const [read, setRead] = useState(group?.description ?? '');
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState<'hand' | 'delete' | null>(null);
  const chosen = choice.picks.length > 0 || choice.out.length > 0;
  const target = useMemo(() => ({ mode: choice.picks.length > 0 ? 'specific' : 'all', include: choice.picks, exclude: choice.out }), [choice]);
  const reach = useReach(chosen ? target : null);
  const toRead = Boolean(describeAudience) && text.trim().length >= 3 && text.trim() !== read.trim();

  async function understand() {
    if (!describeAudience) return;
    setReading(true);
    try {
      const out = await describeAudience(text.trim());
      const picks = (side: unknown[]) => side.map(asPick).filter((p): p is Pick => p !== null);
      setChoice({ audience: null, picks: out.target.mode === 'all' ? [] : picks(out.target.include), out: picks(out.target.exclude) });
      setUnknown(out.unresolved);
      setRead(text.trim());
    } catch (e) {
      onError(e);
    } finally {
      setReading(false);
    }
  }

  const keep = () => press(async () => {
    const body = { name: name.trim(), description: text.trim() || null, definition: { ...(group?.definition ?? {}), target } };
    await request<Envelope<{ segment: SavedAudience }>>(group ? 'PUT' : 'POST', group ? `audience/segments/${group.uuid}` : 'audience/segments', body);
    notify('The group is kept.');
    go(href('lists'));
  });

  return (
    <Card>
      <Field label="Its name" need refused={refused}>{(id) => <input id={id} className={FIELD} maxLength={120} disabled={!canEdit} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: Employers with an open role" />}</Field>
      {describeAudience ? (
        <Field label="Who is in it, in your words" hint={`${words.assistant} finds them by your words. Nobody is written to.`}>
          {(id) => <textarea id={id} className={FIELD} rows={3} maxLength={500} disabled={!canEdit} value={text} onChange={(e) => setText(e.target.value)} placeholder="Employers with a role that is still open, but not our clients" />}
        </Field>
      ) : null}
      {toRead && canEdit ? <Acts><Press look="line" busy={reading} onClick={() => void understand()}>{reading ? 'Reading…' : 'Find them'}</Press></Acts> : null}
      <div aria-live="polite" aria-busy={reading || reach.counting}>
        {unknown.length > 0 ? <Say tone="warn" title="Nobody here is called so">{unknown.join(', ')}</Say> : null}
        {chosen ? <Say title={reach.counting ? 'Counting…' : reach.people === null ? 'I cannot count them just now' : `${count(reach.people, 'person', 'people')} today`} tone={!reach.counting && reach.people === 0 ? 'warn' : undefined}>{inWords(choice)}.</Say> : null}
      </div>
      {asking !== 'hand' && chosen && canEdit ? <>
        {choice.picks.length > 0 ? <Taken label="Who is in it" picks={choice.picks} onLess={(p) => setChoice({ ...choice, picks: choice.picks.filter((x) => !samePick(x, p)) })} /> : null}
        {choice.out.length > 0 ? <Taken label="Left out" picks={choice.out} onLess={(p) => setChoice({ ...choice, out: choice.out.filter((x) => !samePick(x, p)) })} /> : null}
      </> : null}
      {canEdit ? (
        <Acts>
          <Press look="go" busy={busy} disabled={name.trim() === '' || !chosen || toRead || reading} onClick={() => void keep()}>Keep the group</Press>
          <Press look="text" onClick={() => setAsking('hand')}>Pick it by hand</Press>
          {group ? <Press look="text" onClick={() => setAsking('delete')}>Delete it</Press> : null}
        </Acts>
      ) : null}
      {asking === 'hand' ? <Find forGroup choice={choice} onChoice={setChoice} onClose={() => setAsking(null)} /> : null}
      {asking === 'delete' && group ? <DeleteGroup group={group} onClose={() => setAsking(null)} onDone={() => { notify('The group is gone.'); go(href('lists')); }} /> : null}
    </Card>
  );
}

/** An audience a group is made of is a pick here like any other. */
function startOf(group: SavedAudience): Choice {
  const c = choiceOf({ audience: null, target: group.definition.target ?? null });

  return c.audience === null ? c : { audience: null, picks: [{ type: 'audience', audience: c.audience }], out: c.out };
}

const inWords = (c: Choice): string => [c.picks.length > 0 ? c.picks.map(nameOf).join(', and ') : 'Everybody', c.out.length > 0 ? `without ${c.out.map(nameOf).join(' and ')}` : null].filter(Boolean).join(', ');

/** Counts who is in a group nobody has kept yet. */
function useReach(target: object | null): { people: number | null; counting: boolean } {
  const { request, onError } = useGrowth();
  const body = target === null ? null : JSON.stringify({ definition: { target } });
  const [got, setGot] = useState<{ body: string; people: number | null } | null>(null);
  useEffect(() => {
    if (body === null) return;
    let live = true;
    request<Envelope<{ reach: number }>>('POST', 'audience/estimate', JSON.parse(body))
      .then((res) => live && setGot({ body, people: unwrap(res).reach }))
      .catch((e) => {
        if (!live) return;
        onError(e);
        setGot({ body, people: null });
      });

    return () => {
      live = false;
    };
  }, [request, onError, body]);

  return { people: got?.body === body ? got.people : null, counting: body !== null && got?.body !== body };
}
