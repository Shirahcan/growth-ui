import { useCallback, useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { useEveryday, usePlace, type Way, type Writing } from './host';
import { Acts, Bones, Card, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say } from './parts';

/** How often the page asks how far the writing is. */
const ASK_EVERY_MS = 3000;

const NAMES: Record<Way, string> = { post: 'A post', email: 'An email', part: 'A part of the next newsletter', words: 'Words for LinkedIn and Google' };
const NUMBERS = ['Nothing', 'One thing', 'Two things', 'Three things', 'Four things'];

/** What the assistant is writing, or has written: it goes on when the person leaves. */
export function WritingPage({ id }: { id: string }) {
  const { onError, canEdit } = useGrowth();
  const { href, go, writer } = useEveryday();
  const [w, setW] = useState<Writing | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (writer === null) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => writer.read(id).then((now) => {
      if (!live) return;
      setW(now);
      setFailed(false);
      if (now.state === 'writing') timer = setTimeout(ask, ASK_EVERY_MS);
    }).catch((e) => {
      if (!live) return;
      onError(e);
      setFailed(true);
    });
    void ask();

    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [writer, id, turn, onError]);

  const act = useCallback(async (what: () => Promise<void>) => {
    setBusy(true);
    try {
      await what();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }, [onError]);

  const page = { writing: ['Writing', 'You can leave this page'], ready: ['Ready to read', undefined], failed: ['Not written', undefined], stopped: ['Stopped', undefined] }[w?.state ?? 'writing'] as [string, string | undefined];
  usePlace(page[0], w && w.state !== 'writing' ? w.title : page[1], { label: 'This week', href: href('week') });

  if (writer === null) return null;
  if (w === null) return <Mid>{failed ? <NotLoaded what="What I am writing" says="It goes on without this page." again={() => setTurn((t) => t + 1)} /> : <Bones what="what I am writing" />}</Mid>;

  const startAgain = () => act(async () => {
    const next = await writer.start(w.ask);
    go(href('writing', next.id));
  });
  const byHand = <Go to={href('from_template')}>I write it myself</Go>;
  const back = <Go look="text" to={href('week')}>Back to this week</Go>;

  if (w.state === 'writing') {
    return (
      <Mid>
        <Card title={w.ask.ways.length === 1 ? `I am writing ${NAMES[w.ask.ways[0]!].replace(/^An? /, 'the ').replace(/^Words/, 'the words')}` : 'I am writing'} says="It takes one to three minutes. It will wait for you under This week.">
          <Rows label="How far I am">
            {w.steps.map((s) => <Row key={s.name} name={s.name} says={s.detail} pill={<Pill tone={s.state === 'done' ? 'good' : s.state === 'now' ? 'new' : 'plain'}>{s.state === 'done' ? 'Done' : s.state === 'now' ? 'Now' : 'Later'}</Pill>} />)}
          </Rows>
          <Acts>
            <Go to={href('week')}>Go on with something else</Go>
            {canEdit ? <Press look="text" busy={busy} onClick={() => void act(async () => setW(await writer.stop(w.id)))}>Stop</Press> : null}
          </Acts>
        </Card>
      </Mid>
    );
  }

  if (w.state !== 'ready') {
    const stopped = w.state === 'stopped';

    return (
      <Mid>
        <Card title={stopped ? 'I stopped writing' : 'I could not finish this'} says={stopped ? 'What you told me is kept, and nothing went out.' : w.why ?? 'What you told me is kept, and nothing went out.'}>
          <Acts><Press look="go" busy={busy} onClick={() => void startAgain()}>{stopped ? 'Start again' : 'Try again'}</Press>{byHand}{back}</Acts>
        </Card>
      </Mid>
    );
  }

  const open = (m: Writing['made'][number]) => {
    // It is read from now on, whatever becomes of this call.
    writer.seen(w.id, m.ref).catch(() => undefined);
    go(href(m.what === 'email' || m.what === 'part' ? 'newsletter' : m.what === 'words' ? 'post_results' : 'post', m.ref));
  };

  return (
    <Mid>
      <Card title={`${NUMBERS[w.made.length] ?? `${w.made.length} things`} ${w.made.length === 1 ? 'is' : 'are'} written`} says={w.made.some((m) => m.read) ? undefined : `Nobody has seen ${w.made.length === 1 ? 'it' : 'them'} yet.`}>
        <Rows label="What is written">
          {w.made.map((m, i) => <Row key={`${m.what}-${m.ref}`} wide name={m.title} says={[NAMES[m.what], m.detail].filter(Boolean).join(', ')}><Press look={i === 0 ? 'go' : 'line'} onClick={() => open(m)}>{m.read ? 'Open' : 'Read it'}</Press></Row>)}
        </Rows>
      </Card>
      {w.unsure.length > 0 ? (
        <Card title={`I was not sure about ${w.unsure.length === 1 ? 'one thing' : `${w.unsure.length} things`}`}>
          {w.unsure.map((u) => <Say key={u.what} tone="warn" title={u.what}>{u.why}</Say>)}
        </Card>
      ) : null}
      <Acts>{back}</Acts>
    </Mid>
  );
}
