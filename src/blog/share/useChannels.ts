import { useCallback, useEffect, useState } from 'react';

import { useGrowth } from '../../GrowthProvider';
import { unwrap, type Envelope } from '../../plan/types';
import type { SeoGroup } from '../PostSeoPanel';

/** growth-service's four channels (growth templates mirror C2), in the order the panel shows them. */
export const CHANNELS = ['linkedin_post', 'linkedin_article', 'google_post', 'medium'] as const;
export type Channel = (typeof CHANNELS)[number];

/** pml-kit ChannelChecks, as growth-service returns it with every piece. */
export interface ChannelCheck {
  channel: Channel;
  score: number;
  pass: number;
  /** The piece still carries a [VERIFY ...] marker the author has to settle. */
  verify_open: boolean;
  groups: SeoGroup[];
}

/** One channel's current piece. `fields` is the channel's own shape (see the frames); absent pieces carry empty fields. */
export interface ChannelPiece {
  channel: Channel;
  saved: boolean;
  fields: Record<string, unknown>;
  ai_used: boolean | null;
  made_by: string | null;
  updated_at: string | null;
  copied_at: string | null;
  copied_by: string | null;
  /** The author said this version went out (06b "Mark as shared"): when, who, and the address they gave, if any. */
  shared_at?: string | null;
  shared_by?: string | null;
  shared_url?: string | null;
  checks: ChannelCheck;
  /** Whose picture it carries: the author's own choice, the post's cover, or none (growth-service, team ready P3). */
  picture_source?: 'chosen' | 'cover' | 'none';
  /** A draft is being written in the background (growth-service DraftPostChannel, 2026-12-18): the panel keeps reading. */
  writing?: boolean;
  /** What the last draft had to say: a plain version from the post's own words, or why it could not be written. */
  note?: string | null;
}

/** How often the panel reads again while a draft is being written. */
export const WRITING_POLL_MS = 3000;

const READY = 'Ready. Read it through, settle anything marked VERIFY, then copy it out.';

/** A picture for a channel version: a public https address and its description. */
export interface SharePicture {
  url: string;
  alt: string | null;
}

/** A refusal the service explains (422 with its readiness list, or 409 "already written"): shown, never an error. */
export interface ChannelRefusal {
  /** Whose version was refused: only that channel's tab says so. */
  channel: Channel;
  message: string;
  checks: string[];
}

function refusalOf(channel: Channel, e: unknown): ChannelRefusal | null {
  const res = (e as { response?: { status?: number; data?: { message?: string; errors?: { readiness?: string[] } } } })?.response;
  if ((res?.status !== 422 && res?.status !== 409) || !res.data?.message) return null;

  return { channel, message: res.data.message, checks: res.data.errors?.readiness ?? [] };
}

/** Fields the service sets from the post itself; the panel shows them read-only. */
export const OWNED_FIELDS = ['source_url', 'canonical_url', 'link', 'image_url', 'image_alt', 'kind'] as const;

/** A sentence about one channel's draft. Without its channel, LinkedIn's "Ready" showed over an empty Medium tab. */
export interface ChannelMessage {
  channel: Channel;
  text: string;
}

export interface UseChannels {
  pieces: Partial<Record<Channel, ChannelPiece>>;
  failed: boolean;
  working: Channel | null;
  /** The service's own sentence after the last draft (including when it fell back to the post's own words), and whose. */
  message: ChannelMessage | null;
  refusal: ChannelRefusal | null;
  reload: () => void;
  draft: (channel: Channel, replace: boolean) => Promise<void>;
  save: (channel: Channel, fields: Record<string, unknown>) => Promise<boolean>;
  markCopied: (channel: Channel) => Promise<void>;
  /** The post's public address (null while the blog has none): LinkedIn's share page and Medium's import take it. */
  postUrl: string | null;
  /** "Mark as shared", with the address of the shared post when the author has it; resolves false when refused. */
  markShared: (channel: Channel, url?: string) => Promise<boolean>;
  /** A "Mark as shared" pressed by mistake: the version reads as not shared again. */
  unmarkShared: (channel: Channel) => Promise<boolean>;
  /** The author's own picture for this version; null goes back to the post's cover. */
  choosePicture: (channel: Channel, picture: SharePicture | null) => Promise<boolean>;
}

/**
 * A post's channel versions (LinkedIn post, LinkedIn article, Google update, Medium story). Reading is free; drafting
 * is ONE model call made because the author pressed the button (never on a timer). Nothing is posted anywhere.
 */
export function useChannels(uuid: string, flush: () => Promise<boolean>): UseChannels {
  const { request, onError } = useGrowth();
  const [pieces, setPieces] = useState<Partial<Record<Channel, ChannelPiece>>>({});
  const [failed, setFailed] = useState(false);
  const [reads, setReads] = useState(0);
  const [working, setWorking] = useState<Channel | null>(null);
  const [message, setMessage] = useState<ChannelMessage | null>(null);
  const [refusal, setRefusal] = useState<ChannelRefusal | null>(null);
  const [postUrl, setPostUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    request<Envelope<{ channels: ChannelPiece[]; post_url?: string | null }>>('GET', `blog/posts/${uuid}/channels`)
      .then((res) => {
        if (!alive) return;
        const next: Partial<Record<Channel, ChannelPiece>> = {};
        for (const piece of unwrap(res).channels) next[piece.channel] = piece;
        setPostUrl(unwrap(res).post_url ?? null);
        // A draft that was being written and has now landed says so: its note (a plain version, or why not), or ready.
        setPieces((before) => {
          const landed = CHANNELS.find((c) => before[c]?.writing === true && next[c]?.writing !== true);
          if (landed) setMessage({ channel: landed, text: next[landed]?.note || READY });
          return next;
        });
        setFailed(false);
      })
      .catch((e) => {
        if (!alive) return;
        setFailed(true);
        onError(e);
      });

    return () => {
      alive = false;
    };
  }, [request, onError, uuid, reads]);

  // While a draft is being written in the background, read again until it lands (the request no longer waits for the
  // model, 2026-12-18). A reload mid-draft finds it still writing and goes on reading.
  const writingNow = CHANNELS.some((c) => pieces[c]?.writing === true);
  useEffect(() => {
    if (!writingNow) return;
    const timer = setTimeout(() => setReads((n) => n + 1), WRITING_POLL_MS);

    return () => clearTimeout(timer);
  }, [writingNow, pieces]);

  const put = useCallback((piece: ChannelPiece) => setPieces((p) => ({ ...p, [piece.channel]: piece })), []);

  const draft = useCallback(
    async (channel: Channel, replace: boolean) => {
      setWorking(channel);
      setRefusal(null);
      setMessage(null);
      try {
        if (!(await flush())) {
          setRefusal({ channel, message: 'Your last change to the post is not saved yet. Save it, then ask again.', checks: [] });

          return;
        }
        const res = await request<Envelope<{ channel: ChannelPiece }>>('POST', `blog/posts/${uuid}/channels/${channel}`, replace ? { replace: true } : {});
        put(unwrap(res).channel);
        // Being written in the background: the panel reads again until it lands, and says so then.
        setMessage(unwrap(res).channel.writing || !res.message ? null : { channel, text: res.message });
      } catch (e) {
        // A 409 carries the piece already saved (written by an earlier press whose answer never arrived): show it.
        const saved = (e as { response?: { status?: number; data?: { errors?: { channel?: ChannelPiece } } } })?.response;
        if (saved?.status === 409 && saved.data?.errors?.channel) put(saved.data.errors.channel);
        const r = refusalOf(channel, e);
        if (r) setRefusal(r);
        else onError(e);
      } finally {
        setWorking(null);
      }
    },
    [request, onError, uuid, flush, put],
  );

  const save = useCallback(
    async (channel: Channel, fields: Record<string, unknown>) => {
      try {
        const res = await request<Envelope<{ channel: ChannelPiece }>>('PATCH', `blog/posts/${uuid}/channels/${channel}`, { fields });
        put(unwrap(res).channel);

        return true;
      } catch (e) {
        onError(e);

        return false;
      }
    },
    [request, onError, uuid, put],
  );

  const markCopied = useCallback(
    async (channel: Channel) => {
      try {
        const res = await request<Envelope<{ channel: ChannelPiece }>>('POST', `blog/posts/${uuid}/channels/${channel}/copied`, {});
        put(unwrap(res).channel);
      } catch (e) {
        onError(e);
      }
    },
    [request, onError, uuid, put],
  );

  const setShared = useCallback(
    async (channel: Channel, method: 'POST' | 'DELETE', body: Record<string, unknown>) => {
      try {
        const res = await request<Envelope<{ channel: ChannelPiece }>>(method, `blog/posts/${uuid}/channels/${channel}/shared`, body);
        put(unwrap(res).channel);

        return true;
      } catch (e) {
        onError(e);

        return false;
      }
    },
    [request, onError, uuid, put],
  );
  const markShared = useCallback((channel: Channel, url?: string) => setShared(channel, 'POST', url ? { url } : {}), [setShared]);
  const unmarkShared = useCallback((channel: Channel) => setShared(channel, 'DELETE', {}), [setShared]);

  const choosePicture = useCallback(
    async (channel: Channel, picture: SharePicture | null) => {
      try {
        const res = await request<Envelope<{ channel: ChannelPiece }>>('PATCH', `blog/posts/${uuid}/channels/${channel}`, {
          picture: picture === null ? null : { url: picture.url, alt: picture.alt ?? '' },
        });
        put(unwrap(res).channel);

        return true;
      } catch (e) {
        onError(e);

        return false;
      }
    },
    [request, onError, uuid, put],
  );

  // "Writing…" shows while the press is in flight AND while the service is still writing it in the background.
  const writingChannel = CHANNELS.find((c) => pieces[c]?.writing === true) ?? null;

  return { pieces, failed, working: working ?? writingChannel, message, refusal, reload: useCallback(() => setReads((n) => n + 1), []), draft, save, markCopied, postUrl, markShared, unmarkShared, choosePicture };
}
