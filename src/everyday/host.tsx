import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { useGrowth } from '../GrowthProvider';
import { unwrap, type Envelope } from '../plan/types';
import type { SharePictureSource } from '../blog/share/SharePicturePicker';
import type { CtaActionKind } from '../blog/types';
import type { RadarCountry } from '../settings/types';
import { useGrowthChrome } from '../shell/useGrowthChrome';
import type { Letter } from './newsletter/types';
import type { SaysItIsOpen } from './studio/WritingIn';

/**
 * The everyday pages of Growth (Portify plan growth-for-the-admin-2026-12-29): five places and one button, for the person
 * who tells people what changed. The screens and their words live here, for every product; the PRODUCT says where each
 * place is (`href`), how to go there, and how its assistant writes (`writer`).
 */

export type Place =
  | 'week' | 'news' | 'older' | 'writing' | 'plan' | 'idea' | 'ideas_out'
  | 'make' | 'start' | 'from_file' | 'from_template'
  /** `post`: where its words are changed. `post_live`: how it does, once readers can see it. */
  | 'written' | 'post' | 'post_live' | 'post_old' | 'post_share' | 'post_earlier' | 'post_new' | 'post_results' | 'newsletter' | 'newsletter_new' | 'newsletter_results'
  /** `newsletter`: where its words are changed. `newsletter_send`: who, what, whether it arrives, when, and on its way. `newsletter_letter`: the email by itself. */
  | 'newsletter_send' | 'newsletter_letter'
  /** `welcome_one`: one row of welcome emails. `welcome_email`: one of them, `<uuid>/<number>` or `<uuid>/new`. */
  | 'welcome' | 'welcome_one' | 'welcome_email' | 'notice' | 'notice_new'
  /** `page`: what it brings. `page_edit`: its three steps. `page_design`: where it is laid out by hand. `signed_up`: who came through it, `<its address>|<its name>`. */
  | 'page' | 'page_new' | 'page_edit' | 'page_design' | 'signed_up' | 'blog'
  /** `on_list`: the people of one list, `<uuid>|<its name>`. `list`: how it stands. `list_again` and `permission_ends`: the last question to them. `group_new`, `group`: whose people are found new each time. */
  | 'people' | 'person' | 'on_list' | 'lists' | 'list' | 'list_again' | 'group' | 'group_new' | 'permission_ends' | 'bring'
  /** `write_to`: a new newsletter for a list or a group, `list:<uuid>|<name>` or `saved:<uuid>|<name>`. */
  | 'write_to' | 'results'
  /** `google_tells`: what is not in Google, slow, or hard on a phone. `google_page`: one address that is not a post. `google_setup`: where Google is asked to tell us. */
  | 'google' | 'google_tells' | 'google_page' | 'google_setup' | 'assistants'
  /** `post_ask`: where a post's words are changed, with something already asked of the assistant, `<uuid>|<the words>`. Nothing is written until the person presses. */
  | 'post_ask'
  /** Where a post's or a newsletter's words are changed, with a file whose words go into its parts, `<uuid>|<the file kept>|<its name>`. */
  | 'post_from_file' | 'newsletter_from_file'
  /** `post_beside`: earlier words of a post beside the words of now, `<uuid>|<the version>`. */
  | 'post_beside'
  /** `post_email`: the one email a post brings, before it leaves. `post_up`: right after it went on the blog, or got its day. `post_google`: how Google shows it. */
  | 'post_email' | 'post_up' | 'post_google'
  /** `template`: one whole, as a reader gets it. `template_edit`: where it is laid out. `template_new`: a new one, or `copy:<key>` for a copy of one. `template_write`: something new begun with it, `<kind>|<key>`. `template_from`: a new one from a post. */
  | 'templates' | 'template' | 'template_edit' | 'template_new' | 'template_write' | 'template_from'
  /** `made_of`: everything kept once for all we write. `offer`, `story`, `author`: one of them, or `new`. `arrives`: whether our emails arrive. `letter_settings`: how many a day, our postal address, what people can choose. */
  | 'made_of' | 'offers' | 'offer' | 'stories' | 'story' | 'authors' | 'author' | 'subjects' | 'brand' | 'sources' | 'source' | 'arrives' | 'letter_settings' | 'sender';

export type Way = 'post' | 'email' | 'part' | 'words';

export interface Ask {
  news?: number;
  /** What it is about, in the person's own words; with news, what not to forget. */
  words?: string;
  ways: Way[];
  audience?: string | null;
  length?: 'short' | 'usual' | 'full';
  idea?: string;
}

export interface Writing {
  id: string;
  state: 'writing' | 'ready' | 'failed' | 'stopped';
  title: string;
  steps: { name: string; detail?: string | null; state: 'done' | 'now' | 'later' }[];
  /** What was written; `ref` opens it. */
  made: { what: Way; ref: string; title: string; detail?: string | null; read?: boolean }[];
  /** What the assistant could not settle, and left out or marked. */
  unsure: { what: string; why: string }[];
  why: string | null;
  ask: Ask;
}

/** The product's assistant writes in the background, only because somebody pressed. */
export interface Writer {
  start: (ask: Ask) => Promise<Writing>;
  read: (id: string) => Promise<Writing>;
  stop: (id: string) => Promise<Writing>;
  /** The person opened what was written. */
  seen: (id: string, ref: string) => Promise<unknown>;
  /** Written and not read yet, being written, or not finished; the latest first. */
  waiting: () => Promise<Writing[]>;
}

/** What became of a notice: the product shows it, so the product counts. Null: not known, or not asked. */
export interface NoticeNumbers {
  should: number | null;
  saw: number;
  pressed: number | null;
  said: number | null;
}

/** What only the product knows about notices inside it. */
export interface NoticeHost {
  /** The kinds of people with an account; together they are everybody. */
  groups: { key: string; label: string }[];
  /** Null while the product has not begun to show it. */
  numbers: (uuid: string) => Promise<NoticeNumbers | null>;
  /** Its assistant writes the words, because somebody asked. */
  write?: (about: string) => Promise<{ title: string; words: string; button: string; link: string }>;
}

/** What only the product knows about sign-up pages: it sends their emails and takes in the file. */
export interface SignUpHost {
  /** What a new page asks a yes to. */
  consent: string;
  uploadFile: (page: string, file: File) => Promise<unknown>;
  mostMb: number;
  write?: (about: string, audience: string) => Promise<{ headline: string; intro: string }>;
  /** The emails somebody gets who signs up, as they arrive. `change` leads to where their words are changed. */
  emails: (page: { headline: string; gives: 'none' | 'file' | 'booking_link' }) => Promise<{ when: string; subject: string; from: string; html: string; text: string; change?: string }[]>;
  /** A page can be laid out by hand. */
  design: boolean;
}

/** What the product itself knows about a person with this address. Never passes through the shared service. */
export interface WithUs {
  name: string | null;
  /** "Has an account". Null: we know nobody with this address. */
  says: string | null;
  rows: { name: string; says?: string; to?: string; open?: string }[];
  /** Sends the email that asks "is it you?" once more. Unset: there is none to send. */
  sendAgain?: () => Promise<unknown>;
}

/** What only the product knows about people. */
export interface PeopleHost {
  withUs?: (email: string) => Promise<WithUs>;
  /** Keeps the proof that people said yes in writing, and answers its reference. */
  uploadProof?: (file: File) => Promise<string>;
  /** Where the words of the question to a brought list are changed; `last`: those of the last question. Null: nowhere yet. */
  changeQuestion?: (last: boolean) => Promise<string | null>;
}

/** What only the product knows about templates: it draws its own pages. */
export interface TemplatesHost {
  /** The address of a page that shows what is made with a template as a reader gets it. Null: it cannot be drawn. */
  frame?: (key: string) => Promise<string | null>;
  /** LinkedIn, Google and Medium templates are used here. */
  channels: boolean;
}

/** What only the product knows about what our writing is made of. */
export interface MadeOfHost {
  /** Its picture library. Unset: a photo and a logo are given by their address. */
  pictures?: SharePictureSource;
  /** The product's own phone field, with the country code apart. Unset: one plain field. */
  Phone?: ComponentType<{ id: string; value: string; onChange: (value: string) => void; disabled?: boolean }>;
  /** The countries whose waiting times can be followed. Unset: the choice is left out. */
  countries?: RadarCountry[];
  /** Where the button of an offer can lead, besides our news, a sign-up page and an address one writes. */
  leads: { label: string; kind: CtaActionKind; ref: string }[];
}

/** A case a client's story can come from, and how that client could be named. */
export interface StoryCase {
  id: string;
  title: string;
  client: string;
  /** What kind of case it was, as a reader understands it. */
  about: string;
  names: { full: string; first: string; where: string };
}

/** What only the product knows about clients: which cases went well, and how a client is asked for their yes. */
export interface StoriesHost {
  /** Cases that were approved, by the client's name or the case's. Unset: this person may not open cases. */
  find?: (words: string) => Promise<StoryCase[]>;
  /** Null: it is not there any more, or this person may not see it. */
  one: (id: string) => Promise<StoryCase | null>;
  /** Keeps their signed yes, and answers its reference. */
  uploadProof: (file: File) => Promise<string>;
  /** The email that asks them, before it goes. `nobody`: why it cannot go. */
  email: (story: number) => Promise<{ to: string; letter: Letter } | { nobody: string }>;
  ask: (story: number) => Promise<unknown>;
  /** What became of the question: the product sends it, so the product knows. */
  Asked?: ComponentType<{ story: number }>;
}

/** Somebody's own file, taken in by the product: its words are put into the parts of a page where the page is written. */
export interface FilesHost {
  /** Kept by the product, to be read where the words are put on the page. */
  keep: (file: File) => Promise<{ id: string; name: string }>;
  /** A picture kept where readers can see it: its address. */
  picture: (file: File) => Promise<string>;
  /** The kinds of file it can read, as a file field takes them. */
  accept: string;
  mostMb: number;
  /** The template a post from a file starts in. */
  template: string;
}

export interface EverydayHost {
  /** Unset: nothing can be begun from a file. */
  files?: FilesHost;
  stories?: StoriesHost;
  templates?: TemplatesHost;
  madeOf?: MadeOfHost;
  people?: PeopleHost;
  notices?: NoticeHost;
  signUp?: SignUpHost;
  href: (place: Place, ref?: string) => string;
  go: (href: string) => void;
  writer: Writer | null;
  /** The signed-in person's own address: "send me one" starts with it. */
  me?: string;
  /** Shows something as its reader gets it. Unset: not offered. */
  reader?: (what: { kind: 'post' | 'newsletter' | 'notice' | 'page'; uuid: string; title: string }) => void;
  /** Says that a page is open here, so two people never write in it at once. Unset: nobody is asked. */
  writingIn?: SaysItIsOpen;
}

const HostContext = createContext<EverydayHost | null>(null);

export function EverydayProvider({ host, children }: { host: EverydayHost; children: ReactNode }) {
  return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}

export function useEveryday(): EverydayHost {
  const host = useContext(HostContext);
  if (host === null) throw new Error('useEveryday: wrap the everyday pages in <EverydayProvider>.');

  return host;
}

/** Names the page in the host's top bar, with the way back. */
export function usePlace(title: string, subtitle?: string, back?: { label: string; href: string }): void {
  const label = back?.label;
  const href = back?.href;
  useGrowthChrome(useMemo(() => ({ title, subtitle, parent: label !== undefined && href !== undefined ? { label, href } : undefined, actions: [] }), [title, subtitle, label, href]));
}

export interface Read<T> {
  data: T | null;
  failed: boolean;
  again: () => void;
}

/** One read of the service: what was there stays on the page while it is read again. */
export function useRead<T>(path: string | null): Read<T> {
  const { request, onError } = useGrowth();
  const [turn, setTurn] = useState(0);
  const [got, setGot] = useState<{ path: string; data: T } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (path === null) return;
    let live = true;
    request<Envelope<T>>('GET', path)
      .then((body) => {
        if (!live) return;
        setGot({ path, data: unwrap(body) });
        setFailed(null);
      })
      .catch((e) => {
        if (!live) return;
        onError(e);
        setFailed(path);
      });

    return () => {
      live = false;
    };
  }, [request, onError, path, turn]);

  const again = useCallback(() => {
    setFailed(null);
    setTurn((t) => t + 1);
  }, []);

  return { data: got?.path === path ? got.data : null, failed: failed !== null && failed === path, again };
}

/** The words of a refusal, when the service gave any; anything else goes to the host's own error surface. */
export function refusalOf(e: unknown): string | null {
  const res = (e as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;

  return res !== undefined && (res.status === 409 || res.status === 422) && typeof res.data?.message === 'string' && res.data.message !== '' ? res.data.message : null;
}
