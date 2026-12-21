import { useEffect, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { Tile, rate } from '../stats/StatsParts';
import { Button, Card, Dialog, Empty, Field, INPUT, Kebab, LoadError, Loading, copyText } from '../ui/primitives';

/** growth-service `GET audience/lists/{uuid}` (2026-12-16). */
interface ListDetail {
  uuid: string;
  name: string;
  description: string | null;
  stats: {
    members: number;
    reachable: number;
    joined_30d: number;
    unsubscribed_30d: number;
    newsletters: number;
    open_rate: number | null;
    click_rate: number | null;
    recent_newsletters: Array<{ uuid: string; subject: string; sent_at: string | null }>;
  };
}

interface Member {
  uuid: string;
  email: string;
  status: string;
  consent_basis: string | null;
  consented_at: string | null;
  added_at: string | null;
}

const CONSENT_WORDS: Record<string, string> = {
  express_double_opt_in: 'Confirmed by email',
  express_web_form: 'Signed up on a form',
  express_written: 'Written consent',
  implied_purchase: 'Implied (a client)',
  implied_inquiry: 'Implied (an enquiry)',
};

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString() : 'Unknown');

/**
 * An audience list, opened (owner 2026-12-16: "proper CRUD management (maybe plus stats)"): how it is doing, who is on
 * it, and adding or taking people off. A new address is added through an import (which records consent, CASL), never
 * here; taking someone off a list never unsubscribes them.
 */
export function ListDetailView({ uuid, onBack, onImport }: { uuid: string; onBack: () => void; onImport?: () => void }) {
  const { request, notify, onError, canEdit } = useGrowth();
  const [list, setList] = useState<ListDetail | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, page: 1, last_page: 1 });
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [adding, setAdding] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<string[]>([]);
  const [removing, setRemoving] = useState<Member | null>(null);

  useEffect(() => {
    let live = true;
    request<Envelope<{ list: ListDetail }>>('GET', `audience/lists/${encodeURIComponent(uuid)}`)
      .then((r) => live && setList(unwrap(r).list))
      .catch((e) => {
        if (!live) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      live = false;
    };
  }, [uuid, reload, request, onError]);

  useEffect(() => {
    let live = true;
    const q = search.trim() ? `&q=${encodeURIComponent(search.trim())}` : '';
    request<Envelope<{ members: Member[]; meta: { total: number; page: number; last_page: number } }>>('GET', `audience/lists/${encodeURIComponent(uuid)}/members?page=${page}${q}`)
      .then((r) => {
        if (!live) return;
        const data = unwrap(r);
        setMembers(data.members);
        setMeta(data.meta);
      })
      .catch((e) => {
        if (live) onError(e);
      });

    return () => {
      live = false;
    };
  }, [uuid, page, search, reload, request, onError]);

  async function add() {
    if (adding === null) return;
    const emails = adding.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
    try {
      const res = unwrap(await request<Envelope<{ added: number; already: number; not_found: string[] }>>('POST', `audience/lists/${encodeURIComponent(uuid)}/members`, { emails }));
      notify(res.added === 1 ? '1 person added.' : `${res.added} people added.`);
      setNotFound(res.not_found);
      if (res.not_found.length === 0) setAdding(null);
      setReload((k) => k + 1);
    } catch (e) {
      onError(e);
    }
  }

  async function remove(m: Member) {
    try {
      await request('DELETE', `audience/lists/${encodeURIComponent(uuid)}/members/${encodeURIComponent(m.uuid)}`, {});
      notify('Taken off the list. They are still subscribed.');
      setRemoving(null);
      setReload((k) => k + 1);
    } catch (e) {
      onError(e);
    }
  }

  async function exportCsv() {
    try {
      const data = unwrap(await request<Envelope<{ name: string; rows: Array<Record<string, string | null>>; total: number; complete: boolean }>>('GET', `audience/lists/${encodeURIComponent(uuid)}/export`));
      const cols = ['email', 'status', 'consent_basis', 'consent_date', 'added_to_list'];
      const cell = (v: string | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [cols.join(','), ...data.rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.name.replace(/[^A-Za-z0-9_-]+/g, '-') || 'list'}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify(data.complete ? `Exported ${data.total.toLocaleString()} people.` : `Exported the first ${data.rows.length.toLocaleString()} of ${data.total.toLocaleString()} people.`);
    } catch (e) {
      onError(e);
    }
  }

  async function copy(text: string) {
    if (await copyText(text)) notify('Address copied.');
    else onError(new Error('Copying was blocked by the browser. Select the address and copy it instead.'));
  }

  if (failed && !list) return <LoadError message="The list could not be loaded." onRetry={() => { setFailed(false); setReload((k) => k + 1); }} />;
  if (!list) return <Loading label="Loading the list…" />;

  return (
    <div className="gr-stack">
      <div className="gr-row-between">
        <div>
          <Button tone="quiet" onClick={onBack}>Back to lists</Button>
          <h2 className="gr-section-title">{list.name}</h2>
          {list.description ? <p className="gr-hint">{list.description}</p> : null}
        </div>
        <div className="gr-row-actions">
          <Button onClick={exportCsv}>Export</Button>
          {canEdit ? <Button tone="primary" onClick={() => { setNotFound([]); setAdding(''); }}>Add people</Button> : null}
        </div>
      </div>

      <div className="gr-tiles">
        <Tile label="On the list" value={list.stats.members.toLocaleString()} note={`${list.stats.reachable.toLocaleString()} reachable today`} />
        <Tile label="Joined" value={list.stats.joined_30d.toLocaleString()} note="In the last 30 days" />
        <Tile label="Unsubscribed" value={list.stats.unsubscribed_30d.toLocaleString()} note="In the last 30 days" />
        <Tile label="Newsletters" value={list.stats.newsletters.toLocaleString()} note="Sent to this list" />
        <Tile label="Opened" value={rate(list.stats.open_rate)} note="Across those newsletters" />
        <Tile label="Clicked" value={rate(list.stats.click_rate)} note="Across those newsletters" />
      </div>

      {/* A named region, so a person using a screen reader (and a test walk) can reach THIS list's people apart from
          the People rows the same Audience page shows (0.79.3). */}
      <section role="region" aria-label="People on this list">
      <Card>
        <div className="gr-stack">
          <form className="gr-row-between" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(query); }}>
            <input aria-label="Find a person by address" placeholder="Find a person by address" className={`${INPUT} gr-grow`} value={query} onChange={(e) => setQuery(e.target.value)} />
            <Button type="submit">Find</Button>
          </form>
          {members === null ? <Loading /> : members.length === 0 ? (
            <Empty>{search ? `Nobody on this list matches "${search}".` : 'Nobody is on this list yet.'}</Empty>
          ) : (
            <div className="gr-table-wrap">
              <table className="gr-table">
                <thead>
                  <tr>
                    <th className="gr-table-main">Address</th>
                    <th>Status</th>
                    <th>Consent</th>
                    <th>Added</th>
                    <th className="gr-table-actions"><span className="gr-sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.uuid}>
                      <td className="gr-table-main">{m.email}</td>
                      <td>{m.status}</td>
                      <td>{CONSENT_WORDS[m.consent_basis ?? ''] ?? 'Unknown'}<span className="gr-table-sub"> since {day(m.consented_at)}</span></td>
                      <td>{day(m.added_at)}</td>
                      <td className="gr-table-actions">
                        <Kebab label={`Actions for ${m.email}`} items={[
                          { label: 'Copy address', onSelect: () => copy(m.email) },
                          { label: 'Take off this list', danger: true, hidden: !canEdit, onSelect: () => setRemoving(m) },
                        ]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {meta.last_page > 1 ? (
            <div className="gr-pager">
              <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <span className="gr-hint">Page {meta.page} of {meta.last_page}, {meta.total.toLocaleString()} people</span>
              <Button disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          ) : null}
        </div>
      </Card>
      </section>

      {adding !== null ? (
        <Dialog
          title="Add people to this list"
          description="People already on your audience. A new address joins through an import, which records how they agreed to hear from you."
          onClose={() => setAdding(null)}
          footer={
            <>
              <Button onClick={() => setAdding(null)}>Close</Button>
              <Button tone="primary" disabled={adding.trim() === ''} onClick={add}>Add</Button>
            </>
          }
        >
          <div className="gr-stack">
            <Field label="Email addresses" hint="One per line, or separated by commas.">
              {(id) => <textarea id={id} className={INPUT} rows={5} value={adding} onChange={(e) => setAdding(e.target.value)} />}
            </Field>
            {notFound.length > 0 ? (
              <div className="gr-warning" role="status">
                <p>
                  {notFound.length === 1 ? 'This address is not on your audience, or has unsubscribed' : 'These addresses are not on your audience, or have unsubscribed'}:{' '}
                  {notFound.join(', ')}.
                </p>
                {onImport ? <Button onClick={onImport}>Import them, with their consent</Button> : <p>Add them through Audience &gt; Import, which records their consent.</p>}
              </div>
            ) : null}
          </div>
        </Dialog>
      ) : null}

      {removing ? (
        <Dialog
          title={`Take ${removing.email} off this list?`}
          description="They stay subscribed and keep getting newsletters sent to everyone. Only this list stops including them."
          onClose={() => setRemoving(null)}
          footer={
            <>
              <Button onClick={() => setRemoving(null)}>Keep them</Button>
              <Button tone="danger" onClick={() => remove(removing)}>Take off the list</Button>
            </>
          }
        >
          <p className="gr-hint">Added {day(removing.added_at)}.</p>
        </Dialog>
      ) : null}
    </div>
  );
}
