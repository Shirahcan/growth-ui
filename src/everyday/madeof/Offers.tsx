import { useState } from 'react';
import { CtaPreview } from '../../blog/CtaEditor';
import type { BlogCategory, CtaActionKind, CtaStage, CtaVariant } from '../../blog/types';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace, useRead } from '../host';
import { useCopy, usePress } from '../people/Windows';
import { Acts, Bones, Card, Chips, Dots, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { count, number, quoted } from '../words';
import { useBackToMadeOf } from './MadeOf';

export interface Offer {
  id: number;
  headline: string;
  eyebrow: string | null;
  body: string | null;
  stage: CtaStage;
  variant: CtaVariant;
  category: string | null;
  category_name: string | null;
  button_label: string;
  action_kind: CtaActionKind;
  action_ref: string | null;
  secondary_label: string | null;
  secondary_action_kind: CtaActionKind | null;
  secondary_action_ref: string | null;
  active: boolean;
  posts: number;
  pressed: number;
  /** What most of those posts show without it; empty: nothing; null: no post shows it now. */
  instead: string | null;
}

const STAGES: { value: CtaStage; label: string; row: string }[] = [
  { value: 'awareness', label: 'Only reads', row: 'For who only reads' },
  { value: 'consideration', label: 'Compares', row: 'For who compares' },
  { value: 'decision', label: 'Is ready', row: 'For who is ready' },
];

const PLACES: { value: CtaVariant; label: string }[] = [
  { value: 'inline', label: 'In the post' }, { value: 'banner', label: 'Across the page' }, { value: 'rail', label: 'Beside the post' }, { value: 'ask', label: 'A small line' },
];

/** The words for where a button leads, as the product names its own places. */
function useLeads(): (kind: CtaActionKind, ref: string | null) => string {
  const leads = useEveryday().madeOf?.leads ?? [];

  return (kind, ref) => leads.find((l) => l.kind === kind && l.ref === ref)?.label.toLowerCase()
    ?? (kind === 'subscribe' ? 'our news' : kind === 'landing_form' ? `the sign-up page ${ref ?? ''}` : ref ?? 'nowhere yet');
}

const stands = (o: Offer): string => (o.posts === 0 ? 'Under no post now' : `Under ${count(o.posts, 'post', 'posts')}`);

/** What a post asks of its reader at the end. */
export function OffersPage() {
  const { canEdit, words, request, notify } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ offers: Offer[] }>('everyday/offers');
  const lead = useLeads();
  const copy = useCopy();
  const { press } = usePress();
  const [deleting, setDeleting] = useState<Offer | null>(null);
  const [seen, setSeen] = useState<Offer | null>(null);
  usePlace('What we offer at the end of a post', undefined, useBackToMadeOf());
  if (data === null) return failed ? <NotLoaded what="What we offer" says="It is safe, and stands under the posts." again={again} /> : <Mid><Bones what="what we offer" /></Mid>;
  const show = (o: Offer, active: boolean) => press(async () => {
    await request('PUT', `ctas/${o.id}`, bodyOf({ ...o, active }));
    notify(active ? 'The posts show it again.' : 'No post shows it now.');
    again();
  });

  return (
    <Mid>
      <Card says={`${words.assistant} chooses by what the reader wants to know. You can choose another in the post.`}>
        {data.offers.length === 0 ? <Say>Nothing yet. Until then a post ends without asking anything.</Say> : null}
        <Rows label="What we offer">
          {data.offers.map((o) => (
            <Row
              key={o.id}
              name={o.headline}
              pill={o.active ? null : <Pill>Not shown</Pill>}
              says={`${STAGES.find((s) => s.value === o.stage)?.row}${o.category_name ? `, in ${o.category_name}` : ''}. Leads to ${lead(o.action_kind, o.action_ref)}. ${stands(o)}${o.posts > 0 || o.pressed > 0 ? `, pressed ${count(o.pressed, 'time', 'times')} this month` : ''}`}
            >
              <Dots about={o.headline} items={[
                { label: 'Change it', hidden: !canEdit, to: href('offer', String(o.id)) },
                { label: 'See it as a reader', act: () => setSeen(o) },
                { label: 'Copy the words', act: () => void copy([o.eyebrow, o.headline, o.body, o.button_label].filter(Boolean).join('\n'), 'The words are copied.') },
                { label: 'Copy where it leads', hidden: !o.action_ref, act: () => void copy(o.action_ref ?? '', 'Its address is copied.') },
                { label: o.active ? 'Do not show it for now' : 'Show it again', hidden: !canEdit, act: () => void show(o, !o.active) },
                { label: 'Delete it', red: true, hidden: !canEdit, act: () => setDeleting(o) },
              ]} />
            </Row>
          ))}
        </Rows>
        {canEdit ? <Acts><Go look="go" to={href('offer', 'new')}>Write another</Go></Acts> : null}
      </Card>
      {seen ? <Win title="As a reader sees it" says={stands(seen)} onClose={() => setSeen(null)} acts={<Press look="go" onClick={() => setSeen(null)}>Close</Press>}><AsRead offer={seen} /></Win> : null}
      {deleting ? <DeleteOffer offer={deleting} onClose={() => setDeleting(null)} onDone={() => { setDeleting(null); again(); }} /> : null}
    </Mid>
  );
}

function AsRead({ offer: o }: { offer: Pick<Offer, 'eyebrow' | 'headline' | 'body' | 'button_label' | 'secondary_label' | 'variant'> }) {
  return <div className="ge-as-read"><CtaPreview d={{ eyebrow: o.eyebrow ?? '', headline: o.headline, body: o.body ?? '', button_label: o.button_label, second: Boolean(o.secondary_label), secondary_label: o.secondary_label ?? '', variant: o.variant }} /></div>;
}

function DeleteOffer({ offer: o, onClose, onDone }: { offer: Offer; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();
  const says = o.instead === null ? 'No post shows it now.'
    : o.instead === '' ? `${count(o.posts, 'post ends', 'posts end')} without asking anything then.`
      : `${count(o.posts, 'post shows', 'posts show')} the next best one instead: ${quoted(o.instead)}`;

  return (
    <Win title="Delete it?" says={says} onClose={onClose} acts={
      <>
        <Press look="danger" busy={busy} onClick={() => void press(async () => {
          await request('DELETE', `ctas/${o.id}`);
          notify('It is deleted.');
          onDone();
        })}>Delete it</Press>
        <Press look="text" onClick={onClose}>Keep it</Press>
      </>
    }>{refused ? <p className="ge-refused" role="alert">{refused}</p> : null}</Win>
  );
}

type Draft = Omit<Offer, 'id' | 'category_name' | 'posts' | 'pressed' | 'instead'>;

const EMPTY: Draft = { headline: '', eyebrow: null, body: null, stage: 'awareness', variant: 'inline', category: null, button_label: '', action_kind: 'subscribe', action_ref: null, secondary_label: null, secondary_action_kind: null, secondary_action_ref: null, active: true };

const orNull = (v: string | null) => (v ?? '').trim() || null;

function bodyOf(d: Draft): Record<string, unknown> {
  const second = orNull(d.secondary_label) !== null;

  return {
    headline: d.headline.trim(), eyebrow: orNull(d.eyebrow), body: orNull(d.body), stage: d.stage, variant: d.variant, category: d.category,
    button_label: d.button_label.trim(), action_kind: d.action_kind, action_ref: d.action_kind === 'subscribe' ? null : orNull(d.action_ref),
    secondary_label: orNull(d.secondary_label), secondary_action_kind: second ? d.secondary_action_kind ?? 'link' : null,
    secondary_action_ref: second && d.secondary_action_kind !== 'subscribe' ? orNull(d.secondary_action_ref) : null, active: d.active,
  };
}

/** One offer: its words, its button, where it leads, and for whom. */
export function OfferPage({ id }: { id: string }) {
  const { data, failed, again } = useRead<{ offers: Offer[] }>('everyday/offers');
  const { href } = useEveryday();
  const offer = data?.offers.find((o) => String(o.id) === id) ?? null;
  const back = { label: 'What we offer', href: href('offers') };
  usePlace(id === 'new' ? 'Write another' : offer?.headline ?? 'What we offer', offer ? stands(offer) : undefined, back);
  if (id === 'new') return <OfferForm key="new" offer={null} />;
  if (data === null) return failed ? <NotLoaded what="It" says="It is safe, and stands under the posts." again={again} /> : <Mid><Bones what="the offer" /></Mid>;

  return offer ? <OfferForm key={offer.id} offer={offer} /> : <Mid><Card title="It is not here any more" says="Somebody may have deleted it."><Acts><Go look="go" to={back.href}>What we offer</Go></Acts></Card></Mid>;
}

function OfferForm({ offer }: { offer: Offer | null }) {
  const { request, notify, canEdit } = useGrowth();
  const { href, go, madeOf } = useEveryday();
  const { busy, refused, press } = usePress();
  const [d, setD] = useState<Draft>(offer ?? EMPTY);
  const set = (patch: Partial<Draft>) => setD((was) => ({ ...was, ...patch }));
  const subjects = useRead<{ categories: BlogCategory[] }>('blog/categories');
  const pages = useRead<{ pages: { uuid: string; slug: string; name: string; status: string }[] }>('landing-pages');
  const leads = madeOf?.leads ?? [];
  const known = (kind: CtaActionKind | null, ref: string | null) => leads.findIndex((l) => l.kind === kind && l.ref === ref);
  const pick = (kind: CtaActionKind | null, ref: string | null): string => (kind === 'subscribe' || kind === 'landing_form' ? kind : known(kind, ref) >= 0 ? `lead:${known(kind, ref)}` : 'link');
  const from = (value: string): { kind: CtaActionKind; ref: string | null } => {
    const lead = value.startsWith('lead:') ? leads[Number(value.slice(5))] : undefined;

    return lead ? { kind: lead.kind, ref: lead.ref } : { kind: value === 'subscribe' ? 'subscribe' : value === 'landing_form' ? 'landing_form' : 'link', ref: null };
  };
  const options = [{ value: 'subscribe', label: 'Our news' }, ...leads.map((l, i) => ({ value: `lead:${i}`, label: l.label })), { value: 'landing_form', label: 'A sign-up page' }, { value: 'link', label: 'Another page' }];
  // A page that is paused still works for the offers that lead there, so the one chosen always stands in the list.
  const signUps = (pages.data?.pages ?? []).filter((p) => p.status === 'live' || p.slug === d.action_ref || p.slug === d.secondary_action_ref);
  const needs = (kind: CtaActionKind | null, ref: string | null) => kind !== 'subscribe' && orNull(ref) === null;
  const ready = canEdit && d.headline.trim() !== '' && d.button_label.trim() !== '' && !needs(d.action_kind, d.action_ref) && (orNull(d.secondary_label) === null || !needs(d.secondary_action_kind, d.secondary_action_ref));

  const where = (kind: CtaActionKind | null, ref: string | null, put: (kind: CtaActionKind, ref: string | null) => void, label: string) => (
    <>
      <Field label={label} need>
        {(id) => <select id={id} className={FIELD} value={pick(kind, ref)} onChange={(e) => { const to = from(e.target.value); put(to.kind, to.ref); }}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
      </Field>
      {kind === 'landing_form' ? (
        <Field label="Which sign-up page" need>
          {(id) => (
            <select id={id} className={FIELD} value={ref ?? ''} onChange={(e) => put('landing_form', e.target.value || null)}>
              <option value="">{pages.data === null ? (pages.failed ? 'They did not load' : 'One moment…') : 'Choose one'}</option>
              {signUps.map((p) => <option key={p.uuid} value={p.slug}>{p.name}</option>)}
            </select>
          )}
        </Field>
      ) : kind !== 'subscribe' && known(kind, ref) < 0 ? (
        <Field label="Its address" need hint="A page of ours, such as /pricing, or a whole address">
          {(id) => <input id={id} className={FIELD} maxLength={2048} value={ref ?? ''} onChange={(e) => put('link', e.target.value)} />}
        </Field>
      ) : null}
    </>
  );

  return (
    <Mid>
      <section className="ge-card">
        <Field label="The words" need>{(id) => <input id={id} className={FIELD} maxLength={160} value={d.headline} onChange={(e) => set({ headline: e.target.value })} />}</Field>
        <Field label="On the button" need>{(id) => <input id={id} className={FIELD} maxLength={60} value={d.button_label} onChange={(e) => set({ button_label: e.target.value })} />}</Field>
        {where(d.action_kind, d.action_ref, (action_kind, action_ref) => set({ action_kind, action_ref }), 'It leads to')}
        <div className="ge-label">For somebody who</div>
        <Chips label="For somebody who" value={d.stage} onChange={(stage) => set({ stage })} options={STAGES} />
        <details className="ge-fold" style={{ marginTop: 16 }}>
          <summary>More words, where it stands, a second button</summary>
          <Field label="A few words above">{(id) => <input id={id} className={FIELD} maxLength={80} value={d.eyebrow ?? ''} onChange={(e) => set({ eyebrow: e.target.value })} />}</Field>
          <Field label="A line below">{(id) => <textarea id={id} className={FIELD} rows={3} maxLength={2000} value={d.body ?? ''} onChange={(e) => set({ body: e.target.value })} />}</Field>
          <div className="ge-label">Where it stands</div>
          <Chips label="Where it stands" value={d.variant} onChange={(variant) => set({ variant })} options={PLACES} />
          <Field label="Only in posts about">
            {(id) => (
              <select id={id} className={FIELD} value={d.category ?? ''} onChange={(e) => set({ category: e.target.value || null })}>
                <option value="">Any subject</option>
                {(subjects.data?.categories ?? []).map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
              </select>
            )}
          </Field>
          <Field label="On a second button" hint="Leave it empty for one button">{(id) => <input id={id} className={FIELD} maxLength={60} value={d.secondary_label ?? ''} onChange={(e) => set({ secondary_label: e.target.value, ...(d.secondary_action_kind === null ? { secondary_action_kind: 'link' as const } : {}) })} />}</Field>
          {orNull(d.secondary_label) ? where(d.secondary_action_kind, d.secondary_action_ref, (kind, ref) => set({ secondary_action_kind: kind, secondary_action_ref: ref }), 'The second one leads to') : null}
        </details>
        <div className="ge-label">As a reader sees it</div>
        <AsRead offer={d} />
        {offer && offer.posts > 0 ? <Say>{offer.posts === 1 ? 'The post it stands under shows' : `All ${number(offer.posts)} posts show`} the new words at once.</Say> : null}
        {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
        <Acts>
          <Press look="go" busy={busy} disabled={!ready} onClick={() => void press(async () => {
            await request(offer ? 'PUT' : 'POST', offer ? `ctas/${offer.id}` : 'ctas', bodyOf(d));
            notify('It is kept.');
            go(href('offers'));
          })}>Keep it</Press>
          <Go look="text" to={href('offers')}>Go back</Go>
        </Acts>
      </section>
    </Mid>
  );
}
