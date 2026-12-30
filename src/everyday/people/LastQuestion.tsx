import { useEffect, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, usePlace, useRead } from '../host';
import { LetterView } from '../newsletter/LetterView';
import type { Letter } from '../newsletter/types';
import { Acts, Bones, Card, Go, Mid, NotLoaded, Press, Say } from '../parts';
import { count, day, number, quoted } from '../words';
import type { WholeList } from './types';
import { usePress } from './Windows';

interface Ending {
  people: number;
  first: string | null;
  last: string | null;
  lists: { uuid: string; name: string; people: number }[];
}

/** Where the words of the question are changed. Without an answer the page simply does not offer it. */
export function useChangeOf(last: boolean): string | null {
  const { people } = useEveryday();
  const ask = people?.changeQuestion;
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    ask?.(last).then((at) => live && setTo(at)).catch(() => undefined);

    return () => {
      live = false;
    };
  }, [ask, last]);

  return to;
}

/** The question itself, as it arrives. What is missing for it is said in its place. */
export function Question({ last }: { last: boolean }) {
  const { request, onError } = useGrowth();
  const [turn, setTurn] = useState(0);
  const [got, setGot] = useState<{ key: string; letter: Letter | null; why: string | null } | null>(null);
  const key = `${last}#${turn}`;
  useEffect(() => {
    let live = true;
    request<Envelope<{ letter: Letter }>>('GET', `everyday/question${last ? '?last=1' : ''}`)
      .then((res) => live && setGot({ key, letter: unwrap(res).letter, why: null }))
      .catch((e) => {
        if (!live) return;
        const why = refusalOf(e);
        if (why === null) onError(e);
        setGot({ key, letter: null, why });
      });

    return () => {
      live = false;
    };
  }, [request, onError, last, key]);
  if (got?.key !== key) return <Bones what="the email" />;
  if (got.letter === null) return got.why ? <Say tone="warn">{got.why}</Say> : <NotLoaded what="The email" says="Nobody was asked." again={() => setTurn((t) => t + 1)} />;

  return <LetterView letter={got.letter} />;
}

/** Everybody whose permission ends soon, or with `list` those of one list who have not answered: asked once more, and never again. */
export function LastQuestion({ list }: { list?: string }) {
  return list ? <OfList uuid={list} /> : <OfEverybody />;
}

function OfEverybody() {
  const { href } = useEveryday();
  const { request } = useGrowth();
  const { data, failed, again } = useRead<{ ending: Ending }>('everyday/ending');
  const e = data?.ending ?? null;
  const only = e?.lists.find((l) => l.people === e.people) ?? null;
  usePlace(e?.first ? `Ask them before ${day(e.first)}` : 'The last question', e === null || e.people === 0 ? undefined : `${count(e.people, 'person', 'people')}${only ? ` from ${quoted(only.name)}` : ''}`, { label: 'This week', href: href('week') });
  if (e === null) return <Mid>{failed ? <NotLoaded what="These people" says="Nobody was asked." again={again} /> : <Bones what="these people" />}</Mid>;
  if (e.people === 0) return <Mid><Card title="Nobody waits here" says="Everybody whose permission ends soon was asked, or left to end."><Acts><Go look="go" to={href('week')}>Go back</Go></Acts></Card></Mid>;

  return (
    <Ask people={e.people} back={href('week')}
      title={e.first === e.last ? `On ${day(e.first!)} the permission of these people ends` : `Between ${day(e.first!)} and ${day(e.last!)} the permission of these people ends`}
      says="It lasts two years after somebody paid, and six months after somebody asked. This is the last time we may ask whether they want to hear from us."
      ask={() => request('POST', 'everyday/ending/ask', {})} letEnd={() => request('POST', 'everyday/ending/let-end', {})} />
  );
}

function OfList({ uuid }: { uuid: string }) {
  const { href } = useEveryday();
  const { request } = useGrowth();
  const { data, failed, again } = useRead<{ list: WholeList }>(`everyday/lists/${encodeURIComponent(uuid)}`);
  const l = data?.list ?? null;
  usePlace('Ask them again', l === null ? undefined : `${count(l.ask_again.people, 'person', 'people')} from ${quoted(l.name)}`, { label: l?.name ?? 'The list', href: href('list', uuid) });
  if (l === null) return <Mid>{failed ? <NotLoaded what="The list" says="Nobody was asked." again={again} /> : <Bones what="the list" />}</Mid>;
  if (l.ask_again.people === 0) return <Mid><Card title="Nobody is left to ask" says="Whoever has not answered was asked twice, or their permission has ended."><Acts><Go look="go" to={href('list', uuid)}>Go back</Go></Acts></Card></Mid>;

  return (
    <Ask people={l.ask_again.people} back={href('list', uuid)}
      title={`${count(l.ask_again.people, 'person has', 'people have')} not answered`}
      says={`They had one question from us. This is the last time we may ask${l.asking?.deletes_on ? `: who has not said yes by ${day(l.asking.deletes_on)} is deleted` : ''}.`}
      ask={() => request('POST', `everyday/lists/${uuid}/ask-again`, {})} />
  );
}

function Ask({ title, says, people, back, ask, letEnd }: { title: string; says: string; people: number; back: string; ask: () => Promise<unknown>; letEnd?: () => Promise<unknown> }) {
  const { canEdit, notify } = useGrowth();
  const { go } = useEveryday();
  const { busy, refused, press } = usePress();
  const change = useChangeOf(true);

  return (
    <Mid>
      <Card title={title} says={says}>
        <Question last />
        {refused ? <Say tone="warn">{refused}</Say> : null}
        <Acts>
          {canEdit ? <Press look="go" busy={busy} onClick={() => void press(async () => {
            await ask();
            notify(people === 1 ? 'The question leaves within the hour.' : `The ${number(people)} questions leave within the hour.`);
            go(back);
          })}>{people === 1 ? 'Ask this person' : `Ask the ${number(people)}`}</Press> : null}
          {canEdit && change ? <Go look="text" to={change}>Change these words</Go> : null}
          {canEdit && letEnd ? <Press look="text" busy={busy} onClick={() => void press(async () => {
            await letEnd();
            notify('Nobody is asked. Their permission ends on its day.');
            go(back);
          })}>Let it end</Press> : <Go look="text" to={back}>Go back</Go>}
        </Acts>
      </Card>
    </Mid>
  );
}
