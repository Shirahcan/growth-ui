import { INPUT } from '../../ui/primitives';
import type { Channel } from './useChannels';

/** One editable field of a channel piece. Fields the service sets from the post (links, picture) are never here. */
type FieldDef =
  | { key: string; label: string; kind: 'text' | 'textarea'; hint?: string }
  | { key: string; label: string; kind: 'choice'; options: string[] }
  | { key: string; label: string; kind: 'headed'; item: string }
  | { key: string; label: string; kind: 'lines'; hint: string };

export const FIELD_DEFS: Record<Channel, FieldDef[]> = {
  linkedin_post: [
    { key: 'headline', label: 'Headline', kind: 'text', hint: '100 characters or fewer.' },
    { key: 'audience', label: 'Audience', kind: 'text' },
    { key: 'hook', label: 'Hook', kind: 'textarea', hint: 'The first 210 characters show before "see more".' },
    { key: 'pain', label: 'Pain point', kind: 'textarea' },
    { key: 'scenario', label: 'Scenario', kind: 'textarea', hint: '80 to 150 words, marked as typical unless it is a verified case.' },
    { key: 'insights', label: 'Insights', kind: 'headed', item: 'Insight' },
    { key: 'data_stat', label: 'Data point', kind: 'text' },
    { key: 'data_source', label: 'Its official source (https)', kind: 'text', hint: 'Only a source the post itself cites is kept.' },
    { key: 'portify', label: 'Where the product fits', kind: 'textarea' },
    { key: 'question', label: 'Closing question', kind: 'text' },
    { key: 'hashtags', label: 'Hashtags', kind: 'text', hint: '3 to 5.' },
  ],
  linkedin_article: [
    { key: 'headline', label: 'Headline', kind: 'text' },
    { key: 'audience', label: 'Audience', kind: 'text' },
    { key: 'share', label: 'Share post', kind: 'textarea', hint: 'The feed post above the article card. 210 characters show before "see more".' },
    { key: 'hook', label: 'Opening', kind: 'textarea' },
    { key: 'problem', label: 'The problem', kind: 'textarea' },
    { key: 'sections', label: 'Sections', kind: 'headed', item: 'Section' },
    { key: 'takeaways', label: 'Key takeaways', kind: 'lines', hint: 'One per line, 3 to 5.' },
    { key: 'portify', label: 'Where the product fits', kind: 'textarea' },
    { key: 'question', label: 'Closing question', kind: 'text' },
    { key: 'hashtags', label: 'Hashtags', kind: 'text' },
  ],
  google_post: [
    { key: 'text', label: 'Post text', kind: 'textarea', hint: 'Up to 1,500 characters; the first 80 show before "More". No phone numbers or email addresses.' },
    { key: 'button', label: 'Button', kind: 'choice', options: ['Learn more', 'Book', 'Sign up', 'Order online', 'Call now'] },
  ],
  medium: [
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'subtitle', label: 'Subtitle', kind: 'text' },
    { key: 'body', label: 'Story', kind: 'textarea', hint: 'Markdown: "## " for a subheading, "- " for a bullet, a blank line between paragraphs.' },
    { key: 'tags', label: 'Tags', kind: 'lines', hint: 'One per line, up to 5.' },
  ],
};

/**
 * The fields a piece made from a POST gets from the post (its link, picture, Google's title), so Share this post never
 * shows them. A channel TEMPLATE (growth templates mirror F4) has no post behind it: these are its own, to write.
 */
export const OWN_LINK_DEFS: Record<Channel, FieldDef[]> = {
  linkedin_post: [
    { key: 'image_url', label: 'Picture address (https)', kind: 'text' },
    { key: 'image_alt', label: 'Picture description', kind: 'text', hint: 'What the picture shows, for someone who cannot see it.' },
  ],
  linkedin_article: [
    { key: 'source_url', label: 'Link to the full post (https)', kind: 'text' },
    { key: 'image_url', label: 'Cover picture address (https)', kind: 'text' },
    { key: 'image_alt', label: 'Cover picture description', kind: 'text' },
  ],
  google_post: [
    { key: 'title', label: 'Title', kind: 'text', hint: 'An offer or event needs one, 58 characters or fewer.' },
    { key: 'link', label: 'Button link (https)', kind: 'text', hint: 'Every button but "Call now" needs one.' },
    { key: 'image_url', label: 'Picture address (https)', kind: 'text' },
    { key: 'image_alt', label: 'Picture description', kind: 'text' },
  ],
  medium: [
    { key: 'canonical_url', label: 'Canonical link (https)', kind: 'text', hint: 'The original post, so search engines credit it.' },
    { key: 'image_url', label: 'Cover picture address (https)', kind: 'text' },
    { key: 'image_alt', label: 'Cover picture description', kind: 'text' },
  ],
};

export const fieldId = (channel: Channel, key: string) => `gr-share-${channel}-${key}`;

type Fields = Record<string, unknown>;
type Headed = { heading: string; body: string };

const asText = (v: unknown) => (typeof v === 'string' ? v : '');
const asHeaded = (v: unknown): Headed[] => (Array.isArray(v) ? v.map((x) => ({ heading: String(x?.heading ?? ''), body: String(x?.body ?? '') })) : []);
const asLines = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').join('\n') : '');

/** The channel's editable fields; every change goes to `onChange` with the whole new field set. */
export function ShareFields({ channel, fields, onChange, disabled, ownLinks = false }: { channel: Channel; fields: Fields; onChange: (next: Fields) => void; disabled?: boolean; /** A template: its links and picture are its own fields too. */ ownLinks?: boolean }) {
  const set = (key: string, value: unknown) => onChange({ ...fields, [key]: value });
  const defs = ownLinks ? [...FIELD_DEFS[channel], ...OWN_LINK_DEFS[channel]] : FIELD_DEFS[channel];

  return (
    <div className="gr-stack">
      {defs.map((def) => {
        const id = fieldId(channel, def.key);
        if (def.kind === 'headed') {
          const items = asHeaded(fields[def.key]);
          const put = (i: number, part: Partial<Headed>) => set(def.key, items.map((it, j) => (j === i ? { ...it, ...part } : it)));

          return (
            <fieldset key={def.key} id={id} tabIndex={-1} style={{ border: '1px solid #E4E4EF', borderRadius: 8, padding: 10, display: 'grid', gap: 8, outline: 'none' }}>
              <legend style={{ fontWeight: 700, fontSize: 13, padding: '0 4px' }}>{def.label}</legend>
              {items.map((it, i) => (
                <div key={i} style={{ display: 'grid', gap: 6 }}>
                  <input className={INPUT} aria-label={`${def.item} ${i + 1} heading`} value={it.heading} disabled={disabled} onChange={(e) => put(i, { heading: e.target.value })} style={{ outline: 'none' }} />
                  <textarea className={INPUT} aria-label={`${def.item} ${i + 1}`} rows={4} value={it.body} disabled={disabled} onChange={(e) => put(i, { body: e.target.value })} style={{ outline: 'none' }} />
                  <button type="button" className="gr-button gr-button-quiet" disabled={disabled} onClick={() => set(def.key, items.filter((_, j) => j !== i))} style={{ justifySelf: 'start', whiteSpace: 'nowrap', outline: 'none' }}>
                    Remove {def.item.toLowerCase()} {i + 1}
                  </button>
                </div>
              ))}
              <button type="button" className="gr-button gr-button-quiet" disabled={disabled} onClick={() => set(def.key, [...items, { heading: '', body: '' }])} style={{ justifySelf: 'start', whiteSpace: 'nowrap', outline: 'none' }}>
                Add {def.item.toLowerCase()}
              </button>
            </fieldset>
          );
        }

        return (
          <label key={def.key} htmlFor={id} className="gr-stack" style={{ gap: 4 }}>
            <span style={{ fontWeight: 700, fontSize: 13 }}>{def.label}</span>
            {def.kind === 'text' ? (
              <input id={id} className={INPUT} value={asText(fields[def.key])} disabled={disabled} onChange={(e) => set(def.key, e.target.value)} style={{ outline: 'none' }} />
            ) : def.kind === 'textarea' ? (
              <textarea id={id} className={INPUT} rows={def.key === 'body' ? 14 : 4} value={asText(fields[def.key])} disabled={disabled} onChange={(e) => set(def.key, e.target.value)} style={{ outline: 'none' }} />
            ) : def.kind === 'choice' ? (
              <select id={id} className={INPUT} value={asText(fields[def.key]) || def.options[0]} disabled={disabled} onChange={(e) => set(def.key, e.target.value)} style={{ outline: 'none' }}>
                {def.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <textarea id={id} className={INPUT} rows={4} value={asLines(fields[def.key])} disabled={disabled} onChange={(e) => set(def.key, e.target.value.split('\n'))} style={{ outline: 'none' }} />
            )}
            {'hint' in def && def.hint ? <span className="gr-hint">{def.hint}</span> : null}
          </label>
        );
      })}
    </div>
  );
}
