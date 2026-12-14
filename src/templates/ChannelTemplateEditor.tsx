import { useEffect, useState } from 'react';

import { useGrowth } from '../GrowthProvider';
import { seoScoreColor, type SeoJump } from '../blog/PostSeoPanel';
import { SeoChecksList } from '../blog/seo/SeoChecksList';
import { CHANNEL_FRAMES, CHANNEL_LABELS } from '../blog/share/channelFrames';
import { ShareFields, fieldId } from '../blog/share/ShareFields';
import type { ChannelKind, FrameBrand, FrameWidth } from '../blog/share/ShareFrames';
import { DEST, clipboardOf, copyRich, tidy } from '../blog/share/SharePanel';
import type { ChannelCheck } from '../blog/share/useChannels';
import { unwrap, type Envelope } from '../plan/types';
import { Button, LoadError, Loading } from '../ui/primitives';

interface ChannelLayout {
  key: string;
  kind: ChannelKind;
  name: string;
  version: number;
  status: 'active' | 'retired';
  definition: { library?: { channel?: Record<string, unknown> } } & Record<string, unknown>;
}

export interface ChannelTemplateEditorProps {
  templateKey: string;
  /** The name and logo the frame draws; absent: the product's own name. */
  brand?: Partial<FrameBrand>;
  /** The template was saved (the host may refresh its title). */
  onSaved?: (name: string) => void;
}

/**
 * One channel template (growth templates mirror F4, owner 2026-12-13: "The LinkedIn, Google, etc should still be made
 * available as templates"): its finished piece drawn in the channel's own frame (Desktop or Mobile), the channel's
 * checks, its words and its own links and picture to edit, and Save (the template's next version). Copy and Open are the
 * same as Share this post's: nothing is posted for you.
 */
export function ChannelTemplateEditor({ templateKey, brand, onSaved }: ChannelTemplateEditorProps) {
  const { request, notify, onError, words, canEdit } = useGrowth();
  const [layout, setLayout] = useState<ChannelLayout | null>(null);
  const [checks, setChecks] = useState<ChannelCheck | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  const [edits, setEdits] = useState<Record<string, unknown> | null>(null);
  const [width, setWidth] = useState<FrameWidth>('desktop');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    request<Envelope<{ layout: ChannelLayout; checks?: ChannelCheck }>>('GET', `layouts/${encodeURIComponent(templateKey)}`)
      .then((res) => {
        if (!live) return;
        const data = unwrap(res);
        setLayout(data.layout);
        setChecks(data.checks ?? null);
        setFailed(null);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(e instanceof Error ? e.message : 'The template could not be opened.');
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [request, onError, templateKey, reads]);

  if (failed) return <LoadError message={failed} onRetry={() => setReads((n) => n + 1)} />;
  if (!layout) return <Loading label="Opening the template…" />;

  const kind = layout.kind;
  const Frame = CHANNEL_FRAMES[kind];
  const dest = DEST[kind];
  const fields = edits ?? layout.definition.library?.channel ?? {};
  const dirty = edits !== null;
  const frameBrand: FrameBrand = { name: brand?.name || words.product, logo: brand?.logo ?? null, accent: brand?.accent };
  const retired = layout.status === 'retired';

  const jump = (to: SeoJump) => {
    if ('field' in to) document.getElementById(fieldId(kind, to.field))?.focus();
  };

  async function save() {
    if (!layout) return;
    setSaving(true);
    try {
      const definition = { ...layout.definition, library: { ...(layout.definition.library ?? {}), channel: tidy(kind, fields) } };
      await request('PUT', `layouts/${encodeURIComponent(layout.key)}`, { definition });
      setEdits(null);
      setReads((n) => n + 1);
      notify('Saved. New pieces made from this template use these words.');
      onSaved?.(layout.name);
    } catch (e) {
      // A refusal in the service's words (a link that is not https, a field it does not hold) reaches the host's surface.
      onError(e);
    } finally {
      setSaving(false);
    }
  }

  async function copyOut() {
    if (await copyRich(clipboardOf(kind, fields))) {
      notify(`Copied. Paste it into ${dest.open.replace('Open ', '')}.`);
    } else {
      onError(new Error('The browser did not allow copying. Select the text in the preview and copy it by hand.'));
    }
  }

  return (
    <div className="gr-stack">
      <p className="gr-hint">
        {CHANNEL_LABELS[kind]} template, version {layout.version}. {retired ? 'Retired: restore it from Templates to use it again.' : 'Its words are where a new piece for this channel starts.'}
      </p>

      {checks && !dirty ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 800, borderRadius: 6, padding: '3px 9px', color: '#fff', background: seoScoreColor(checks.score), fontVariantNumeric: 'tabular-nums' }}>{checks.score}/100</span>
            <span className="gr-hint">{checks.score >= checks.pass ? `At or above the pass mark (${checks.pass}).` : `The pass mark is ${checks.pass}.`}{checks.verify_open ? ' Settle every VERIFY before copying.' : ''}</span>
          </div>
          <SeoChecksList groups={checks.groups} onJump={jump} />
        </>
      ) : dirty ? (
        <p className="gr-hint">Save to check the changed words.</p>
      ) : null}

      <div role="group" aria-label="Preview width" style={{ display: 'flex', gap: 6 }}>
        {(['desktop', 'mobile'] as const).map((w) => (
          <button key={w} type="button" aria-pressed={width === w} className={`gr-button ${width === w ? 'gr-button-primary' : 'gr-button-quiet'}`} onClick={() => setWidth(w)} style={{ whiteSpace: 'nowrap', outline: 'none' }}>
            {w === 'desktop' ? 'Desktop' : 'Mobile'}
          </button>
        ))}
      </div>
      <div aria-label={`${CHANNEL_LABELS[kind]} preview`} style={{ border: '1px solid #E4E4EF', borderRadius: 10, overflow: 'hidden' }}>
        <Frame fields={fields} brand={frameBrand} width={width} />
      </div>

      <section className="gr-stack" aria-label={dest.title} style={{ border: '1px solid #E4E4EF', borderRadius: 10, padding: 12 }}>
        <b style={{ fontSize: 14 }}>{dest.title}</b>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button tone="primary" disabled={dirty} onClick={() => void copyOut()}>{dest.copy}</Button>
          <a className="gr-button gr-button-quiet" href={dest.url} target="_blank" rel="noopener noreferrer" style={{ whiteSpace: 'nowrap', outline: 'none' }}>{dest.open} ↗</a>
        </div>
        <span className="gr-hint">{dirty ? 'Save your changes first.' : dest.paste} Nothing is posted for you.</span>
      </section>

      {canEdit && !retired ? (
        <section className="gr-stack" aria-label="Edit the words">
          <ShareFields channel={kind} fields={fields} ownLinks disabled={saving} onChange={setEdits} />
          <div style={{ display: 'flex', gap: 8 }}>
            <Button tone="primary" disabled={!dirty || saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save for new pieces'}</Button>
            <Button disabled={!dirty || saving} onClick={() => setEdits(null)}>Discard</Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
