import { useState } from 'react';
import { Button, Dialog, Field, INPUT, Refusal } from '../ui/primitives';
import { SharePicturePicker, type PicturePickerCopy, type SharePictureSource } from './share/SharePicturePicker';
import type { BlogAuthor } from './types';

/** What the editor holds while an author is being added or changed. */
export interface AuthorDraft {
  id: number | null;
  name: string;
  role_line: string;
  bio: string;
  photo_url: string;
  photo_alt: string;
  profile_url: string;
  is_default: boolean;
  sort: string;
}

export function authorDraftFrom(a: BlogAuthor | null): AuthorDraft {
  return {
    id: a?.id ?? null,
    name: a?.name ?? '',
    role_line: a?.role_line ?? '',
    bio: a?.bio ?? '',
    photo_url: a?.photo_url ?? '',
    photo_alt: a?.photo_alt ?? '',
    profile_url: a?.profile_url ?? '',
    is_default: a?.is_default ?? false,
    sort: String(a?.sort ?? 0),
  };
}

/** The body the service takes: empty optional words go as null, the order as a whole number. */
export function authorBodyFrom(d: AuthorDraft): Record<string, unknown> {
  const sort = Number.parseInt(d.sort, 10);
  const words = (v: string) => v.trim() || null;

  return {
    name: d.name.trim(),
    role_line: words(d.role_line),
    bio: words(d.bio),
    photo_url: words(d.photo_url),
    photo_alt: words(d.photo_alt),
    profile_url: words(d.profile_url),
    is_default: d.is_default,
    sort: Number.isFinite(sort) && sort >= 0 ? sort : 0,
  };
}

const BIO_MAX = 1000;

/** The picture library, in an author's own words (2026-12-20: it said "this version only", a share version's words). */
const AUTHOR_PHOTO_COPY: PicturePickerCopy = {
  title: 'Choose a photo',
  description: 'Their photo, beside their name on every post they wrote and on their author page. A square photo looks best.',
  noneUsable: 'None of the library’s pictures has a secure (https) address yet, so none can show on the blog.',
  someHidden: (n) => `${n} ${n === 1 ? 'picture is' : 'pictures are'} not shown: the blog can only show a photo with a secure (https) address.`,
  uploadNotUsable: 'The picture was added to the library, but its address is not a secure (https) one, so the blog could not show it as a photo.',
};

/**
 * The add / edit view of the authors dialog. Every field is what readers or search engines see: the name and role in
 * the byline, the bio and photo in the author box under the post, the profile link as the author's page. A photo comes
 * from the picture library when the host offers one, else a secure address is typed.
 */
export function AuthorEditor({ draft, pictures, refused, saving, onChange, onBack, onSave }: {
  draft: AuthorDraft;
  pictures?: SharePictureSource;
  refused: string | null;
  saving: boolean;
  onChange: (d: AuthorDraft) => void;
  onBack: () => void;
  onSave: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const set = (patch: Partial<AuthorDraft>) => onChange({ ...draft, ...patch });
  const ready = draft.name.trim() !== '';

  if (picking && pictures) {
    return (
      <SharePicturePicker
        source={pictures}
        current={draft.photo_url}
        onChoose={(p) => {
          setPicking(false);
          set({ photo_url: p.url, photo_alt: draft.photo_alt.trim() !== '' ? draft.photo_alt : (p.alt ?? '') });
        }}
        onClose={() => setPicking(false)}
        copy={AUTHOR_PHOTO_COPY}
      />
    );
  }

  return (
    <Dialog
      title={draft.id ? 'Edit author' : 'Add an author'}
      description="Readers see the name and role on the post, and the photo, bio and profile link in the box under it."
      onClose={onBack}
      footer={
        <>
          <Button onClick={onBack}>Back to the list</Button>
          <Button tone="primary" disabled={!ready || saving} onClick={onSave}>{saving ? 'Saving…' : draft.id ? 'Save author' : 'Add author'}</Button>
        </>
      }
    >
      <div className="gr-stack">
        <Refusal message={refused} />
        <Field label="Name" hint="As readers should see it, for example Ada Okafor.">
          {(id) => <input id={id} className={INPUT} maxLength={120} value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
        </Field>
        <Field label="Role or credential (optional)" hint="Shown beside the name, for example RCIC, licence R512345.">
          {(id) => <input id={id} className={INPUT} maxLength={160} value={draft.role_line} onChange={(e) => set({ role_line: e.target.value })} />}
        </Field>
        <Field label="Short bio (optional)" hint={`${draft.bio.length} of ${BIO_MAX} characters. Two or three sentences on who they are and what they know.`}>
          {(id) => <textarea id={id} className={INPUT} rows={4} maxLength={BIO_MAX} value={draft.bio} onChange={(e) => set({ bio: e.target.value })} />}
        </Field>
        <div className="gr-field">
          <p className="gr-label">Photo (optional)</p>
          <div className="gr-row-actions">
            {draft.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- a shared package rendered in any host; next/image is the host's
              <img src={draft.photo_url} alt={draft.photo_alt} className="gr-avatar gr-avatar-lg" width={64} height={64} />
            ) : null}
            {pictures ? <Button onClick={() => setPicking(true)}>{draft.photo_url ? 'Choose another photo' : 'Choose a photo'}</Button> : null}
            {draft.photo_url ? <Button onClick={() => set({ photo_url: '', photo_alt: '' })}>Remove the photo</Button> : null}
          </div>
        </div>
        {pictures ? null : (
          <Field label="Photo address" hint="A secure (https) address of a square photo.">
            {(id) => <input id={id} className={INPUT} type="url" maxLength={500} value={draft.photo_url} onChange={(e) => set({ photo_url: e.target.value })} />}
          </Field>
        )}
        {draft.photo_url ? (
          <Field label="What the photo shows" hint="Read aloud to readers who cannot see it.">
            {(id) => <input id={id} className={INPUT} maxLength={200} value={draft.photo_alt} onChange={(e) => set({ photo_alt: e.target.value })} />}
          </Field>
        ) : null}
        <Field label="Profile link (optional)" hint="Their own page elsewhere, such as LinkedIn or the regulator's public register (https).">
          {(id) => <input id={id} className={INPUT} type="url" maxLength={500} value={draft.profile_url} onChange={(e) => set({ profile_url: e.target.value })} />}
        </Field>
        <Field label="Order" hint="Lower numbers come first in the picker. The same number is sorted by name.">
          {(id) => <input id={id} className={INPUT} type="number" min={0} max={65535} step={1} value={draft.sort} onChange={(e) => set({ sort: e.target.value })} />}
        </Field>
        <label className="gr-check">
          <input type="checkbox" checked={draft.is_default} onChange={(e) => set({ is_default: e.target.checked })} />
          <span>New posts start with this author</span>
        </label>
      </div>
    </Dialog>
  );
}
