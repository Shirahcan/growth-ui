import { useEffect, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import type { LandingPage } from '../../landing/types';
import { slugify, slugTyping } from '../../landing/useLandingFlow';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, usePlace, useRead, type SignUpHost } from '../host';
import { LetterView } from '../newsletter/LetterView';
import { Tell } from '../notice/WriteNotice';
import { Acts, Bones, Card, Chips, Field, FIELD, Go, Mid, NotLoaded, Picks, Press, Say, Steps, Win } from '../parts';
import { addressOf, blankPage, bodyOfPage, BUTTONS, draftOfPage, kindOf, lacksOf, type Gives, type PageDraft } from './types';

/** `emails`: what somebody gets who signs up, read from the last step. */
export type SignUpStep = 'gives' | 'says' | 'find' | 'emails';
const STEPS = ['gives', 'says', 'find'] as const;

/** A sign-up page in three steps, new (no `uuid`) or changed. Nothing is kept until the last step says so. */
export function MakeSignUp({ uuid, step, onStep }: { uuid: string | null; step: SignUpStep; onStep: (step: SignUpStep) => void }) {
  const { words, canEdit } = useGrowth();
  const { href, signUp } = useEveryday();
  const list = useRead<{ base_url: string | null }>('landing-pages');
  const { data, failed, again } = useRead<{ page: LandingPage }>(uuid ? `landing-pages/${encodeURIComponent(uuid)}` : null);
  const [draft, setDraft] = useState<PageDraft | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const was = data?.page ?? null;
  const [fresh] = useState(() => blankPage(signUp?.consent ?? '', Object.keys(words.audiences)[0] ?? ''));
  const d = draft ?? (was ? draftOfPage(was) : fresh);
  // The address can name a later step than there are answers for.
  const lacking = STEPS.find((s) => Object.keys(lacksOf(d, file, s)).length > 0 && s !== 'find');
  const wanted = step === 'emails' ? 'find' : step;
  const at = lacking && STEPS.indexOf(lacking) < STEPS.indexOf(wanted) ? lacking : wanted;
  const emails = step === 'emails' && at === 'find';
  usePlace(
    emails ? 'What they get' : was?.name || 'A sign-up page', emails ? 'After signing up' : `Step ${STEPS.indexOf(at) + 1} of 3`,
    uuid === null ? { label: 'Write something', href: href('make') } : { label: was?.name || 'The page', href: href('page', uuid) },
  );

  if ((uuid !== null && was === null) || list.data === null) {
    const broken = failed || list.failed;

    return <Mid>{broken ? <NotLoaded what="The page" says="It is safe, and visitors see it as before." again={() => { again(); list.again(); }} /> : <Bones what="the page" />}</Mid>;
  }
  if (!canEdit) return <Mid><Card title="Only to be looked at" says="Somebody who may make sign-up pages does this."><Acts><Go look="go" to={href('written', 'page')}>Go back</Go></Acts></Card></Mid>;

  const shared = { d, onDraft: setDraft, was };

  return (
    <Mid>
      <Card>
        {emails ? <Emails d={d} onBack={() => onStep('find')} /> : (
          <>
            <Steps at={STEPS.indexOf(at) + 1} of={3} />
            {at === 'gives' ? <GivesStep {...shared} file={file} onFile={setFile} onDone={() => onStep('says')} /> : null}
            {at === 'says' ? <SaysStep {...shared} file={file} onDone={() => onStep('find')} onBack={() => onStep('gives')} /> : null}
            {at === 'find' ? <FindStep {...shared} file={file} base={list.data.base_url} onEmails={() => onStep('emails')} onBack={() => onStep('says')} /> : null}
          </>
        )}
      </Card>
    </Mid>
  );
}

type Shared = { d: PageDraft; onDraft: (d: PageDraft) => void; was: LandingPage | null };

function GivesStep({ d, onDraft, file, onFile, onDone }: Shared & { file: File | null; onFile: (f: File | null) => void; onDone: () => void }) {
  const { signUp } = useEveryday();
  const [tried, setTried] = useState(false);
  const large = d.gives === 'file' && file !== null && signUp && file.size > signUp.mostMb * 1024 * 1024 ? `That file is larger than ${signUp.mostMb} MB. Choose a smaller one.` : null;
  const lacks = lacksOf(d, file, 'gives');

  return (
    <>
      <h2 className="ge-h">What does somebody get for signing up?</h2>
      <Picks<Gives> label="What somebody gets" taken={d.gives ? [d.gives] : []} onTake={(gives) => onDraft({ ...d, gives })} options={[
        { value: 'file', label: 'A file', says: 'A checklist or a guide, by email' },
        { value: 'booking', label: 'A day to talk', says: 'A link to our calendar' },
        { value: 'news', label: 'Our news', says: 'Nothing else' },
        { value: 'place', label: 'A place on a list', says: 'For an evening or a course' },
      ]} />
      {tried && lacks.gives ? <p className="ge-refused" role="alert">{lacks.gives}</p> : null}
      {d.gives === 'file' ? (
        <Field label="The file" need refused={large ?? (tried ? lacks.file : null)} hint={file ? file.name : d.hasFile ? 'It has a file already. Choose another only to change it.' : `A PDF${signUp ? `, up to ${signUp.mostMb} MB` : ''}`}>
          {(id) => <input id={id} type="file" accept="application/pdf,.pdf" className={`${FIELD} ge-file`} onChange={(e) => onFile(e.target.files?.[0] ?? null)} />}
        </Field>
      ) : null}
      {d.gives === 'booking' ? <Field label="The link to our calendar" need refused={tried ? lacks.link : null}>{(id) => <input id={id} type="url" className={FIELD} maxLength={500} value={d.link} onChange={(e) => onDraft({ ...d, link: e.target.value })} placeholder="https://" />}</Field> : null}
      <Acts><Press look="go" onClick={() => (Object.keys(lacks).length > 0 || large ? setTried(true) : onDone())}>Go on</Press></Acts>
    </>
  );
}

function SaysStep({ d, onDraft, was, file, onDone, onBack }: Shared & { file: File | null; onDone: () => void; onBack: () => void }) {
  const { words } = useGrowth();
  const { signUp } = useEveryday();
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState<'tell' | 'words' | null>(null);
  const { keep, busy, refused } = useKeep(d, was, file);
  const lacks = lacksOf(d, file, 'says');
  const said = tried ? lacks : {};
  const ok = () => {
    if (Object.keys(lacks).length === 0) return true;
    setTried(true);

    return false;
  };
  const flip = (a: 'name' | 'country') => onDraft({ ...d, asks: d.asks.includes(a) ? d.asks.filter((x) => x !== a) : [...d.asks, a] });
  const ask = (label: string, on: boolean, act?: () => void) => (
    <button key={label} type="button" role="checkbox" aria-checked={on} aria-disabled={act === undefined || undefined} title={act === undefined ? 'Always asked' : undefined} className={`ge-chip${on ? ' ge-on' : ''}`} onClick={act}>{label}</button>
  );

  return (
    <>
      <h2 className="ge-h">What does the page say?</h2>
      <Field label="Title" need refused={said.title}>{(id) => <input id={id} className={FIELD} maxLength={200} value={d.title} onChange={(e) => onDraft({ ...d, title: e.target.value })} />}</Field>
      <Field label="A line or two" need refused={said.line}>{(id) => <textarea id={id} className={FIELD} maxLength={2000} value={d.line} onChange={(e) => onDraft({ ...d, line: e.target.value })} />}</Field>
      <p className="ge-label">Who signs up here</p>
      <Chips label="Who signs up here" value={d.audience} onChange={(audience) => onDraft({ ...d, audience })} options={Object.entries(words.audiences).map(([value, label]) => ({ value, label }))} />
      <p className="ge-label">What we ask</p>
      <div className="ge-chips" role="group" aria-label="What we ask">
        {ask('Email', true)}
        {ask('First name', d.asks.includes('name'), () => flip('name'))}
        {ask('Country', d.asks.includes('country'), () => flip('country'))}
        {ask('A question of my own', d.question !== null, () => onDraft({ ...d, question: d.question === null ? '' : null }))}
      </div>
      {d.question !== null ? <Field label="The question" need refused={said.question}>{(id) => <input id={id} className={FIELD} maxLength={200} value={d.question ?? ''} onChange={(e) => onDraft({ ...d, question: e.target.value })} placeholder="When do you want to move?" />}</Field> : null}
      <Say title="What they say yes to">“{d.consent}” We keep these words with each yes.</Say>
      {said.consent ? <p className="ge-refused" role="alert">{said.consent}</p> : null}
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Acts>
        <Press look="go" disabled={busy !== null} onClick={() => ok() && onDone()}>Go on</Press>
        {signUp?.write ? <Press disabled={busy !== null} onClick={() => setAsking('tell')}>Write it for me</Press> : null}
        {signUp?.design && (was === null || was.layout === 'pml') ? <Press look="text" busy={busy === 'design'} disabled={busy !== null} onClick={() => ok() && void keep('design')}>Do it on the page</Press> : null}
        <Press look="text" onClick={() => setAsking('words')}>The small words</Press>
        <Press look="text" disabled={busy !== null} onClick={onBack}>Go back</Press>
      </Acts>
      {asking === 'tell' && signUp?.write ? <Tell title="What is the page for?" example="A free checklist of the papers for a study permit" write={(about) => signUp.write!(about, d.audience)} onClose={() => setAsking(null)} onGot={(w) => { onDraft({ ...d, title: w.headline || d.title, line: w.intro || d.line }); setAsking(null); }} /> : null}
      {asking === 'words' ? <SmallWords d={d} onClose={() => setAsking(null)} onKeep={(n) => { onDraft(n); setAsking(null); }} /> : null}
    </>
  );
}

/** What is rarely changed: the button, what a yes is given to, and whether we write to them ourselves. */
function SmallWords({ d, onClose, onKeep }: { d: PageDraft; onClose: () => void; onKeep: (d: PageDraft) => void }) {
  const [button, setButton] = useState(d.button ?? BUTTONS[d.gives ?? 'news']);
  const [consent, setConsent] = useState(d.consent);
  const [lead, setLead] = useState(d.lead);

  return (
    <Win title="The small words" onClose={onClose} acts={<>
      <Press look="go" disabled={button.trim() === '' || consent.trim() === ''} onClick={() => onKeep({ ...d, button: button.trim() === BUTTONS[d.gives ?? 'news'] ? null : button.trim(), consent: consent.trim(), lead })}>Keep them</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      <Field label="The button" need>{(id) => <input id={id} className={FIELD} maxLength={60} value={button} onChange={(e) => setButton(e.target.value)} />}</Field>
      <Field label="What they say yes to" need hint="Whoever said yes before keeps the words they saw then.">{(id) => <textarea id={id} className={FIELD} maxLength={300} value={consent} onChange={(e) => setConsent(e.target.value)} />}</Field>
      <p className="ge-label">When somebody signs up</p>
      <Chips label="When somebody signs up" value={lead ? 'lead' : 'no'} onChange={(v) => setLead(v === 'lead')} options={[{ value: 'no', label: 'They get our emails' }, { value: 'lead', label: 'We write to them ourselves too' }]} />
    </Win>
  );
}

/** Keeps the page and its file, then opens it, designs it, or leaves it for later. */
function useKeep(d: PageDraft, was: LandingPage | null, file: File | null) {
  const { request, onError, notify } = useGrowth();
  const { href, go, signUp } = useEveryday();
  const [busy, setBusy] = useState<'open' | 'later' | 'design' | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // Kept by a press that was then refused: the next press goes on with the same page.
  const [saved, setSaved] = useState<LandingPage | null>(was);
  const [sent, setSent] = useState<File | null>(null);

  async function keep(how: 'open' | 'later' | 'design') {
    setBusy(how);
    setRefused(null);
    try {
      const body = bodyOfPage(d, saved, how === 'design');
      const page = unwrap(await (saved === null
        ? request<Envelope<{ page: LandingPage }>>('POST', 'landing-pages', body)
        : request<Envelope<{ page: LandingPage }>>('PUT', `landing-pages/${saved.uuid}`, body))).page;
      setSaved(page);
      if (d.gives === 'file' && file !== null && file !== sent) {
        if (!signUp) throw new Error('A file cannot be sent from here yet.');
        await signUp.uploadFile(page.uuid, file);
        setSent(file);
      }
      if (how === 'open' && page.status !== 'live') await request('POST', `landing-pages/${page.uuid}/publish`, {});
      notify(how === 'later' ? (page.status === 'live' ? 'Kept. Visitors see it in a minute.' : 'It is kept. Nobody can open it yet.') : how === 'open' ? 'The page is open.' : 'It is kept. Lay it out as you like.');
      go(how === 'design' ? href('page_design', page.uuid) : how === 'later' && page.status === 'draft' ? href('written', 'page') : href('page', page.uuid));
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(null);
    }
  }

  return { keep, busy, refused };
}

function FindStep({ d, onDraft, was, file, base, onEmails, onBack }: Shared & { file: File | null; base: string | null; onEmails: () => void; onBack: () => void }) {
  const { keep, busy, refused } = useKeep(d, was, file);
  const [tried, setTried] = useState(false);
  const lacks = lacksOf(d, file, 'find');
  const said = tried ? lacks.address : null;
  const open = was !== null && was.status !== 'draft';
  const start = base === null ? null : `${base.replace(/^https?:\/\//, '')}/`;
  const press = (how: 'open' | 'later') => {
    setTried(true);
    if (d.found !== null && Object.keys(lacks).length === 0) void keep(how);
  };

  return (
    <>
      <h2 className="ge-h">Who can find it?</h2>
      <Picks<'search' | 'link_only'> label="Who can find it" taken={d.found ? [d.found] : []} onTake={(found) => onDraft({ ...d, found })} options={[
        { value: 'search', label: 'Everybody', says: 'Google and our own pages lead to it' },
        { value: 'link_only', label: 'Only people with the link', says: 'For an ad or a card' },
      ]} />
      {tried && d.found === null ? <p className="ge-refused" role="alert">Choose who can find it.</p> : null}
      <Field label="Its address" need refused={said} hint={was !== null && was.status === 'live' && addressOf(d) !== was.slug ? 'Whoever has the old address finds nothing there.' : undefined}>
        {(id) => (
          <span className="ge-address">
            {start ? <span className="ge-soft">{start}</span> : null}
            <input id={id} className={FIELD} maxLength={120} value={d.addressTouched ? d.address : addressOf(d)} onChange={(e) => onDraft({ ...d, address: slugTyping(e.target.value), addressTouched: true })} onBlur={() => d.addressTouched && onDraft({ ...d, address: slugify(d.address) })} />
          </span>
        )}
      </Field>
      {start === null ? <Say tone="warn">Where our sign-up pages live is not set yet, so nobody could open it.</Say> : null}
      <Say title={d.gives === 'file' || d.gives === 'booking' ? 'One email goes to each person who signs up' : 'Each person who signs up is asked once'}>
        {d.gives === 'file' ? 'With the file, after they pressed “Yes, it is me”.' : d.gives === 'booking' ? 'With the link, after they pressed “Yes, it is me”.' : 'By email, to press “Yes, it is me”. Our news comes after that.'}
      </Say>
      {refused ? <Say tone="warn">{refused}</Say> : null}
      <Acts>
        <Press onClick={onEmails}>Read that email</Press>
        {open ? <Press look="go" busy={busy === 'later'} disabled={busy !== null} onClick={() => press('later')}>Keep it</Press> : (
          <>
            <Press look="go" busy={busy === 'open'} disabled={busy !== null || start === null} onClick={() => press('open')}>Open the page</Press>
            <Press look="text" busy={busy === 'later'} disabled={busy !== null} onClick={() => press('later')}>Keep it for later</Press>
          </>
        )}
        <Press look="text" disabled={busy !== null} onClick={onBack}>Go back</Press>
      </Acts>
    </>
  );
}

function Emails({ d, onBack }: { d: PageDraft; onBack: () => void }) {
  const { signUp } = useEveryday();
  const { onError } = useGrowth();
  const [got, setGot] = useState<Awaited<ReturnType<SignUpHost['emails']>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const [at, setAt] = useState(0);
  const headline = d.title.trim();
  const gives = kindOf(d.gives);
  useEffect(() => {
    if (!signUp) return;
    let live = true;
    signUp.emails({ headline, gives }).then((emails) => live && setGot(emails)).catch((e) => {
      if (!live) return;
      onError(e);
      setFailed(true);
    });

    return () => {
      live = false;
    };
  }, [signUp, headline, gives, onError, turn]);
  const back = <Press look="go" onClick={onBack}>Go back</Press>;

  if (!signUp || failed) return <><Say tone="warn">The email could not be shown just now. The page is safe.</Say><Acts>{back}{signUp ? <Press look="text" onClick={() => { setFailed(false); setTurn((t) => t + 1); }}>Try again</Press> : null}</Acts></>;
  if (got === null) return <Bones what="the email" />;
  const one = got[Math.min(at, got.length - 1)]!;

  return (
    <>
      {got.length > 1 ? <Chips label="Which email" value={String(at)} onChange={(v) => setAt(Number(v))} options={got.map((e, i) => ({ value: String(i), label: e.when }))} /> : <p className="ge-sub">{one.when}</p>}
      <LetterView key={at} letter={one} />
      <Acts>{back}{one.change ? <Go look="text" to={one.change}>Change these words</Go> : null}</Acts>
    </>
  );
}
