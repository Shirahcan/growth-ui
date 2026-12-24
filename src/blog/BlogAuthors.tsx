import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { fieldError } from '../settings/SourceDialog';
import { Button, Dialog, Empty, Kebab, LoadError, Loading, Pill, Refusal, copyText } from '../ui/primitives';
import { AuthorEditor, authorBodyFrom, authorDraftFrom, type AuthorDraft } from './AuthorEditor';
import type { SharePictureSource } from './share/SharePicturePicker';
import type { BlogAuthor } from './types';

type View = { kind: 'list' } | { kind: 'edit'; draft: AuthorDraft } | { kind: 'delete'; author: BlogAuthor };

/**
 * Growth > Blog > Authors (owner 2026-12-19): the people the product names on its posts, managed here and not tied to
 * platform users. Each post picks one. ONE dialog that moves between the list, the editor and the delete question, so
 * nothing stacks a second dialog on the first; the shared Dialog scrolls inside its body and keeps its buttons on screen.
 * The service decides what is allowed (one default; an author posts name is archived, never deleted) and its refusal is
 * shown as written.
 */
export function BlogAuthors({ onClose, onChanged, pictures }: { onClose: () => void; onChanged?: () => void; pictures?: SharePictureSource }) {
  const { request, notify, onError, canEdit } = useGrowth();
  const [authors, setAuthors] = useState<BlogAuthor[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    request<Envelope<{ authors: BlogAuthor[] }>>('GET', 'blog/authors')
      .then((res) => {
        if (!live) return;
        setAuthors(unwrap(res).authors);
        setFailed(null);
      })
      .catch((e) => {
        if (!live) return;
        setFailed(e instanceof Error ? e.message : 'The authors could not be loaded.');
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [request, onError, reloadKey]);

  function show(next: View) {
    setRefused(null);
    setView(next);
  }

  function changed(message: string) {
    notify(message);
    show({ kind: 'list' });
    setReloadKey((k) => k + 1);
    onChanged?.();
  }

  /** A 422 is about what was asked (shown in place); anything else goes to the host's error surface. */
  function refuse(e: unknown) {
    const field = fieldError(e);
    if (field) setRefused(field);
    else onError(e);
  }

  async function save(draft: AuthorDraft) {
    setBusy(true);
    setRefused(null);
    try {
      if (draft.id) await request('PUT', `blog/authors/${draft.id}`, authorBodyFrom(draft));
      else await request('POST', 'blog/authors', authorBodyFrom(draft));
      changed(draft.id ? 'Author saved. Posts already live show the change when they are published again.' : 'Author added. Posts can name them now.');
    } catch (e) {
      refuse(e);
    } finally {
      setBusy(false);
    }
  }

  async function change(author: BlogAuthor, body: Record<string, unknown>, message: string) {
    try {
      await request('PUT', `blog/authors/${author.id}`, body);
      changed(message);
    } catch (e) {
      onError(e);
    }
  }

  async function remove(author: BlogAuthor) {
    setBusy(true);
    setRefused(null);
    try {
      await request('DELETE', `blog/authors/${author.id}`, {});
      changed(`"${author.name}" deleted.`);
    } catch (e) {
      refuse(e);
    } finally {
      setBusy(false);
    }
  }

  async function copy(author: BlogAuthor) {
    if (!author.profile_url) return;
    if (await copyText(author.profile_url)) notify('Profile link copied.');
    else onError(new Error('Copying was blocked by the browser. Select the text and copy it instead.'));
  }

  if (view.kind === 'edit') {
    return (
      <AuthorEditor
        draft={view.draft}
        pictures={pictures}
        refused={refused}
        saving={busy}
        onChange={(draft) => setView({ kind: 'edit', draft })}
        onBack={() => show({ kind: 'list' })}
        onSave={() => void save(view.draft)}
      />
    );
  }

  if (view.kind === 'delete') {
    const a = view.author;

    return (
      <Dialog
        title={`Delete "${a.name}"?`}
        description="Deleting cannot be undone. An author that posts still name cannot be deleted; archive them instead, and their posts keep them."
        onClose={() => show({ kind: 'list' })}
        footer={
          <>
            <Button onClick={() => show({ kind: 'list' })}>Keep them</Button>
            <Button tone="danger" disabled={busy} onClick={() => void remove(a)}>{busy ? 'Deleting…' : 'Delete'}</Button>
          </>
        }
      >
        <Refusal message={refused} />
      </Dialog>
    );
  }

  return (
    <Dialog
      wide
      title="Blog authors"
      description="The people your posts name. Each post picks one; readers see the name, role and short bio, and search engines read them as the article's author."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Done</Button>
          {canEdit ? <Button tone="primary" onClick={() => show({ kind: 'edit', draft: authorDraftFrom(null) })}>Add an author</Button> : null}
        </>
      }
    >
      {failed ? (
        <LoadError message={failed} onRetry={() => setReloadKey((k) => k + 1)} />
      ) : authors === null ? (
        <Loading />
      ) : authors.length === 0 ? (
        <Empty>No authors yet. Add the people who write or stand behind your posts; mark one as the default for new posts.</Empty>
      ) : (
        <ul className="gr-list" aria-label="Authors">
          {authors.map((a) => (
            <li key={a.id} className="gr-list-row">
              {a.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element -- a shared package rendered in any host; next/image is the host's
                <img src={a.photo_url} alt={a.photo_alt ?? ''} className="gr-avatar" width={40} height={40} />
              ) : (
                <span className="gr-avatar gr-avatar-empty" aria-hidden>{a.name.slice(0, 1).toUpperCase()}</span>
              )}
              <div className="gr-grow">
                <p className="gr-row-title">{a.name}</p>
                {a.role_line ? <p className="gr-hint">{a.role_line}</p> : null}
                <div className="gr-pills">
                  {a.is_default ? <Pill tone="accent">Default for new posts</Pill> : null}
                  <Pill>{a.posts === 1 ? '1 post' : `${a.posts} posts`}</Pill>
                  {a.archived ? <Pill tone="bad">Archived</Pill> : null}
                </div>
              </div>
              <Kebab
                label={`Actions for ${a.name}`}
                items={[
                  { label: 'Edit', hidden: !canEdit, onSelect: () => show({ kind: 'edit', draft: authorDraftFrom(a) }) },
                  { label: 'Make the default', hidden: !canEdit || a.is_default || a.archived, onSelect: () => void change(a, { is_default: true }, `New posts start with "${a.name}".`) },
                  { label: 'Stop being the default', hidden: !canEdit || !a.is_default, onSelect: () => void change(a, { is_default: false }, 'New posts start with no author; the checks ask for one.') },
                  { label: 'Copy profile link', hidden: !a.profile_url, onSelect: () => void copy(a) },
                  { label: a.archived ? 'Bring back' : 'Archive', hidden: !canEdit, onSelect: () => void change(a, { archived: !a.archived }, a.archived ? `"${a.name}" can be picked again.` : `"${a.name}" is archived. Their posts keep them; new posts cannot pick them.${a.is_default ? ' New posts now start with no author: make somebody else the default, or pick one on each post.' : ''}`) },
                  { label: 'Delete', danger: true, hidden: !canEdit, onSelect: () => show({ kind: 'delete', author: a }) },
                ]}
              />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
