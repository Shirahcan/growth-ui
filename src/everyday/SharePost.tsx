import { useState } from 'react';
import { linkedinArticleCopy, linkedinPostText, mediumCopy, googleText, VERIFY } from '../blog/share/compose';
import { ShareFields } from '../blog/share/ShareFields';
import { clipboardOf, copyRich, tidy } from '../blog/share/SharePanel';
import { SHARE_ROUTES } from '../blog/share/ShareSteps';
import { useChannels, type Channel, type ChannelPiece } from '../blog/share/useChannels';
import type { ShareCardState } from '../cards/ShareCardPanel';
import { useGrowth } from '../GrowthProvider';
import { copyText } from '../ui/primitives';
import { useEveryday, usePlace, useRead } from './host';
import { Acts, Bones, Card, Chips, Go, Mid, NotLoaded, Pill, Press, Row, Rows, Say } from './parts';
import type { PostOnTheBlog } from './PostPage';
import { day, number } from './words';

type Tab = Channel | 'picture';

const NAMES: Record<Channel, string> = { linkedin_post: 'LinkedIn', google_post: 'Google', medium: 'Medium', linkedin_article: 'A LinkedIn article' };
const ORDER: Channel[] = ['linkedin_post', 'google_post', 'medium', 'linkedin_article'];
/** How many letters each takes; the two long ones have no limit worth saying. */
const MOST: Partial<Record<Channel, number>> = { linkedin_post: 3000, google_post: 1500 };
const HOW: Record<Channel, string> = {
  linkedin_post: 'Paste them into a new post. LinkedIn adds a card with the picture and the link.',
  google_post: 'Add an update to our profile on Google, paste them, and take the picture along.',
  medium: 'Medium can also fetch the story from our page: give it the address, and it says where it is from.',
  linkedin_article: 'Paste it into the article editor: the titles come along.',
};

const wordsOf = (channel: Channel, f: Record<string, unknown>): string => (channel === 'linkedin_post' ? linkedinPostText(f) : channel === 'google_post' ? googleText(f) : channel === 'medium' ? mediumCopy(f).text : linkedinArticleCopy(f).text);

const saved = async () => true;

/** The post in words for other places. The person posts them: nothing goes out from here. */
export function SharePost({ uuid }: { uuid: string }) {
  const { canEdit, notify, onError, request } = useGrowth();
  const { href } = useEveryday();
  const post = useRead<{ post: PostOnTheBlog }>(`everyday/posts/${encodeURIComponent(uuid)}`);
  const ch = useChannels(uuid, saved);
  const [tab, setTab] = useState<Tab>('linkedin_post');
  const [edit, setEdit] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  usePlace('Share it', post.data?.post.title, { label: 'The post', href: href('post_live', uuid) });

  const read = Object.keys(ch.pieces).length > 0;
  if (!read) return <Mid>{ch.failed ? <NotLoaded what="The words to share" says="The post is on the blog as before." again={ch.reload} /> : <Bones what="the words to share" cards={2} />}</Mid>;

  const channel = tab === 'picture' ? null : tab;
  const piece = channel ? ch.pieces[channel] : undefined;
  const text = channel && piece?.saved ? wordsOf(channel, piece.fields) : '';
  const open = channel ? VERIFY.test(text) || piece?.checks.verify_open === true : false;
  const most = channel ? MOST[channel] : undefined;
  const writing = channel !== null && (ch.working === channel || piece?.writing === true);

  async function copy(c: Channel, p: ChannelPiece) {
    if (await copyRich(clipboardOf(c, p.fields))) {
      await ch.markCopied(c);
      notify('Copied. Paste them where you post.');
    } else {
      onError(new Error('This browser did not let me copy it. Mark the words and copy them by hand.'));
    }
  }
  async function press(call: () => Promise<boolean>, done: string) {
    setBusy(true);
    if (await call()) notify(done);
    setBusy(false);
  }

  return (
    <Mid>
      <Chips<Tab> label="Where" value={tab} onChange={(t) => { setTab(t); setEdit(null); }} options={[...ORDER.map((c) => ({ value: c as Tab, label: NAMES[c] })), { value: 'picture', label: 'A picture' }]} />
      {tab === 'picture' ? <Picture uuid={uuid} request={request} canEdit={canEdit} notify={notify} onError={onError} /> : null}
      {channel && piece ? (
        <Card>
          {writing ? <div role="status"><h2 className="ge-h">I am writing them</h2><p className="ge-sub">From the post, in under a minute. You can go on: they wait here.</p></div>
            : edit !== null ? (
              <>
                <h2 className="ge-h">Change the words</h2>
                <div className="ge-older"><ShareFields channel={channel} fields={edit} onChange={setEdit} disabled={busy} /></div>
                <Acts>
                  <Press look="go" busy={busy} onClick={() => void press(async () => { const ok = await ch.save(channel, tidy(channel, edit)); if (ok) setEdit(null); return ok; }, 'Kept.')}>Keep them</Press>
                  <Press look="text" onClick={() => setEdit(null)}>Go back</Press>
                </Acts>
              </>
            ) : !piece.saved ? (
              <>
                <h2 className="ge-h">Nothing is written yet</h2>
                <p className="ge-sub">I make them from the post, and add nothing that does not stand there.</p>
                {ch.refusal?.channel === channel ? <Say tone="warn" title={ch.refusal.message}>{ch.refusal.checks.length ? <ul className="ge-list">{ch.refusal.checks.map((c) => <li key={c}>{c}</li>)}</ul> : null}</Say> : null}
                {canEdit ? <Acts><Press look="go" onClick={() => void ch.draft(channel, false)}>Write them for me</Press></Acts> : null}
              </>
            ) : (
              <>
                <div className="ge-words">{text}</div>
                <p className="ge-sub">{most ? `${number(text.length)} letters of ${number(most)}. ` : ''}{HOW[channel]}</p>
                {piece.note ? <Say>{piece.note}</Say> : null}
                {open ? <Say tone="warn" title="One thing in them must be looked at first">It stands between square brackets. Change it, then copy them.</Say> : null}
                {most && text.length > most ? <Say tone="warn">They are too long for {NAMES[channel]}. Make them shorter first.</Say> : null}
                <Acts>
                  <Press look="go" disabled={open} onClick={() => void copy(channel, piece)}>Copy these words</Press>
                  {channel === 'medium' && ch.postUrl ? <Press onClick={() => void copyText(ch.postUrl!).then((ok) => (ok ? notify('The address is copied.') : onError(new Error('This browser did not let me copy it.'))))}>Copy the address</Press> : null}
                  {canEdit ? <Press onClick={() => setEdit(piece.fields)}>Change them</Press> : null}
                  <a className="ge-text" href={SHARE_ROUTES[channel].url(ch.postUrl)} target="_blank" rel="noopener noreferrer">Open {SHARE_ROUTES[channel].network}</a>
                  {canEdit ? <Press look="text" onClick={() => void ch.draft(channel, true)}>Write it again</Press> : null}
                </Acts>
              </>
            )}
        </Card>
      ) : null}
      <Card title="Where you shared it" says="You post it yourself: we have no access to your accounts.">
        <Rows>
          {ORDER.filter((c) => c !== 'linkedin_article' || ch.pieces[c]?.saved || ch.pieces[c]?.shared_at).map((c) => {
            const p = ch.pieces[c];
            const name = NAMES[c];

            return p?.shared_at ? (
              <Row key={c} name={name} says={`Posted${p.shared_by ? ` by ${p.shared_by}` : ''}, ${day(p.shared_at)}`} pill={<Pill tone="good">Done</Pill>}>{canEdit ? <Press look="text" busy={busy} aria-label={`Take that back: ${name}`} onClick={() => void press(() => ch.unmarkShared(c), 'Taken back.')}>Take that back</Press> : null}</Row>
            ) : (
              <Row key={c} name={name} says="Not yet">{canEdit ? <Press busy={busy} aria-label={`I posted it: ${name}`} onClick={() => void press(() => ch.markShared(c), 'Good. It says so here for everybody.')}>I posted it</Press> : null}</Row>
            );
          })}
        </Rows>
        <Acts><Go look="text" to={href('post_live', uuid)}>Back to the post</Go></Acts>
      </Card>
    </Mid>
  );
}

/** The picture that goes with a link to the post, to save or to have drawn again. */
function Picture({ uuid, request, canEdit, notify, onError }: { uuid: string } & Pick<ReturnType<typeof useGrowth>, 'request' | 'canEdit' | 'notify' | 'onError'>) {
  const { data, failed, again } = useRead<{ card: ShareCardState }>(`cards/post/${encodeURIComponent(uuid)}`);
  const [busy, setBusy] = useState(false);
  if (data === null) return failed ? <NotLoaded what="The picture" again={again} /> : <Bones what="the picture" />;
  const card = data.card;

  async function redraw() {
    setBusy(true);
    try {
      await request('POST', `cards/post/${uuid}/redraw`, {});
      notify('I am drawing it. It is here in about a minute.');
      again();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="The picture that goes with the link" says={card.url ? 'It shows by itself where the link is posted. Save it for places that ask for a picture.' : undefined}>
      {card.url ? <img className="ge-picture" src={card.url} alt={card.alt ?? 'The title of the post on our colours'} /> : null}
      {card.reason ? <Say>{card.reason}</Say> : null}
      <Acts>
        {card.url ? <a className="ge-btn ge-btn-go" href={card.url} download target="_blank" rel="noopener noreferrer">Save the picture</a> : null}
        {canEdit && card.enabled && card.status !== 'unpublished' && card.status !== 'pending' ? <Press busy={busy} onClick={() => void redraw()}>{card.url ? 'Draw it again' : 'Draw it'}</Press> : null}
        {card.status === 'pending' ? <Press onClick={again}>Look again</Press> : null}
      </Acts>
    </Card>
  );
}
