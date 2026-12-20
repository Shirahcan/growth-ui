import { useEffect, useRef, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { Button, Dialog, Empty, LoadError, Loading } from '../../ui/primitives';
import type { SharePicture } from './useChannels';

/**
 * Where the share panel's pictures come from: the product's own picture library (the same one its designers use).
 * `upload` adds a new picture to that library and returns it; absent, the dialog offers only what is already there.
 */
export interface SharePictureSource {
  list: () => Promise<SharePicture[]>;
  upload?: (file: File) => Promise<SharePicture>;
}

/**
 * What the picker says and offers. The defaults are a share version's; another caller (an author's photo) passes its
 * own words, and `publicOnly: false` when the picture shows on the product's own pages rather than on another site.
 */
export interface PicturePickerCopy {
  title: string;
  description: string;
  /** Offer only pictures with a public https address (an outside channel cannot show any other kind). */
  publicOnly: boolean;
}

const SHARE_COPY: PicturePickerCopy = {
  title: 'Choose a picture',
  description: 'The picture that goes with this version only. The post keeps its own cover.',
  publicOnly: true,
};

/**
 * "Choose a picture" (growth team ready P3, owner 2026-12-15): one channel version's own picture, from the library, in
 * place of the post's cover. Only pictures with a public https address are offered, because a channel cannot show any
 * other kind; the list says so rather than hiding why a picture is missing. An author's photo (2026-12-20) uses the same
 * library with its own words, and every picture, since it shows on the product's own pages.
 */
export function SharePicturePicker({ source, current, onChoose, onClose, copy = SHARE_COPY }: { source: SharePictureSource; current: string; onChoose: (picture: SharePicture) => void; onClose: () => void; copy?: PicturePickerCopy }) {
  const { onError } = useGrowth();
  const [pictures, setPictures] = useState<SharePicture[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    source
      .list()
      .then((rows) => live && (setPictures(rows), setFailed(null)))
      .catch((e) => {
        if (!live) return;
        setFailed(e instanceof Error ? e.message : 'The pictures could not be loaded.');
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [source, onError, reads]);

  async function upload(chosen: File | undefined) {
    if (!chosen || !source.upload) return;
    setUploading(true);
    try {
      onChoose(await source.upload(chosen));
    } catch (e) {
      onError(e);
    } finally {
      setUploading(false);
    }
  }

  const usable = (pictures ?? []).filter((p) => !copy.publicOnly || p.url.startsWith('https://'));
  const hidden = (pictures ?? []).length - usable.length;

  return (
    <Dialog
      title={copy.title}
      description={copy.description}
      onClose={onClose}
      wide
      footer={
        <>
          {source.upload ? (
            <>
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void upload(e.target.files?.[0])} />
              <Button disabled={uploading} onClick={() => file.current?.click()}>{uploading ? 'Uploading…' : 'Upload a picture'}</Button>
            </>
          ) : null}
          <Button onClick={onClose}>Cancel</Button>
        </>
      }
    >
      {failed ? (
        <LoadError message={failed} onRetry={() => setReads((n) => n + 1)} />
      ) : pictures === null ? (
        <Loading />
      ) : usable.length === 0 ? (
        <Empty>{hidden > 0 ? 'None of the library’s pictures has a public https address yet, so a channel could not show them.' : 'The library has no pictures yet. Upload one to use it here.'}</Empty>
      ) : (
        <div className="gr-stack">
          <div role="list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
            {usable.map((p) => (
              <button
                key={p.url}
                type="button"
                role="listitem"
                aria-label={`Use ${p.alt || 'this picture'}`}
                aria-current={p.url === current ? 'true' : undefined}
                onClick={() => onChoose(p)}
                style={{ padding: 0, border: p.url === current ? '2px solid var(--gr-accent, #4361ee)' : '1px solid var(--gr-border, #e2e8f0)', borderRadius: 10, overflow: 'hidden', background: '#fff', cursor: 'pointer', outline: 'none' }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a package component; the host's image optimiser is not available here */}
                <img src={p.url} alt={p.alt ?? ''} style={{ display: 'block', width: '100%', aspectRatio: '1.91 / 1', objectFit: 'cover' }} />
              </button>
            ))}
          </div>
          {hidden > 0 ? <span className="gr-hint">{hidden} {hidden === 1 ? 'picture is' : 'pictures are'} not shown: a channel needs a public https address.</span> : null}
        </div>
      )}
    </Dialog>
  );
}
