import { useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { TemplateFullPreview, TemplateThumb } from '../blog/TemplateCards';
import { CHANNEL_LABELS } from '../blog/share/channelFrames';
import { isChannelKind } from '../blog/share/ShareFrames';
import { fieldError } from '../settings/SourceDialog';
import { Button, ChoiceGroup, Dialog, Empty, Field, INPUT, Kebab, LoadError, Loading, Pill, Refusal, copyText } from '../ui/primitives';
import { asOfDate, categoriesOf, useTemplates, type TemplateFilter, type TemplateRow, type TemplatesOptions } from './useTemplates';

const ALL_CATEGORIES = '';

export interface TemplatesPageProps extends TemplatesOptions {
  /** Open a template in the host's designer. */
  onEdit: (template: TemplateRow) => void;
  /**
   * Show the template as its reader gets it, the way its designer's "Preview" does (owner 2026-11-23: preview belongs in
   * the card's menu): a blog template on the product's public post page, a newsletter template as sent. Absent: no item.
   */
  onPreview?: (template: TemplateRow) => void;
  /**
   * Show the LinkedIn, Google Business and Medium templates (mirror F3; the host's gate). Default true; false hides
   * their filter and their cards, so a product that has not switched sharing on sees only its blog, newsletter and pages.
   */
  channels?: boolean;
  /**
   * Start a new post, newsletter or landing page from this template (the host's create flow, opened on it). Offered in
   * the full preview. Absent: no such button. A channel template has none yet.
   */
  onUse?: (template: TemplateRow) => void;
}

const KIND_LABEL: Record<TemplateRow['kind'], string> = { post: 'Blog', email: 'Newsletter', page: 'Landing page', ...CHANNEL_LABELS };

/** What "Use template" makes, in the preview's footer. */
const USE_LABEL: Record<'post' | 'email' | 'page', string> = { post: 'Write a post with it', email: 'Start a newsletter with it', page: 'Make a landing page with it' };

const FILTERS: Array<{ value: TemplateFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'post', label: 'Blog' },
  { value: 'email', label: 'Newsletter' },
  { value: 'page', label: 'Landing page' },
  // Mirror F3: the LinkedIn, Google Business and Medium templates.
  { value: 'channels', label: 'Social and Medium' },
  { value: 'retired', label: 'Retired' },
];

/**
 * Growth > Templates (growth templates D1, owner 2026-11-20: "admins should be able to manage (CRUD) templates"; one page
 * for blog and newsletter templates; "retire, never erase"). Each template is shown as the page a reader would get from it,
 * so the shelf of templates is a shelf of real pages. Its menu: Edit, Preview (the host's), Duplicate, Copy key, then
 * Retire (asked first); a retired one offers Restore. Making a new template is the host's "New template" action (D2).
 */
export function TemplatesPage({ onEdit, onPreview, framePreview, channels = true, onUse }: TemplatesPageProps) {
  const { notify, onError, canEdit } = useGrowth();
  const t = useTemplates({ framePreview, channels });
  const filters = channels ? FILTERS : FILTERS.filter((f) => f.value !== 'channels');
  const [copying, setCopying] = useState<TemplateRow | null>(null);
  const [copyName, setCopyName] = useState('');
  const [retiring, setRetiring] = useState<TemplateRow | null>(null);
  // The template open in the full preview (owner 2026-12-14: "clicking on a card should open a full preview in a modal
  // with applicable options (edit, create new post, etc)").
  const [viewing, setViewing] = useState<TemplateRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [category, setCategory] = useState(ALL_CATEGORIES);
  // Chips come from the templates listed now, so a type or a search never offers an empty category. A chosen category
  // that the list no longer holds falls back to all of them rather than showing nothing.
  const categories = t.rows ? categoriesOf(t.rows) : [];
  const activeCategory = categories.some((c) => c.name === category) ? category : ALL_CATEGORIES;
  const shown = t.rows && activeCategory !== ALL_CATEGORIES ? t.rows.filter((r) => r.library?.category?.trim() === activeCategory) : t.rows;

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setRefusal(null);
    try {
      await work();
      notify(done);

      return true;
    } catch (e) {
      // A refusal in the service's words stays on the dialog (the last template of a kind, a name in use); anything
      // else is the host's to report. Never both, so one refusal is never said twice.
      const field = fieldError(e);
      if (field) setRefusal(field);
      else onError(e);

      return false;
    } finally {
      setBusy(false);
    }
  };

  const copyKey = async (row: TemplateRow) => {
    if (await copyText(row.key)) notify(`Copied the key "${row.key}".`);
    else onError(new Error('The key could not be copied. Select it and copy it by hand.'));
  };

  return (
    <div className="gr-stack">
      <div className="gr-filters">
        <Field label="Search templates">
          {(id) => <input id={id} type="search" className={INPUT} value={t.q} onChange={(e) => t.setQ(e.target.value)} placeholder="A word in the name" />}
        </Field>
      </div>
      <ChoiceGroup<TemplateFilter> label="Which templates" value={t.filter} options={filters} onChange={t.setFilter} />
      {categories.length > 0 ? (
        <ChoiceGroup<string>
          label="Category"
          value={activeCategory}
          options={[
            { value: ALL_CATEGORIES, label: `Every category (${t.rows?.length ?? 0})` },
            ...categories.map((c) => ({ value: c.name, label: `${c.name} (${c.count})` })),
          ]}
          onChange={setCategory}
        />
      ) : null}

      {t.failed ? (
        <LoadError message={t.failed} onRetry={t.reload} />
      ) : t.rows === null || shown === null ? (
        <Loading label="Loading the templates…" />
      ) : shown.length === 0 ? (
        <Empty>
          {t.filter === 'retired'
            ? 'No retired templates. A template you retire waits here, and you can restore it.'
            : t.q.trim() !== '' ? `No template has "${t.q.trim()}" in its name.` : 'No templates yet. Make one with New template.'}
        </Empty>
      ) : (
        <ul className="gr-template-cards gr-template-shelf" aria-label="Templates">
          {shown.map((row) => {
            const retired = row.status === 'retired';

            return (
              <li key={row.key} className={`gr-template-card gr-template-shelf-card${retired ? ' gr-template-retired' : ''}`}>
                <button type="button" className="gr-row-button" onClick={() => setViewing(row)} aria-label={`Preview ${row.name}`}>
                  <TemplateThumb name={row.name} preview={t.previewOf(row)} />
                </button>
                <span className="gr-template-name">
                  <span>{row.name}</span>
                  {canEdit ? (
                    <Kebab
                      label={`Actions for ${row.name}`}
                      items={[
                        { label: 'Edit', onSelect: () => onEdit(row) },
                        // A channel template's card and its editor already draw it in its channel's frame.
                        { label: 'Preview', hidden: !onPreview || isChannelKind(row.kind), onSelect: () => onPreview?.(row) },
                        { label: 'Duplicate', hidden: retired, onSelect: () => { setCopyName(`${row.name} copy`); setRefusal(null); setCopying(row); } },
                        { label: 'Copy key', onSelect: () => void copyKey(row) },
                        { label: 'Restore', hidden: !retired, onSelect: () => void run(() => t.restore(row), `Restored "${row.name}".`) },
                        { label: 'Retire', danger: true, hidden: retired, onSelect: () => { setRefusal(null); setRetiring(row); } },
                      ]}
                    />
                  ) : null}
                </span>
                <span className="gr-template-meta">
                  {KIND_LABEL[row.kind] ?? 'Blog'} template, {isChannelKind(row.kind) ? null : <>{row.parts} {row.parts === 1 ? 'part' : 'parts'}, </>}version {row.version}
                  {retired ? <> <Pill>Retired</Pill></> : null}
                </span>
                {row.source ? <span className="gr-template-meta">Made from &ldquo;{row.source.title}&rdquo;</span> : null}
                {row.library?.description ? (
                  <span className="gr-template-meta">
                    {row.library.audience ? <>For {row.library.audience.toLowerCase()}. </> : null}
                    {row.library.description}
                  </span>
                ) : null}
                {row.library?.examples_as_of ? (
                  <span className="gr-template-meta">Figures as of {asOfDate(row.library.examples_as_of)}: check them before you publish or send.</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {viewing ? (
        <Dialog
          title={viewing.name}
          description={[
            `${KIND_LABEL[viewing.kind] ?? 'Blog'} template, version ${viewing.version}.`,
            viewing.library?.description ?? '',
            viewing.library?.examples_as_of ? `Figures as of ${asOfDate(viewing.library.examples_as_of)}: check them before you publish or send.` : '',
          ].filter(Boolean).join(' ')}
          wide="xl"
          onClose={() => setViewing(null)}
          footer={
            <>
              <Button onClick={() => setViewing(null)}>Close</Button>
              {canEdit && viewing.status !== 'retired' ? (
                <Button onClick={() => { const row = viewing; setViewing(null); setCopyName(`${row.name} copy`); setRefusal(null); setCopying(row); }}>Duplicate</Button>
              ) : null}
              <Button onClick={() => { const row = viewing; setViewing(null); onEdit(row); }}>{canEdit ? 'Edit' : 'Open'}</Button>
              {onUse && canEdit && viewing.status !== 'retired' && !isChannelKind(viewing.kind) ? (
                <Button tone="primary" onClick={() => { const row = viewing; setViewing(null); onUse(row); }}>{USE_LABEL[viewing.kind as 'post' | 'email' | 'page']}</Button>
              ) : null}
            </>
          }
        >
          <TemplateFullPreview name={viewing.name} preview={t.previewOf(viewing)} />
        </Dialog>
      ) : null}

      {copying ? (
        <Dialog
          title={`Duplicate "${copying.name}"`}
          description="The copy starts with the same parts, words and rules. Posts already made from the original are not touched."
          onClose={() => setCopying(null)}
          footer={
            <>
              <Button onClick={() => setCopying(null)}>Cancel</Button>
              <Button tone="primary" disabled={busy || copyName.trim() === ''} onClick={() => void run(() => t.duplicate(copying, copyName.trim()), `Made "${copyName.trim()}".`).then((ok) => ok && setCopying(null))}>
                Duplicate
              </Button>
            </>
          }
        >
          <Field label="Name of the copy">{(id) => <input id={id} className={INPUT} value={copyName} onChange={(e) => setCopyName(e.target.value)} maxLength={120} />}</Field>
          <Refusal message={refusal} />
        </Dialog>
      ) : null}

      {retiring ? (
        <Dialog
          title={`Retire "${retiring.name}"?`}
          description="It leaves the template list and the choice of templates for new posts. Posts made from it keep its checks, and you can restore it from Retired."
          onClose={() => setRetiring(null)}
          footer={
            <>
              <Button onClick={() => setRetiring(null)}>Keep it</Button>
              <Button tone="danger" disabled={busy} onClick={() => void run(() => t.retire(retiring), `Retired "${retiring.name}".`).then((ok) => ok && setRetiring(null))}>
                Retire
              </Button>
            </>
          }
        >
          <Refusal message={refusal} />
        </Dialog>
      ) : null}
    </div>
  );
}
