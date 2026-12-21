import { useState, type ReactNode } from 'react';

import { useGrowth } from '../../GrowthProvider';
import { Button, INPUT, copyText } from '../../ui/primitives';
import type { Channel, ChannelPiece } from './useChannels';

/**
 * Where each version goes and how (06b, researched 2026-12-20): LinkedIn's share-offsite page takes the post's address
 * and draws its link card (the text cannot be prefilled, so it is copied first); Medium's "Import a story" takes the
 * address and links back to us by itself; LinkedIn articles and Google Business Profile have no prefill, so the words
 * are copied and the editor opened.
 */
export interface ShareRoute {
  network: string;
  copy: string;
  copyHint: string;
  open: string;
  openHint: string;
  /** The page step 2 opens: given the post's public address when the network takes it. */
  url: (postUrl: string | null) => string;
  /** Medium: step 1 copies the post's address for the importer; the formatted article is the fallback. */
  importsAddress?: boolean;
}

export const SHARE_ROUTES: Record<Channel, ShareRoute> = {
  linkedin_post: {
    network: 'LinkedIn',
    copy: 'Copy post text',
    copyHint: 'LinkedIn cannot take the words for you, so copy them first.',
    open: 'Open LinkedIn',
    openHint: 'Opens a new LinkedIn post with this post’s link card. Paste the text above the card, then post it.',
    url: (postUrl) => (postUrl ? `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(postUrl)}` : 'https://www.linkedin.com/feed/'),
  },
  linkedin_article: {
    network: 'LinkedIn',
    copy: 'Copy article',
    copyHint: 'Copies formatted text with its headings.',
    open: 'Open the article editor',
    openHint: 'Paste it into the editor, upload the cover image, then publish.',
    url: () => 'https://www.linkedin.com/article/new/',
  },
  google_post: {
    network: 'Google',
    copy: 'Copy post text',
    copyHint: 'Download the picture too: Google asks for it with the text.',
    open: 'Open Business Profile',
    openHint: 'Add an update, paste the text, attach the picture, and choose the same button and link.',
    url: () => 'https://business.google.com/',
  },
  medium: {
    network: 'Medium',
    copy: 'Copy the post’s address',
    copyHint: 'Medium imports the story from our page and links back to it by itself.',
    open: 'Open Medium’s import',
    openHint: 'Paste the address, press Import, check the story, then publish.',
    url: () => 'https://medium.com/p/import',
    importsAddress: true,
  },
};

export interface ShareStepsProps {
  channel: Channel;
  piece: ChannelPiece;
  postUrl: string | null;
  /** Copying is open: saved, at the pass mark, nothing left to VERIFY. */
  ready: boolean;
  /** Why copying is not open yet, in one sentence. */
  notReady: string;
  /** Copies the version's own words (rich where the network takes it) and says it was copied. */
  onCopy: () => Promise<void>;
  onDownloadImage: (() => void) | null;
  onShared: (url?: string) => Promise<boolean>;
  onUnshared: () => Promise<boolean>;
}

function when(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children: ReactNode }) {
  return (
    <li className="gr-stack" data-share-step={n} style={{ listStyle: 'none', display: 'grid', gridTemplateColumns: '28px 1fr', gap: 10, alignItems: 'start' }}>
      <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: done ? '#fff' : '#3F3F5A', background: done ? '#16A34A' : '#EEF0F8' }}>
        {done ? '✓' : n}
      </span>
      <div className="gr-stack" style={{ gap: 6 }}>
        <b style={{ fontSize: 14 }}>{title}</b>
        {children}
      </div>
    </li>
  );
}

/** One network's share, as three numbered steps with one main button each: copy, open, mark as shared. */
export function ShareSteps({ channel, piece, postUrl, ready, notReady, onCopy, onDownloadImage, onShared, onUnshared }: ShareStepsProps) {
  const { notify, onError, canEdit } = useGrowth();
  const route = SHARE_ROUTES[channel];
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const copied = piece.copied_at !== null || copiedAddress;
  const shared = piece.shared_at ? piece.shared_at : null;

  async function copyAddress() {
    if (!postUrl) return;
    if (await copyText(postUrl)) {
      setCopiedAddress(true);
      notify('Address copied. Paste it into Medium’s import.');
    } else {
      onError(new Error('The browser did not allow copying. Select the address and copy it by hand.'));
    }
  }

  async function mark() {
    setBusy(true);
    const ok = await onShared(address.trim() || undefined);
    setBusy(false);
    if (ok) {
      setAddress('');
      notify(`Marked as shared on ${route.network}.`);
    }
  }

  async function undo() {
    setBusy(true);
    const ok = await onUnshared();
    setBusy(false);
    if (ok) notify('No longer marked as shared.');
  }

  return (
    <ol className="gr-stack" aria-label={`Share on ${route.network}`} style={{ border: '1px solid #E4E4EF', borderRadius: 10, padding: 12, margin: 0 }}>
      <Step n={1} done={copied} title={route.importsAddress ? 'Copy the address' : 'Copy'}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {route.importsAddress ? (
            <>
              <Button tone="primary" disabled={!ready || !postUrl} onClick={() => void copyAddress()}>{route.copy}</Button>
              <Button disabled={!ready} onClick={() => void onCopy()}>Copy article instead</Button>
            </>
          ) : (
            <Button tone="primary" disabled={!ready} onClick={() => void onCopy()}>{route.copy}</Button>
          )}
          {onDownloadImage ? <Button onClick={onDownloadImage}>Download image</Button> : null}
        </div>
        <span className="gr-hint">
          {!ready ? notReady : route.importsAddress && !postUrl ? 'The blog has no public address yet, so use Copy article instead.' : route.copyHint}
          {route.importsAddress && ready ? ' If the import misses something, Copy article instead, paste it into a new story and set “originally published elsewhere” to this post’s address.' : ''}
        </span>
      </Step>

      <Step n={2} done={false} title={route.open}>
        <div>
          <a className="gr-button gr-button-quiet" href={route.url(postUrl)} target="_blank" rel="noopener noreferrer" style={{ whiteSpace: 'nowrap', outline: 'none' }}>{route.open} ↗</a>
        </div>
        <span className="gr-hint">{route.openHint} Nothing is posted for you.</span>
      </Step>

      <Step n={3} done={shared !== null} title="Mark as shared">
        {shared ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span data-share-shared="">
              Shared on {route.network}, {when(shared)}{piece.shared_by ? ` by ${piece.shared_by}` : ''}.
            </span>
            {piece.shared_url ? <a href={piece.shared_url} target="_blank" rel="noopener noreferrer">See it ↗</a> : null}
            {canEdit ? <Button disabled={busy} onClick={() => void undo()}>Undo</Button> : null}
          </div>
        ) : canEdit ? (
          <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input className={INPUT} aria-label="Address of the shared post (optional)" placeholder="https://… (optional)" value={address} disabled={busy} onChange={(e) => setAddress(e.target.value)} style={{ outline: 'none', minWidth: 220, flex: '1 1 220px' }} />
              <Button tone="primary" disabled={busy} onClick={() => void mark()}>{busy ? 'Saving…' : 'Mark as shared'}</Button>
            </div>
            <span className="gr-hint">Once it is live on {route.network}, say so here, so the team can see where this post has gone.</span>
          </>
        ) : (
          <span className="gr-hint">Not shared on {route.network} yet.</span>
        )}
      </Step>
    </ol>
  );
}
