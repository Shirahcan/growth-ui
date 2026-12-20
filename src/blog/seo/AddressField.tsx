import { useState } from 'react';

import { useGrowth } from '../../GrowthProvider';
import { Button, INPUT } from '../../ui/primitives';

/** A refused change's own reason (the address's validation message), else the error's message. */
function refusal(e: unknown): string {
  const body = (e as { response?: { data?: { errors?: Record<string, string[]>; message?: string } } })?.response?.data;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;

  return first ?? body?.message ?? (e instanceof Error ? e.message : 'The address could not be changed.');
}

/** What a typed address becomes: lower case, spaces and stray characters to single hyphens. */
export function addressFrom(typed: string): string {
  return typed.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export interface AddressFieldProps {
  uuid: string;
  slug: string;
  /** Whether the post has ever gone live: before that its address follows its title and there is nothing to change. */
  published: boolean;
  canEdit: boolean;
  /** The address moved: the host reads the post again. */
  onChanged: () => void;
}

/**
 * A post's web address (growth go-live phase 05). A draft's address follows its title. A published post's can be
 * changed, and the old address keeps sending readers (and search engines, with a permanent redirect) to the new one,
 * so links already shared never break.
 */
export function AddressField({ uuid, slug, published, canEdit, onChanged }: AddressFieldProps) {
  const { request, onError } = useGrowth();
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState(slug);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const next = addressFrom(typed);

  const save = async () => {
    if (next === '' || next === slug) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await request('POST', `blog/posts/${uuid}/address`, { slug: next });
      setEditing(false);
      onChanged();
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      // A refused address is the author's to fix, shown here; anything else goes to the host's error surface too.
      if (status !== 422) onError(e);
      setError(refusal(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="gr-stack" style={{ gap: 4 }}>
      <span className="gr-row-title" style={{ fontSize: 13 }}>Address</span>
      {editing ? (
        <>
          <input
            aria-label="New address"
            className={INPUT}
            value={typed}
            maxLength={150}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void save();
              if (e.key === 'Escape') setEditing(false);
            }}
          />
          {next !== '' && next !== typed ? <p className="gr-hint" style={{ margin: 0 }}>Saved as <code>{next}</code></p> : null}
          {error ? <p className="gr-field-error" role="alert">{error}</p> : null}
          <span className="gr-pills">
            <Button tone="primary" onClick={() => void save()} disabled={saving || next === ''}>{saving ? 'Changing…' : 'Change address'}</Button>
            <Button onClick={() => { setEditing(false); setError(null); }} disabled={saving}>Cancel</Button>
          </span>
          <p className="gr-hint" style={{ margin: 0 }}>The old address keeps sending readers and search engines here, so shared links keep working.</p>
        </>
      ) : (
        <>
          <span className="gr-row-between">
            <code style={{ fontSize: 12, overflowWrap: 'anywhere' }}>{slug}</code>
            {published && canEdit ? <Button onClick={() => { setTyped(slug); setError(null); setEditing(true); }}>Change</Button> : null}
          </span>
          <p className="gr-hint" style={{ margin: 0 }}>
            {published
              ? 'Changing it keeps the old address working: readers and search engines are sent to the new one.'
              : 'Follows the title until the post is first published.'}
          </p>
        </>
      )}
    </div>
  );
}
