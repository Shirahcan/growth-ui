import { useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import type { PlanIdea } from '../plan/types';
import { refusalOf, useEveryday, usePlace, useRead, type Ask } from './host';
import { Acts, Bones, Card, Chips, Field, FIELD, Mid, Picks, Press, Say, Steps } from './parts';

/** One door for everything we make. */
export function MakePage() {
  const { href } = useEveryday();
  const { words } = useGrowth();
  usePlace('Write something', undefined, { label: 'This week', href: href('week') });

  return (
    <Mid>
      <Card title="What do you want to make?">
        <Picks label="What do you want to make?" options={[
          { value: 'post', label: 'A post', says: 'On our blog. People find it for years', to: href('start') },
          { value: 'newsletter', label: 'A newsletter', says: 'An email to people who asked for our news', to: href('newsletter_new') },
          { value: 'notice', label: 'A notice', says: `Inside ${words.product}, for people with an account`, to: href('notice_new') },
          { value: 'page', label: 'A sign-up page', says: 'Somebody leaves an address and gets something', to: href('page_new') },
        ]} />
      </Card>
    </Mid>
  );
}

const LENGTHS: { value: NonNullable<Ask['length']>; label: string }[] = [
  { value: 'short', label: 'Short, 2 minutes' },
  { value: 'usual', label: 'Usual, 4 minutes' },
  { value: 'full', label: 'Everything about it' },
];

/** A post: how to start it, and then what it is about. With an idea, it is about that. */
export function StartPost({ idea: ideaId }: { idea?: string | null }) {
  const { writer, href } = useEveryday();
  const idea = useRead<{ idea: PlanIdea }>(ideaId ? `plan/ideas/${encodeURIComponent(ideaId)}` : null);
  const [telling, setTelling] = useState(Boolean(ideaId) && writer !== null);
  usePlace('A post', telling ? 'Step 2 of 2' : 'Step 1 of 2', { label: 'Write something', href: href('make') });

  if (telling) {
    // The idea fills the field, so it is waited for; when it cannot be read the field starts empty.
    if (ideaId && idea.data === null && !idea.failed) return <Mid><Bones what="the idea" /></Mid>;

    return <Tell idea={idea.data?.idea ?? null} onBack={() => setTelling(false)} />;
  }

  return (
    <Mid>
      <section className="ge-card">
        <Steps at={1} of={2} />
        <h2 className="ge-h">How do you want to start?</h2>
        <Picks label="How do you want to start?" onTake={() => setTelling(true)} options={[
          ...(writer !== null ? [{ value: 'tell' as const, label: 'Tell me what it is about', says: 'I write it, you read it' }] : []),
          { value: 'file' as const, label: 'I have it in a file', says: 'Word or PDF. Your words stay yours', to: href('from_file') },
          { value: 'self' as const, label: 'I write it myself', says: 'On a page that has the parts already', to: href('from_template') },
          { value: 'copy' as const, label: 'From something we wrote', says: 'A copy of an older post', to: href('written', 'post') },
        ]} />
      </section>
    </Mid>
  );
}

function Tell({ idea, onBack }: { idea: PlanIdea | null; onBack: () => void }) {
  const { words, onError } = useGrowth();
  const { href, go, writer } = useEveryday();
  const audiences = Object.entries(words.audiences).map(([value, label]) => ({ value, label }));
  const [about, setAbout] = useState(idea?.title ?? '');
  const [audience, setAudience] = useState<string | null>(idea?.audience ?? audiences[0]?.value ?? null);
  const [length, setLength] = useState<NonNullable<Ask['length']>>('usual');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function write() {
    if (writer === null) return;
    setBusy(true);
    setRefused(null);
    try {
      const writing = await writer.start({ words: about.trim(), ways: ['post'], audience, length, idea: idea?.uuid });
      go(href('writing', writing.id));
    } catch (e) {
      const why = refusalOf(e);
      if (why !== null) setRefused(why);
      else onError(e);
      setBusy(false);
    }
  }

  return (
    <Mid>
      <section className="ge-card">
        <Steps at={2} of={2} />
        <h2 className="ge-h">What is it about?</h2>
        <Field label="In your own words" need refused={refused}>{(at) => <textarea id={at} className={FIELD} required maxLength={2000} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="For example: what to do in the first week after an invitation. Say that we help with it" />}</Field>
        {audiences.length > 0 ? <><p className="ge-label">Who reads it</p><Chips label="Who reads it" value={audience} options={audiences} onChange={setAudience} /></> : null}
        <p className="ge-label">How long</p>
        <Chips label="How long" value={length} options={LENGTHS} onChange={setLength} />
        <Say>Each number comes from an official page, with the page named in the post. I never say how a case will end.</Say>
        <Acts>
          <Press look="go" busy={busy} disabled={about.trim().length < 5} onClick={() => void write()}>{busy ? 'One moment' : 'Write it for me'}</Press>
          <Press look="text" onClick={onBack}>Go back</Press>
        </Acts>
      </section>
    </Mid>
  );
}
