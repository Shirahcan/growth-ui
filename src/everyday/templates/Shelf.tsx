import { useState } from 'react';
import { TemplateThumb } from '../../blog/TemplateCards';
import { isChannelKind } from '../../blog/share/ShareFrames';
import { useGrowth } from '../../GrowthProvider';
import type { TemplateRow } from '../../templates/useTemplates';
import { useEveryday, usePlace } from '../host';
import { usePress } from '../people/Windows';
import { Acts, AtTheEndOfALine, Bones, Card, Chips, FIELD, Go, Mid, NotLoaded, Press, Row, Rows, Say, Steps } from '../parts';
import { count, day, number } from '../words';
import { FOR_WHAT, TemplateDots, usePicture, usedBy, useShelf, useStartPost, WriteWith } from './pieces';

type Show = 'all' | 'post' | 'email' | 'page' | 'channels' | 'away';

const WHICH: { value: Exclude<Show, 'away'>; label: string; of: (t: TemplateRow) => boolean }[] = [
  { value: 'all', label: 'All', of: () => true },
  { value: 'post', label: 'Posts', of: (t) => t.kind === 'post' },
  { value: 'email', label: 'Newsletters', of: (t) => t.kind === 'email' },
  { value: 'page', label: 'Sign-up pages', of: (t) => t.kind === 'page' },
  { value: 'channels', label: 'LinkedIn and Google', of: (t) => isChannelKind(t.kind) },
];

const FIRST = 8;

const one = (t: TemplateRow): string => t.library?.description?.trim() || (t.source ? `Made from “${t.source.title}”` : `For ${FOR_WHAT[t.kind]}`);

/** Growth > Templates: what we start from, as pictures of what a reader gets. */
export function TemplatesHome() {
  const { href } = useEveryday();
  const inUse = useShelf();
  const away = useShelf(true);
  const [show, setShow] = useState<Show>('all');
  const rows = inUse.rows;
  const chips = [
    ...WHICH.map((w) => ({ value: w.value as Show, label: w.label, n: rows?.filter(w.of).length ?? 0 })).filter((w) => w.value === 'all' || w.n > 0),
    ...((away.rows?.length ?? 0) > 0 ? [{ value: 'away' as const, label: 'Put away', n: away.rows?.length ?? 0 }] : []),
  ];
  // The last one put away was brought back: its chip is gone.
  const at = chips.some((c) => c.value === show) ? show : 'all';
  const again = () => {
    inUse.again();
    away.again();
  };

  return (
    <div className="ge-stack">
      {rows ? <Chips label="Which templates" value={at} onChange={setShow} options={chips.map((c) => ({ value: c.value, label: `${c.label}, ${number(c.n)}` }))} /> : null}
      {at === 'away' ? <PutAwayList rows={away.rows ?? []} onBack={again} />
        : rows === null ? (inUse.failed ? <NotLoaded what="The templates" says="They are safe." again={inUse.again} /> : <Bones what="the templates" cards={2} />)
          : <TheShelf key={at} rows={rows.filter(WHICH.find((w) => w.value === at)?.of ?? (() => true))} onAway={again} />}
      {at === 'away' ? null : (
        <Card title="What our writing is made of" says="Who writes, what we offer, stories of clients, subjects, our name and colours, the pages I read.">
          <Acts><Go to={href('made_of')}>Open</Go></Acts>
        </Card>
      )}
    </div>
  );
}

function TheShelf({ rows, onAway }: { rows: TemplateRow[]; onAway: () => void }) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();

  return (
    <Card title="Templates" says="What we start from. Press one to see all of it, as a reader gets it.">
      <Pictures rows={rows} beside={(t) => <TemplateDots template={t} onAway={onAway} />}>
        {canEdit ? <Go look="go" to={href('template_new')}>Make a template</Go> : null}
      </Pictures>
    </Card>
  );
}

/** The pictures, eight at first; then all of them, with a field to find one. */
function Pictures({ rows, beside, under, children }: { rows: TemplateRow[]; beside?: (t: TemplateRow) => React.ReactNode; under?: (t: TemplateRow) => React.ReactNode; children?: React.ReactNode }) {
  const [all, setAll] = useState(false);
  const [q, setQ] = useState('');
  const wanted = q.trim().toLowerCase();
  const found = rows.filter((t) => `${t.name} ${one(t)}`.toLowerCase().includes(wanted));
  const shown = all ? found : rows.slice(0, FIRST);

  return (
    <>
      {all && rows.length > FIRST ? <input type="search" className={`${FIELD} ge-choose`} aria-label="Find a template" placeholder="Find a template" value={q} onChange={(e) => setQ(e.target.value)} /> : null}
      {rows.length === 0 ? <Say>None yet.</Say> : shown.length === 0 ? <Say>No template has {`“${q.trim()}”`} in its name.</Say> : (
        <ul className="ge-shelf" aria-label="Templates">{shown.map((t) => <Picture key={t.key} template={t} beside={beside?.(t)} under={under?.(t)} />)}</ul>
      )}
      <Acts>
        {!all && rows.length > FIRST ? <Press onClick={() => setAll(true)}>Show all {number(rows.length)}</Press> : null}
        {children}
      </Acts>
    </>
  );
}

function Picture({ template: t, beside, under }: { template: TemplateRow; beside?: React.ReactNode; under?: React.ReactNode }) {
  const { Link } = useGrowth();
  const { href } = useEveryday();

  return (
    <li className="ge-look">
      <Link href={href('template', t.key)} className="ge-look-picture" aria-label={`See ${t.name} as a reader`}><TemplateThumb name={t.name} preview={usePicture(t)} /></Link>
      <div className="ge-look-name">
        <div className="ge-grow"><b>{t.name}</b><span className="ge-soft ge-short">{one(t)}</span></div>
        <AtTheEndOfALine>{beside}</AtTheEndOfALine>
      </div>
      {under}
    </li>
  );
}

function PutAwayList({ rows, onBack }: { rows: TemplateRow[]; onBack: () => void }) {
  const { request, notify, canEdit } = useGrowth();
  const { href } = useEveryday();
  const { busy, press } = usePress();
  const what = (t: TemplateRow) => { const w = FOR_WHAT[t.kind]; return `For ${w}`; };

  return (
    <Card title="Put away" says="Nobody can start with these. What was written with them stays.">
      <Rows label="Put away">
        {rows.map((t) => (
          <Row key={t.key} wide name={t.name} says={`${what(t)}${t.updated_at ? `. Put away on ${day(t.updated_at)}` : ''}${usedBy(t) ? `. ${usedBy(t)} began with it` : ''}`}>
            <Go look="text" to={href('template', t.key)}>See it<span className="ge-hidden"> {t.name}</span></Go>
            {canEdit ? (
              <Press look="text" busy={busy} onClick={() => void press(async () => {
                await request('POST', `layouts/${encodeURIComponent(t.key)}/restore`);
                notify(`${t.name} is back.`);
                onBack();
              })}>Bring it back<span className="ge-hidden"> {t.name}</span></Press>
            ) : null}
          </Row>
        ))}
      </Rows>
    </Card>
  );
}

/** A post somebody writes themselves: on which template, or on an empty page. */
export function PickTemplate() {
  const { href } = useEveryday();
  const shelf = useShelf();
  const empty = useStartPost();
  usePlace('A post', 'Step 2 of 2', { label: 'Write something', href: href('make') });
  if (shelf.rows === null) return shelf.failed ? <NotLoaded what="The templates" says="They are safe." again={shelf.again} /> : <Mid><Bones what="the templates" /></Mid>;
  const posts = shelf.rows.filter((t) => t.kind === 'post');

  return (
    <section className="ge-card">
      <Steps at={2} of={2} />
      <h2 className="ge-h">Which template?</h2>
      <p className="ge-sub">The parts are there with sample words. You change them. Press a picture to see all of it.</p>
      <Pictures rows={posts} under={(t) => <WriteWith template={t} look="line" />}>
        <Press busy={empty.busy} onClick={() => void empty.press({ empty: true })}>An empty page</Press>
        <Go look="text" to={href('start')}>Go back</Go>
      </Pictures>
      {empty.refused ? <p className="ge-refused" role="alert">{empty.refused}</p> : null}
      <p className="ge-hidden" role="status">{count(posts.length, 'template', 'templates')}</p>
    </section>
  );
}
