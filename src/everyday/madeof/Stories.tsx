import { useEffect, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { useEveryday, usePlace, useRead, type StoryCase } from '../host';
import { LetterView } from '../newsletter/LetterView';
import type { Letter } from '../newsletter/types';
import { useCopy, usePress } from '../people/Windows';
import { Acts, Bones, Card, Chips, Dots, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { count, when } from '../words';
import { useBackToMadeOf } from './MadeOf';

type NameAs = 'full' | 'first' | 'where';

export interface Story {
  id: number;
  /** What the client said. Null: it was written down in our words, before clients spoke for themselves here. */
  words: string | null;
  about: string;
  name_as: NameAs | null;
  said_by: string | null;
  host_ref: string | null;
  ours: boolean;
  state: 'needs_yes' | 'needs_look' | 'usable' | 'said_no';
  yes_at: string | null;
  yes_how: string | null;
  proof: string | null;
  no_at: string | null;
  added_by: string | null;
  looked_by: string | null;
  looked_at: string | null;
  posts: number;
}

const PILL = {
  needs_yes: <Pill tone="act">Needs their yes</Pill>,
  needs_look: <Pill tone="act">Somebody has to look</Pill>,
  usable: <Pill tone="good">Can be used</Pill>,
  said_no: <Pill>They said no</Pill>,
};

const nameOf = (s: Story): string => (s.said_by ? `${s.said_by}, ${s.about}` : s.about || 'A story');
const short = (text: string): string => (text.length > 140 ? `${text.slice(0, 137).trimEnd()}…` : text);

/** What clients really said about us. Nothing here is ever written by the assistant. */
export function StoriesPage() {
  const { canEdit, notify, request } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ stories: Story[] }>('everyday/stories');
  const copy = useCopy();
  const { refused, press } = usePress();
  const [deleting, setDeleting] = useState<Story | null>(null);
  usePlace('Stories of clients', undefined, useBackToMadeOf());
  if (data === null) return failed ? <NotLoaded what="The stories" says="They are safe." again={again} /> : <Mid><Bones what="the stories" /></Mid>;
  const add = canEdit ? <Acts><Go look="go" to={href('story', 'new')}>Add a story</Go></Acts> : null;
  if (data.stories.length === 0) return <Mid><Card title="No story yet" says="Only what a client really said, and only after they agreed in writing. We never write one.">{add}</Card></Mid>;

  return (
    <Mid>
      <Card says="Only what a client really said, and only after they agreed in writing. We never write one.">
        {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
        <Rows label="Stories of clients">
          {data.stories.map((s) => (
            <Row key={s.id} name={nameOf(s)} pill={PILL[s.state]} says={[s.posts > 0 ? `On ${count(s.posts, 'post', 'posts')}.` : null, s.words ? `“${short(s.words)}”` : 'In our words, not the client’s.'].filter(Boolean).join(' ')}>
              <Go look="text" to={href('story', String(s.id))}>Open<span className="ge-hidden">: {nameOf(s)}</span></Go>
              <Dots about={nameOf(s)} items={[
                { label: 'I looked at it', hidden: !canEdit || s.state !== 'needs_look', act: () => void press(async () => { await request('POST', `everyday/stories/${s.id}/looked`); notify('Posts can show it now.'); again(); }) },
                { label: 'Copy the words', hidden: !s.words, act: () => void copy(s.words ?? '', 'The words are copied.') },
                { label: 'Delete it', red: true, hidden: !canEdit, act: () => setDeleting(s) },
              ]} />
            </Row>
          ))}
        </Rows>
        {add}
      </Card>
      {deleting ? <DeleteStory story={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); again(); }} /> : null}
    </Mid>
  );
}

function DeleteStory({ story: s, onClose, onDone }: { story: Story; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();

  return (
    <Win title="Delete it?" says={`${s.posts > 0 ? `It goes from ${count(s.posts, 'post', 'posts')} at once.` : 'No post shows it.'} Their yes is deleted with it.`} onClose={onClose} acts={
      <>
        <Press look="danger" busy={busy} onClick={() => void press(async () => { await request('DELETE', `stories/${s.id}`); notify('It is deleted.'); onDone(); })}>Delete it</Press>
        <Press look="text" onClick={onClose}>Keep it</Press>
      </>
    }>{refused ? <p className="ge-refused" role="alert">{refused}</p> : null}</Win>
  );
}

/** One story, or `new`. */
export function StoryPage({ id }: { id: string }) {
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ story: Story }>(id === 'new' ? null : `everyday/stories/${encodeURIComponent(id)}`);
  const back = { label: 'Stories of clients', href: href('stories') };
  if (id === 'new') return <OneStory key="new" story={null} onChanged={() => undefined} />;
  if (data === null) return failed ? <Lost back={back} again={again} /> : <Loading back={back} />;

  return <OneStory key={`${data.story.id}:${data.story.state}:${data.story.words}`} story={data.story} onChanged={again} />;
}

function Loading({ back }: { back: { label: string; href: string } }) {
  usePlace('A story', undefined, back);

  return <Mid><Bones what="the story" /></Mid>;
}

function Lost({ back, again }: { back: { label: string; href: string }; again: () => void }) {
  usePlace('A story', undefined, back);

  return <NotLoaded what="The story" says="Somebody may have deleted it. If not, it is safe." again={again} />;
}

function OneStory({ story, onChanged }: { story: Story | null; onChanged: () => void }) {
  // A new one is kept before its client is asked, so the email shows exactly what is kept.
  const [kept, setKept] = useState<Story | null>(story);
  const [asking, setAsking] = useState(false);
  const { href } = useEveryday();

  return asking && kept
    ? <AskThem story={kept} onBack={() => setAsking(false)} />
    : <StoryForm story={kept} back={{ label: 'Stories of clients', href: href('stories') }} onAsk={(s) => { setKept(s); setAsking(true); }} onChanged={onChanged} />;
}

const CHIPS: { value: NameAs; label: string }[] = [{ value: 'full', label: 'Full name' }, { value: 'first', label: 'First name' }, { value: 'where', label: 'Only where from' }];

function StoryForm({ story, back, onAsk, onChanged }: { story: Story | null; back: { label: string; href: string }; onAsk: (story: Story) => void; onChanged: () => void }) {
  const { request, notify, canEdit, onError } = useGrowth();
  const { go, stories: host } = useEveryday();
  const { busy, refused, press } = usePress();
  const [from, setFrom] = useState<StoryCase | null>(null);
  const [d, setD] = useState({ words: story?.words ?? '', name_as: story?.name_as ?? ('first' as NameAs), said_by: story?.said_by ?? '', about: story?.about ?? '', host_ref: story?.host_ref ?? null, proof: story?.proof ?? null });
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const set = (patch: Partial<typeof d>) => setD((was) => ({ ...was, ...patch }));
  usePlace(story ? nameOf(story) : 'Add a story', undefined, back);

  // The case it came from, for the names one can choose; nothing they typed is written over.
  const ref = story?.host_ref ?? null;
  useEffect(() => {
    if (!host || !ref) return;
    let live = true;
    host.one(ref).then((c) => { if (live) setFrom((was) => was ?? c); }).catch(onError);

    return () => { live = false; };
  }, [host, ref, onError]);

  const words = d.words.trim();
  const changed = story !== null && (story.ours ? words !== '' : words !== story.words || d.said_by.trim() !== story.said_by || d.about.trim() !== story.about);
  // Their yes was to the words as they were.
  const proof = changed && d.proof === story.proof ? null : d.proof;
  const full = words !== '' && d.said_by.trim() !== '' && d.about.trim() !== '';
  const state = changed ? 'needs_yes' : story?.state ?? 'needs_yes';

  const keep = async (): Promise<Story> => unwrap(await request<Envelope<{ story: Story }>>(story ? 'PUT' : 'POST', story ? `everyday/stories/${story.id}` : 'everyday/stories', { ...d, words, said_by: d.said_by.trim(), about: d.about.trim(), proof })).story;

  async function take(file: File) {
    if (!host) return;
    setSending(true);
    try {
      set({ proof: await host.uploadProof(file) });
    } catch (e) {
      onError(e);
    } finally {
      setSending(false);
    }
  }

  const pick = (c: StoryCase) => {
    setFrom(c);
    set({ host_ref: c.id, said_by: c.names[d.name_as], about: d.about.trim() || c.about });
  };
  const askable = host !== undefined && state === 'needs_yes' && proof === null;

  return (
    <Mid>
      <section className="ge-card">
        {story?.ours ? <Say title="This one is in our words">Write what the client said themselves. Until then it stays as it is.</Say> : null}
        {host ? <WhichCase from={from} refId={d.host_ref} onPick={pick} disabled={!canEdit} /> : null}
        <Field label="What the client said" need hint="Their own words. Correct a slip of the pen, nothing else.">{(id) => <textarea id={id} className={FIELD} rows={6} maxLength={3000} disabled={!canEdit} value={d.words} onChange={(e) => set({ words: e.target.value })} placeholder="Their own words" />}</Field>
        <div className="ge-label">How we name them</div>
        <Chips<NameAs> label="How we name them" value={d.name_as} onChange={(name_as) => set({ name_as, ...(from ? { said_by: from.names[name_as] } : {}) })} options={CHIPS} />
        <Field label="The name under it" need>{(id) => <input id={id} className={FIELD} maxLength={120} disabled={!canEdit} value={d.said_by} onChange={(e) => set({ said_by: e.target.value })} />}</Field>
        <Field label="What it was about" need hint="For example: Family sponsorship">{(id) => <input id={id} className={FIELD} maxLength={120} disabled={!canEdit} value={d.about} onChange={(e) => set({ about: e.target.value })} />}</Field>
        {host ? (
          <Field label="Their yes in writing" need hint={proof ? 'It is kept with the story. Choose another file to replace it.' : 'The signed paper, or a picture of it: PDF, JPG or PNG. Without one, ask them by email.'}>
            {(id) => <input id={id} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.eml,.msg" disabled={sending || !canEdit} className={`${FIELD} ge-file`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void take(f); }} />}
          </Field>
        ) : null}
        {sending ? <Say>Keeping the paper…</Say> : null}
        <Stands story={story} state={state} proof={proof} changed={changed} />
        {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
        {canEdit ? (
          <Acts>
            {state === 'needs_look' && story ? <Press look="go" busy={busy} onClick={() => void press(async () => { await request('POST', `everyday/stories/${story.id}/looked`); notify('Posts can show it now.'); onChanged(); })}>I looked at it</Press> : null}
            {askable ? <Press look="go" busy={busy} disabled={!full || !d.host_ref || sending} onClick={() => void press(async () => onAsk(await keep()))}>Ask the client for a yes</Press> : null}
            <Press look={askable || state === 'needs_look' ? 'line' : 'go'} busy={busy} disabled={!full || sending} onClick={() => void press(async () => { await keep(); notify('It is kept.'); go(back.href); })}>{askable ? 'Keep it for later' : 'Keep it'}</Press>
            {story ? <Press look="text" onClick={() => setDeleting(true)}>Delete it</Press> : null}
          </Acts>
        ) : null}
        {askable && full && !d.host_ref ? <p className="ge-sub">To ask them by email, choose the case first.</p> : null}
      </section>
      {story && host?.Asked ? <host.Asked story={story.id} /> : null}
      {deleting && story ? <DeleteStory story={story} onClose={() => setDeleting(false)} onDone={() => go(back.href)} /> : null}
    </Mid>
  );
}

/** Whether posts can show it, and what is still missing. */
function Stands({ story, state, proof, changed }: { story: Story | null; state: Story['state']; proof: string | null; changed: boolean }) {
  if (changed && story && story.state !== 'needs_yes') return <Say tone="warn" title="These words need a new yes">{story.posts > 0 ? `${count(story.posts, 'post stops', 'posts stop')} showing it until then. ` : ''}Their yes was to the words as they were.</Say>;
  if (state === 'usable' && story) return <Say tone="ok" title="Posts can show it">{`They said yes ${when(story.yes_at ?? '')}. ${story.looked_by ?? 'Somebody'} looked at it ${when(story.looked_at ?? '')}.`}</Say>;
  if (state === 'needs_look' && story) return <Say title="Somebody else has to look at it">{`They said yes ${when(story.yes_at ?? '')}. ${story.added_by ?? 'Somebody'} wrote it down, so another person of the team reads it once.`}</Say>;
  if (state === 'said_no' && story) return <Say title="They said no">{`${story.no_at ? `${when(story.no_at)}. ` : ''}No post shows it, and we do not ask again. They can still change their mind from the email they have.`}</Say>;

  return <Say title={proof ? 'Somebody else looks at it next' : 'It cannot be used yet'}>{proof ? 'Then posts can show it.' : 'It needs their yes in writing, and somebody else of the team who looked at it.'}</Say>;
}

function WhichCase({ from, refId, onPick, disabled }: { from: StoryCase | null; refId: string | null; onPick: (c: StoryCase) => void; disabled: boolean }) {
  const find = useEveryday().stories?.find;
  const { onError } = useGrowth();
  const [choosing, setChoosing] = useState(refId === null);
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<{ typed: string; cases: StoryCase[] } | null>(null);

  useEffect(() => {
    if (!find || !choosing || typed.trim() === '') return;
    let live = true;
    const timer = setTimeout(() => find(typed).then((cases) => { if (live) setFound({ typed, cases }); }).catch(onError), 300);

    return () => { live = false; clearTimeout(timer); };
  }, [find, choosing, typed, onError]);

  if (!find && refId === null) return <Say title="Which case">You may not open cases, so somebody who may has to choose it. You can keep the words now.</Say>;
  if (!choosing || !find) {
    return (
      <div className="ge-field-of" role="group" aria-label="Which case">
        <div className="ge-label">Which case</div>
        <Rows label="Which case">
          <Row name={from?.title ?? 'The case it came from'} says={from?.client}>{disabled || !find ? null : <Press look="text" onClick={() => setChoosing(true)}>Choose another</Press>}</Row>
        </Rows>
      </div>
    );
  }
  const now = found?.typed === typed ? found.cases : null;

  return (
    <>
      <Field label="Which case" hint="Only our own clients whose application was approved. A consultant’s own clients are not asked by us.">
        {(id) => <input id={id} type="search" className={FIELD} maxLength={120} disabled={disabled} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find a case that was approved" />}
      </Field>
      {typed.trim() !== '' && now !== null ? (
        now.length === 0 ? <Say>Nothing approved with these words.</Say> : (
          <Rows label="Cases">
            {now.map((c) => <Row key={c.id} name={c.title} says={c.client}><Press onClick={() => { onPick(c); setChoosing(false); setTyped(''); }}>Choose it<span className="ge-hidden">: {c.client}, {c.title}</span></Press></Row>)}
          </Rows>
        )
      ) : null}
    </>
  );
}

function AskThem({ story, onBack }: { story: Story; onBack: () => void }) {
  const { notify, onError } = useGrowth();
  const { href, go, stories: host } = useEveryday();
  const { busy, refused, press } = usePress();
  const [got, setGot] = useState<{ to: string; letter: Letter } | { nobody: string } | null>(null);
  const [turn, setTurn] = useState(0);
  const [failed, setFailed] = useState(false);
  usePlace('What the client gets', undefined, { label: 'Stories of clients', href: href('stories') });

  useEffect(() => {
    if (!host) return;
    let live = true;
    host.email(story.id).then((e) => { if (live) setGot(e); }).catch((e) => { if (live) { onError(e); setFailed(true); } });

    return () => { live = false; };
  }, [host, story.id, onError, turn]);

  if (failed) return <NotLoaded what="The email" says="The story is kept, and nothing was sent." again={() => { setFailed(false); setTurn((t) => t + 1); }} />;
  if (got === null) return <Mid><Bones what="the email" /></Mid>;

  return (
    <Mid>
      <section className="ge-card">
        {'nobody' in got ? <Say tone="warn" title="This email cannot go">{got.nobody}</Say> : <><p className="ge-sub">To {got.to}</p><LetterView letter={got.letter} /></>}
        {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
        <Acts>
          {'nobody' in got ? null : <Press look="go" busy={busy} onClick={() => void press(async () => { await host?.ask(story.id); notify('They are asked. You hear it when they answer.'); go(href('stories')); })}>Send it</Press>}
          <Press look="text" onClick={onBack}>Go back</Press>
        </Acts>
      </section>
    </Mid>
  );
}
