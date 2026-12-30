import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import type { RadarSettings, WatchedSource } from '../../settings/types';
import { useEveryday, usePlace, useRead } from '../host';
import { useCopy, usePress } from '../people/Windows';
import { Acts, Bones, Card, Dots, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { clock, count, day, number, when } from '../words';
import { useBackToMadeOf } from './MadeOf';

export interface ReadPage {
  id: number;
  name: string;
  url: string;
  public_url: string;
  audience: string;
  below: string | null;
  every_minutes: number;
  on: boolean;
  built_in: boolean;
  kind: string;
  read_at: string | null;
  problem: string | null;
  changed_at: string | null;
  news: number;
  posts: number;
}

interface Pages {
  on: boolean;
  read_at: string | null;
  pages: ReadPage[];
}

const FIRST = 8;

const often = (minutes: number): string => {
  if (minutes === 10080) return 'Once a week';
  if (minutes === 1440) return 'Once a day';
  if (minutes % 1440 === 0) return `Every ${minutes / 1440} days`;

  return minutes === 60 ? 'Every hour' : minutes % 60 === 0 ? `Every ${minutes / 60} hours` : `Every ${minutes} minutes`;
};

const site = (url: string): string => {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** The official pages the assistant looks at, and what of their news is worth telling. */
export function ReadPages() {
  const { canEdit, words, request, notify } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<Pages>('everyday/official-pages');
  const rule = useRead<{ radar: RadarSettings }>('settings/radar');
  const [all, setAll] = useState(false);
  const [reading, setReading] = useState<number | null>(null);
  const [open, setOpen] = useState<ReadPage | 'rule' | null>(null);
  const copy = useCopy();
  const { press } = usePress();
  usePlace(`Official pages ${words.assistant} reads`, `${words.assistant} looks, and tells you when something changed. Nothing is written by itself`, useBackToMadeOf());
  if (data === null) return failed ? <NotLoaded what="The pages" again={again} /> : <Mid><Bones what="the pages" cards={2} /></Mid>;
  const radar = rule.data?.radar ?? null;
  const following = radar?.tracked_countries.length ?? 0;

  const readNow = (p: ReadPage) => press(async () => {
    setReading(p.id);
    try {
      const got = await request<{ message?: string; data: { source: WatchedSource } }>('POST', `watched-sources/${p.id}/check`);
      notify(got.data.source.last_error ? `${p.name} could not be read: ${got.data.source.last_error}` : `${p.name} is read.`);
      again();
    } finally {
      setReading(null);
    }
  });
  const turn = (p: ReadPage) => press(async () => {
    await request('PUT', `watched-sources/${p.id}`, { is_active: !p.on });
    notify(p.on ? 'It is not read for now.' : 'It is read again.');
    again();
  });

  return (
    <Mid>
      <Card title={count(data.pages.length, 'page', 'pages')} says={data.read_at ? `Last read ${when(data.read_at)} at ${clock(data.read_at)}.` : 'Not read yet.'}>
        {data.on ? null : (
          <Say tone="warn" title="Nothing is read just now">
            The reading is turned off for all of them. {canEdit ? <Press look="text" onClick={() => void press(async () => {
              await request('PUT', 'settings/radar', { enabled: true });
              notify('They are read again.');
              again();
            })}>Turn it on</Press> : null}
          </Say>
        )}
        <Rows label="Official pages">
          {(all ? data.pages : data.pages.slice(0, FIRST)).map((p) => (
            <Row
              key={p.id}
              name={p.name}
              pill={!p.on ? <Pill>Not read for now</Pill> : p.problem ? <Pill tone="act">Not read</Pill> : p.read_at ? <Pill tone="good">Read</Pill> : <Pill>Not read yet</Pill>}
              says={`${site(p.public_url)}. ${p.on && p.problem ? p.problem.replace(/\.?$/, '.') : `${often(p.every_minutes)}${p.kind === 'ircc_processing_times' && following > 0 ? `, for ${count(following, 'country', 'countries')}` : ''}${p.below ? `, below “${p.below}”` : ''}.`}${p.changed_at ? ` Last change: ${day(p.changed_at)}` : ''}`}
            >
              {p.on && p.problem ? <a className="ge-text" href={p.public_url} target="_blank" rel="noopener noreferrer">Look yourself</a> : null}
              {reading === p.id ? <span className="ge-soft" role="status">Reading it…</span> : (
                <Dots about={p.name} items={[
                  { label: 'Read it now', hidden: !canEdit || p.built_in || !p.on, act: () => void readNow(p) },
                  { label: 'Change it', hidden: !canEdit || p.built_in, to: href('source', String(p.id)) },
                  { label: 'Open the page', act: () => void window.open(p.public_url, '_blank', 'noopener') },
                  { label: 'Copy its address', act: () => void copy(p.public_url, 'Its address is copied.') },
                  { label: p.on ? 'Do not read it for now' : 'Read it again', hidden: !canEdit, act: () => void turn(p) },
                  { label: 'Take it out', red: true, hidden: !canEdit || p.built_in, act: () => setOpen(p) },
                ]} />
              )}
            </Row>
          ))}
        </Rows>
        <Acts>
          {canEdit ? <Go look="go" to={href('source', 'new')}>Add a page</Go> : null}
          {!all && data.pages.length > FIRST ? <Press look="text" onClick={() => setAll(true)}>Show all {number(data.pages.length)}</Press> : null}
        </Acts>
      </Card>
      <Card title="What is worth telling">
        {radar ? (
          <Rows label="What is worth telling">
            <Row name={`A waiting time changed by ${count(radar.min_change_days, 'day', 'days')} or more`} says={`${following > 0 ? `For ${count(following, 'country', 'countries')}. ` : ''}Best told within ${within(radar.post_within_hours)}`}>
              {canEdit ? <Press look="text" onClick={() => setOpen('rule')}>Change</Press> : null}
            </Row>
          </Rows>
        ) : rule.failed ? <Say>I could not read it. <Press look="text" onClick={rule.again}>Try again</Press></Say> : <p className="ge-sub" role="status">One moment…</p>}
      </Card>
      {open === 'rule' && radar ? <RuleWin radar={radar} onClose={() => setOpen(null)} onDone={() => { setOpen(null); rule.again(); }} /> : null}
      {open !== null && open !== 'rule' ? <TakeOut page={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); again(); }} /> : null}
    </Mid>
  );
}

const within = (hours: number): string => (hours % 24 === 0 ? count(hours / 24, 'day', 'days') : count(hours, 'hour', 'hours'));

function TakeOut({ page: p, onClose, onDone }: { page: ReadPage; onClose: () => void; onDone: () => void }) {
  const { request, notify, words } = useGrowth();
  const { busy, refused, press } = usePress();

  return (
    <Win
      title="Take it out?"
      says={`${words.assistant} does not read it any more.${p.news > 0 ? ' The news found there stays.' : ''}${p.posts > 0 ? ` ${count(p.posts, 'post still names', 'posts still name')} it.` : ''}`}
      onClose={onClose}
      acts={
        <>
          <Press look="danger" busy={busy} onClick={() => void press(async () => {
            await request('DELETE', `watched-sources/${p.id}`);
            notify('It is taken out.');
            onDone();
          })}>Take it out</Press>
          <Press look="text" onClick={onClose}>Keep it</Press>
        </>
      }
    >{refused ? <p className="ge-refused" role="alert">{refused}</p> : null}</Win>
  );
}

function RuleWin({ radar, onClose, onDone }: { radar: RadarSettings; onClose: () => void; onDone: () => void }) {
  const { request, notify, words } = useGrowth();
  const countries = useEveryday().madeOf?.countries;
  const { busy, refused, press } = usePress();
  const [days, setDays] = useState(String(radar.min_change_days));
  const [best, setBest] = useState(String(Math.max(1, Math.round(radar.post_within_hours / 24))));
  const [taken, setTaken] = useState(radar.tracked_countries);
  const nameOf = (code: string) => countries?.find((c) => c.code === code)?.name ?? code;
  const ok = (v: string, max: number) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= max;

  return (
    <Win title="What is worth telling" onClose={onClose} acts={
      <>
        <Press look="go" busy={busy} disabled={!ok(days, 365) || !ok(best, 30)} onClick={() => void press(async () => {
          await request('PUT', 'settings/radar', {
            min_change_days: Number(days),
            // Kept in hours: untouched, what was set by the hour stays as it was.
            ...(Number(best) === Math.max(1, Math.round(radar.post_within_hours / 24)) ? {} : { post_within_hours: Number(best) * 24 }),
            ...(countries ? { tracked_countries: taken } : {}),
          });
          notify('It is kept.');
          onDone();
        })}>Keep it</Press>
        <Press look="text" onClick={onClose}>Go back</Press>
      </>
    }>
      <Field label="A waiting time changed by, in days" need refused={refused}>{(id) => <input id={id} inputMode="numeric" className={FIELD} value={days} onChange={(e) => setDays(e.target.value.trim())} />}</Field>
      {countries ? (
        <>
          <Field label="Which countries" need hint={taken.length === 0 ? 'None yet: no waiting time is told.' : undefined}>
            {(id) => (
              <select id={id} className={FIELD} value="" onChange={(e) => e.target.value && setTaken((t) => [...t, e.target.value])}>
                <option value="">Add a country</option>
                {countries.filter((c) => !taken.includes(c.code)).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            )}
          </Field>
          <div className="ge-chips" style={{ marginTop: 10 }}>
            {taken.map((code) => <button key={code} type="button" className="ge-chip ge-on" aria-label={`Take out ${nameOf(code)}`} onClick={() => setTaken((t) => t.filter((c) => c !== code))}>{nameOf(code)} <span aria-hidden="true">×</span></button>)}
          </div>
        </>
      ) : null}
      <Field label="Best told within, in days" need hint={`After that it goes to Older news. ${words.assistant} never writes about it by itself.`}>{(id) => <input id={id} inputMode="numeric" className={FIELD} value={best} onChange={(e) => setBest(e.target.value.trim())} />}</Field>
    </Win>
  );
}

const OFTEN = [{ minutes: 1440, label: 'Once a day' }, { minutes: 360, label: 'Every 6 hours' }, { minutes: 10080, label: 'Once a week' }];

/** One page to read: tried first, then kept. */
export function ReadPageForm({ id }: { id: string }) {
  const { data, failed, again } = useRead<Pages>(id === 'new' ? null : 'everyday/official-pages');
  const { href } = useEveryday();
  const page = data?.pages.find((p) => String(p.id) === id) ?? null;
  const back = { label: 'Official pages', href: href('sources') };
  usePlace(page?.name ?? 'A page to read', undefined, back);
  if (id === 'new') return <Mid><PageForm page={null} /></Mid>;
  if (data === null) return failed ? <NotLoaded what="The page" again={again} /> : <Mid><Bones what="the page" /></Mid>;
  if (page === null || page.built_in) return <Mid><Card title={page ? 'This one is ours to keep' : 'It is not here any more'} says={page ? 'It can be left unread for a while, but not changed.' : 'Somebody may have taken it out.'}><Acts><Go look="go" to={back.href}>Official pages</Go></Acts></Card></Mid>;

  return <Mid><PageForm key={page.id} page={page} /></Mid>;
}

function PageForm({ page }: { page: ReadPage | null }) {
  const { request, notify, words, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const { busy, refused, press } = usePress();
  const audiences = Object.entries(words.audiences);
  const [d, setD] = useState({ url: page?.url ?? '', name: page?.name ?? '', audience: page?.audience ?? audiences[0]?.[0] ?? '', every: page?.every_minutes ?? 1440, below: page?.below ?? '' });
  const set = (patch: Partial<typeof d>) => setD((was) => ({ ...was, ...patch }));
  /** It was kept, but the try did not read it: what to do is asked, not decided. */
  const [stuck, setStuck] = useState<{ id: number; why: string } | null>(null);
  const kept = page?.id ?? stuck?.id ?? null;
  const choices = OFTEN.some((o) => o.minutes === d.every) ? OFTEN : [...OFTEN, { minutes: d.every, label: often(d.every) }];

  const keep = () => press(async () => {
    const saved = await request<{ data: { source: WatchedSource } }>(kept ? 'PUT' : 'POST', kept ? `watched-sources/${kept}` : 'watched-sources', { name: d.name.trim(), url: d.url.trim(), section_heading: d.below.trim() || null, audience: d.audience, check_every_minutes: d.every });
    const tried = await request<{ data: { source: WatchedSource } }>('POST', `watched-sources/${saved.data.source.id}/check`);
    const why = tried.data.source.last_error;
    if (why) {
      setStuck({ id: saved.data.source.id, why });

      return;
    }
    notify('It can be read, and it is kept.');
    go(href('sources'));
  });
  const leave = () => press(async () => {
    if (stuck && !page) await request('DELETE', `watched-sources/${stuck.id}`);
    go(href('sources'));
  });

  return (
    <section className="ge-card">
      <Field label="Its address" need>{(id) => <input id={id} type="url" className={FIELD} maxLength={500} placeholder="https://www.canada.ca/" value={d.url} onChange={(e) => set({ url: e.target.value })} />}</Field>
      <Field label="What you call it" need>{(id) => <input id={id} className={FIELD} maxLength={120} placeholder="For example: Fees for a work permit" value={d.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="Whom it is about" need>{(id) => <select id={id} className={FIELD} value={d.audience} onChange={(e) => set({ audience: e.target.value })}>{audiences.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>}</Field>
      <Field label="How often">{(id) => <select id={id} className={FIELD} value={d.every} onChange={(e) => set({ every: Number(e.target.value) })}>{choices.map((o) => <option key={o.minutes} value={o.minutes}>{o.label}</option>)}</select>}</Field>
      <Field label="Only below this title" hint="When only one part of the page matters">{(id) => <input id={id} className={FIELD} maxLength={200} value={d.below} onChange={(e) => set({ below: e.target.value })} />}</Field>
      {stuck ? <Say tone="warn" title="It could not be read">{stuck.why} You can change it and try again, or keep it: it is tried again by itself.</Say> : null}
      {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
      <Acts>
        <Press look="go" busy={busy} disabled={!canEdit || d.url.trim() === '' || d.name.trim() === '' || d.audience === ''} onClick={() => void keep()}>{stuck ? 'Try it again' : 'Try it, then keep it'}</Press>
        {stuck ? <Go to={href('sources')}>Keep it all the same</Go> : null}
        <Press look="text" busy={busy} onClick={() => void leave()}>Go back</Press>
      </Acts>
    </section>
  );
}
