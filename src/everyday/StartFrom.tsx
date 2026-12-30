import { useRef, useState } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import { useEveryday, usePlace, type FilesHost } from './host';
import { usePress } from './people/Windows';
import { Acts, Bones, Chips, Field, FIELD, Go, Mid, NotLoaded, Press, Say, Steps } from './parts';
import { useShelf } from './templates/pieces';

const tooLarge = (file: File | null, files: FilesHost): string | null =>
  file !== null && file.size > files.mostMb * 1024 * 1024 ? `That file is larger than ${files.mostMb} MB. Choose a smaller one.` : null;

/** A post from somebody's own file: its words are put into the parts of a page, and stay theirs. */
export function StartFromFile() {
  const { request, onError, notify } = useGrowth();
  const { href, go, files } = useEveryday();
  const [file, setFile] = useState<File | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  // Kept once: pressing again after a refusal never makes a second post, or keeps the file twice.
  const kept = useRef<{ of: File; id: string; name: string } | null>(null);
  const made = useRef<{ uuid: string; fields_version: number } | null>(null);
  const { busy, refused, press } = usePress();
  usePlace('A post', 'Step 2 of 2', { label: 'A post', href: href('start') });
  if (files === undefined) return <Mid><Say>Files cannot be read here yet. <Go look="text" to={href('from_template')}>Write it on a page</Go></Say></Mid>;

  const large = tooLarge(file, files);
  const put = () => press(async () => {
    if (file === null) return;
    if (kept.current?.of !== file) kept.current = { of: file, ...(await files.keep(file)) };
    made.current ??= unwrap(await request<Envelope<{ post: { uuid: string; fields_version: number } }>>('POST', 'blog/posts', { layout_key: files.template })).post;
    const { uuid, fields_version } = made.current;
    if (picture !== null) {
      try {
        const url = await files.picture(picture);
        await request('PUT', `blog/posts/${encodeURIComponent(uuid)}/document/fields/cover`, { value: { url }, revision: fields_version });
      } catch (e) {
        // The words matter more than the picture: it is said, and chosen again on the page.
        onError(e);
        notify('The page is there, without its picture. Choose the picture again there.');
      }
    }
    go(href('post_from_file', `${uuid}|${kept.current.id}|${kept.current.name}`));
  });

  return (
    <Mid>
      <section className="ge-card">
        <Steps at={2} of={2} />
        <h2 className="ge-h">Your file</h2>
        <p className="ge-sub">Your words stay as they are. I only put them into the parts of a page.</p>
        <Field label="The file" need refused={large ?? refused} hint={`Word, PDF or plain text, up to ${files.mostMb} MB`}>
          {(id) => <input id={id} type="file" accept={files.accept} className={`${FIELD} ge-file`} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
        </Field>
        <Field label="A picture for the top, if you have one">
          {(id) => <input id={id} type="file" accept="image/*" className={`${FIELD} ge-file`} onChange={(e) => setPicture(e.target.files?.[0] ?? null)} />}
        </Field>
        <Acts>
          <Press look="go" busy={busy} disabled={file === null || large !== null} onClick={() => void put()}>{busy ? 'One moment' : 'Put it on a page'}</Press>
          <Go look="text" to={href('start')}>Go back</Go>
        </Acts>
      </section>
    </Mid>
  );
}

/** The people a newsletter was begun for: one list, or one group whose people are found new each time. */
export interface ForWhom {
  pick: { type: 'list'; list: string; label: string } | { type: 'saved'; segment_uuid: string; label: string };
}

/** What a new newsletter is called and looks like. Who gets it is its first step after this, unless that is known already. */
export function StartNewsletter({ template, forWhom = null }: { template?: string | null; forWhom?: ForWhom | null }) {
  const { request } = useGrowth();
  const { href, go, files } = useEveryday();
  const shelf = useShelf();
  const [subject, setSubject] = useState('');
  const [kind, setKind] = useState<'regular' | 'alert'>('regular');
  const [picked, setPicked] = useState<string | null>(template ?? null);
  const [from, setFrom] = useState<'page' | 'file'>('page');
  const [file, setFile] = useState<File | null>(null);
  const kept = useRef<{ of: File; id: string; name: string } | null>(null);
  const made = useRef<string | null>(null);
  const { busy, refused, press } = usePress();
  usePlace('A newsletter', forWhom ? `For “${forWhom.pick.label}”` : undefined, { label: 'Write something', href: href('make') });
  if (shelf.rows === null) return <Mid>{shelf.failed ? <NotLoaded what="The templates" says="They are safe." again={shelf.again} /> : <Bones what="the templates" />}</Mid>;

  const looks = shelf.rows.filter((t) => t.kind === 'email');
  const look = looks.find((t) => t.key === picked) ?? looks[0] ?? null;
  const large = files ? tooLarge(file, files) : null;
  const ready = subject.trim() !== '' && look !== null && (from === 'page' || (file !== null && large === null));

  const begin = () => press(async () => {
    if (look === null) return;
    if (from === 'file' && files && file !== null && kept.current?.of !== file) kept.current = { of: file, ...(await files.keep(file)) };
    // Made once: what was refused after it is only tried again.
    const said = { kind, subject: subject.trim() };
    if (made.current === null) made.current = unwrap(await request<Envelope<{ campaign: { uuid: string } }>>('POST', 'campaigns', { ...said, layout_key: look.key })).campaign.uuid;
    // Never opened as if it were for these people while it is still for everybody.
    if (forWhom) await request('PUT', `campaigns/${encodeURIComponent(made.current)}`, { audience: null, target: { mode: 'specific', include: [forWhom.pick], exclude: [] } });
    go(from === 'file' && kept.current ? href('newsletter_from_file', `${made.current}|${kept.current.id}|${kept.current.name}`) : href('newsletter', made.current));
  });

  return (
    <Mid>
      <section className="ge-card">
        <h2 className="ge-h">A newsletter</h2>
        <Field label="Its subject" need refused={refused} hint="What people read before they open it. You can change it until it goes.">
          {(id) => <input id={id} className={FIELD} maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Your month in immigration" />}
        </Field>
        <p className="ge-label">What it is</p>
        <Chips label="What it is" value={kind} onChange={setKind} options={[{ value: 'regular', label: 'Our news' }, { value: 'alert', label: 'Something that cannot wait' }]} />
        <p className="ge-sub">{kind === 'alert' ? 'Only people who asked for every change get it, the same day.' : 'Nobody gets it more often than they chose.'}</p>
        {looks.length === 0 ? <Say tone="warn">There is no template for a newsletter. <Go look="text" to={href('template_new')}>Make one</Go></Say> : (
          <Field label="How it looks" need>
            {(id) => <select id={id} className={FIELD} value={look?.key ?? ''} onChange={(e) => setPicked(e.target.value)}>{looks.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}</select>}
          </Field>
        )}
        {files ? (
          <>
            <p className="ge-label">Its words</p>
            <Chips label="Its words" value={from} onChange={setFrom} options={[{ value: 'page', label: 'I write them on the page' }, { value: 'file', label: 'I have them in a file' }]} />
            {from === 'file' ? (
              <Field label="The file" need refused={large} hint={`Word, PDF or plain text, up to ${files.mostMb} MB. Your words stay as they are.`}>
                {(id) => <input id={id} type="file" accept={files.accept} className={`${FIELD} ge-file`} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
              </Field>
            ) : null}
          </>
        ) : null}
        <Acts>
          <Press look="go" busy={busy} disabled={!ready} onClick={() => void begin()}>{busy ? 'One moment' : 'Go on'}</Press>
          <Go look="text" to={href('make')}>Go back</Go>
        </Acts>
      </section>
    </Mid>
  );
}
