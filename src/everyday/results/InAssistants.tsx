import { useEffect, useRef, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import type { AiVisibilityData } from '../../results/AiVisibilityPanel';
import { useEveryday, usePlace, useRead } from '../host';
import { Acts, Bones, Card, FIELD, Field, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { usePress } from '../people/Windows';
import { count, day } from '../words';
import { Bars } from './Bars';

type Seen = AiVisibilityData & { people?: number };

/** The search runs on the service: the same ask is repeated until it is done, for about four minutes at most. */
const EVERY_MS = 3000;
const TRIES = 80;

const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** Who came from an assistant, and whether an assistant would find us. Nothing is asked until somebody presses. */
export function InAssistantsPage() {
  const { request, notify, canEdit } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<Seen>('results/ai-visibility?period=30d');
  const { refused, press } = usePress();
  const [asking, setAsking] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
    };
  }, []);
  usePlace('In assistants', 'ChatGPT, Gemini, Copilot and others', { label: 'Results', href: href('results') });

  if (data === null) return <Mid>{failed ? <NotLoaded what="Who came from an assistant" says="Nothing is lost: it is counted all the time." again={again} /> : <Bones what="who came from an assistant" cards={2} />}</Mid>;
  const people = data.people ?? data.visits.reduce((n, v) => n + v.visits, 0);
  const nowhere = data.own_hosts.length === 0;

  const ask = (question: string) => {
    setAsking(question);
    void press(async () => {
      const once = () => request<Envelope<{ writing?: boolean }>>('POST', 'results/ai-visibility/check', { question });
      let said = await once();
      for (let n = 0; unwrap(said)?.writing === true; n++) {
        if (n >= TRIES) throw new Error('The search takes longer than it should. Ask again in a minute.');
        await new Promise((r) => setTimeout(r, EVERY_MS));
        if (!alive.current) return;
        said = await once();
      }
      if (!alive.current) return;
      notify('The answer is here.');
      again();
    }).finally(() => alive.current && setAsking(null));
  };

  return (
    <Mid>
      <Card title={people === 0 ? 'Nobody came from an assistant that said so' : `${count(people, 'person', 'people')} came from an assistant`} says="In 30 days. Most assistants do not say so: it is more.">
        {data.visits.length > 0 ? <Bars label="What they opened" items={data.visits.map((v) => ({ key: `${v.kind}:${v.ref}`, name: v.title, n: v.visits }))} /> : null}
      </Card>
      <Card title="What we ask them" says="Would an assistant find us? Each question is one search, when you press.">
        {refused ? <Say tone="warn">{refused}</Say> : null}
        {nowhere ? <Say tone="warn">I do not know which pages are ours. Say it under “Change the questions”.</Say> : null}
        {data.questions.length === 0 ? <p className="ge-sub">There is no question yet. Take what your clients ask you first.</p> : (
          <Rows label="What we ask them">
            {data.questions.map(({ question, last_check: last }) => (
              <Row
                key={question}
                wide
                name={question}
                says={asking === question ? 'Asking now. It takes up to a minute' : last === null ? 'Not asked yet' : `${day(last.checked_at)}: ${last.cited && last.position ? `we were ${NTH[last.position - 1] ?? `number ${last.position}`}` : 'we were not among the first ten'}`}
                pill={last?.cited ? <Pill tone="good">We are in it</Pill> : undefined}
              >
                {canEdit ? <Press look={last?.cited ? 'text' : 'line'} busy={asking === question} disabled={asking !== null || nowhere} onClick={() => ask(question)}>{last?.cited ? 'Ask again' : 'Ask now'}<span className="ge-hidden"> {question}</span></Press> : null}
              </Row>
            ))}
          </Rows>
        )}
        {canEdit ? <Acts><Press look={data.questions.length === 0 ? 'go' : 'line'} disabled={asking !== null} onClick={() => setChanging(true)}>{data.questions.length === 0 ? 'Write the first questions' : 'Change the questions'}</Press></Acts> : null}
      </Card>
      {changing ? <Questions seen={data} onClose={() => setChanging(false)} onDone={() => { setChanging(false); again(); }} /> : null}
    </Mid>
  );
}

const lines = (text: string) => text.split('\n').map((s) => s.trim()).filter(Boolean);

function Questions({ seen, onClose, onDone }: { seen: Seen; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();
  const [questions, setQuestions] = useState(seen.questions.map((q) => q.question).join('\n'));
  const [sites, setSites] = useState((seen.domains ?? []).join('\n'));

  return (
    <Win
      title="What we ask them"
      onClose={onClose}
      acts={<>
        <Press look="go" busy={busy} onClick={() => void press(async () => {
          await request('PUT', 'settings/ai-visibility', { questions: lines(questions), domains: lines(sites) });
          notify('The questions are kept. Nothing is asked until you press.');
          onDone();
        })}>Keep them</Press>
        <Press look="text" onClick={onClose}>Go back</Press>
      </>}
    >
      <Field label="The questions, one on each line" hint="Up to 10. Write each one as somebody would ask it." refused={refused}>
        {(id) => <textarea id={id} className={FIELD} rows={6} value={questions} onChange={(e) => setQuestions(e.target.value)} placeholder="How long does a work permit extension take in Canada?" />}
      </Field>
      <Field label="Other pages that are ours, one on each line" hint={`Without https. Our blog is always looked for${seen.own_hosts.length ? '' : ', once its address is set'}.`}>
        {(id) => <textarea id={id} className={FIELD} rows={2} value={sites} onChange={(e) => setSites(e.target.value)} placeholder="shirah.co" />}
      </Field>
    </Win>
  );
}
