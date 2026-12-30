import { useEffect, useState } from 'react';
import { saveListFile, type ListExport } from '../../audience/listFile';
import type { SavedAudience } from '../../audience/SegmentsView';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, Dots, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win, type DotsItem } from '../parts';
import { count, day, number, quoted } from '../words';
import { cameWords, type AList, type WholeList } from './types';
import { ListWindow, useCopy, usePress } from './Windows';

/** Hands one list to the person as a file for a spreadsheet. */
export function useSaveList(): (uuid: string) => Promise<void> {
  const { request, notify, onError } = useGrowth();

  return async (uuid) => {
    try {
      const list = unwrap(await request<Envelope<ListExport>>('GET', `audience/lists/${encodeURIComponent(uuid)}/export`));
      saveListFile(list);
      notify(list.complete ? `The file holds ${count(list.total, 'person', 'people')}.` : `The file holds the first ${number(list.rows.length)} of ${number(list.total)} people.`);
    } catch (e) {
      onError(e);
    }
  };
}

function useListDots(onAsk: (what: 'name' | 'delete', l: AList) => void): (l: AList, open: boolean) => DotsItem[] {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const copy = useCopy();
  const save = useSaveList();

  return (l, open) => [
    { label: 'Open it', hidden: !open, to: href('list', l.uuid) },
    { label: 'Write to them', hidden: !canEdit || l.gets === 0, to: href('write_to', `list:${l.uuid}|${l.name}`) },
    { label: 'Change its name', hidden: !canEdit, act: () => onAsk('name', l) },
    { label: 'Save as a file', hidden: l.people === 0, act: () => void save(l.uuid) },
    { label: 'Copy its number', act: () => void copy(l.uuid, 'Its number is copied.') },
    { label: 'Delete the list', red: true, hidden: !canEdit, act: () => onAsk('delete', l) },
  ];
}

/** Every list, and every group whose people are found new each time. */
export function ListsPage() {
  const { canEdit, notify } = useGrowth();
  const { href, go } = useEveryday();
  const lists = useRead<{ lists: AList[] }>('everyday/lists');
  const groups = useRead<{ segments: SavedAudience[] }>('audience/segments');
  const [asking, setAsking] = useState<{ what: 'make' | 'name' | 'delete'; list: AList | null } | { what: 'group'; group: SavedAudience } | null>(null);
  const copy = useCopy();
  const dots = useListDots((what, list) => setAsking({ what, list }));
  usePlace('Lists and groups', 'A list holds who you put on it. A group finds its people new each time', { label: 'People', href: href('people') });
  const close = () => setAsking(null);

  return (
    <div className="ge-stack">
      {lists.data === null ? (lists.failed ? <NotLoaded what="The lists" says="They are safe." again={lists.again} /> : <Bones what="the lists" />) : (
        <Card title="Lists">
          {lists.data.lists.length === 0 ? <Say>None yet. A sign-up page makes one by itself, and so does a list you bring.</Say> : (
            <Rows label="Lists">
              {lists.data.lists.map((l) => (
                <Row key={l.uuid} name={l.name} says={`${cameWords(l)}. ${count(l.people, 'person', 'people')}${l.gets === l.people ? '' : `, ${number(l.gets)} ${l.gets === 1 ? 'gets' : 'get'} our emails`}`} pill={l.asking_now ? <Pill tone="act">We are asking them</Pill> : null}>
                  <Go look="text" to={href('list', l.uuid)}>Open<span className="ge-hidden"> {l.name}</span></Go>
                  <Dots about={l.name} items={dots(l, true)} />
                </Row>
              ))}
            </Rows>
          )}
          {canEdit ? <Acts><Press look="go" onClick={() => setAsking({ what: 'make', list: null })}>Make a list</Press><Go to={href('bring')}>Bring a list</Go></Acts> : null}
        </Card>
      )}
      {groups.data === null ? (groups.failed ? <NotLoaded what="The groups" says="They are safe." again={groups.again} /> : <Bones what="the groups" />) : (
        <Card title="Groups">
          {groups.data.segments.length === 0 ? <Say>None yet. For example: employers with a role that is still open.</Say> : (
            <Rows label="Groups">
              {groups.data.segments.map((g) => (
                <Row key={g.uuid} name={g.name} says={g.reach === null ? 'I cannot count them just now' : `${count(g.reach, 'person', 'people')} today`}>
                  <Go look="text" to={href('group', g.uuid)}>Open<span className="ge-hidden"> {g.name}</span></Go>
                  <Dots about={g.name} items={[
                    { label: 'Write to them', hidden: !canEdit || g.reach === 0, to: href('write_to', `saved:${g.uuid}|${g.name}`) },
                    { label: 'Copy its number', act: () => void copy(g.uuid, 'Its number is copied.') },
                    { label: 'Delete the group', red: true, hidden: !canEdit, act: () => setAsking({ what: 'group', group: g }) },
                  ]} />
                </Row>
              ))}
            </Rows>
          )}
          {canEdit ? <Acts><Go to={href('group_new')}>Make a group</Go></Acts> : null}
        </Card>
      )}
      {asking?.what === 'make' ? <ListWindow list={null} onClose={close} onDone={(l) => { close(); go(href('list', l.uuid)); }} /> : null}
      {asking?.what === 'name' && asking.list ? <ListWindow list={asking.list} onClose={close} onDone={() => { close(); lists.again(); }} /> : null}
      {asking?.what === 'delete' && asking.list ? <DeleteList list={asking.list} onClose={close} onDone={() => { close(); notify('The list is gone.'); lists.again(); }} /> : null}
      {asking?.what === 'group' ? <DeleteGroup group={asking.group} onClose={close} onDone={() => { close(); notify('The group is gone.'); groups.again(); }} /> : null}
    </div>
  );
}

function DeleteList({ list, onClose, onDone }: { list: AList; onClose: () => void; onDone: () => void }) {
  const { request } = useGrowth();
  const { busy, refused, press } = usePress();

  return (
    <Win title="Delete this list?" says={list.people === 0 ? 'Nobody is on it.' : `Only the list goes. ${list.people === 1 ? 'The person on it stays, and still gets' : `The ${number(list.people)} people stay, and still get`} what they asked for.`} onClose={onClose} acts={<>
      <Press look="danger" busy={busy} onClick={() => void press(async () => { await request('DELETE', `audience/lists/${list.uuid}`, {}); onDone(); })}>Delete the list</Press>
      <Press look="text" onClick={onClose}>Keep it</Press>
    </>}>{refused ? <Say tone="warn">{refused}</Say> : null}</Win>
  );
}

export function DeleteGroup({ group, onClose, onDone }: { group: { uuid: string; name: string }; onClose: () => void; onDone: () => void }) {
  const { request } = useGrowth();
  const { busy, refused, press } = usePress();

  return (
    <Win title="Delete this group?" says="Only the group goes. Its people stay, and still get what they asked for." onClose={onClose} acts={<>
      <Press look="danger" busy={busy} onClick={() => void press(async () => { await request('DELETE', `audience/segments/${group.uuid}`, {}); onDone(); })}>Delete the group</Press>
      <Press look="text" onClick={onClose}>Keep it</Press>
    </>}>{refused ? <Say tone="warn">{refused}</Say> : null}</Win>
  );
}

/** One list: who said yes, who has not answered, who said no; and how far the asking has come while it goes on. */
export function ListPage({ uuid }: { uuid: string }) {
  const { canEdit, notify } = useGrowth();
  const { href, go } = useEveryday();
  const { data, failed, again } = useRead<{ list: WholeList }>(`everyday/lists/${encodeURIComponent(uuid)}`);
  const [asking, setAsking] = useState<'add' | 'stop' | 'name' | 'delete' | null>(null);
  const save = useSaveList();
  const dots = useListDots((what) => setAsking(what));
  const l = data?.list ?? null;
  const goes = l?.asking?.state === 'going' || l?.asking?.state === 'held';
  usePlace(l?.name ?? 'A list', l === null ? undefined : `${cameWords(l)}${l.at ? ` on ${day(l.at)}` : ''}${l.note ? `. ${l.note}` : ''}`, { label: 'Lists and groups', href: href('lists') });
  // While they are asked the numbers move by themselves, as long as somebody looks at them.
  useEffect(() => {
    if (!goes) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && again(), 60_000);

    return () => clearInterval(timer);
  }, [goes, again]);

  if (l === null) return <Mid>{failed ? <NotLoaded what="The list" says="It is safe." again={again} /> : <Bones what="the list" />}</Mid>;
  const known = l.said_yes + l.waiting + l.said_no;
  const other = Math.max(0, l.people - known);

  return (
    <Mid>
      <div className="ge-stack">
        {l.asking && (goes || l.asking.state === 'stopped') ? <AskingThem asking={l.asking} onStop={canEdit && goes ? () => setAsking('stop') : null} /> : null}
        <Card title={l.people === 0 ? 'Nobody is on it yet' : `${number(l.said_yes)} of ${number(l.people)} said yes`}>
          {l.people === 0 ? <Say>Add people who get our emails already, or bring a list.</Say> : (
            <Rows label="How they stand">
              {l.said_yes > 0 ? <Row name={`${count(l.said_yes, 'person gets', 'people get')} our emails`} says={l.gets < l.said_yes ? `They said yes. ${number(l.said_yes - l.gets)} of them ${l.said_yes - l.gets === 1 ? 'asks' : 'ask'} for a pause, or cannot be reached now` : 'They said yes'} pill={<Pill tone="good">Yes</Pill>}><Go look="text" to={href('on_list', `${l.uuid}|${l.name}`)}>See them</Go></Row> : null}
              {l.waiting > 0 ? <Row wide name={`${count(l.waiting, 'person has', 'people have')} not answered`} says={waits(l)} pill={<Pill tone="act">Waits</Pill>}>{canEdit && !goes && l.ask_again.people > 0 ? <Go to={href('list_again', l.uuid)}>Ask them again</Go> : null}</Row> : null}
              {l.said_no > 0 ? <Row name={`${number(l.said_no)} said no`} says="Never written to again" pill={<Pill>No</Pill>} /> : null}
              {other > 0 ? <Row name={`${count(other, 'address is', 'addresses are')} not written to`} says="They do not work, or our email was not wanted" pill={<Pill>No</Pill>} /> : null}
            </Rows>
          )}
          {l.page ? <Say>They came with {quoted(l.page.title)}. <Go look="text" to={href('page', l.page.uuid)}>Open the page</Go></Say> : null}
          <Acts>
            {canEdit && l.gets > 0 ? <Go look="go" to={href('write_to', `list:${l.uuid}|${l.name}`)}>{l.gets === 1 ? 'Write to this person' : `Write to the ${number(l.gets)}`}</Go> : null}
            {canEdit ? <Press onClick={() => setAsking('add')}>Add people</Press> : null}
            {l.people > 0 ? <Press look="text" onClick={() => void save(l.uuid)}>Save as a file</Press> : null}
            <Dots about={l.name} items={dots(l, false).filter((d) => d.label !== 'Write to them' && d.label !== 'Save as a file')} />
          </Acts>
        </Card>
      </div>
      {asking === 'add' ? <AddPeople list={l} onClose={() => setAsking(null)} onAdded={again} /> : null}
      {asking === 'stop' && l.asking ? <StopAsking asking={l.asking} onClose={() => setAsking(null)} onDone={() => { setAsking(null); again(); }} /> : null}
      {asking === 'name' ? <ListWindow list={l} onClose={() => setAsking(null)} onDone={() => { setAsking(null); again(); }} /> : null}
      {asking === 'delete' ? <DeleteList list={l} onClose={() => setAsking(null)} onDone={() => { notify('The list is gone.'); go(href('lists')); }} /> : null}
    </Mid>
  );
}

/** When those who have not answered were asked, and until when we may ask once more. */
function waits(l: WholeList): string {
  if (l.asking?.state === 'going' || l.asking?.state === 'held') return 'Some of them have not been asked yet';
  const asked = l.asking?.began ? `Asked on ${day(l.asking.began)}` : 'They were asked once';
  if (l.asked_again >= l.waiting) return `${asked}, and once more. We do not ask a third time`;
  if (l.ask_again.people > 0 && l.ask_again.first) return `${asked}. The first permission ends on ${day(l.ask_again.first)}`;

  return asked;
}

function AskingThem({ asking: a, onStop }: { asking: NonNullable<WholeList['asking']>; onStop: (() => void) | null }) {
  const all = a.asked + a.left;
  const days = a.a_day && a.a_day > 0 ? Math.ceil(a.left / a.a_day) : null;
  if (a.state === 'stopped') return a.left === 0 ? null : <Card title="We stopped asking them" says={`${number(a.asked)} of ${number(all)} were asked. The others get nothing from us.`} />;

  return (
    <Card title="We are asking them" says={a.asked === 0 && a.left > 0 ? 'The first ones leave within the hour.' : `${number(a.asked)} of ${number(all)} have left.${a.left > 0 && days !== null ? ` The rest go ${days <= 1 ? 'today' : `within ${count(days, 'day', 'days')}`}.` : ''}`}>
      <div className="ge-bar" role="img" aria-label={`${number(a.asked)} of ${number(all)} have left`}><i style={{ width: `${all === 0 ? 0 : Math.round((a.asked / all) * 100)}%` }} /></div>
      {a.held ? <Say tone="warn" title="It waits">{a.held}</Say> : null}
      {a.deletes_after_days ? <Say>Who has not said yes after {count(a.deletes_after_days, 'day', 'days')} is deleted.</Say> : null}
      {onStop ? <Acts><Press look="text" onClick={onStop}>Stop asking</Press></Acts> : null}
    </Card>
  );
}

function StopAsking({ asking, onClose, onDone }: { asking: NonNullable<WholeList['asking']>; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();

  return (
    <Win title="Stop asking?" says={asking.left === 0 ? 'Everybody was asked already. Who said yes stays.' : `The other ${number(asking.left)} ${asking.left === 1 ? 'is' : 'are'} not asked. Who said yes stays.`} onClose={onClose} acts={<>
      <Press look="danger" busy={busy} onClick={() => void press(async () => { await request('POST', `audience/imports/${asking.ref}/stop`, {}); notify('Nobody else is asked.'); onDone(); })}>Stop asking</Press>
      <Press look="text" onClick={onClose}>Go on asking</Press>
    </>}>{refused ? <Say tone="warn">{refused}</Say> : null}</Win>
  );
}

function AddPeople({ list, onClose, onAdded }: { list: WholeList; onClose: () => void; onAdded: () => void }) {
  const { request, notify } = useGrowth();
  const { href } = useEveryday();
  const { busy, refused, press } = usePress();
  const [text, setText] = useState('');
  const [strangers, setStrangers] = useState<string[] | null>(null);
  const emails = [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const wrong = emails.filter((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));

  if (strangers !== null) {
    return (
      <Win title={`${count(strangers.length, 'address is', 'addresses are')} not with us yet`} says="The others are on the list." onClose={onClose} acts={<><Go look="go" to={href('bring')}>Bring a list</Go><Press look="text" onClick={onClose}>Go back</Press></>}>
        <Say tone="warn">{strangers.slice(0, 10).join(', ')}{strangers.length > 10 ? `, and ${number(strangers.length - 10)} more` : ''}. Bring them as a list first, where you say why we may write to them.</Say>
      </Win>
    );
  }

  return (
    <Win title="Add people" says="Only people who already get our emails. Somebody new comes with a list, where you say why we may write." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={emails.length === 0 || emails.length > 500 || wrong.length > 0} onClick={() => void press(async () => {
        const res = unwrap(await request<Envelope<{ added: number; already: number; not_found: string[] }>>('POST', `audience/lists/${list.uuid}/members`, { emails }));
        onAdded();
        if (res.added > 0) notify(`${count(res.added, 'person is', 'people are')} on the list now.`);
        else if (res.not_found.length === 0) notify('They were on the list already.');
        if (res.not_found.length > 0) setStrangers(res.not_found);
        else onClose();
      })}>{emails.length > 1 ? `Add the ${number(emails.length)}` : 'Add them'}</Press>
      <Go look="text" to={href('bring')}>Bring a list</Go>
    </>}>
      <Field label="Email addresses" need refused={refused ?? (emails.length > 500 ? 'At most 500 at a time.' : null)} hint={wrong.length > 0 ? `Not an address: ${wrong.slice(0, 3).join(', ')}` : undefined}>
        {(id) => <textarea id={id} className={FIELD} rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="One on each line" />}
      </Field>
    </Win>
  );
}
