import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { refusalOf, useEveryday, useRead } from '../host';
import { Acts, Bones, Field, FIELD, Go, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { count } from '../words';
import type { Newsletter } from './types';

interface Check { key: string; label: string; pass: boolean; blocking: boolean; detail: string }
export interface Arrives {
  checks: Check[];
  links: { tried: number; broken: string[]; unsure: string[] };
  pictures: string[];
  known: { overall: 'green' | 'amber' | 'red'; at: string } | null;
}

/** The two the law asks for are always said; any other is said only when something is wrong. */
const GOOD: Record<string, { name: string; says: string }> = {
  casl_footer: { name: 'Our name and postal address stand in it', says: 'The law asks for them' },
  one_click_unsubscribe: { name: 'One press stops our emails', says: 'It stands in every email' },
};
/** What is wrong when a check does not pass: the service names each by how it is when all is well. */
const WRONG: Record<string, string> = {
  design: 'Something in it is not finished',
  no_marks: 'Something in it is still to check',
  mail_account: 'We have no email account to send from',
  casl_footer: 'Our name or postal address is missing',
  one_click_unsubscribe: 'The way to stop our emails is not set',
  pace: 'How many may leave each day is not set',
  product_layout: 'It goes out in the plain layout',
  opens_and_clicks: 'Who opens it is not counted',
};
export const wrong = (k: Check) => WRONG[k.key] ?? 'Something is missing';
/** What is put right where the words are written; the rest is ours to set. */
export const IN_THE_WORDS = ['design', 'no_marks'];

export function ArriveStep({ letter: c, onDone, onBack }: { letter: Newsletter; onDone: () => void; onBack: () => void }) {
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ arrives: Arrives }>(`everyday/campaigns/${c.uuid}/arrives`);
  const [fine, setFine] = useState<string[]>([]);
  const [picture, setPicture] = useState<string | null>(null);

  if (data === null) return failed ? <NotLoaded what="The check" says="The newsletter is safe." again={again} /> : <><h2 className="ge-h">Does it arrive?</h2><p className="ge-sub">I try every link. That takes a moment.</p><Bones what="the check" /></>;

  const a = data.arrives;
  const stops = a.checks.filter((k) => !k.pass && k.blocking);
  const broken = a.links.broken.filter((u) => !fine.includes(u));
  if (stops.length > 0 || broken.length > 0) {
    return (
      <>
        <h2 className="ge-h">It cannot go out yet</h2>
        {stops.map((k) => <Say key={k.key} title={wrong(k)} tone="warn">{k.detail}</Say>)}
        {stops.length > 0 ? (
          <Acts>
            {stops.some((k) => IN_THE_WORDS.includes(k.key)) ? <Go look="go" to={href('newsletter', c.uuid)}>Change the words</Go> : null}
            {stops.some((k) => !IN_THE_WORDS.includes(k.key)) ? <Go look={stops.some((k) => IN_THE_WORDS.includes(k.key)) ? 'line' : 'go'} to={href('sender')}>Look at how we send</Go> : null}
            <Press look="text" onClick={again}>Check again</Press>
          </Acts>
        ) : null}
        {broken.map((url) => <Broken key={url} url={url} uuid={c.uuid} onDone={again} onFine={() => setFine((f) => [...f, url])} />)}
        <Acts><Press look="text" onClick={onBack}>Go back</Press></Acts>
      </>
    );
  }

  return (
    <>
      <h2 className="ge-h">Does it arrive?</h2>
      <p className="ge-sub">Checked just now.</p>
      <Rows label="What was checked"><Checked arrives={a} fine={fine} onPicture={setPicture} /></Rows>
      <Acts><Press look="go" onClick={onDone}>Go on</Press><Press look="text" onClick={onBack}>Go back</Press></Acts>
      {picture ? <PictureWords uuid={c.uuid} src={picture} onClose={() => setPicture(null)} onDone={() => { setPicture(null); again(); }} /> : null}
    </>
  );
}

/** Everything that was looked at and may go out as it is: good, better with something, or to be looked at once. */
export function Checked({ arrives: a, fine, onPicture }: { arrives: Arrives; /** Broken links somebody knows to open. */ fine: string[]; onPicture: (src: string) => void }) {
  const { href } = useEveryday();
  const { canEdit } = useGrowth();

  return (
    <>
      {a.checks.filter((k) => k.pass && k.key in GOOD).map((k) => <Row key={k.key} {...GOOD[k.key]!}><Pill tone="good">Good</Pill></Row>)}
      {a.links.tried > a.links.unsure.length + a.links.broken.length ? <Row name={a.links.unsure.length + a.links.broken.length + fine.length > 0 ? 'The other links open' : 'The links open'} says={count(a.links.tried - a.links.unsure.length - a.links.broken.length, 'link', 'links')}><Pill tone="good">Good</Pill></Row> : null}
      {a.links.unsure.map((u) => <Row key={u} wide name="A link I could not try from here" says={<span className="ge-any">{u}</span>} pill={<Pill tone="act">Look once</Pill>}><a className="ge-text" href={u} target="_blank" rel="noopener noreferrer">Open it</a></Row>)}
      {a.known === null ? <Row name="Whether Gmail and Outlook know that it is us" says="That could not be looked up just now" />
        : a.known.overall === 'green' ? <Row name="Gmail and Outlook know that it is us"><Pill tone="good">Good</Pill></Row>
          : <Row wide name="Gmail and Outlook may not be sure that it is us" says="Some of them may go to spam" pill={<Pill tone="act">Better with</Pill>}><Go to={href('sender')}>Look at it</Go></Row>}
      {a.checks.filter((k) => !k.pass && !k.blocking).map((k) => <Row key={k.key} name={wrong(k)} says={k.detail} pill={<Pill tone="act">Better with</Pill>} />)}
      {a.pictures.map((src) => <Row key={src} wide name="A picture has no words for people who cannot see it" says={<span className="ge-any">{src.split('/').pop()}</span>} pill={<Pill tone="act">Better with</Pill>}>{canEdit ? <Press onClick={() => onPicture(src)}>Write them</Press> : null}</Row>)}
    </>
  );
}

/** `first`: what must happen before the email itself is changed (the last words are kept). False: it did not. */
type First = () => Promise<boolean>;

export function Broken({ url, uuid, onDone, onFine, first, onShow }: { url: string; uuid: string; onDone: () => void; onFine: () => void; first?: First; /** On the page itself: shows where it stands. */ onShow?: () => void }) {
  const { request, onError } = useGrowth();
  const { href } = useEveryday();
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function use() {
    setBusy(true);
    setRefused(null);
    try {
      if (first && !(await first())) throw new Error('Your last words are not kept yet. Try again in a moment.');
      await request('POST', `everyday/campaigns/${uuid}/link`, { from: url, to: to.trim() });
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <div className="ge-choose">
      <Say title="A link does not open" tone="warn"><span className="ge-any">{url}</span><br />People would land on an error page.</Say>
      <Field label="The right address" need refused={refused}>{(id) => <input id={id} type="url" className={FIELD} maxLength={2000} value={to} onChange={(e) => setTo(e.target.value)} placeholder="https://" />}</Field>
      <Acts>
        <Press look="go" busy={busy} disabled={to.trim() === ''} onClick={() => void use()}>Use it, check again</Press>
        {onShow ? <Press onClick={onShow}>Show me</Press> : <Go to={href('newsletter', uuid)}>Take the link out</Go>}
        <a className="ge-text" href={url} target="_blank" rel="noopener noreferrer">Try it myself</a>
        <Press look="text" onClick={onFine}>It opens for me, go on</Press>
      </Acts>
    </div>
  );
}

export function PictureWords({ uuid, src, onClose, onDone, first }: { uuid: string; src: string; onClose: () => void; onDone: () => void; first?: First }) {
  const { request, onError } = useGrowth();
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function keep() {
    setBusy(true);
    try {
      if (first && !(await first())) throw new Error('Your last words are not kept yet. Try again in a moment.');
      await request('POST', `everyday/campaigns/${uuid}/picture`, { src, words: words.trim() });
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <Win title="What is in the picture?" says="Read out to people who cannot see it, and shown where pictures are switched off." onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={words.trim() === ''} onClick={() => void keep()}>Keep it</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <img className="ge-picture" src={src} alt="The picture you are describing" />
      <Field label="In one sentence" need refused={refused}>{(id) => <input id={id} className={FIELD} maxLength={300} value={words} onChange={(e) => setWords(e.target.value)} />}</Field>
    </Win>
  );
}
