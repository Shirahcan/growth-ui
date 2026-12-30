import { slugify } from '../../landing/useLandingFlow';
import type { LandingPage } from '../../landing/types';

/** What somebody gets for signing up. A place on a list is a page that sends nothing, known by its tag. */
export type Gives = 'file' | 'booking' | 'news' | 'place';
export type Asks = 'name' | 'country';

export const PLACE_TAG = 'place on a list';
export const BUTTONS: Record<Gives, string> = { file: 'Send it to me', booking: 'Choose a time', news: 'Send me the news', place: 'Keep a place for me' };

export interface PageDraft {
  gives: Gives | null;
  link: string;
  hasFile: boolean;
  title: string;
  line: string;
  audience: string;
  asks: Asks[];
  /** Null: no question of our own. */
  question: string | null;
  /** Null: the usual words for what it gives. */
  button: string | null;
  consent: string;
  lead: boolean;
  tags: string[];
  found: 'search' | 'link_only' | null;
  address: string;
  addressTouched: boolean;
}

export const blankPage = (consent: string, audience: string): PageDraft => ({
  gives: null, link: '', hasFile: false, title: '', line: '', audience, asks: [], question: null, button: null, consent, lead: false, tags: [], found: null, address: '', addressTouched: false,
});

export function draftOfPage(p: LandingPage): PageDraft {
  const gives: Gives = p.deliverable_kind === 'file' ? 'file' : p.deliverable_kind === 'booking_link' ? 'booking' : p.tags.includes(PLACE_TAG) ? 'place' : 'news';

  return {
    gives, link: p.booking_url ?? '', hasFile: p.has_file, title: p.headline, line: p.intro ?? '', audience: p.audience,
    // A page from before asks for the full name.
    asks: (p.asks ?? ['name']).filter((a): a is Asks => a === 'name' || a === 'country'),
    question: p.question_label, button: p.button_label === BUTTONS[gives] ? null : p.button_label, consent: p.consent_label, lead: p.creates_lead,
    tags: p.tags.filter((t) => t !== PLACE_TAG), found: p.search_exposure, address: p.slug, addressTouched: true,
  };
}

export const addressOf = (d: PageDraft): string => slugify(d.addressTouched ? d.address : d.title);
export const kindOf = (gives: Gives | null): 'none' | 'file' | 'booking_link' => (gives === 'file' ? 'file' : gives === 'booking' ? 'booking_link' : 'none');

/** What the service keeps. `name`: what we call it, kept when somebody gave it one of its own. */
export function bodyOfPage(d: PageDraft, was: LandingPage | null, design: boolean): Record<string, unknown> {
  const title = d.title.trim();

  return {
    name: (was !== null && was.name !== was.headline ? was.name : title).slice(0, 120), slug: addressOf(d), headline: title, intro: d.line.trim() || null,
    asks: d.asks, question_label: d.question?.trim() || null, button_label: (d.button ?? '').trim() || BUTTONS[d.gives ?? 'news'], consent_label: d.consent.trim(), audience: d.audience,
    tags: d.gives === 'place' ? [...d.tags, PLACE_TAG] : d.tags, deliverable_kind: kindOf(d.gives), booking_url: d.gives === 'booking' ? d.link.trim() : null, creates_lead: d.lead,
    search_exposure: d.found ?? 'search', ...(was === null ? { layout: design ? 'pml' : 'form' } : {}),
  };
}

export type Lack = 'gives' | 'file' | 'link' | 'title' | 'line' | 'question' | 'consent' | 'address';

export function lacksOf(d: PageDraft, file: File | null, step: 'gives' | 'says' | 'find'): Partial<Record<Lack, string>> {
  if (step === 'gives') {
    return {
      ...(d.gives === null ? { gives: 'Choose one.' } : {}),
      ...(d.gives === 'file' && file === null && !d.hasFile ? { file: 'Choose the PDF they get.' } : {}),
      ...(d.gives === 'booking' && !/^https:\/\/\S+$/.test(d.link.trim()) ? { link: 'Write the whole address of our calendar, starting with https://.' } : {}),
    };
  }
  if (step === 'says') {
    return {
      ...(d.title.trim() === '' ? { title: 'Write a title.' } : {}),
      ...(d.line.trim() === '' ? { line: 'Write a line or two.' } : {}),
      ...(d.question !== null && d.question.trim() === '' ? { question: 'Write the question.' } : {}),
      ...(d.consent.trim() === '' ? { consent: 'Write what they say yes to.' } : {}),
    };
  }

  return addressOf(d) === '' ? { address: 'Choose its address.' } : {};
}
