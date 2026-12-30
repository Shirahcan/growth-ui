import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { Button, ChoiceGroup, Field, INPUT, Notice, OptionCards, Pill } from '../ui/primitives';
import type { MailingList } from './ListsView';

/**
 * Who a campaign or a saved audience reaches (G4d2's `target`, G4e4b2): the product's own groups and named
 * people, lists, and what subscribers said about themselves. Picks to send to are OR-ed; picks to leave out
 * always subtract. Reach is counted live by the service, with who is left out and why. Each pick keeps
 * its `label` (the service stores it for the pill, and never matches on it).
 *
 * ⚠ UNKNOWN IS NOT ZERO: when the product's groups cannot be read, the picker says so in the product's own
 * words instead of showing 0 people.
 *
 * `kind="announcement"` (G5c3d): an announcement is shown INSIDE the product to people on the platform, so only the
 * product's groups and named people can be picked (no lists, no subscriber choices) and the product counts the reach.
 */
export type Pick =
  | { type: 'segment'; segment: string; label?: string }
  | { type: 'user'; user_type: string; user_id: string; label?: string }
  | { type: 'list'; list: string; label?: string }
  | { type: 'audience'; audience: string; label?: string }
  | { type: 'topic'; topic: string; label?: string }
  /** A group somebody kept: its people are found new each time. */
  | { type: 'saved'; segment_uuid: string; label?: string }
  /** Who got a newsletter within that many days: mostly to leave out. */
  | { type: 'mailed'; days: number; label?: string };

export interface Target {
  mode: 'all' | 'specific';
  include: Pick[];
  exclude: Pick[];
}

/**
 * A stored target with every part it may have been saved without. The service keeps a target as it was sent, and one
 * saved without an `exclude` list crashed the page that opened it again (Portify, 2026-12-22).
 */
export function wholeTarget(stored: Partial<Target> | null | undefined, mode: Target['mode'] = 'all'): Target {
  return { mode: stored?.mode ?? mode, include: stored?.include ?? [], exclude: stored?.exclude ?? [] };
}

interface Group { key: string; label: string; kind: string; count: number }
interface Found { user_type: string; user_id: string; name: string; email_masked: string | null }
interface Estimate { reach: number; left_out: Array<{ reason: string; label: string; count: number }> }

const same = (a: Pick, b: Pick) => JSON.stringify({ ...a, label: undefined }) === JSON.stringify({ ...b, label: undefined });

/** A pick as the product's assistant returns it, given the label the admin will see on its chip. */
export function asPick(raw: unknown): Pick | null {
  const t = (raw ?? {}) as Record<string, unknown>;
  const label = typeof t.name === 'string' && t.name !== '' ? t.name : undefined;
  if (t.type === 'segment' && typeof t.segment === 'string') return { type: 'segment', segment: t.segment, label };
  if (t.type === 'user' && typeof t.user_type === 'string' && (typeof t.user_id === 'string' || typeof t.user_id === 'number')) {
    return { type: 'user', user_type: t.user_type, user_id: String(t.user_id), label };
  }

  return null;
}

/**
 * "Who is it for?" in the admin's own words, read by the PRODUCT's assistant (2026-12-17): the picks land as chips the
 * admin can change, and any name it could not match to a real person is listed, never guessed.
 */
function Describe({ onPicked }: { onPicked: (t: Target) => void }) {
  const { describeAudience, words, onError } = useGrowth();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [unresolved, setUnresolved] = useState<string[]>([]);

  async function read() {
    if (!describeAudience) return;
    setBusy(true);
    try {
      const out = await describeAudience(text.trim());
      const picks = (side: unknown[]) => side.map(asPick).filter((p): p is Pick => p !== null);
      onPicked({ mode: out.target.mode, include: picks(out.target.include), exclude: picks(out.target.exclude) });
      setUnresolved(out.unresolved);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gr-stack">
      <Field label="Describe who it is for (optional)" hint={`${words.assistant} turns your words into the groups and people below, for you to check.`}>
        {(id) => <textarea id={id} className={INPUT} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="All consultants, and Maria Garcia, but not the support team" />}
      </Field>
      <div><Button disabled={busy || text.trim().length < 3} onClick={() => void read()}>{busy ? 'Reading…' : `Ask ${words.assistant}`}</Button></div>
      {unresolved.length > 0 ? (
        <Notice>No one matched {unresolved.map((n) => `"${n}"`).join(', ')}. Find them by name below, or leave them out.</Notice>
      ) : null}
    </div>
  );
}

export function TargetPicker({ value, onChange, kind = 'newsletter' }: { value: Target; onChange: (t: Target) => void; kind?: 'newsletter' | 'announcement' }) {
  const { request, words, describeAudience } = useGrowth();
  const announcement = kind === 'announcement';
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupsDown, setGroupsDown] = useState<string | null>(null);
  const [lists, setLists] = useState<MailingList[]>([]);
  // A list nobody could read must be said: hidden, a sender cannot tell that a list they meant to leave out is missing.
  const [listsDown, setListsDown] = useState(false);
  const [searchDown, setSearchDown] = useState<string | null>(null);
  const [side, setSide] = useState<'include' | 'exclude'>('include');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimateDown, setEstimateDown] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    request<Envelope<{ groups: Group[] }>>('GET', 'audience/platform-groups')
      .then((res) => live && setGroups(unwrap(res).groups))
      .catch((e) => live && setGroupsDown(e instanceof Error ? e.message : `${words.product}'s groups could not be read just now.`));
    if (!announcement) {
      request<Envelope<{ lists: MailingList[] }>>('GET', 'audience/lists')
        .then((res) => live && setLists(unwrap(res).lists))
        .catch(() => live && setListsDown(true));
    }

    return () => {
      live = false;
    };
  }, [request, words.product, announcement]);

  useEffect(() => {
    if (q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      request<Envelope<{ people: Found[] }>>('GET', `audience/people?q=${encodeURIComponent(q.trim())}&limit=8`)
        .then((res) => {
          if (!live) return;
          setFound(unwrap(res).people);
          setSearchDown(null);
        })
        .catch(() => {
          if (!live) return;
          setFound([]);
          setSearchDown(q);
        });
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [request, q]);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      const ask = announcement
        ? request<Envelope<{ reach: number }>>('POST', 'announcements/estimate', { target: value }).then((res) => ({ reach: unwrap(res).reach, left_out: [] }))
        : request<Envelope<Estimate>>('POST', 'audience/estimate', { definition: { target: value } }).then((res) => unwrap(res));
      ask
        .then((res) => {
          if (!live) return;
          setEstimate(res);
          setEstimateDown(null);
        })
        .catch((e) => live && setEstimateDown(e instanceof Error ? e.message : 'The reach could not be counted just now.'));
    }, 400);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [request, value, announcement]);

  const has = (p: Pick) => value[side].some((x) => same(x, p));
  const toggle = (p: Pick) => onChange({ ...value, mode: side === 'include' ? 'specific' : value.mode, [side]: has(p) ? value[side].filter((x) => !same(x, p)) : [...value[side], p] });
  const remove = (s: 'include' | 'exclude', p: Pick) => onChange({ ...value, [s]: value[s].filter((x) => !same(x, p)) });
  const pill = (p: Pick) => p.label ?? ('segment' in p ? p.segment : 'list' in p ? p.list : 'audience' in p ? p.audience : 'topic' in p ? p.topic : 'days' in p ? `Got one in the last ${p.days} days` : 'segment_uuid' in p ? 'A saved audience' : p.user_id);

  return (
    <div className="gr-stack">
      {announcement && describeAudience ? <Describe onPicked={onChange} /> : null}
      <OptionCards<'all' | 'specific'>
        label="Who this reaches"
        value={value.mode}
        onChange={(mode) => onChange({ ...value, mode })}
        options={[
          { value: 'all', label: announcement ? `Everyone on ${words.product}` : 'Everyone subscribed', hint: announcement ? `Every person who uses ${words.product}.` : 'Every person who can receive it, at their own pace.' },
          { value: 'specific', label: 'Only the people I pick', hint: 'The lists, audiences, topics or people you choose below.' },
        ]}
      />

      {(['include', 'exclude'] as const).map((s) =>
        value[s].length > 0 ? (
          <div key={s}>
            <p className="gr-label">{s === 'include' ? 'Send to' : 'Leave out'}</p>
            <div className="gr-pills">
              {value[s].map((p) => (
                <span key={JSON.stringify(p)} className={`gr-pill gr-pill-${s === 'include' ? 'accent' : 'bad'}`}>
                  {pill(p)}
                  <button type="button" className="gr-pill-remove" aria-label={`Remove ${pill(p)}`} onClick={() => remove(s, p)}>×</button>
                </span>
              ))}
            </div>
          </div>
        ) : null,
      )}

      <ChoiceGroup<'include' | 'exclude'> label="What a pick does" value={side} onChange={setSide} options={[{ value: 'include', label: 'Picks add people' }, { value: 'exclude', label: 'Picks leave people out' }]} />

      <div>
        <p className="gr-label">{words.product}&apos;s groups</p>
        {groupsDown ? <p className="gr-warning">{groupsDown}{announcement ? '' : listsDown ? ' Who people said they are still works.' : ' Lists and who people said they are still work.'}</p> : null}
        <div className="gr-pills">
          {(groups ?? []).map((g) => {
            const p: Pick = { type: 'segment', segment: g.key, label: g.label };
            return (
              <button key={g.key} type="button" aria-pressed={has(p)} className={`gr-choice${has(p) ? ' gr-choice-on' : ''}`} onClick={() => toggle(p)}>
                {g.label} ({g.count})
              </button>
            );
          })}
        </div>
      </div>

      {listsDown ? (
        <div>
          <p className="gr-label">Lists</p>
          <p className="gr-warning">Your mailing lists could not be read just now, so none can be picked or left out here. Open this step again to try once more.</p>
        </div>
      ) : null}
      {lists.length > 0 ? (
        <div>
          <p className="gr-label">Lists</p>
          <div className="gr-pills">
            {lists.map((l) => {
              const p: Pick = { type: 'list', list: l.uuid, label: l.name };
              return <button key={l.uuid} type="button" aria-pressed={has(p)} className={`gr-choice${has(p) ? ' gr-choice-on' : ''}`} onClick={() => toggle(p)}>{l.name}</button>;
            })}
          </div>
        </div>
      ) : null}

      {!announcement && Object.keys(words.audiences).length > 0 ? (
        <div>
          <p className="gr-label">Who they said they are</p>
          <div className="gr-pills">
            {Object.entries(words.audiences).map(([key, label]) => {
              const p: Pick = { type: 'audience', audience: key, label };
              return <button key={key} type="button" aria-pressed={has(p)} className={`gr-choice${has(p) ? ' gr-choice-on' : ''}`} onClick={() => toggle(p)}>{label}</button>;
            })}
          </div>
        </div>
      ) : null}

      <Field label="Find someone by name or email" hint={announcement ? `Anyone with an account on ${words.product}.` : 'Only people on the product who have subscribed are reached by a newsletter.'}>
        {(id) => <input id={id} className={INPUT} value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setFound([]); }} placeholder="At least 2 letters" />}
      </Field>
      {searchDown !== null && searchDown === q ? <p className="gr-warning">The search did not answer, so this does not mean nobody matches. Type the name again to try once more.</p> : null}
      {found.length > 0 ? (
        <div className="gr-pills">
          {found.map((f) => {
            const p: Pick = { type: 'user', user_type: f.user_type, user_id: f.user_id, label: f.name };
            return <button key={`${f.user_type}:${f.user_id}`} type="button" aria-pressed={has(p)} className={`gr-choice${has(p) ? ' gr-choice-on' : ''}`} onClick={() => toggle(p)}>{f.name}{f.email_masked ? ` (${f.email_masked})` : ''}</button>;
          })}
        </div>
      ) : null}

      <div className="gr-settings-block" role="status">
        {estimateDown ? (
          <p className="gr-warning">Reach unknown: {estimateDown}</p>
        ) : estimate === null ? (
          <p className="gr-hint">Counting…</p>
        ) : (
          <>
            <p className="gr-row-title">Reaches {estimate.reach} {estimate.reach === 1 ? 'person' : 'people'}{announcement ? ` on ${words.product}` : ' today'}</p>
            {estimate.left_out.length > 0 ? (
              <ul className="gr-list">
                {estimate.left_out.map((o) => (
                  <li key={o.reason} className="gr-hint">
                    <Pill>{o.count}</Pill> {o.label}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
