import { useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import { refusalOf, useEveryday, usePlace, useRead } from '../host';
import { LetterView } from '../newsletter/LetterView';
import type { Letter } from '../newsletter/types';
import { Acts, Bones, Card, Go, Mid, NotLoaded, Press, Row, Rows, Say } from '../parts';
import { clock, count, moment, quoted, when } from '../words';
import type { GoingPost } from './types';

/** The one email a post brings, as one person gets it, before anything has left. */
export function PostEmail({ uuid }: { uuid: string }) {
  const { request, onError, canEdit } = useGrowth();
  const { href, go } = useEveryday();
  const at = `everyday/posts/${encodeURIComponent(uuid)}/going`;
  const post = useRead<{ going: GoingPost }>(at);
  const { data, failed, again } = useRead<{ letter: Letter }>(`${at}/letter`);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const g = post.data?.going ?? null;
  const gone = g !== null && g.email.went !== null;
  usePlace(gone ? 'What they got' : 'What they get', g ? `${count(g.email.people, 'person', 'people')} who asked for every update` : undefined, { label: 'The post', href: href('post', uuid) });

  if (data === null || g === null) return <Mid>{failed || post.failed ? <NotLoaded what="The email" says="The post is safe, and nothing has left." again={() => { again(); post.again(); }} /> : <Bones what="the email" />}</Mid>;

  async function change() {
    setBusy(true);
    setRefused(null);
    try {
      const res = await request<Envelope<{ campaign: { uuid: string } }>>('POST', `everyday/posts/${uuid}/going/words`, {});
      go(href('newsletter', unwrap(res).campaign.uuid));
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
      setBusy(false);
    }
  }

  return (
    <Mid>
      <Card>
        <LetterView letter={data.letter} />
        {gone ? null : <p className="ge-sub">It says what the post says: change the post, and the email changes with it. Once you change its own words, it keeps those.</p>}
        {refused ? <Say tone="warn">{refused}</Say> : null}
        <Acts>
          <Go look="go" to={href(gone ? 'post_live' : 'post', uuid)}>Go back</Go>
          {canEdit && !gone ? <Press look="text" busy={busy} onClick={() => void change()}>Change these words</Press> : null}
        </Acts>
      </Card>
    </Mid>
  );
}

const html = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Right after it went on the blog: what became of its email, and where else to tell it. */
export function PostUp({ uuid }: { uuid: string }) {
  const { request, onError, canEdit } = useGrowth();
  const { href, reader } = useEveryday();
  const { data, failed, again } = useRead<{ going: GoingPost }>(`everyday/posts/${encodeURIComponent(uuid)}/going`);
  const [into, setInto] = useState<{ uuid: string; subject: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const g = data?.going ?? null;
  const live = g?.status === 'published';
  usePlace(live ? 'On the blog' : g?.status === 'scheduled' ? 'It has a day' : 'The post', g?.title || undefined, { label: 'Written', href: href('written') });

  if (g === null) return <Mid>{failed ? <NotLoaded what="The post" says="It is safe with us." again={again} /> : <Bones what="the post" cards={2} />}</Mid>;
  if (g.status === 'scheduled') return <Mid><DayCard g={g} /></Mid>;
  if (!live) return <Mid><Card title="It is not on the blog" says="Go on writing it, and put it on the blog when it is ready."><Acts><Go look="go" to={href('post', uuid)}>Go on with it</Go></Acts></Card></Mid>;

  const { went, people, uuid: mail } = g.email;
  const whom = count(people, 'person', 'people');
  const email = went === null ? 'No email went with it.'
    : went.status === 'sent' ? `Its email went to ${whom}.`
    : went.status === 'scheduled' && went.at ? `Its email leaves ${when(went.at)} at ${clock(went.at)}, to ${whom}. Until then you can still stop it.`
    : went.status === 'failed' ? 'Its email did not go out.'
    : `Its email is on its way to ${whom}.`;

  async function putIn(post: GoingPost) {
    setBusy(true);
    setRefused(null);
    try {
      const body = `${post.says ? `<p>${html(post.says)}</p>` : ''}${post.address ? `<p><a href="${html(post.address)}">Read it</a></p>` : ''}` || `<p>${html(post.title)}</p>`;
      const res = await request<Envelope<{ campaign: { uuid: string; subject: string } }>>('POST', 'everyday/letters', { into: 'next', subject: post.title, html: body, audience: post.audience ?? null });
      setInto(unwrap(res).campaign);
    } catch (e) {
      const why = refusalOf(e);
      if (why === null) onError(e);
      else setRefused(why);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Mid>
      <Card title="It is on the blog" says={<>{email}{went !== null ? <> <Go look="text" to={href(went.status === 'sent' ? 'newsletter_results' : 'newsletter_send', mail)}>{went.status === 'sent' ? 'What became of it' : 'Look at it'}</Go></> : null}</>}>
        <Rows label="Tell more people">
          <Row wide name="Tell it on LinkedIn and Google too" says="I write the words, you copy them"><Go to={href('post_share', uuid)}>See them</Go></Row>
          {canEdit ? (
            into === null
              ? <Row wide name="Put it into the next newsletter" says="A title, the first words, and a link to it"><Press busy={busy} onClick={() => void putIn(g)}>Put it in</Press></Row>
              : <Row wide name={`It stands in ${quoted(into.subject)}`} says="Nothing has left. Read it there before you send it"><Go to={href('newsletter', into.uuid)}>Open it</Go></Row>
          ) : null}
        </Rows>
        {refused ? <Say tone="warn">{refused}</Say> : null}
        <Acts>
          {reader ? <Press onClick={() => reader({ kind: 'post', uuid, title: g.title })}>Read it as a reader</Press> : <Go to={href('post_live', uuid)}>Open the post</Go>}
          <Go look="text" to={href('week')}>Back to this week</Go>
        </Acts>
      </Card>
    </Mid>
  );
}

function DayCard({ g }: { g: GoingPost }) {
  const { href } = useEveryday();

  return (
    <Card title={g.held ? 'It waits for you' : 'It goes on the blog by itself'} says={g.at ? `${g.held ? 'Its day was' : 'On'} ${moment(g.at)}${g.held ? '' : g.email.goes_with ? `, with an email to ${count(g.email.people, 'person', 'people')}` : ', without an email'}.` : undefined}>
      {g.held ? <Say tone="warn" title="Something stopped it">{g.held} Once that is right, it goes by itself.</Say> : <Say title="If something stops it">An amount changed or a link broke: it waits, and we tell you.</Say>}
      <Acts><Go look="go" to={href(g.held ? 'post' : 'plan', g.held ? g.uuid : undefined)}>{g.held ? 'Look at it' : 'What comes next'}</Go>{g.held ? null : <Go look="text" to={href('post', g.uuid)}>Open the post</Go>}</Acts>
    </Card>
  );
}
