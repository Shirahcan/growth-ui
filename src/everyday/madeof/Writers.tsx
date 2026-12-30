import { useState } from 'react';
import { SharePicturePicker, type PicturePickerCopy } from '../../blog/share/SharePicturePicker';
import type { BlogAuthor, BlogCategory } from '../../blog/types';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace, useRead } from '../host';
import { useCopy, usePress } from '../people/Windows';
import { Acts, Bones, Card, Dots, Field, FIELD, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say, Win } from '../parts';
import { count, number } from '../words';
import { useBackToMadeOf } from './MadeOf';

const PICTURE = (what: string): PicturePickerCopy => ({
  title: 'Choose a picture',
  description: what,
  noneUsable: 'None of our pictures can be shown to readers yet.',
  someHidden: (n) => `${count(n, 'picture is', 'pictures are')} left out: readers could not open ${n === 1 ? 'it' : 'them'}.`,
  uploadNotUsable: 'It is kept with our pictures, but readers could not open it, so I did not take it.',
});

/** A picture of ours: from the library, or by its address where there is no library. */
export function PictureField({ label, url, alt, what, onTake }: { label: string; url: string | null; alt?: string | null; what: string; onTake: (picture: { url: string | null; alt: string | null }) => void }) {
  const pictures = useEveryday().madeOf?.pictures;
  const { canEdit } = useGrowth();
  const [choosing, setChoosing] = useState(false);
  if (!pictures) {
    return <Field label={label} hint="An address that begins with https">{(id) => <input id={id} type="url" className={FIELD} maxLength={500} disabled={!canEdit} value={url ?? ''} onChange={(e) => onTake({ url: e.target.value || null, alt: alt ?? null })} />}</Field>;
  }

  return (
    <div className="ge-field-of" role="group" aria-label={label}>
      <div className="ge-label">{label}</div>
      <div className="ge-picture">
        {/* eslint-disable-next-line @next/next/no-img-element -- a shared package drawn in any product; next/image is the product's */}
        {url ? <img src={url} alt={alt ?? ''} /> : null}
        <Press disabled={!canEdit} onClick={() => setChoosing(true)}>{url ? 'Choose another picture' : 'Choose a picture'}</Press>
        {url && canEdit ? <Press look="text" onClick={() => onTake({ url: null, alt: null })}>Take it out</Press> : null}
      </div>
      {choosing ? <SharePicturePicker source={pictures} current={url ?? ''} copy={PICTURE(what)} onClose={() => setChoosing(false)} onChoose={(p) => { setChoosing(false); onTake({ url: p.url, alt: p.alt ?? null }); }} /> : null}
    </div>
  );
}

const has = (a: BlogAuthor): string => {
  const parts = [a.photo_url ? 'A photo' : null, a.bio ? (a.photo_url ? 'some lines' : 'Some lines') : null].filter(Boolean).join(' and ');

  return [count(a.posts, 'post', 'posts'), a.role_line, parts || null, a.is_default ? 'New posts begin with this name' : null].filter(Boolean).join('. ');
};

const FIRST = 8;

/** The names under our posts. */
export function AuthorsPage() {
  const { canEdit, request, notify } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ authors: BlogAuthor[] }>('blog/authors');
  const [all, setAll] = useState(false);
  const [giving, setGiving] = useState<BlogAuthor | null>(null);
  const copy = useCopy();
  const { press } = usePress();
  usePlace('Who writes', 'Names under our posts', useBackToMadeOf());
  if (data === null) return failed ? <NotLoaded what="Who writes" again={again} /> : <Mid><Bones what="who writes" /></Mid>;
  const rows = [...data.authors].sort((a, b) => Number(a.archived) - Number(b.archived) || b.posts - a.posts || a.name.localeCompare(b.name));
  const put = (a: BlogAuthor, body: Record<string, unknown>, done: string) => press(async () => {
    await request('PUT', `blog/authors/${a.id}`, body);
    notify(done);
    again();
  });

  return (
    <Mid>
      <Card>
        {rows.length === 0 ? <Say>Nobody yet. Until then a post has no name under it.</Say> : null}
        <Rows label="Who writes">
          {(all ? rows : rows.slice(0, FIRST)).map((a) => (
            <Row key={a.id} name={a.name} says={has(a)} pill={a.archived ? <Pill>Not offered</Pill> : null}>
              {canEdit ? <Go look="text" to={href('author', String(a.id))}>Change<span className="ge-hidden">: {a.name}</span></Go> : null}
              <Dots about={a.name} items={[
                { label: 'New posts begin with this name', hidden: !canEdit || a.is_default || a.archived, act: () => void put(a, { is_default: true }, `New posts begin with ${a.name}.`) },
                { label: 'Copy the name', act: () => void copy(a.name, 'The name is copied.') },
                { label: a.archived ? 'Offer it again' : 'Do not offer it for new posts', hidden: !canEdit, act: () => void put(a, { archived: !a.archived }, a.archived ? 'It is offered again.' : 'Nobody can choose it now. Its posts keep it.') },
                { label: 'Delete it', red: true, hidden: !canEdit, act: () => setGiving(a) },
              ]} />
            </Row>
          ))}
        </Rows>
        <Acts>
          {canEdit ? <Go look="go" to={href('author', 'new')}>Add somebody</Go> : null}
          {!all && rows.length > FIRST ? <Press look="text" onClick={() => setAll(true)}>Show all {number(rows.length)}</Press> : null}
        </Acts>
      </Card>
      {giving ? <GiveAway kind="authors" one={giving} others={data.authors.filter((a) => a.id !== giving.id && !a.archived)} onClose={() => setGiving(null)} onDone={() => { setGiving(null); again(); }} /> : null}
    </Mid>
  );
}

/** Deletes a name or a subject; the posts that have it get another one first. */
function GiveAway({ kind, one, others, onClose, onDone }: { kind: 'authors' | 'subjects'; one: { id: number; name: string; posts?: number }; others: { id: number; name: string }[]; onClose: () => void; onDone: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();
  const [to, setTo] = useState('');
  const posts = one.posts ?? 0;
  const who = kind === 'authors';

  return (
    <Win
      title={`Delete ${one.name}?`}
      says={posts === 0 ? 'No post has it.' : `${count(posts, 'post has it and needs', 'posts have it and need')} another one. ${who ? '' : 'Links to its own page do not lead anywhere then.'}`}
      onClose={onClose}
      acts={
        <>
          <Press look="danger" busy={busy} disabled={posts > 0 && to === ''} onClick={() => void press(async () => {
            const base = who ? 'blog/authors' : 'blog/categories';
            if (posts > 0) await request('POST', `everyday/${kind}/${one.id}/give`, { to: Number(to) });
            else await request('DELETE', `${base}/${one.id}`);
            notify('It is deleted.');
            onDone();
          })}>Delete it</Press>
          <Press look="text" onClick={onClose}>Keep it</Press>
        </>
      }
    >
      {posts > 0 ? (
        <Field label={who ? 'Who gets the posts' : 'Which subject they get'} need refused={refused} hint={others.length === 0 ? 'There is no other one yet. Add one first.' : undefined}>
          {(id) => <select id={id} className={FIELD} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose one</option>{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}
        </Field>
      ) : refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
    </Win>
  );
}

export function AuthorPage({ id }: { id: string }) {
  const { href, go } = useEveryday();
  const { data, failed, again } = useRead<{ authors: BlogAuthor[] }>('blog/authors');
  const one = data?.authors.find((a) => String(a.id) === id) ?? null;
  const [deleting, setDeleting] = useState(false);
  const back = { label: 'Who writes', href: href('authors') };
  usePlace(one?.name ?? 'Somebody who writes', one ? count(one.posts, 'post', 'posts') : undefined, back);
  if (id === 'new') return <Mid><AuthorForm one={null} /></Mid>;
  if (data === null) return failed ? <NotLoaded what="It" again={again} /> : <Mid><Bones what="who writes" /></Mid>;
  if (one === null) return <Mid><Card title="This name is not here any more" says="Somebody may have deleted it."><Acts><Go look="go" to={back.href}>Who writes</Go></Acts></Card></Mid>;

  return (
    <Mid>
      <AuthorForm key={one.id} one={one} onDelete={() => setDeleting(true)} />
      {deleting ? <GiveAway kind="authors" one={one} others={data.authors.filter((a) => a.id !== one.id && !a.archived)} onClose={() => setDeleting(false)} onDone={() => go(back.href)} /> : null}
    </Mid>
  );
}

function AuthorForm({ one, onDelete }: { one: BlogAuthor | null; onDelete?: () => void }) {
  const { request, notify, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const { busy, refused, press } = usePress();
  const [d, setD] = useState({ name: one?.name ?? '', bio: one?.bio ?? '', role_line: one?.role_line ?? '', photo_url: one?.photo_url ?? null, photo_alt: one?.photo_alt ?? null, profile_url: one?.profile_url ?? '' });
  const set = (patch: Partial<typeof d>) => setD((was) => ({ ...was, ...patch }));

  return (
    <section className="ge-card">
      <Field label="Name" need>{(id) => <input id={id} className={FIELD} maxLength={120} value={d.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="Two lines about them">{(id) => <textarea id={id} className={FIELD} rows={3} maxLength={1000} value={d.bio} onChange={(e) => set({ bio: e.target.value })} />}</Field>
      <Field label="What stands under the name" hint="A licence number, if they have one. For example: RCIC, licence R512345">{(id) => <input id={id} className={FIELD} maxLength={160} value={d.role_line} onChange={(e) => set({ role_line: e.target.value })} />}</Field>
      <PictureField label="Photo" url={d.photo_url} alt={d.photo_alt} what="It stands beside the name on every post. A square one looks best." onTake={(p) => set({ photo_url: p.url, photo_alt: p.alt })} />
      {d.photo_url ? <Field label="What the photo shows" hint="Read aloud to readers who cannot see it">{(id) => <input id={id} className={FIELD} maxLength={200} value={d.photo_alt ?? ''} onChange={(e) => set({ photo_alt: e.target.value })} />}</Field> : null}
      <Field label="Their own page elsewhere" hint="LinkedIn, or the register that shows their licence">{(id) => <input id={id} type="url" className={FIELD} maxLength={500} value={d.profile_url} onChange={(e) => set({ profile_url: e.target.value })} />}</Field>
      {one && one.posts > 0 ? <Say>{one.posts === 1 ? 'The post with this name shows' : `All ${number(one.posts)} posts with this name show`} the change at once.</Say> : null}
      {refused ? <p className="ge-refused" role="alert">{refused}</p> : null}
      <Acts>
        <Press look="go" busy={busy} disabled={!canEdit || d.name.trim() === ''} onClick={() => void press(async () => {
          await request(one ? 'PUT' : 'POST', one ? `blog/authors/${one.id}` : 'blog/authors', d);
          notify('It is kept.');
          go(href('authors'));
        })}>Keep it</Press>
        {one && onDelete && canEdit ? <Press look="text" onClick={onDelete}>{one.posts > 0 ? 'Delete it, and give the posts to somebody else' : 'Delete it'}</Press> : null}
      </Acts>
    </section>
  );
}

/** How readers find their way in the blog. */
export function SubjectsPage() {
  const { canEdit, request, notify } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ categories: BlogCategory[] }>('blog/categories');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<{ what: 'change' | 'delete'; one: BlogCategory | null } | null>(null);
  const copy = useCopy();
  const { press } = usePress();
  usePlace('Subjects of the blog', 'How readers find their way. What people choose to hear about by email is in Settings', useBackToMadeOf());
  if (data === null) return failed ? <NotLoaded what="The subjects" again={again} /> : <Mid><Bones what="the subjects" /></Mid>;
  const rows = [...data.categories].sort((a, b) => Number(b.is_active) - Number(a.is_active) || (b.posts ?? 0) - (a.posts ?? 0) || a.name.localeCompare(b.name));
  const close = () => setOpen(null);
  const done = () => {
    close();
    again();
  };

  return (
    <Mid>
      <Card>
        {rows.length === 0 ? <Say>None yet. Until then readers see all posts in one row.</Say> : null}
        <Rows label="Subjects">
          {(all ? rows : rows.slice(0, FIRST)).map((c) => (
            <Row key={c.id} name={c.name} says={[count(c.posts ?? 0, 'post', 'posts'), c.description].filter(Boolean).join('. ')} pill={c.is_active ? null : <Pill>Not shown</Pill>}>
              {canEdit ? <Press look="text" onClick={() => setOpen({ what: 'change', one: c })}>Change<span className="ge-hidden">: {c.name}</span></Press> : null}
              <Dots about={c.name} items={[
                { label: 'Copy the name', act: () => void copy(c.name, 'The name is copied.') },
                { label: 'What we offer in its posts', to: href('offers') },
                { label: c.is_active ? 'Do not show it for now' : 'Show it again', hidden: !canEdit, act: () => void press(async () => {
                  await request('PUT', `blog/categories/${c.id}`, { is_active: !c.is_active });
                  notify(c.is_active ? 'Readers do not see it now. Its posts stay on the blog.' : 'Readers see it again.');
                  again();
                }) },
                { label: 'Delete it', red: true, hidden: !canEdit, act: () => setOpen({ what: 'delete', one: c }) },
              ]} />
            </Row>
          ))}
        </Rows>
        <Acts>
          {canEdit ? <Press look="go" onClick={() => setOpen({ what: 'change', one: null })}>Add a subject</Press> : null}
          {!all && rows.length > FIRST ? <Press look="text" onClick={() => setAll(true)}>Show all {number(rows.length)}</Press> : null}
        </Acts>
      </Card>
      {open?.what === 'change' ? <SubjectWin one={open.one} onClose={close} onDone={done} onDelete={() => setOpen({ what: 'delete', one: open.one })} /> : null}
      {open?.what === 'delete' && open.one ? <GiveAway kind="subjects" one={open.one} others={data.categories.filter((c) => c.id !== open.one?.id && c.is_active)} onClose={close} onDone={done} /> : null}
    </Mid>
  );
}

const slugOf = (name: string): string => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

function SubjectWin({ one, onClose, onDone, onDelete }: { one: BlogCategory | null; onClose: () => void; onDone: () => void; onDelete: () => void }) {
  const { request, notify } = useGrowth();
  const { busy, refused, press } = usePress();
  const [name, setName] = useState(one?.name ?? '');
  const [line, setLine] = useState(one?.description ?? '');
  const posts = one?.posts ?? 0;

  return (
    <Win title="A subject" onClose={onClose} acts={
      <>
        <Press look="go" busy={busy} disabled={slugOf(name) === ''} onClick={() => void press(async () => {
          const body = { name: name.trim(), description: line.trim() || null };
          await request(one ? 'PUT' : 'POST', one ? `blog/categories/${one.id}` : 'blog/categories', one ? body : { ...body, slug: slugOf(name) });
          notify('It is kept.');
          onDone();
        })}>Keep it</Press>
        {one ? <Press look="text" onClick={onDelete}>{posts > 0 ? `Delete it: ${count(posts, 'post needs', 'posts need')} another one` : 'Delete it'}</Press> : <Press look="text" onClick={onClose}>Go back</Press>}
      </>
    }>
      <Field label="Its name" need refused={refused}>{(id) => <input id={id} className={FIELD} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label="One line about it">{(id) => <input id={id} className={FIELD} maxLength={500} value={line} onChange={(e) => setLine(e.target.value)} />}</Field>
      {one ? <Say>Its page keeps its address, so older links go on working.</Say> : null}
    </Win>
  );
}
