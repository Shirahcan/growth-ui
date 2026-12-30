import { useEffect, useRef } from 'react';
import { useGrowth } from '../../GrowthProvider';
import type { LandingPage } from '../../landing/types';
import { useEveryday, useRead } from '../host';
import { Acts, Bones, Go, Press, Row, Rows, Say } from '../parts';
import { moment, quoted } from '../words';

/** What a sign-up page keeps beside its form: where it leads, and its days. */
interface OnTheService extends LandingPage {
  set?: { after_send: string | null; starts_at: string | null; ends_at: string | null; schedule_error?: string | null } | null;
}

const ASKS: Record<string, string> = { name: 'first name', country: 'country' };

/** What the form asks, in one line. */
export function asksOf(p: Pick<LandingPage, 'asks' | 'question_label'>): string {
  // A page from before asks for the full name.
  const more = p.asks === null || p.asks === undefined ? ['name'] : p.asks.map((a) => ASKS[a] ?? a);
  const all = ['Email', ...more, ...(p.question_label ? ['one question of ours'] : [])];

  return all.length === 1 ? 'Email' : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`;
}

/** The middle part of the panel beside a sign-up page: its form in words, and where each is changed. */
export function AboutSignUp({ uuid, turn, onAfter, onOrder, more, onMore, phone, page }: {
  uuid: string;
  /** Changes when something beside the page was kept. */
  turn: number;
  /** Opens where people are led after they signed up, and its days. */
  onAfter: () => void;
  onOrder: () => void;
  more: { key: string; label: string }[];
  onMore: (key: string) => void;
  phone: boolean;
  /** `another`: a further page of it, by its name. */
  page: { live: boolean; changed: boolean; another: string | null };
}) {
  const { canEdit } = useGrowth();
  const { href } = useEveryday();
  const { data, failed, again } = useRead<{ page: OnTheService }>(`landing-pages/${encodeURIComponent(uuid)}`);
  const seen = useRef(turn);
  useEffect(() => {
    if (seen.current === turn) return;
    seen.current = turn;
    again();
  }, [turn, again]);
  const edit = `${href('page_edit', uuid)}?step=says`;
  const change = (about: string) => (canEdit ? <Go look="text" to={edit}>Change<span className="ge-hidden"> {about}</span></Go> : null);
  const p = data?.page;

  return (
    <div className="ge-panel">
      <h2 className="ge-h">{phone ? 'On a phone' : page.another ?? 'Where people sign up'}</h2>
      <p className="ge-sub">{phone ? 'This is how somebody with a phone gets it. You can change words here too.' : page.another !== null ? 'One more page of the same sign-up page. All of them go online together.' : 'The page cannot go online without it.'}</p>
      {page.live ? (
        <Say title={page.changed ? 'People see the page from before' : 'People see it now'}>
          {page.changed ? 'What you change here is kept, and goes out when you put it online.' : 'What you change here stays with us until you put it online.'} <Go look="text" to={href('page', uuid)}>How it does</Go>
        </Say>
      ) : null}
      {p === undefined ? (failed ? <Say tone="warn">What it asks did not load. The page is safe. <Press look="text" onClick={again}>Try again</Press></Say> : <Bones what="what the page asks" />) : (
        <Rows label="About the form">
          <Row name="What we ask" says={asksOf(p)}>{change('what we ask')}</Row>
          <Row name="What they say yes to" says={<>{quoted(p.consent_label)} We keep these words with each yes.</>}>{change('what they say yes to')}</Row>
          <Row name="What the button says" says={quoted(p.button_label)}>{change('what the button says')}</Row>
          <Row name="What they see after" says={p.set?.after_send ? 'Another page of ours' : '“Look in your inbox”'}>{canEdit ? <Press look="text" onClick={onAfter}>Change<span className="ge-hidden"> what they see after</span></Press> : null}</Row>
          {p.set?.starts_at || p.set?.ends_at ? (
            <Row name="Its days" says={[p.set.starts_at ? `Online from ${moment(p.set.starts_at)}` : null, p.set.ends_at ? `until ${moment(p.set.ends_at)}` : null].filter(Boolean).join(', ')}>{canEdit ? <Press look="text" onClick={onAfter}>Change<span className="ge-hidden"> its days</span></Press> : null}</Row>
          ) : null}
        </Rows>
      )}
      {canEdit ? <Acts><Press onClick={onOrder}>The order of the parts</Press></Acts> : null}
      {canEdit && more.length > 0 ? (
        <details className="ge-fold">
          <summary>Everything else about it</summary>
          <Rows label="Everything else about it">{more.map((m) => <Row key={m.key} name={m.label}><Press look="text" onClick={() => onMore(m.key)}>Open<span className="ge-hidden"> {m.label}</span></Press></Row>)}</Rows>
        </details>
      ) : null}
    </div>
  );
}
