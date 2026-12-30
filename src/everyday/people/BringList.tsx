import { useEffect, useState } from 'react';
import { useImportFlow, type ImportFlow } from '../../audience/useImportFlow';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace } from '../host';
import { Acts, Bones, Card, Chips, Field, FIELD, Go, Mid, NotLoaded, Picks, Pill, Press, Row, Rows, Say, Steps, Win } from '../parts';
import { count, number } from '../words';
import { Question } from './LastQuestion';

const STEPS = 4;
const PROOF = '.pdf,.png,.jpg,.jpeg,.csv,.txt';

/** Bringing a list: which file, which column is what, why we may write, and whom we may ask. Nobody is asked before the last press. */
export function BringList() {
  const { canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const flow = useImportFlow();
  const [step, setStep] = useState(1);
  usePlace('Bring a list', `Step ${step} of ${STEPS}`, { label: 'People', href: href('people') });
  const list = flow.started?.list ?? null;
  const done = flow.started !== null;
  useEffect(() => {
    if (done) go(list ? href('list', list) : href('lists'));
  }, [done, list, go, href]);
  // A file chosen and not asked yet lives only on this page.
  const open = flow.csv !== null && !done;
  useEffect(() => {
    if (!open) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);

    return () => window.removeEventListener('beforeunload', stay);
  }, [open]);

  if (!canEdit) return <Mid><Card title="You can look, and not change" says="Somebody who may change Growth can bring a list."><Acts><Go look="go" to={href('people')}>Go back</Go></Acts></Card></Mid>;

  return (
    <Mid>
      <Steps at={step} of={STEPS} />
      <Card>
        {step === 1 ? <WhichFile flow={flow} onDone={() => setStep(2)} /> : null}
        {step === 2 ? <WhichColumn flow={flow} onDone={() => setStep(3)} onBack={() => setStep(1)} /> : null}
        {step === 3 ? <WhyWeMay flow={flow} onDone={() => { setStep(4); void flow.runPreview(); }} onBack={() => setStep(2)} /> : null}
        {step === 4 ? <WhomWeAsk flow={flow} onBack={() => setStep(3)} /> : null}
      </Card>
    </Mid>
  );
}

function WhichFile({ flow, onDone }: { flow: ImportFlow; onDone: () => void }) {
  return (
    <>
      <h2 className="ge-h">Which list?</h2>
      <p className="ge-sub">It is read on your computer. Only the columns you choose leave it.</p>
      <Field label="The file" need refused={flow.fileError} hint="A CSV file. A spreadsheet can save one: File, Save as, CSV.">
        {(id) => <input id={id} type="file" accept=".csv,text/csv" className={`${FIELD} ge-file`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void flow.loadFile(f); }} />}
      </Field>
      {flow.csv ? <Say title={flow.fileName ?? undefined}>{count(flow.csv.rows.length, 'line', 'lines')} with people. {flow.csv.header.filter(Boolean).join(', ')}.</Say> : null}
      <Field label="Name of the list" need>{(id) => <input id={id} className={FIELD} maxLength={100} value={flow.label} onChange={(e) => flow.setLabel(e.target.value)} placeholder="For example: Clients of 2024" />}</Field>
      <Acts><Press look="go" disabled={flow.csv === null || flow.csv.rows.length === 0 || flow.label.trim() === ''} onClick={onDone}>Go on</Press></Acts>
    </>
  );
}

function WhichColumn({ flow, onDone, onBack }: { flow: ImportFlow; onDone: () => void; onBack: () => void }) {
  const { words } = useGrowth();
  const m = flow.mapping;
  const header = flow.csv?.header ?? [];
  const sample = flow.csv?.rows[0] ?? [];
  const audiences = Object.entries(words.audiences);
  const [whyBy, setWhyBy] = useState<'purchase' | 'inquiry' | 'column' | null>(m.typeForAll === 'purchase' || m.typeForAll === 'inquiry' ? m.typeForAll : m.type !== '' ? 'column' : null);
  const [whoBy, setWhoBy] = useState<string>(m.audienceForAll ?? (m.audience !== '' ? 'column' : ''));
  const columns = (key: 'email' | 'name' | 'type' | 'date' | 'audience', label: string, need: boolean, none = 'Not in this file') => (
    <Field label={label} need={need}>
      {(id) => (
        <select id={id} className={FIELD} value={m[key]} onChange={(e) => flow.setMapping({ [key]: e.target.value })}>
          <option value="">{need ? 'Choose a column' : none}</option>
          {header.map((h, i) => (h === '' ? null : <option key={`${h}${i}`} value={h}>{h}{sample[i] ? `, like ${sample[i].slice(0, 40)}` : ''}</option>))}
        </select>
      )}
    </Field>
  );
  const ready = m.email !== '' && m.date !== '' && whyBy !== null && (whyBy !== 'column' || m.type !== '') && (whoBy !== 'column' || m.audience !== '');

  return (
    <>
      <h2 className="ge-h">Which column is what?</h2>
      {columns('email', 'Email address', true)}
      {columns('name', 'First name', false)}
      <p className="ge-label" id="ge-paid-or-asked">Did they pay us, or ask us something?<span className="ge-star" title="Needed"> *</span></p>
      <Chips label="Did they pay us, or ask us something?" value={whyBy} onChange={(v) => { setWhyBy(v); flow.setMapping(v === 'column' ? { typeForAll: undefined } : { typeForAll: v, type: '' }); }} options={[{ value: 'purchase', label: 'All of them paid' }, { value: 'inquiry', label: 'All of them asked' }, { value: 'column', label: 'A column says it' }]} />
      {whyBy === 'column' ? <>{columns('type', 'The column that says it', true)}<p className="ge-sub">I understand words like client, paid, lead and enquiry.</p></> : null}
      {columns('date', whyBy === 'purchase' ? 'Day they paid' : whyBy === 'inquiry' ? 'Day they asked' : 'Day they paid or asked', true)}
      {audiences.length > 0 ? (
        <Field label="Who they are">
          {(id) => (
            <select id={id} className={FIELD} value={whoBy} onChange={(e) => { const v = e.target.value; setWhoBy(v); flow.setMapping(v === 'column' ? { audienceForAll: undefined } : { audienceForAll: v || undefined, audience: '' }); }}>
              <option value="">I do not know</option>
              {audiences.map(([key, label]) => <option key={key} value={key}>All of them: {label}</option>)}
              <option value="column">A column says it</option>
            </select>
          )}
        </Field>
      ) : null}
      {whoBy === 'column' ? <>
        {columns('audience', 'The column that says who they are', true)}
        {flow.audienceValues.map((v) => (
          <Field key={v} label={`“${v}” means`}>
            {(id) => (
              <select id={id} className={FIELD} value={m.audienceMap[v] ?? ''} onChange={(e) => flow.setMapping({ audienceMap: { ...m.audienceMap, [v]: e.target.value } })}>
                <option value="">None of ours</option>
                {audiences.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            )}
          </Field>
        ))}
      </> : null}
      <Acts><Press look="go" disabled={!ready} onClick={onDone}>Go on</Press><Press look="text" onClick={onBack}>Go back</Press></Acts>
    </>
  );
}

function WhyWeMay({ flow, onDone, onBack }: { flow: ImportFlow; onDone: () => void; onBack: () => void }) {
  const { onError } = useGrowth();
  const { people } = useEveryday();
  const [sending, setSending] = useState(false);
  const written = flow.mode === 'express_written';
  const upload = people?.uploadProof;

  async function send(file: File) {
    if (!upload) return;
    setSending(true);
    flow.setProofRef(null);
    try {
      flow.setProofRef(await upload(file));
    } catch (e) {
      onError(e);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <h2 className="ge-h">Why may we write to them?</h2>
      <Picks label="Why we may write to them" taken={flow.mode ? [flow.mode] : []} onTake={flow.setMode} options={[
        { value: 'repermission', label: 'They paid or asked us something', says: 'We ask each one first. Only those who say yes get our news' },
        { value: 'express_written', label: 'They said yes in writing', says: upload ? 'You add the proof. We keep it' : 'The proof cannot be kept here yet', off: !upload },
      ]} />
      {written && upload ? <>
        <Field label="The proof" need hint="A signed form, or what the old tool gives you. PDF, PNG, JPG, CSV or TXT.">
          {(id) => <input id={id} type="file" accept={PROOF} disabled={sending} className={`${FIELD} ge-file`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} />}
        </Field>
        {sending ? <Say>Keeping the proof…</Say> : flow.proofRef ? <Say tone="ok" title="The proof is kept">It stays with this list.</Say> : null}
        <Say>We still ask each one once whether they want our news.</Say>
      </> : <Say title="What the law gives us">Two years after somebody paid. Six months after somebody asked. Then only who said yes.</Say>}
      <Acts><Press look="go" disabled={flow.mode === null || sending || (written && flow.proofRef === null)} onClick={onDone}>Look who we may ask</Press><Press look="text" onClick={onBack}>Go back</Press></Acts>
    </>
  );
}

/** Why somebody is not asked, by growth-service's own words for each reason. */
const LEFT: Record<string, { one: string; many: string; says: string }> = {
  'Consent lapsed': { one: 'paid or asked too long ago', many: 'paid or asked too long ago', says: 'We forget them. Nothing about them is kept' },
  'No purchase or enquiry recorded': { one: 'neither paid nor asked', many: 'neither paid nor asked', says: 'The law does not let us write to them' },
  'Date in the future': { one: 'has a day that has not come yet', many: 'have a day that has not come yet', says: 'Look at these lines in the file' },
};

function WhomWeAsk({ flow, onBack }: { flow: ImportFlow; onBack: () => void }) {
  const [asking, setAsking] = useState<'letter' | 'lines' | null>(null);
  const { preview: p, refusal } = flow;
  if (p === null) {
    if (flow.previewing) return <Bones what="who we may ask" />;

    return refusal ? <><Say tone="warn">{refusal.message}</Say><Acts><Press look="go" onClick={onBack}>Go back</Press></Acts></> : <NotLoaded what="Who we may ask" says="Nobody was asked, and nothing was kept." again={() => void flow.runPreview()} />;
  }
  const c = p.counts;
  const all = flow.csv?.rows.length ?? 0;
  const noDay = p.reasons['No date recorded'] ?? 0;
  const incomplete = c.invalid_email + noDay;
  const lines = p.incomplete ?? [];
  const busy = flow.sending;
  const named = new Set([...Object.keys(LEFT), 'No date recorded']);
  const others = Object.entries(p.reasons).filter(([k]) => !named.has(k)).reduce((n, [, v]) => n + v, 0);
  const firstLines = lines.slice(0, 3).map((l) => l.line).join(', ');

  return (
    <>
      <h2 className="ge-h">We may ask {number(c.can_ask)} of {number(all)}</h2>
      <Rows label="Who we may ask">
        {c.can_ask > 0 ? <Row name={count(c.can_ask, 'person', 'people')} says={flow.mode === 'express_written' ? 'You have their yes in writing' : 'They paid in the last two years, or asked in the last six months'} pill={<Pill tone="good">We ask them</Pill>} /> : null}
        {Object.entries(LEFT).map(([key, w]) => (p.reasons[key] ? <Row key={key} name={`${number(p.reasons[key])} ${p.reasons[key] === 1 ? w.one : w.many}`} says={w.says} pill={<Pill>Not asked</Pill>} /> : null))}
        {others > 0 ? <Row name={`${number(others)} cannot be asked`} says="Nothing about them is kept" pill={<Pill>Not asked</Pill>} /> : null}
        {c.already_subscribed > 0 ? <Row name={`${number(c.already_subscribed)} ${c.already_subscribed === 1 ? 'is' : 'are'} with us already`} says="Nothing changes for them" pill={<Pill>Here already</Pill>} /> : null}
        {c.suppressed > 0 ? <Row name={`${number(c.suppressed)} stopped our emails before`} says="They are never written to again" pill={<Pill>Not asked</Pill>} /> : null}
        {c.duplicates > 0 ? <Row name={`${number(c.duplicates)} ${c.duplicates === 1 ? 'stands' : 'stand'} in the file twice`} says="Each person is asked once" pill={<Pill>Counted once</Pill>} /> : null}
        {incomplete > 0 ? <Row name={`${number(incomplete)} ${incomplete === 1 ? 'has' : 'have'} no address or no day`} says={lines.length === 0 ? undefined : `${lines.length === 1 ? 'Line' : 'Lines'} ${firstLines}${incomplete > 3 ? ` and ${number(incomplete - 3)} more` : ''}`} pill={<Pill tone="act">To look at</Pill>}>{lines.length > 0 ? <Press look="text" onClick={() => setAsking('lines')}>See the lines</Press> : null}</Row> : null}
      </Rows>
      {c.can_ask === 0 ? <Say tone="warn" title="Nobody can be asked">Look at the columns once more, or leave this list where it is.</Say> : null}
      {flow.progress && (busy || refusal) ? <div className="ge-bar" role="img" aria-label={`${number(flow.progress.sent)} of ${number(flow.progress.total)} lines are read`}><i style={{ width: `${Math.round((flow.progress.sent / Math.max(1, flow.progress.total)) * 100)}%` }} /></div> : null}
      {refusal ? <Say tone="warn">{refusal.message}</Say> : null}
      <Acts>
        {c.can_ask > 0 ? <Press onClick={() => setAsking('letter')}>Read what they get</Press> : null}
        {c.can_ask > 0 ? <Press look="go" busy={busy} onClick={() => void flow.start()}>{busy ? 'Bringing them…' : c.can_ask === 1 ? 'Ask this person' : `Ask the ${number(c.can_ask)}`}</Press> : null}
        <Press look="text" disabled={busy} onClick={onBack}>Go back</Press>
      </Acts>
      {asking === 'letter' ? <Letter people={c.can_ask} onClose={() => setAsking(null)} /> : null}
      {asking === 'lines' ? (
        <Win title="Lines to look at" says="Put them right in the file and bring it again, or go on without them." onClose={() => setAsking(null)} acts={<Press look="go" onClick={() => setAsking(null)}>Go back</Press>}>
          <Rows label="Lines to look at">{lines.slice(0, 200).map((l) => <Row key={`${l.line}${l.why}`} name={`Line ${number(l.line)}`} says={l.why === 'address' ? 'No address that works' : 'No day'} />)}</Rows>
          {incomplete > Math.min(200, lines.length) ? <Say>And {number(incomplete - Math.min(200, lines.length))} more.</Say> : null}
        </Win>
      ) : null}
    </>
  );
}

function Letter({ people, onClose }: { people: number; onClose: () => void }) {
  const { people: host } = useEveryday();
  const change = host?.changeQuestion?.(false);

  return (
    <Win title="What they get" says={`${count(people, 'person', 'people')}, once`} onClose={onClose} acts={<>
      <Press look="go" onClick={onClose}>Go back</Press>
      {/* In a tab of its own: the file is only on this page. */}
      {change ? <a className="ge-text" href={change} target="_blank" rel="noopener noreferrer">Change these words<span className="ge-hidden"> (opens beside this page)</span></a> : null}
    </>}><Question last={false} /></Win>
  );
}
