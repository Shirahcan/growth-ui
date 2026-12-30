import { useEffect, useState } from 'react';
import type { BlogAuthor, BlogCtaKind } from '../blog/types';
import { useGrowth } from '../GrowthProvider';
import { copyText } from '../ui/primitives';
import { refusalOf, useEveryday, usePlace, useRead } from './host';
import { Acts, Bones, Card, Chips, Dots, Go, Mid, NotLoaded, Numbers, Pill, Press, Row, Rows, Say, Win } from './parts';
import { clock, count, day, number, when } from './words';

export interface PostOnTheBlog {
  uuid: string;
  title: string;
  status: 'draft' | 'scheduled' | 'published' | 'unpublished';
  since: string | null;
  off_since: string | null;
  address: string | null;
  changed: boolean;
  fields_version: number;
  author: { id: number | null; name: string | null };
  subject: { id: number; name: string } | null;
  offer: { kind: BlogCtaKind | null; ref: string | null };
  did: { people: number; to_the_end: number; asked: number; clients: number | null };
  true: {
    old: string | null;
    numbers: number;
    dates: number;
    sources: { label: string; url: string }[];
    links: number;
    links_looked_at: string | null;
    links_broken: { url: string; moved_to: string | null }[];
  };
  led_by: { posts: number; newsletters: number };
  newest: { uuid: string; title: string } | null;
}

/** What stands at the end of a post, in the words of the person who chooses it. */
export const OFFERS: Record<BlogCtaKind, string> = { none: 'Nothing', service: 'One of our services', booking: 'Ask a consultant', subscribe: 'Get our news' };

type Asking = 'off' | 'author' | 'subject' | 'offer' | null;

/** One post that readers can see, or that was taken off: how it does, whether it is still true, and changing it. */
export function PostPage({ uuid }: { uuid: string }) {
  const { request, notify, onError, canEdit, words } = useGrowth();
  const { href, reader } = useEveryday();
  const { data, failed, again } = useRead<{ post: PostOnTheBlog }>(`everyday/posts/${encodeURIComponent(uuid)}`);
  const [asking, setAsking] = useState<Asking>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<{ why: string; checks: string[] } | null>(null);
  const p = data?.post ?? null;
  const live = p?.status === 'published';
  const off = p?.status === 'unpublished';
  usePlace(p?.title || 'A post', p ? (live ? `On the blog${p.since ? ` since ${day(p.since)}` : ''}` : off ? 'Taken off the blog' : 'Not on the blog yet') : undefined, { label: 'Written', href: href('written') });

  if (p === null) return <Mid>{failed ? <NotLoaded what="The post" says="It is safe, and readers see it as before." again={again} /> : <Bones what="the post" cards={2} />}</Mid>;
  if (!live && !off) return <Mid><Card title="It is not on the blog yet" says="Go on writing it. How it does stands here once people can read it."><Acts><Go look="go" to={href('post', uuid)}>Go on with it</Go></Acts></Card></Mid>;

  async function publish(done: string) {
    setBusy(true);
    setRefused(null);
    try {
      await request('POST', `blog/posts/${uuid}/publish`, {});
      notify(done);
      again();
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused({ why, checks: (e as { response?: { data?: { errors?: { readiness?: string[] } } } }).response?.data?.errors?.readiness ?? [] });
    } finally {
      setBusy(false);
    }
  }
  const copy = (text: string, done: string) => void copyText(text).then((ok) => (ok ? notify(done) : onError(new Error('This browser did not let me copy it. Mark it and copy it by hand.'))));

  const t = p.true;
  const quoted = t.numbers + t.dates;

  return (
    <>
      <div className="ge-two">
        <div className="ge-stack">
          {off ? (
            <Card title="Nobody can read it now" says={`It was taken off${p.off_since ? ` ${when(p.off_since)}` : ''}. Everything in it is kept.`}>
              {canEdit ? <Acts><Press look="go" busy={busy} onClick={() => void publish('It is on the blog again.')}>Put it back on the blog</Press><Go look="text" to={href('post', uuid)}>Change the words first</Go></Acts> : null}
              {refused ? <NotReady {...refused} /> : null}
            </Card>
          ) : null}
          <Card title="How it does" says={p.since ? `Since ${day(p.since)}` : undefined}>
            <Numbers items={[
              { n: p.did.people, says: p.did.people === 1 ? 'person read it' : 'people read it' },
              { n: p.did.to_the_end, says: 'stayed to read' },
              { n: p.did.asked, says: 'asked for our news' },
              { n: p.did.clients, says: p.did.clients === 1 ? 'became a client' : 'became clients' },
            ]} />
            {p.did.clients === null ? <p className="ge-sub">Who became a client could not be read just now.</p> : null}
            <Acts><Go to={href('post_results', uuid)}>See more</Go>{live ? <Go to={href('post_share', uuid)}>Share it</Go> : null}</Acts>
          </Card>
          {live ? (
            <Card title="Is it still true?" says={t.old ? undefined : quoted > 0 ? 'Every number is compared with its official page each morning.' : undefined}>
              <Rows>
                {t.old ? (
                  <Row wide name="Something in it is old" says={t.old} pill={<Pill tone="act">Old</Pill>}><Go look="go" to={href('post_old', uuid)}>Look at it</Go></Row>
                ) : quoted > 0 ? (
                  <Row name={count(quoted, 'number', 'numbers')} says={t.sources.length ? `As on ${t.sources.map((s) => s.label || hostOf(s.url)).slice(0, 2).join(' and ')}` : 'Nothing has changed'}><Pill tone="good">Good</Pill></Row>
                ) : (
                  <Row name="No number in it is watched" says={`When ${words.assistant} writes a post, each number brings its official page along. In your own, add them under Check.`} />
                )}
                {t.links_broken.map((l) => <Row key={l.url} name={l.moved_to ? 'A link has moved' : 'A link does not open'} says={<span className="ge-any">{l.moved_to ? `${l.url} is now ${l.moved_to}` : l.url}</span>} pill={<Pill tone="act">To change</Pill>}>{canEdit ? <Go look="text" to={href('post', uuid)}>Change it</Go> : null}</Row>)}
                {t.links > t.links_broken.length ? <Row name={count(t.links - t.links_broken.length, 'link', 'links')} says={`${t.links_broken.length ? 'Open' : 'All open'}${t.links_looked_at ? `. Tried ${when(t.links_looked_at)}, ${clock(t.links_looked_at)}` : ''}`}><Pill tone="good">Good</Pill></Row> : null}
              </Rows>
            </Card>
          ) : null}
        </div>
        <div className="ge-stack">
          <Card title="Change it" says={live ? 'Readers see the old words until you put the new ones on the blog.' : undefined}>
            {live && p.changed ? <Say title="It was changed, and readers do not see that yet">Read it once more, then put it on the blog.</Say> : null}
            <Acts>
              {canEdit ? <Go look={live && !p.changed ? 'go' : 'line'} to={href('post', uuid)}>Change the words</Go> : null}
              {canEdit && live && p.changed ? <Press look="go" busy={busy} onClick={() => void publish('The blog has the new words.')}>Put the new words on the blog</Press> : null}
              <Go look="text" to={href('post_earlier', uuid)}>Earlier words</Go>
            </Acts>
            {live && refused ? <NotReady {...refused} /> : null}
          </Card>
          <Card title="What stands with it">
            <Rows>
              <Row name={p.author.name || 'Nobody is named'} says="Who wrote it">{canEdit ? <Press look="text" aria-label="Change who wrote it" onClick={() => setAsking('author')}>Change</Press> : null}</Row>
              <Row name={p.subject?.name ?? 'None yet'} says="Its subject">{canEdit ? <Press look="text" aria-label="Change its subject" onClick={() => setAsking('subject')}>Change</Press> : null}</Row>
              <Row name={OFFERS[p.offer.kind ?? 'none']} says="What we offer at the end">{canEdit ? <Press look="text" aria-label="Change what we offer at the end" onClick={() => setAsking('offer')}>Change</Press> : null}</Row>
            </Rows>
            <Acts>
              {live && p.address ? <a className="ge-text" href={p.address} target="_blank" rel="noopener noreferrer">Read it as a reader</a> : null}
              <Dots about={p.title} items={[
                { label: 'See it as a reader', hidden: !reader || live, act: () => reader?.({ kind: 'post', uuid, title: p.title }) },
                { label: 'Copy its address', hidden: !p.address, act: () => copy(p.address!, 'Its address is copied.') },
                { label: 'Copy its number', act: () => copy(uuid, 'Its number is copied.') },
                { label: 'Keep it as a template', to: href('template_from', uuid), hidden: !canEdit },
                { label: 'Take it off the blog', red: true, hidden: !canEdit || !live, act: () => setAsking('off') },
              ]} />
            </Acts>
          </Card>
        </div>
      </div>
      {asking === 'off' ? <TakeOff post={p} onClose={() => setAsking(null)} onDone={() => { setAsking(null); again(); }} /> : null}
      {asking === 'author' || asking === 'subject' || asking === 'offer' ? <Change what={asking} post={p} onClose={() => setAsking(null)} onDone={() => { setAsking(null); again(); }} /> : null}
    </>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Why it does not go on the blog yet, thing by thing. */
function NotReady({ why, checks }: { why: string; checks: string[] }) {
  return <Say tone="warn" title={checks.length ? 'It cannot go on the blog yet' : why}>{checks.length ? <ul className="ge-list">{checks.map((c) => <li key={c}>{c}</li>)}</ul> : null}</Say>;
}

type Lead = 'newest' | 'blog' | 'nowhere';

/** The same question, asked from a list: who read it and what leads to it is read first. */
export function TakeOffOf({ uuid, onClose, onDone }: { uuid: string; onClose: () => void; onDone: () => void }) {
  const { data, failed, again } = useRead<{ post: PostOnTheBlog }>(`everyday/posts/${encodeURIComponent(uuid)}`);
  if (data !== null) return <TakeOff post={data.post} onClose={onClose} onDone={onDone} />;

  return <Win title="Take it off the blog?" onClose={onClose} acts={<Press look="text" onClick={onClose}>Leave it</Press>}>{failed ? <Say tone="warn">I could not read who still finds it. <Press look="text" onClick={again}>Try again</Press></Say> : <Bones what="who still finds it" />}</Win>;
}

function TakeOff({ post, onClose, onDone }: { post: PostOnTheBlog; onClose: () => void; onDone: () => void }) {
  const { request, notify, onError } = useGrowth();
  const [lead, setLead] = useState<Lead>(post.newest ? 'newest' : 'blog');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const { posts, newsletters } = post.led_by;
  const led = [posts > 0 ? count(posts, 'other post', 'other posts') : null, newsletters > 0 ? count(newsletters, 'newsletter', 'newsletters') : null].filter((x): x is string => x !== null).join(' and ');

  async function take() {
    setBusy(true);
    setRefused(null);
    try {
      await request('POST', `everyday/posts/${post.uuid}/off`, { lead });
      notify('It is off the blog. You find it under Written, and can put it back.');
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why) setRefused(why);
      else onError(e);
      setBusy(false);
    }
  }

  return (
    <Win
      title="Take it off the blog?"
      says={`${post.did.people > 0 ? `${count(post.did.people, 'person', 'people')} read it${post.since ? ` since ${day(post.since)}` : ''}.` : 'Nobody has read it yet.'}${led ? ` ${led.charAt(0).toUpperCase()}${led.slice(1)} ${posts + newsletters === 1 ? 'leads' : 'lead'} to it.` : ''}`}
      onClose={onClose}
      acts={<><Press look="danger" busy={busy} onClick={() => void take()}>Take it off</Press><Press look="text" onClick={onClose}>Leave it</Press></>}
    >
      <p className="ge-label">Where should its address lead?</p>
      <Chips label="Where should its address lead?" value={lead} onChange={setLead} options={[
        ...(post.newest ? [{ value: 'newest' as const, label: 'To another post about it' }] : []),
        { value: 'blog' as const, label: 'To the blog' },
        { value: 'nowhere' as const, label: 'Nowhere' },
      ]} />
      {lead === 'newest' && post.newest ? <p className="ge-sub">“{post.newest.title}”</p> : null}
      {lead === 'nowhere' ? <p className="ge-sub">Who follows a link to it reads that the page is not there.</p> : null}
      <Say>It stays here, and you can put it back. What was said is kept.</Say>
      {refused ? <Say tone="warn">{refused}</Say> : null}
    </Win>
  );
}

const ASKS = {
  author: { title: 'Who wrote it?', says: 'The name stands above the post, with a page of its own.', field: 'author_id' },
  subject: { title: 'What is it about?', says: 'Readers find it under this subject on the blog.', field: 'category_id' },
  offer: { title: 'What do we offer at the end?', says: 'One thing somebody can do after reading.', field: 'cta_kind' },
} as const;

/** One thing that stands with the post. Readers see it once the changed post is on the blog. */
function Change({ what, post, onClose, onDone }: { what: 'author' | 'subject' | 'offer'; post: PostOnTheBlog; onClose: () => void; onDone: () => void }) {
  const { request, notify, onError } = useGrowth();
  const { href } = useEveryday();
  const authors = useRead<{ authors: BlogAuthor[] }>(what === 'author' ? 'blog/authors' : null);
  const subjects = useRead<{ categories: { id: number; name: string; is_active?: boolean }[] }>(what === 'subject' ? 'blog/categories' : null);
  const had = what === 'author' ? post.author.id : what === 'subject' ? post.subject?.id ?? null : post.offer.kind ?? 'none';
  const [taken, setTaken] = useState<string | null>(had === null ? null : String(had));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const read = what === 'author' ? authors : subjects;

  const options: { value: string; label: string }[] | null = what === 'offer'
    // A service needs its name too: that is chosen in the post itself.
    ? (['booking', 'subscribe', 'none', ...(had === 'service' ? ['service'] : [])] as BlogCtaKind[]).map((k) => ({ value: k, label: OFFERS[k] }))
    : what === 'author'
      ? authors.data?.authors.filter((a) => !(a as { archived_at?: string | null }).archived_at).map((a) => ({ value: String(a.id), label: a.name })) ?? null
      : subjects.data?.categories.filter((c) => c.is_active !== false || c.id === had).map((c) => ({ value: String(c.id), label: c.name })) ?? null;

  async function keep() {
    if (taken === null) return;
    setBusy(true);
    setRefused(null);
    try {
      await request('PUT', `blog/posts/${post.uuid}`, { [ASKS[what].field]: what === 'offer' ? taken : Number(taken), if_fields_version: post.fields_version });
      notify(post.status === 'published' ? 'Kept. Readers see it once you put the change on the blog.' : 'Kept.');
      onDone();
    } catch (e) {
      const why = refusalOf(e);
      if (why) setRefused(why);
      else onError(e);
      setBusy(false);
    }
  }

  return (
    <Win title={ASKS[what].title} says={ASKS[what].says} onClose={onClose} acts={<>
      <Press look="go" busy={busy} disabled={taken === null || taken === String(had)} onClick={() => void keep()}>Keep it</Press>
      <Press look="text" onClick={onClose}>Go back</Press>
    </>}>
      {options === null ? (read.failed ? <Say tone="warn">The list did not load. <Press look="text" onClick={read.again}>Try again</Press></Say> : <Bones what="the list" />)
        : options.length === 0 ? <><Say>There is nothing to choose from yet.</Say><Acts><Go look="text" to={href(what === 'author' ? 'authors' : 'subjects')}>Add one</Go></Acts></>
          : <div className="ge-choose"><Chips label={ASKS[what].title} value={taken} options={options} onChange={setTaken} /></div>}
      {refused ? <Say tone="warn">{refused}</Say> : null}
    </Win>
  );
}

/** A post's earlier words: every version that was on the blog or was put aside, and bringing one back into the post. */
interface Changes { changes: { uid: string; label: string; how: 'added' | 'changed' | 'removed' }[]; total: number }
interface Version { id: string; kind: string; title: string | null; elements: number; changes: Changes | null; by_name: string | null; created_at: string | null; current: boolean }

const KEPT: Record<string, string> = { published: 'Put on the blog', before_discard: 'What was thrown away', before_restore: 'What stood there before earlier words came back' };

const HOWS = { added: 'New', changed: 'Written anew', removed: 'Taken out' } as const;

export function EarlierWords({ uuid }: { uuid: string }) {
  const { request, notify, onError, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const { data, failed, again } = useRead<{ versions: Version[]; keep: number }>(`blog/posts/${encodeURIComponent(uuid)}/versions`);
  const [{ title, seen }, setPost] = useState({ title: '', seen: true });
  const [bring, setBring] = useState<Version | null>(null);
  const [look, setLook] = useState<Version | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    request<{ data?: { post: { title: string; status?: string } } }>('GET', `blog/posts/${encodeURIComponent(uuid)}`).then((b) => { if (live) setPost({ title: b.data?.post.title ?? '', seen: b.data?.post.status !== 'draft' && b.data?.post.status !== 'scheduled' }); }).catch(() => undefined);

    return () => {
      live = false;
    };
  }, [request, uuid]);
  usePlace('Earlier words', title || undefined, { label: 'The post', href: href(seen ? 'post_live' : 'post', uuid) });

  if (data === null) return <Mid>{failed ? <NotLoaded what="The earlier words" says="They are safe with us." again={again} /> : <Bones what="the earlier words" />}</Mid>;

  async function restore() {
    if (bring === null) return;
    setBusy(true);
    setRefused(null);
    try {
      const doc = await request<{ data: { revision: string } }>('GET', `blog/posts/${uuid}/document`);
      await request('POST', `blog/posts/${uuid}/versions/${bring.id}/restore`, { revision: doc.data.revision });
      notify('They are back in the post. Read it, then put it on the blog.');
      go(href('post', uuid));
    } catch (e) {
      const why = refusalOf(e);
      if (why) setRefused(why);
      else onError(e);
      setBusy(false);
    }
  }

  return (
    <Mid>
      <Card>
        {data.versions.length === 0 ? <><h2 className="ge-h">Nothing earlier yet</h2><p className="ge-sub">Each time the post goes on the blog, its words are kept here.</p></> : (
          <Rows label="Earlier words">
            {data.versions.map((v) => (
              <Row key={v.id} name={v.created_at ? `${when(v.created_at).replace(/^./, (c) => c.toUpperCase())}, ${clock(v.created_at)}${v.by_name ? `, ${v.by_name}` : ''}` : 'Before days were kept'} says={KEPT[v.kind] ?? 'Kept'} pill={v.current ? <Pill tone="good">Now</Pill> : undefined}>
                <Dots about={`the words${v.created_at ? ` of ${when(v.created_at)}, ${clock(v.created_at)}` : ''}`} items={[
                  { label: 'See it beside today', hidden: v.current, to: href('post_beside', `${uuid}|${v.id}`) },
                  { label: 'What changed then', hidden: !v.changes || v.changes.total === 0, act: () => setLook(v) },
                  { label: 'Bring these back', hidden: !canEdit || v.current, act: () => { setRefused(null); setBring(v); } },
                ]} />
              </Row>
            ))}
          </Rows>
        )}
      </Card>
      {data.versions.length > 0 ? <Say>The last {number(data.keep)} are kept.</Say> : null}
      {look?.changes ? (
        <Win title="What changed" says={`${count(look.changes.total, 'part', 'parts')}, compared with the words before.`} onClose={() => setLook(null)} acts={<Press look="go" onClick={() => setLook(null)}>Good</Press>}>
          <Rows label="What changed">{look.changes.changes.map((c) => <Row key={`${c.uid}-${c.how}`} name={HOWS[c.how]} says={c.label} />)}</Rows>
          {look.changes.total > look.changes.changes.length ? <p className="ge-sub">And {number(look.changes.total - look.changes.changes.length)} more.</p> : null}
        </Win>
      ) : null}
      {bring ? (
        <Win title="Bring these words back?" says="They go into the post, and readers still see what is on the blog. What stands in the post now is kept here too." onClose={() => setBring(null)} acts={<>
          <Press look="go" busy={busy} onClick={() => void restore()}>Bring them back</Press>
          <Press look="text" onClick={() => setBring(null)}>Go back</Press>
        </>}>{refused ? <Say tone="warn">{refused}</Say> : null}</Win>
      ) : null}
    </Mid>
  );
}
