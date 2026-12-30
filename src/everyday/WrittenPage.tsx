import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { copyText } from '../ui/primitives';
import { useEveryday, useRead, type Place } from './host';
import { Acts, Bones, Card, Chips, Dots, Field, FIELD, Go, NotLoaded, Pill, Press, Row, Rows, Say, Win, type DotsItem, type Tone } from './parts';
import { TakeOffOf } from './PostPage';
import { KIND_NAMES } from './ThisWeek';
import { count, day, moment, number, when } from './words';

export type WrittenKind = 'post' | 'newsletter' | 'notice' | 'page';

export interface WrittenItem {
  kind: WrittenKind;
  uuid: string;
  title: string;
  /** `held`: a post whose day came, and something kept it back. */
  state: 'draft' | 'scheduled' | 'held' |'live' | 'old_fact' | 'taken_off' | 'sending' | 'stopped' | 'sent' | 'not_sent' | 'showing' | 'over' | 'open' | 'closed';
  at: string | null;
  by: string | null;
  audience: string | null;
  slug: string | null;
  address?: string | null;
  people: number | null;
  opened?: number | null;
}

interface List {
  items: WrittenItem[];
  more: boolean;
  counts: Record<WrittenKind, number>;
}

const PLURAL: Record<WrittenKind, string> = { post: 'Posts', newsletter: 'Newsletters', notice: 'Notices', page: 'Sign-up pages' };
const NONE: Record<WrittenKind, { title: string; says: string; verb: string; place: Place }> = {
  post: { title: 'No post yet', says: 'A page on our blog. People find it for years.', verb: 'Write a post', place: 'start' },
  newsletter: { title: 'No newsletter yet', says: 'An email to people who said yes to our news.', verb: 'Write a newsletter', place: 'newsletter_new' },
  notice: { title: 'No notice yet', says: 'Words inside our own pages, for people with an account.', verb: 'Write a notice', place: 'notice_new' },
  page: { title: 'No sign-up page yet', says: 'Somebody leaves an address and gets something for it.', verb: 'Make a sign-up page', place: 'page_new' },
};
const STEP = 30;
const MOST = 300;

/** How it stands, in a word or two. */
export function standing(i: WrittenItem): { tone: Tone; words: string } {
  switch (i.state) {
    case 'draft': return { tone: 'act', words: 'Not finished' };
    case 'scheduled': return { tone: 'new', words: i.at ? moment(i.at) : 'Has a day' };
    case 'held': return { tone: 'act', words: 'Something stopped it' };
    case 'live': return { tone: 'good', words: 'On the blog' };
    case 'old_fact': return { tone: 'act', words: 'Says something old' };
    case 'taken_off': return { tone: 'plain', words: 'Taken off the blog' };
    case 'sending': return { tone: 'new', words: 'On its way' };
    case 'stopped': return { tone: 'act', words: 'Stopped half way' };
    case 'sent': return { tone: 'plain', words: 'Sent' };
    case 'not_sent': return { tone: 'act', words: 'Did not go out' };
    case 'showing': return { tone: 'good', words: i.at ? `Shows until ${day(i.at)}` : 'Shows' };
    case 'over': return { tone: 'plain', words: 'Over' };
    case 'open': return { tone: 'good', words: 'Open' };
    case 'closed': return { tone: 'plain', words: 'Closed' };
  }
}

/** What readers had already opens on how it does; anything else opens where it is written. */
function placeOf(i: WrittenItem): Place {
  if (i.kind === 'post' && (i.state === 'live' || i.state === 'old_fact' || i.state === 'taken_off')) return 'post_live';
  if (i.kind === 'newsletter' && i.state !== 'draft') return i.state === 'sent' ? 'newsletter_results' : 'newsletter_send';

  return i.kind;
}

/** What it is, since when, and whom it reached. */
export function says(i: WrittenItem, whom: string | null): string {
  const people = i.people ?? 0;
  switch (i.kind) {
    case 'post':
      return i.state === 'live' || i.state === 'old_fact'
        ? `Post${i.at ? ` since ${day(i.at)}` : ''}${people > 0 ? `, read by ${count(people, 'person', 'people')}` : ''}`
        : `Post${i.at && i.state !== 'scheduled' && i.state !== 'held' ? `, changed ${when(i.at)}` : ''}${i.by ? ` by ${i.by}` : ''}`;
    case 'newsletter':
      return i.state === 'sent' ? `Newsletter${i.at ? `, ${day(i.at)}` : ''}${people > 0 ? `, opened by ${number(i.opened ?? 0)} of ${number(people)}` : ''}`
        : `Newsletter${whom ? ` for: ${whom}` : ''}${i.state === 'draft' && i.at ? `, changed ${when(i.at)}` : ''}`;
    case 'notice':
      return `Notice${whom ? ` for: ${whom}` : ''}${people > 0 ? `, given to ${count(people, 'person', 'people')}` : ''}`;
    case 'page':
      return `Sign-up page, ${people === 0 ? 'nobody new' : count(people, 'person', 'people')} this month`;
  }
}

export function WrittenPage({ kind, onKind }: { kind: WrittenKind | null; onKind: (kind: WrittenKind | null) => void }) {
  const { words, notify, request, onError, canEdit } = useGrowth();
  const { href, reader } = useEveryday();
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  const [show, setShow] = useState(STEP);
  const [asking, setAsking] = useState<{ item: WrittenItem; what: 'off' | 'delete' | 'end' } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => { setAsked(typed.trim()); setShow(STEP); }, 300);

    return () => clearTimeout(timer);
  }, [typed]);

  const path = `everyday/written?show=${show}${kind ? `&kind=${kind}` : ''}${asked ? `&q=${encodeURIComponent(asked)}` : ''}`;
  const { data, failed, again } = useRead<List>(path);
  // The earlier answer stays while the next one is read, so the field and the numbers do not jump.
  const [last, setLast] = useState<List | null>(null);
  if (data !== null && data !== last) setLast(data);
  const list = data ?? last;

  if (list === null) return failed ? <NotLoaded what="The list" says="What we wrote is safe." again={again} /> : <Bones what="what we wrote" cards={2} />;

  const all = Object.values(list.counts).reduce((a, b) => a + b, 0);
  const options = [{ value: 'all', label: `Everything, ${number(all)}` }, ...(Object.keys(PLURAL) as WrittenKind[]).map((k) => ({ value: k as string, label: `${PLURAL[k]}, ${number(list.counts[k])}` }))];

  async function act(call: () => Promise<unknown>, done: string) {
    try {
      await call();
      notify(done);
      again();
    } catch (e) {
      onError(e);
    }
  }
  const copy = (text: string, done: string) => void copyText(text).then((ok) => (ok ? notify(done) : onError(new Error('This browser did not let me copy it. Mark it and copy it by hand.'))));

  const more = (i: WrittenItem): DotsItem[] => {
    const open: DotsItem = { label: i.state === 'draft' ? 'Go on with it' : 'Open it', to: href(placeOf(i), i.uuid) };
    const number_: DotsItem = { label: 'Copy its number', act: () => copy(i.uuid, 'Its number is copied.') };
    if (i.kind === 'post') {
      const live = i.state === 'live' || i.state === 'old_fact';

      return [open,
        { label: 'See it as a reader', hidden: !reader, act: () => reader?.(i) },
        { label: 'How it did', to: href('post_results', i.uuid), hidden: !live },
        { label: 'Make a copy', hidden: !canEdit, act: () => void act(() => request('POST', `blog/posts/${i.uuid}/duplicate`, {}), 'The copy stands on top, not finished.') },
        { label: 'Keep it as a template', to: href('template_from', i.uuid), hidden: !canEdit },
        number_,
        { label: 'Take it off the blog', red: true, hidden: !canEdit || !live, act: () => setAsking({ item: i, what: 'off' }) },
        { label: 'Delete it', red: true, hidden: !canEdit || live, act: () => setAsking({ item: i, what: 'delete' }) },
      ];
    }
    if (i.kind === 'newsletter') {
      return [open,
        { label: 'Send it', to: href('newsletter_send', i.uuid), hidden: !canEdit || i.state !== 'draft' },
        { label: 'Read the email', to: href('newsletter_letter', i.uuid) },
        { label: 'What became of it', to: href('newsletter_results', i.uuid), hidden: i.state !== 'sending' && i.state !== 'stopped' },
        { label: 'Make a copy', hidden: !canEdit, act: () => void act(() => request('POST', `everyday/campaigns/${i.uuid}/again`, { to: 'same' }), 'The copy stands on top, not finished.') },
        number_,
        { label: 'Delete it', red: true, hidden: !canEdit || i.state !== 'draft', act: () => setAsking({ item: i, what: 'delete' }) },
      ];
    }
    if (i.kind === 'notice') {
      return [open,
        { label: 'Write it again', hidden: !canEdit || i.state === 'draft', act: () => void act(() => request('POST', `everyday/notices/${i.uuid}/again`, {}), 'The copy stands on top, not finished.') },
        number_,
        { label: 'Stop showing it', red: true, hidden: !canEdit || i.state !== 'showing', act: () => setAsking({ item: i, what: 'end' }) },
        { label: 'Delete it', red: true, hidden: !canEdit || i.state !== 'draft', act: () => setAsking({ item: i, what: 'delete' }) },
      ];
    }

    return [open, { label: 'Change it', to: href('page_edit', i.uuid), hidden: !canEdit }, { label: 'Copy its address', hidden: !i.address, act: () => copy(i.address!, 'Its address is copied.') }, number_];
  };

  const none = kind !== null && list.counts[kind] === 0 && asked === '' && data !== null ? NONE[kind] : null;

  return (
    <div className="ge-stack">
      <Chips label="What to show" value={kind ?? 'all'} options={options} onChange={(v) => { setShow(STEP); onKind(v === 'all' ? null : (v as WrittenKind)); }} />
      {none ? (
        <Card title={none.title} says={none.says}>{canEdit ? <Acts><Go look="go" to={href(none.place)}>{none.verb}</Go></Acts> : null}</Card>
      ) : (
        <Card>
          <Field label="Find something">{(at) => <input id={at} type="search" className={FIELD} maxLength={200} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="A word in its name" />}</Field>
          {failed ? <NotLoaded what="The list" says="What we wrote is safe." again={again} /> : null}
          {list.items.length === 0 && data !== null ? (
            <>
              <Say>{asked ? `Nothing we wrote has “${asked}” in its name.` : 'Nothing is written yet.'}</Say>
              <Acts>
                {canEdit ? <Go to={href('make')}>Write something</Go> : null}
                {asked || kind ? <Press look="text" onClick={() => { setTyped(''); setAsked(''); onKind(null); }}>Show everything</Press> : null}
              </Acts>
            </>
          ) : (
            <div aria-busy={data === null}>
              <Rows label="What we wrote">
                {list.items.map((i) => {
                  const pill = standing(i);

                  return (
                    <Row key={`${i.kind}-${i.uuid}`} name={i.title || 'Without a title'} says={says(i, i.audience ? words.audiences[i.audience] ?? null : null)} pill={<Pill tone={pill.tone}>{pill.words}</Pill>}>
                      <Go look="text" to={href(placeOf(i), i.uuid)}>Open<span className="ge-hidden"> {i.title || 'what has no title'}</span></Go>
                      <Dots about={i.title || KIND_NAMES[i.kind]} items={more(i)} />
                    </Row>
                  );
                })}
              </Rows>
              {list.more ? <Press look="text" busy={data === null} onClick={() => setShow((s) => Math.min(MOST, s + STEP))}>Show older</Press> : null}
              {show >= MOST && !list.more ? <p className="ge-sub">Older ones are found by their name.</p> : null}
            </div>
          )}
        </Card>
      )}
      {kind === 'newsletter' ? (
        <Card title="Welcome emails" says="What somebody new gets by itself, after saying yes."><Acts><Go to={href('welcome')}>Open them</Go></Acts></Card>
      ) : null}
      {asking?.what === 'off' ? <TakeOffOf uuid={asking.item.uuid} onClose={() => setAsking(null)} onDone={() => { setAsking(null); again(); }} /> : null}
      {asking && asking.what !== 'off' ? <Sure item={asking.item} what={asking.what} onClose={() => setAsking(null)} onYes={async () => {
        const { item, what } = asking;
        const at = item.kind === 'post' ? `blog/posts/${item.uuid}` : item.kind === 'notice' ? `announcements/${item.uuid}` : `campaigns/${item.uuid}`;
        await act(() => (what === 'delete' ? request('DELETE', item.kind === 'notice' ? `everyday/notices/${item.uuid}` : at) : request('POST', `${at}/end`, {})), what === 'delete' ? 'It is deleted.' : 'Nobody sees it any more.');
        setAsking(null);
      }} /> : null}
    </div>
  );
}

const SURE = {
  delete: { title: 'Delete it?', says: 'It is gone for good, with everything written in it.', yes: 'Delete it' },
  end: { title: 'Stop showing it?', says: 'It goes from every page at once. It stays here.', yes: 'Stop showing it' },
} as const;

function Sure({ item, what, onClose, onYes }: { item: WrittenItem; what: keyof typeof SURE; onClose: () => void; onYes: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const words = SURE[what];

  return (
    <Win title={words.title} says={words.says} onClose={onClose} acts={<>
      <Press look="danger" busy={busy} onClick={() => { setBusy(true); void onYes().finally(() => setBusy(false)); }}>{words.yes}</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <p className="ge-label">{item.title || 'Without a title'}</p>
    </Win>
  );
}
