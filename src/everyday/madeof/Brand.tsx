import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { contrastRatio } from '../../settings/BrandKitView';
import type { BrandKit, BrandKitColours, BrandKitContact } from '../../settings/types';
import { useEveryday, usePlace, useRead } from '../host';
import { usePress } from '../people/Windows';
import { Acts, Bones, Field, FIELD, Go, Mid, NotLoaded, Press, Say } from '../parts';
import { useShelf } from '../templates/pieces';
import { useBackToMadeOf } from './MadeOf';
import { PictureField } from './Writers';

const COLOURS: { key: keyof BrandKitColours; label: string }[] = [
  { key: 'on_accent', label: 'Words on the main colour' }, { key: 'surface', label: 'Pale ground' }, { key: 'text', label: 'Words' },
  { key: 'strong', label: 'A strong button' }, { key: 'on_strong', label: 'Words on a strong button' }, { key: 'alert', label: 'A warning label' }, { key: 'on_alert', label: 'Words on a warning label' },
];

const LINKS: { key: keyof BrandKitContact; label: string; hint?: string }[] = [
  { key: 'match_url', label: 'Where our main button leads' }, { key: 'linkedin_url', label: 'Our LinkedIn page' }, { key: 'instagram_url', label: 'Our Instagram page' },
  { key: 'review_url', label: 'Where people review us' }, { key: 'maps_url', label: 'Where to find us on a map' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

/** A colour as a square one presses, and as it is written. */
function Colour({ label, need, value, hint, onChange, off }: { label: string; need?: boolean; value: string | null; hint?: string; onChange: (v: string | null) => void; off: boolean }) {
  const refused = value && !HEX.test(value) ? 'Write it like #4361EE' : null;

  return (
    <Field label={label} need={need} hint={hint} refused={refused}>
      {(id) => (
        <div className="ge-colour">
          <input type="color" aria-label={`Choose: ${label}`} disabled={off} value={value && HEX.test(value) ? value : '#ffffff'} onChange={(e) => onChange(e.target.value.toUpperCase())} />
          <input id={id} className={FIELD} maxLength={7} disabled={off} placeholder="Not set" value={value ?? ''} onChange={(e) => onChange(e.target.value.trim() || null)} />
        </div>
      )}
    </Field>
  );
}

const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? '') === (b ?? '');

/** Only what was changed: the service keeps the rest as it is. */
function changes(was: BrandKit, now: BrandKit): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!same(was.name, now.name)) out.name = now.name ?? '';
  if (!same(was.logo_url, now.logo_url)) out.logo_url = now.logo_url ?? '';
  for (const part of ['colours', 'fonts', 'legal', 'contact'] as const) {
    const before = was[part] as unknown as Record<string, string | null>;
    const some = Object.entries(now[part]).filter(([k, v]) => !same(v as string | null, before[k]));
    if (some.length > 0) out[part] = Object.fromEntries(some.map(([k, v]) => [k, v ?? '']));
  }

  return out;
}

/** Who we are, on every post, email and picture. */
export function BrandPage() {
  const { data, failed, again } = useRead<{ brand: BrandKit }>('settings/brand');
  usePlace('Our name, logo and colours', 'On every post, email and picture', useBackToMadeOf());
  if (data === null) return failed ? <NotLoaded what="This page" again={again} /> : <Mid><Bones what="our name, logo and colours" /></Mid>;

  return <Mid><BrandForm kit={data.brand} /></Mid>;
}

function BrandForm({ kit }: { kit: BrandKit }) {
  const { request, notify, canEdit } = useGrowth();
  const { href, go, madeOf } = useEveryday();
  const Phone = madeOf?.Phone;
  const { busy, refused, press } = usePress();
  const [d, setD] = useState(kit);
  const shelf = useShelf();
  const first = (kind: 'post' | 'email') => shelf.rows?.find((t) => t.kind === kind)?.key;
  const colour = (key: keyof BrandKitColours) => (v: string | null) => setD((was) => ({ ...was, colours: { ...was.colours, [key]: v } }));
  const contact = (key: keyof BrandKitContact) => (v: string) => setD((was) => ({ ...was, contact: { ...was.contact, [key]: v || null } }));
  const accent = d.colours.accent;
  const easy = contrastRatio(d.colours.on_accent ?? '#FFFFFF', accent);
  const white = (d.colours.on_accent ?? '#FFFFFF').toUpperCase() === '#FFFFFF' ? 'White words' : 'The words';
  const wrong = [d.colours.accent, ...COLOURS.map((c) => d.colours[c.key])].some((v) => v && !HEX.test(v));
  const body = changes(kit, d);
  const sender = kit.sender;

  return (
    <section className="ge-card">
      <Field label="Name" need>{(id) => <input id={id} className={FIELD} maxLength={80} disabled={!canEdit} value={d.name ?? ''} onChange={(e) => setD({ ...d, name: e.target.value })} />}</Field>
      <PictureField label="Logo" url={d.logo_url} what="It stands on our emails, our sign-up pages and the pictures of our posts." onTake={(p) => setD({ ...d, logo_url: p.url })} />
      <Colour label="Main colour" need off={!canEdit} value={accent} onChange={colour('accent')} hint={easy === null ? undefined : `${white} on it are ${easy >= 4.5 ? 'easy to read' : 'hard to read. Take a darker one'}`} />
      <div className="ge-label">Emails come from</div>
      <p className="ge-sub" style={{ margin: 0 }}>{sender?.from_address ? `${sender.from_name ?? kit.name ?? ''}, ${sender.from_address}` : 'Not set yet'}. <Go look="text" to={href('sender')}>Change it in Settings</Go></p>
      <Field label="Phone, under each email">{(id) => Phone ? <Phone id={id} value={d.contact.phone ?? ''} onChange={contact('phone')} disabled={!canEdit} /> : <input id={id} type="tel" className={FIELD} maxLength={40} disabled={!canEdit} placeholder="+1 416 555 0100" value={d.contact.phone ?? ''} onChange={(e) => contact('phone')(e.target.value)} />}</Field>
      <details className="ge-fold" style={{ marginTop: 16 }}>
        <summary>Letters, links to our pages, other colours</summary>
        <div className="ge-pair">
          <Field label="Letters of titles" hint="For example: Lora">{(id) => <input id={id} className={FIELD} maxLength={60} disabled={!canEdit} value={d.fonts.heading ?? ''} onChange={(e) => setD({ ...d, fonts: { ...d.fonts, heading: e.target.value || null } })} />}</Field>
          <Field label="Letters of the text" hint="For example: Source Sans 3">{(id) => <input id={id} className={FIELD} maxLength={60} disabled={!canEdit} value={d.fonts.body ?? ''} onChange={(e) => setD({ ...d, fonts: { ...d.fonts, body: e.target.value || null } })} />}</Field>
        </div>
        <Field label="City">{(id) => <input id={id} className={FIELD} maxLength={80} disabled={!canEdit} value={d.contact.city ?? ''} onChange={(e) => contact('city')(e.target.value)} />}</Field>
        {LINKS.map((l) => <Field key={l.key} label={l.label}>{(id) => <input id={id} type="url" className={FIELD} maxLength={500} disabled={!canEdit} placeholder="https://" value={d.contact[l.key] ?? ''} onChange={(e) => contact(l.key)(e.target.value)} />}</Field>)}
        <Field label="What we do with people's details">{(id) => <input id={id} type="url" className={FIELD} maxLength={500} disabled={!canEdit} placeholder="https://" value={d.legal.privacy_url ?? ''} onChange={(e) => setD({ ...d, legal: { ...d.legal, privacy_url: e.target.value || null } })} />}</Field>
        <Field label="Our terms">{(id) => <input id={id} type="url" className={FIELD} maxLength={500} disabled={!canEdit} placeholder="https://" value={d.legal.terms_url ?? ''} onChange={(e) => setD({ ...d, legal: { ...d.legal, terms_url: e.target.value || null } })} />}</Field>
        <div className="ge-pair">{COLOURS.map((c) => <Colour key={c.key} label={c.label} off={!canEdit} value={d.colours[c.key] ?? null} onChange={colour(c.key)} />)}</div>
      </details>
      <Say>What we write from now on has it at once. An email that was sent stays as it was.</Say>
      {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
      <Acts>
        <Press look="go" busy={busy} disabled={!canEdit || (d.name ?? '').trim() === '' || !accent || wrong || Object.keys(body).length === 0} onClick={() => void press(async () => {
          await request('PUT', 'settings/brand', body);
          notify('It is kept.');
          go(href('made_of'));
        })}>Keep it</Press>
        {first('post') ? <Go to={href('template', first('post'))}>See a post with it</Go> : null}
        {first('email') ? <Go to={href('template', first('email'))}>See an email with it</Go> : null}
      </Acts>
    </section>
  );
}
