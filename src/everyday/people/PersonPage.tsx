import { useEffect, useState } from 'react';
import { useGrowth } from '../../GrowthProvider';
import { useEveryday, usePlace, useRead, type WithUs } from '../host';
import { Acts, Bones, Card, Go, Mid, NotLoaded, Press, Row, Rows, Say, Win } from '../parts';
import { clock, day, quoted } from '../words';
import { Question } from './LastQuestion';
import { EVENTS, permission, placeOf, REASON, where, type Sent, type WholePerson } from './types';
import { PersonDots, usePress, useProof } from './Windows';

const at = (iso: string) => `${day(iso)}, ${clock(iso)}`;

/** One person: why we may write to them, everything we sent, what they chose, and what the product knows about them. */
export function PersonPage({ uuid }: { uuid: string }) {
  const { request, notify, words, canEdit } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ person: WholePerson }>(`everyday/people/${encodeURIComponent(uuid)}`);
  const topics = useRead<{ audience: { topics: { key: string; label: string }[] | null } }>('settings/audience');
  const { busy, press } = usePress();
  const proof = useProof();
  const [asking, setAsking] = useState<'changes' | 'first' | 'last' | null>(null);
  const [all, setAll] = useState(false);
  const p = data?.person ?? null;
  usePlace(p?.email ?? 'A person', p === null ? undefined : [p.name, p.audience ? words.audiences[p.audience] ?? p.audience : 'Has not told us who they are'].filter(Boolean).join(', '), { label: 'People', href: href('people') });

  if (p === null) return <Mid>{failed ? <NotLoaded what="This person" says="Nothing about them has changed." again={again} /> : <Bones what="this person" cards={2} />}</Mid>;
  const topic = (key: string) => topics.data?.audience.topics?.find((t) => t.key === key)?.label ?? key;
  const sent = all ? p.sent : p.sent.slice(0, 6);

  return (
    <div className="ge-two">
      <div className="ge-stack">
        <Card title={p.why.may ? 'Why we may write to them' : 'We do not write to them'}>
          <Why p={p} />
          <Acts>
            <Press onClick={() => void proof(p.uuid)}>Copy the proof</Press>
            <Press look="text" onClick={() => setAsking('changes')}>Everything that changed it</Press>
            <PersonDots person={p} onChanged={again} />
          </Acts>
        </Card>
        <Card title="What we sent">
          {sent.length === 0 ? <Say>Nothing yet.</Say> : (
            <Rows label="What we sent">
              {sent.map((s, i) => <Row key={`${s.what}${s.at}${i}`} name={titleOf(s)} says={became(s)}>
                {s.what === 'newsletter' && s.ref ? <Go look="text" to={href('newsletter_letter', s.ref)}>See it<span className="ge-hidden"> {titleOf(s)}</span></Go>
                  : s.what === 'welcome' && s.ref ? <Go look="text" to={href('welcome_email', s.ref)}>See it<span className="ge-hidden"> {titleOf(s)}</span></Go>
                    : s.what === 'asked' || s.what === 'asked_again' ? <Press look="text" onClick={() => setAsking(s.what === 'asked' ? 'first' : 'last')}>See it<span className="ge-hidden"> {titleOf(s)}</span></Press> : null}
              </Row>)}
            </Rows>
          )}
          {!all && p.sent.length > sent.length ? <Acts><Press look="text" onClick={() => setAll(true)}>Show more</Press></Acts> : null}
        </Card>
      </div>
      <div className="ge-stack">
        <Card title="What they chose" says="Only they can ask for more.">
          <Rows label="What they chose">
            <Row name={p.chose.often === 'every_update' ? 'Everything new' : p.chose.often === 'regular' ? 'Our newsletter' : 'Has not chosen, and gets our newsletter'} says="How often" />
            <Row name={p.chose.topics.length > 0 ? p.chose.topics.map(topic).join(', ') : 'Everything we write about'} says="About what" />
            {p.chose.paused_until ? <Row name={`No emails until ${day(p.chose.paused_until)}`} says="They asked for a pause" /> : null}
          </Rows>
        </Card>
        <Card title="On these lists">
          {p.lists.length === 0 ? <Say>None.</Say> : (
            <Rows label="Lists">
              {p.lists.map((l) => (
                <Row key={l.uuid} name={l.name}>
                  <Go look="text" to={href('list', l.uuid)}>Open<span className="ge-hidden"> {l.name}</span></Go>
                  {canEdit ? <Press look="text" busy={busy} aria-label={`Take them off ${l.name}`} onClick={() => void press(async () => {
                    await request('DELETE', `audience/lists/${l.uuid}/members/${p.uuid}`, {});
                    notify('They are off the list. They still get our emails.');
                    again();
                  })}>Take off</Press> : null}
                </Row>
              ))}
            </Rows>
          )}
        </Card>
        <OursToo email={p.email} />
      </div>
      {asking === 'changes' ? (
        <Win title="Everything that changed it" onClose={() => setAsking(null)} acts={<><Press look="go" onClick={() => setAsking(null)}>Go back</Press><Press look="text" onClick={() => void proof(p.uuid)}>Copy the proof</Press></>}>
          <Rows label="What changed, the latest first">{p.changes.map((c, i) => <Row key={`${c.at}${i}`} name={EVENTS[c.event] ?? c.event} says={[c.at ? at(c.at) : 'The day was not kept', placeOf(c.source)].filter(Boolean).join('. ')} />)}</Rows>
        </Win>
      ) : null}
      {asking === 'first' || asking === 'last' ? <Win title="What they got" onClose={() => setAsking(null)} acts={<Press look="go" onClick={() => setAsking(null)}>Go back</Press>}><Question last={asking === 'last'} /></Win> : null}
    </div>
  );
}

function Why({ p }: { p: WholePerson }) {
  if (p.stopped) {
    const when = p.stopped.at ? ` on ${at(p.stopped.at)}` : '';
    switch (p.stopped.reason) {
      case 'bounced': return <Say title="Their address does not work" tone="warn">Our email came back{when}.</Say>;
      case 'complained': return <Say title="They said that they did not want our email" tone="warn">In their mail box{when}.{p.stopped.everywhere ? ' No product of ours writes to them.' : ''}</Say>;
      case 'manual': return <Say title={`Our team stopped it${when}`} tone="warn">{p.stopped.detail}</Say>;
      default: return <Say title={`They stopped our emails${when}`} tone="warn">{p.stopped.said && REASON[p.stopped.said] ? `They told us why: ${REASON[p.stopped.said]}.${p.stopped.note ? ` ${quoted(p.stopped.note)}` : ''} ` : ''}Only they can start them again.</Say>;
    }
  }
  if (p.state === 'waiting') return <Say title="They have not said yes yet" tone="warn">They gave their address {where(p.came)}, and have not answered our email. Nothing is sent until then.</Say>;
  if (p.state === 'ended') return <Say title={`Their permission ended${p.why.until ? ` on ${day(p.why.until)}` : ''}`} tone="warn">Only a new yes counts.</Say>;

  return (
    <Say title={`${p.why.basis?.startsWith('implied') ? permission(p.why.basis) : p.why.basis === 'express_written' ? 'Yes, in writing' : 'Yes, given'}${p.why.basis?.startsWith('implied') ? '' : p.why.since ? ` on ${at(p.why.since)}` : ''}`} tone="ok">
      {p.why.until ? `It ends on ${day(p.why.until)}, unless they say yes.` : `${sentence(where(p.came))}.`}
    </Say>
  );
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const titleOf = (s: Sent) => (s.what === 'asked' ? 'The question whether they want to hear from us' : s.what === 'asked_again' ? 'The same question, for the last time' : s.title || 'Without a subject');

function became(s: Sent): string {
  const when = s.at ? at(s.at) : 'The day was not kept';
  if (s.what === 'asked' || s.what === 'asked_again') return when;

  return `${when}. ${s.pressed ? 'Opened, and went on to read' : s.opened ? 'Opened' : 'Not opened, as far as we see'}`;
}

/** What the product knows about them. It is asked only by the product's own page, with their address. */
function OursToo({ email }: { email: string }) {
  const { people } = useEveryday();
  const { onError, notify } = useGrowth();
  const ask = people?.withUs;
  const [turn, setTurn] = useState(0);
  const [got, setGot] = useState<{ key: string; us: WithUs | null } | null>(null);
  const { busy, refused, press } = usePress();
  const key = `${email}#${turn}`;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    ask(email).then((us) => live && setGot({ key, us })).catch((e) => {
      if (!live) return;
      onError(e);
      setGot({ key, us: null });
    });

    return () => {
      live = false;
    };
  }, [ask, email, key, onError]);
  if (!ask) return null;
  if (got?.key !== key) return <Bones what="what we know about them" />;
  if (got.us === null) return <NotLoaded what="What they did with us" says="The rest of this page is right." again={() => setTurn((t) => t + 1)} />;
  const us = got.us;

  return (
    <Card title="With us">
      {us.name || us.says ? <Say title={us.name ?? undefined}>{us.says}</Say> : us.rows.length === 0 ? <Say>We know nobody with this address.</Say> : null}
      {us.rows.length > 0 ? <Rows label="With us">{us.rows.map((r, i) => <Row key={`${r.name}${i}`} name={r.name} says={r.says}>{r.to ? <Go look="text" to={r.to}>{r.open ?? 'Open'}</Go> : null}</Row>)}</Rows> : null}
      {us.sendAgain ? <>
        {refused ? <Say tone="warn">{refused}</Say> : null}
        <Acts><Press busy={busy} onClick={() => void press(async () => {
          await us.sendAgain?.();
          notify(`The email ${quoted('Is it you?')} is on its way again.`);
        })}>Ask them once more</Press></Acts>
      </> : null}
    </Card>
  );
}
