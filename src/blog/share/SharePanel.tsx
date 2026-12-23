import { useState } from 'react';

import { useGrowth } from '../../GrowthProvider';
import { Button, copyText } from '../../ui/primitives';
import { seoScoreColor, type SeoJump } from '../PostSeoPanel';
import { SeoChecksList } from '../seo/SeoChecksList';
import { googleText, linkedinArticleCopy, linkedinPostText, mediumCopy, str, type RichCopy } from './compose';
import { FIELD_DEFS, ShareFields, fieldId } from './ShareFields';
import { CHANNEL_FRAMES } from './channelFrames';
import { type FrameBrand, type FrameWidth } from './ShareFrames';
import { SharePicturePicker, type SharePictureSource } from './SharePicturePicker';
import { ShareSteps } from './ShareSteps';
import { CHANNELS, useChannels, type Channel, type ChannelPiece } from './useChannels';

/** The reference studio's POSTDEST: where each piece goes, and the button that opens it. */
export const DEST: Record<Channel, { tab: string; title: string; url: string; open: string; copy: string; paste: string }> = {
  linkedin_post: { tab: 'LinkedIn post', title: 'Post on LinkedIn', url: 'https://www.linkedin.com/feed/', open: 'Open LinkedIn', copy: 'Copy post text', paste: 'Paste the text, then attach the image you downloaded.' },
  linkedin_article: { tab: 'LinkedIn article', title: 'Publish a LinkedIn article', url: 'https://www.linkedin.com/article/new/', open: 'Open LinkedIn articles', copy: 'Copy article', paste: 'Copy article copies formatted text with headings. Paste it into the editor, then upload the cover image. Post the share text with it.' },
  google_post: { tab: 'Google update', title: 'Post to Google Business Profile', url: 'https://business.google.com/', open: 'Open Google Business Profile', copy: 'Copy post text', paste: 'Paste the text, attach the image you downloaded, and choose the same button and link.' },
  medium: { tab: 'Medium', title: 'Publish on Medium', url: 'https://medium.com/new-story', open: 'Open Medium', copy: 'Copy article', paste: 'Copy article copies formatted text with headings. Paste it into the editor, upload the cover image, and set the canonical link to the post.' },
};

const FRAMES = CHANNEL_FRAMES;

export function clipboardOf(channel: Channel, f: Record<string, unknown>): RichCopy | string {
  if (channel === 'linkedin_post') return linkedinPostText(f);
  if (channel === 'google_post') return googleText(f);

  return channel === 'linkedin_article' ? linkedinArticleCopy(f) : mediumCopy(f);
}

export async function copyRich(copy: RichCopy | string): Promise<boolean> {
  if (typeof copy === 'string') return copyText(copy);
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([copy.html], { type: 'text/html' }), 'text/plain': new Blob([copy.text], { type: 'text/plain' }) })]);

      return true;
    }
  } catch {
    // Rich copy refused: plain text still carries the words.
  }

  return copyText(copy.text);
}

/** Lists typed one per line are kept without their empty lines when saved. */
export function tidy(channel: Channel, f: Record<string, unknown>): Record<string, unknown> {
  const out = { ...f };
  for (const def of FIELD_DEFS[channel]) {
    if (def.kind === 'lines' && Array.isArray(out[def.key])) out[def.key] = (out[def.key] as unknown[]).filter((x) => typeof x === 'string' && x.trim() !== '');
  }

  return out;
}

export interface SharePanelProps {
  post: { uuid: string };
  /** The name and logo the previews draw; absent: the product's own name. */
  brand?: Partial<FrameBrand>;
  /** Save what is on screen first (the host's save); resolves false when it could not. */
  flush?: () => Promise<boolean>;
  /**
   * The product's finished pieces, shown on a tab nothing has been written for yet as "what this post becomes"
   * (growth templates mirror D2d). The product's own words, handed in by the host; never saved or copied out.
   */
  examples?: ShareExample[];
  /**
   * The product's picture library, so a version can carry its own picture instead of the post's cover (growth team
   * ready P3). Absent: the version always carries the cover, as before.
   */
  pictures?: SharePictureSource;
}

export interface ShareExample {
  key: string;
  channel: Channel;
  /** A few words naming it ("CRS change"), shown on its chip when a channel has more than one. */
  label: string;
  audience?: string;
  fields: Record<string, unknown>;
}

const nothingWaiting = async () => true;

/** What one piece is called in a sentence ("an example Medium story"). */
const PIECE: Record<Channel, string> = { linkedin_post: 'LinkedIn post', linkedin_article: 'LinkedIn article', google_post: 'Google update', medium: 'Medium story' };

/** An empty tab's example: the finished piece in the destination's own frame, plainly marked as an example. */
function ShareExampleView({ channel, examples, brand, width, onWidth }: { channel: Channel; examples: ShareExample[]; brand: FrameBrand; width: FrameWidth; onWidth: (w: FrameWidth) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const shown = examples.find((e) => e.key === picked) ?? examples[0];
  if (!shown) return null;
  const Frame = FRAMES[channel];

  return (
    <section className="gr-stack" aria-label={`An example ${PIECE[channel]}`}>
      <b style={{ fontSize: 14 }}>An example {PIECE[channel]}</b>
      <span className="gr-hint">A finished piece for another post{shown.audience ? `, for ${shown.audience.toLowerCase()}` : ''}. Yours is written from this post when you ask for it.</span>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {examples.length > 1 ? (
          <div role="radiogroup" aria-label="Which example" style={{ display: 'flex', gap: 6 }}>
            {examples.map((e) => (
              <button key={e.key} type="button" role="radio" aria-checked={e.key === shown.key} className={`gr-button ${e.key === shown.key ? 'gr-button-primary' : 'gr-button-quiet'}`} onClick={() => setPicked(e.key)} style={{ whiteSpace: 'nowrap', outline: 'none' }}>
                {e.label}
              </button>
            ))}
          </div>
        ) : null}
        <div role="group" aria-label="Example width" style={{ display: 'flex', gap: 6 }}>
          {(['desktop', 'mobile'] as const).map((w) => (
            <button key={w} type="button" aria-pressed={width === w} className={`gr-button ${width === w ? 'gr-button-primary' : 'gr-button-quiet'}`} onClick={() => onWidth(w)} style={{ whiteSpace: 'nowrap', outline: 'none' }}>
              {w === 'desktop' ? 'Desktop' : 'Mobile'}
            </button>
          ))}
        </div>
      </div>
      <div style={{ border: '1px dashed #C9C9DA', borderRadius: 10, overflow: 'hidden' }}>
        <Frame fields={shown.fields} brand={brand} width={width} />
      </div>
    </section>
  );
}

/**
 * "Share this post" (growth templates mirror C3): the post as a LinkedIn post, a LinkedIn article, a Google Business
 * update and a Medium story. Each is drafted on the author's click (ONE model call), edited here, scored by the
 * channel's own checks, previewed as the destination draws it, and copied out. Nothing is posted anywhere.
 * BARE CONTENT for the host's slide-in panel, which owns the title and the scrolling.
 */
export function SharePanel({ post, brand, flush = nothingWaiting, examples = [], pictures }: SharePanelProps) {
  const { notify, onError, words, canEdit } = useGrowth();
  const ch = useChannels(post.uuid, flush);
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<Channel>('linkedin_post');
  const [width, setWidth] = useState<FrameWidth>('desktop');
  const [edits, setEdits] = useState<Partial<Record<Channel, Record<string, unknown>>>>({});
  const [saving, setSaving] = useState(false);
  const frameBrand: FrameBrand = { name: brand?.name || words.product, logo: brand?.logo ?? null, accent: brand?.accent };

  const piece: ChannelPiece | undefined = ch.pieces[tab];
  const fields = edits[tab] ?? piece?.fields ?? {};
  const dirty = edits[tab] !== undefined;
  const check = piece?.checks;
  const passing = !!check && check.score >= check.pass && !check.verify_open;
  const ready = passing && piece?.saved === true && !dirty;
  const toFix = check?.groups.reduce((n, g) => n + g.errors, 0) ?? 0;
  const Frame = FRAMES[tab];
  const dest = DEST[tab];

  if (!piece && !ch.failed) return <p className="gr-hint">Reading the shared versions…</p>;
  if (!piece) {
    return (
      <p className="gr-notice" role="alert">
        The shared versions could not be read. <Button onClick={ch.reload}>Try again</Button>
      </p>
    );
  }

  const jump = (to: SeoJump) => {
    if ('field' in to) document.getElementById(fieldId(tab, to.field))?.focus();
  };

  async function save() {
    setSaving(true);
    const ok = await ch.save(tab, tidy(tab, fields));
    setSaving(false);
    if (ok) {
      setEdits((e) => ({ ...e, [tab]: undefined }));
      notify('Saved.');
    }
  }

  async function copyOut() {
    if (await copyRich(clipboardOf(tab, fields))) {
      notify(`Copied. Paste it into ${dest.open.replace('Open ', '')}.`);
      await ch.markCopied(tab);
    } else {
      onError(new Error('The browser did not allow copying. Select the text in the preview and copy it by hand.'));
    }
  }

  async function downloadImage() {
    const url = str(fields, 'image_url');
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`The picture could not be downloaded (${res.status}).`);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${tab.replace('_', '-')}${blob.type === 'image/png' ? '.png' : '.jpg'}`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      onError(e instanceof Error ? e : new Error('The picture could not be downloaded.'));
    }
  }

  const draftRow = canEdit ? (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <Button tone={piece.saved ? 'quiet' : 'primary'} disabled={ch.working !== null} onClick={() => void ch.draft(tab, piece.saved)}>
        {ch.working === tab ? 'Writing…' : piece.saved ? 'Write it again' : `Draft with ${words.assistant}`}
      </Button>
      {piece.saved ? <span className="gr-hint">{piece.ai_used === false ? 'A plain version from the post’s own words.' : ''}{piece.copied_at ? ` Copied ${new Date(piece.copied_at).toLocaleString()}${piece.copied_by ? ` by ${piece.copied_by}` : ''}.` : ''}</span> : null}
    </div>
  ) : null;

  return (
    <div className="gr-stack">
      {/* What each network gets, and that nothing posts by itself (sharing easy to find, 06a). */}
      <p className="gr-hint" data-share-intro="">
        Each network gets its own version of this post. You check it, copy it and post it yourself. Nothing is posted
        for you.
      </p>
      <div role="tablist" aria-label="Where to share" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {CHANNELS.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={tab === c} className={`gr-button ${tab === c ? 'gr-button-primary' : 'gr-button-quiet'}`} onClick={() => setTab(c)} style={{ whiteSpace: 'nowrap', outline: 'none' }}>
            {DEST[c].tab}
            {ch.pieces[c]?.shared_at ? ' · Shared' : ch.pieces[c]?.saved ? ` ${ch.pieces[c]?.checks.score}` : ''}
          </button>
        ))}
      </div>

      {ch.refusal?.channel === tab ? (
        <div className="gr-notice" role="status">
          {ch.refusal.message}
          {ch.refusal.checks.length ? <ul>{ch.refusal.checks.map((c) => <li key={c}>{c}</li>)}</ul> : null}
        </div>
      ) : null}
      {ch.message?.channel === tab ? <p className="gr-notice" role="status">{ch.message.text}</p> : null}

      {piece.saved && check ? (
        <>
          {/* The steps lead (owner 2026-12-22): they are what the author came for. Below the checks and the preview they
              sat two and a half screens down on a small laptop. */}
          <section className="gr-stack" aria-label={dest.title}>
            <b style={{ fontSize: 14 }}>{dest.title}</b>
            <ShareSteps
              key={tab}
              channel={tab}
              piece={piece}
              postUrl={ch.postUrl}
              ready={ready}
              notReady={dirty ? 'Save your changes first.' : `Copying opens at ${check.pass} with no VERIFY left. The checks below say what to fix.`}
              onCopy={copyOut}
              onDownloadImage={str(fields, 'image_url') ? () => void downloadImage() : null}
              onShared={(url) => ch.markShared(tab, url)}
              onUnshared={() => ch.unmarkShared(tab)}
            />
          </section>

          {/* One line while the piece may go out; open by itself while the checks are what holds copying back. */}
          <details key={`checks-${tab}`} data-share-checks="" open={!passing} style={{ border: '1px solid #E4E4EF', borderRadius: 10 }}>
            <summary style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', cursor: 'pointer' }}>
              <span style={{ fontSize: 13, fontWeight: 800, borderRadius: 6, padding: '3px 9px', color: '#fff', background: seoScoreColor(check.score), fontVariantNumeric: 'tabular-nums' }}>{check.score}/100</span>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{toFix ? `${toFix} to fix` : 'Every check passed'}</span>
              <span className="gr-hint">{check.score >= check.pass ? `At or above the pass mark (${check.pass}).` : `The pass mark is ${check.pass}.`}{check.verify_open ? ' Settle every VERIFY before copying.' : ''}</span>
              <span className="gr-hint" aria-hidden="true" style={{ marginLeft: 'auto' }}>See the checks</span>
            </summary>
            <div className="gr-stack" style={{ padding: '0 12px 12px' }}>
              <SeoChecksList groups={check.groups} onJump={jump} />
            </div>
          </details>

          {draftRow}

          <div role="group" aria-label="Preview width" style={{ display: 'flex', gap: 6 }}>
            {(['desktop', 'mobile'] as const).map((w) => (
              <button key={w} type="button" aria-pressed={width === w} className={`gr-button ${width === w ? 'gr-button-primary' : 'gr-button-quiet'}`} onClick={() => setWidth(w)} style={{ whiteSpace: 'nowrap', outline: 'none' }}>
                {w === 'desktop' ? 'Desktop' : 'Mobile'}
              </button>
            ))}
          </div>
          <div aria-label={`${dest.tab} preview`} style={{ border: '1px solid #E4E4EF', borderRadius: 10, overflow: 'hidden' }}>
            <Frame fields={fields} brand={frameBrand} width={width} />
          </div>

          <section className="gr-stack" aria-label="Picture" style={{ border: '1px solid #E4E4EF', borderRadius: 10, padding: 12 }}>
            <b style={{ fontSize: 14 }}>Picture</b>
            <span className="gr-hint">
              {piece.picture_source === 'chosen'
                ? 'Your own picture for this version.'
                : piece.picture_source === 'cover'
                  ? 'The post’s cover picture.'
                  : 'No picture yet. Give the post a cover, or choose one for this version.'}
            </span>
            {canEdit && pictures ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button onClick={() => setPicking(true)}>Choose a picture</Button>
                {piece.picture_source === 'chosen' ? (
                  <Button onClick={() => void ch.choosePicture(tab, null).then((ok) => ok && notify('Back to the post’s cover.'))}>Use the post’s cover</Button>
                ) : null}
              </div>
            ) : null}
          </section>
          {picking && pictures ? (
            <SharePicturePicker
              source={pictures}
              current={str(fields, 'image_url')}
              onClose={() => setPicking(false)}
              onChoose={(picture) => {
                setPicking(false);
                void ch.choosePicture(tab, picture).then((ok) => ok && notify('Picture chosen for this version.'));
              }}
            />
          ) : null}

          {canEdit ? (
            <section className="gr-stack" aria-label="Edit the words">
              <ShareFields channel={tab} fields={fields} disabled={saving} onChange={(next) => setEdits((e) => ({ ...e, [tab]: next }))} />
              <div style={{ display: 'flex', gap: 8 }}>
                <Button tone="primary" disabled={!dirty || saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save changes'}</Button>
                <Button disabled={!dirty || saving} onClick={() => setEdits((e) => ({ ...e, [tab]: undefined }))}>Discard</Button>
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <>
          {draftRow}
          <p className="gr-hint">Nothing written for {dest.tab} yet. {canEdit ? `${words.assistant} drafts it from the post’s published words.` : ''}</p>
          <ShareExampleView channel={tab} examples={examples.filter((e) => e.channel === tab)} brand={frameBrand} width={width} onWidth={setWidth} />
        </>
      )}
    </div>
  );
}
