import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { PostTemplate, TemplatePreview } from './useCreatePostFlow';
import { useGrowth } from '../GrowthProvider';
import { CHANNEL_FRAMES } from './share/channelFrames';
import { isChannelKind, StillFrame, type ChannelKind } from './share/ShareFrames';

/**
 * The template picker as preview cards (owner 2026-11-17: "The template selection step should use preview cards (similar
 * to what MS Word does) so the user can see what to expect before proceeding"). Each card is a page: the template drawn
 * as a new post from it would open (the host draws the service's tree), scaled to the card, with its name under it.
 *
 * A radio group: the picked card is the one tab stop, the arrow keys move the choice, Space or Enter picks. The page
 * inside a card is a picture only (inert), so nothing in it can take focus or a click. When the host draws no preview,
 * or the template cannot be drawn, the card shows the template's shape in grey bars from its parts.
 */
export interface TemplateCardsProps {
  templates: PostTemplate[];
  previews: Record<string, TemplatePreview | null>;
  value: string | null;
  onChange: (key: string) => void;
  /** Draws a template's tree as the product draws a post (Portify: its PML renderer). */
  renderPreview?: (tree: unknown[]) => ReactNode;
}

/** The width a preview is drawn at before it is scaled down to the card (a post's reading width plus its margins). */
const PAGE_WIDTH = 960;

/** The width a reader's page is framed at (a desktop window), and how much of it a card shows. */
const FRAME_WIDTH = 1440;
const FRAME_HEIGHT = 2200;

export function TemplateCards({ templates, previews, value, onChange, renderPreview }: TemplateCardsProps) {
  const cards = useRef<Array<HTMLDivElement | null>>([]);
  const group = useId();
  const at = Math.max(0, templates.findIndex((t) => t.key === value));

  const move = (e: KeyboardEvent<HTMLDivElement>, index: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (step !== 0) {
      e.preventDefault();
      const next = (index + step + templates.length) % templates.length;
      const picked = templates[next];
      if (picked) onChange(picked.key);
      cards.current[next]?.focus();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      const picked = templates[index];
      if (picked) onChange(picked.key);
    }
  };

  return (
    <div role="radiogroup" aria-label="Template" className="gr-template-cards">
      {templates.map((t, index) => {
        const on = t.key === value;
        const preview = previews[t.key];

        return (
          <div
            key={t.key}
            ref={(el) => {
              cards.current[index] = el;
            }}
            role="radio"
            aria-checked={on}
            aria-label={t.name}
            aria-describedby={`${group}-${index}`}
            tabIndex={index === at ? 0 : -1}
            className={`gr-template-card${on ? ' gr-template-card-on' : ''}`}
            onClick={() => onChange(t.key)}
            onKeyDown={(e) => move(e, index)}
          >
            <ScaledPage width={preview?.frame ? FRAME_WIDTH : PAGE_WIDTH}>
              {preview?.frame ? (
                <ReaderPage src={preview.frame} title={`${t.name} preview`} />
              ) : preview === undefined ? (
                <span className="gr-template-loading">Drawing the preview…</span>
              ) : preview && preview.tree && renderPreview ? (
                renderPreview(preview.tree)
              ) : preview && preview.html ? (
                // An email template is html already: drawn in a frame with NO permissions (no scripts, no same origin),
                // so a starter's markup can never run or reach the page; a picture, like every card.
                <iframe title={`${t.name} preview`} sandbox="" srcDoc={inTheLightScheme(withPicturePlaceholders(preview.html))} tabIndex={-1} scrolling="no" className="gr-template-frame" style={{ width: PAGE_WIDTH, height: 1400, border: 0, colorScheme: 'light' }} />
              ) : (
                <Shape nodes={preview?.nodes ?? []} />
              )}
            </ScaledPage>
            <span className="gr-template-name">
              <span>{t.name}</span>
              {on ? (
                <span className="gr-template-check" aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg>
                </span>
              ) : null}
            </span>
            <span className="gr-template-meta" id={`${group}-${index}`}>
              {t.parts} {t.parts === 1 ? 'part' : 'parts'}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * A template's thumbnail outside the picker (the Templates page, growth templates D1): the same page the picker's card
 * draws, so a template looks the same in both places. `undefined` while it loads; `null` when it cannot be drawn.
 */
export function TemplateThumb({ name, preview }: { name: string; preview: TemplatePreview | null | undefined }) {
  return (
    // A drawn page, email or channel piece fills the card edge to edge at its OWN width (owner 2026-12-14: "why aren't
    // the thumbnails filling each column/card?"): an email drawn at 960px sat as a strip in a grey margin.
    <ScaledPage
      width={preview?.frame ? FRAME_WIDTH : preview?.channel && isChannelKind(preview.channel.kind) ? CHANNEL_WIDTHS[preview.channel.kind] : preview?.html ? EMAIL_WIDTH : PAGE_WIDTH}
      bare={Boolean(preview?.frame || preview?.channel || preview?.html)}
    >
      {preview?.channel && isChannelKind(preview.channel.kind) ? (
        <StillFrame>
          <ChannelThumb kind={preview.channel.kind} fields={preview.channel.fields} />
        </StillFrame>
      ) : preview?.frame ? (
        <ReaderPage src={preview.frame} title={`${name} preview`} />
      ) : preview?.html ? (
        <iframe title={`${name} preview`} sandbox="" srcDoc={inTheLightScheme(withPicturePlaceholders(preview.html))} tabIndex={-1} scrolling="no" className="gr-template-frame" style={{ width: EMAIL_WIDTH, height: 1400, border: 0, colorScheme: 'light' }} />
      ) : preview === undefined ? (
        <span className="gr-template-loading">Drawing the preview…</span>
      ) : (
        <Shape nodes={preview?.nodes ?? []} />
      )}
    </ScaledPage>
  );
}

/**
 * The product's reader page with a sample post, as a still picture (growth templates D3): fetched once, its scripts and
 * `<noscript>` blocks taken out and a `<base>` added so its styles, fonts and pictures still load, then drawn in a frame
 * that may not run anything. Framing the page itself ran the whole app in every card, and a frame forbidden to run it
 * logged a blocked script for each of its scripts (45 on one card, Loop 1 2026-11-20).
 */
function ReaderPage({ src, title, full = false }: { src: string; title: string; /** The whole page, scrolling in its frame (the preview dialog), at desktop or phone width. */ full?: false | 'desktop' | 'mobile' }) {
  const [html, setHtml] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(src, { credentials: 'same-origin', headers: { Accept: 'text/html' } })
      .then((res) => (res.ok ? res.text() : null))
      .then((page) => {
        if (live && page) setHtml(stillPage(page, src));
      })
      .catch(() => undefined);

    return () => {
      live = false;
    };
  }, [src]);

  if (html === null) return <span className="gr-template-loading">Drawing the preview…</span>;

  return full ? (
    <FullFrame title={title} html={html} mobile={full === 'mobile'} />
  ) : (
    <iframe title={title} srcDoc={html} sandbox="allow-same-origin" tabIndex={-1} scrolling="no" className="gr-template-frame" style={{ width: FRAME_WIDTH, height: FRAME_HEIGHT, border: 0, colorScheme: 'light' }} />
  );
}

/**
 * A page or email drawn whole, at its own full height (owner 2026-12-14: "the modal shouldn't have double
 * scrollbars"): the frame never scrolls, it grows to its content, so the dialog's body is the one scroller. The frame
 * may be read from here (`allow-same-origin`) but runs nothing (no `allow-scripts`), so measuring it is safe. Pictures
 * that load late grow it again.
 */
function FullFrame({ title, html, mobile }: { title: string; html: string; mobile: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(600);

  useEffect(() => {
    const el = frame.current;
    if (!el) return undefined;
    let watch: ResizeObserver | null = null;
    const fit = () => {
      const doc = el.contentDocument?.documentElement;
      if (doc) setHeight(Math.max(200, doc.scrollHeight));
    };
    const onLoad = () => {
      fit();
      const doc = el.contentDocument?.documentElement;
      if (doc && typeof ResizeObserver !== 'undefined') {
        watch?.disconnect();
        watch = new ResizeObserver(fit);
        watch.observe(doc);
      }
    };
    el.addEventListener('load', onLoad);
    // A page that finished before the listener was on still gets measured.
    if (el.contentDocument?.readyState === 'complete' && el.contentDocument.body?.childElementCount) onLoad();

    return () => {
      el.removeEventListener('load', onLoad);
      watch?.disconnect();
    };
  }, [html, mobile]);

  return (
    <iframe
      ref={frame}
      key={mobile ? 'mobile' : 'desktop'}
      title={title}
      srcDoc={html}
      sandbox="allow-same-origin"
      scrolling="no"
      className={`gr-template-full-frame${mobile ? ' gr-template-full-frame-mobile' : ''}`}
      style={{ height, colorScheme: 'light' }}
    />
  );
}

/**
 * A template drawn whole, as its reader gets it (owner 2026-12-14: "clicking on a card should open a full preview"):
 * a blog or landing page template as the product's page, a newsletter as the email, a channel piece in its channel's
 * frame at Desktop or Mobile. The page and the email scroll inside their own frame, so the dialog stays bounded.
 */
export function TemplateFullPreview({ name, preview }: { name: string; preview: TemplatePreview | null | undefined }) {
  const [width, setWidth] = useState<'desktop' | 'mobile'>('desktop');

  if (preview === undefined) return <span className="gr-hint">Drawing the preview…</span>;

  // Desktop and Mobile for every kind, as the reference's preview offers them; Mobile narrows the frame to a phone.
  const toggle = (
    <div role="group" aria-label="Preview width" style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
      {(['desktop', 'mobile'] as const).map((w) => (
        <button key={w} type="button" aria-pressed={width === w} className={`gr-button ${width === w ? 'gr-button-primary' : 'gr-button-quiet'}`} onClick={() => setWidth(w)} style={{ whiteSpace: 'nowrap', outline: 'none' }}>
          {w === 'desktop' ? 'Desktop' : 'Mobile'}
        </button>
      ))}
    </div>
  );
  if (!canBeDrawn(preview)) return <p className="gr-hint">This template could not be drawn. Open it to see its parts.</p>;

  return (
    <div className="gr-stack">
      {toggle}
      <TemplateWhole name={name} preview={preview} width={width} />
    </div>
  );
}

/** There is something to show a reader; otherwise only its shape is known. */
export function canBeDrawn(preview: TemplatePreview | null | undefined): preview is TemplatePreview {
  return Boolean(preview && ((preview.channel && isChannelKind(preview.channel.kind)) || preview.frame || preview.html));
}

/** The page, the email or the channel piece itself, at its full height. */
export function TemplateWhole({ name, preview, width }: { name: string; preview: TemplatePreview; width: 'desktop' | 'mobile' }) {
  if (preview.channel && isChannelKind(preview.channel.kind)) return <ChannelThumb kind={preview.channel.kind} fields={preview.channel.fields} width={width} />;
  if (preview.frame) return <ReaderPage src={preview.frame} title={`${name} preview`} full={width} />;

  return <FullFrame title={`${name} preview`} html={inTheLightScheme(withPicturePlaceholders(preview.html ?? ''))} mobile={width === 'mobile'} />;
}

/** A page with nothing that runs, and its addresses read from where it came from. */
export function stillPage(html: string, src: string): string {
  const base = typeof window === 'undefined' ? src : new URL(src, window.location.href).href;
  const still = html
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '')
    .replace(/<noscript\b[\s\S]*?<\/noscript\s*>/gi, '')
    // Every preload goes: a still picture fetches nothing ahead, and an unused image preload (the site header's logo)
    // only warns in the admin's console.
    .replace(/<link\b[^>]*\brel=["']?(?:modulepreload|preload)["']?[^>]*>/gi, '');
  const tag = `<base href="${base.replace(/"/g, '&quot;')}">`;

  return /<head[^>]*>/i.test(still) ? still.replace(/<head[^>]*>/i, (head) => head + tag) : tag + still;
}

/** A grey "picture goes here" box, for a template's picture the author has not chosen yet. */
const PICTURE_PLACEHOLDER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="240" viewBox="0 0 600 240"><rect width="600" height="240" fill="#e2e8f0"/><text x="300" y="128" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" fill="#64748b">Picture</text></svg>',
)}`;

/**
 * An email template's preview with each picture still waiting for its address (`src="{{hero_image_url}}"`) drawn as a
 * grey placeholder instead of a broken image: the template has a picture there, and the author picks it.
 */
function withPicturePlaceholders(html: string): string {
  return html.replace(/(<img\b[^>]*?\ssrc=)(["'])\{\{\s*[a-z0-9_]+\s*\}\}\2/gi, (_m, before: string, quote: string) => `${before}${quote}${PICTURE_PLACEHOLDER}${quote}`);
}

/** Any `(prefers-color-scheme: …)` feature, wherever it sits in a media query. */
const SCHEME_FEATURE = /\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi;

/**
 * The email in its LIGHT scheme, whatever the viewer's system prefers. A frame's `prefers-color-scheme` follows the
 * viewer's OS, so on a dark-mode laptop the template cards drew dark emails beside a light page (Loop 1, 2026-11-17).
 * Every scheme feature becomes always (light) or never (dark) true, and the document declares light; the same rule as
 * pml-ui's `forceColorScheme`, kept here because growth-ui does not depend on pml-ui.
 */
export function inTheLightScheme(html: string): string {
  const forced = html.replace(SCHEME_FEATURE, (_m, scheme: string) => (scheme.toLowerCase() === 'light' ? '(min-width: 0px)' : '(max-width: 0px)'));
  const declare = '<meta name="color-scheme" content="light"><style>:root{color-scheme:light}</style>';

  return /<head[^>]*>/i.test(forced) ? forced.replace(/<head[^>]*>/i, (head) => head + declare) : declare + forced;
}

/** A page drawn at `width` and scaled to the card's width; a picture, never something to press. */
/** A channel frame is narrower than a page: a LinkedIn or Google card at its own desktop width, with its grey around it. */
/** The reference gallery's thumbnail widths, exactly (its `ph`: Google Business 460, every other channel 760). */
const CHANNEL_WIDTHS: Record<ChannelKind, number> = { linkedin_post: 760, linkedin_article: 760, google_post: 460, medium: 760 };

/** An email is drawn at its own 600px, as the reference gallery draws it, so it fills the card. */
const EMAIL_WIDTH = 600;

/** A channel template's card (mirror F3): its finished piece in the channel's own frame, named as the product. */
function ChannelThumb({ kind, fields, width = 'desktop' }: { kind: ChannelKind; fields: Record<string, unknown>; width?: 'desktop' | 'mobile' }) {
  const { words } = useGrowth();
  const Frame = CHANNEL_FRAMES[kind];

  return <Frame fields={fields} brand={{ name: words.product }} width={width} />;
}

function ScaledPage({ children, width = PAGE_WIDTH, bare = false }: { children: ReactNode; width?: number; /** A drawn page: no margin of its own. */ bare?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setScale(entry.contentRect.width / width);
    });
    watch.observe(el);

    return () => watch.disconnect();
  }, [width]);

  return (
    <div ref={box} className="gr-template-page" aria-hidden="true">
      <div className={`gr-template-page-inner${bare ? ' gr-template-page-bare' : ''}`} style={{ width, transform: `scale(${scale})` }} {...{ inert: true }}>
        {children}
      </div>
    </div>
  );
}

type Bar = 'title' | 'image' | 'heading' | 'lines' | 'callout' | 'table' | 'cta' | 'list';

/** What a top-level node looks like at a glance. */
function barOf(node: Record<string, unknown>): Bar | null {
  if ('comment' in node) return null;
  const name = String(node.primitive ?? node.component ?? '');
  const part = String(node.part ?? '');
  if (part === 'header' || name === 'post_header') return 'title';
  if (name === 'post_cover' || name === 'image') return 'image';
  if (name === 'post_cta' || name === 'post_story' || name === 'post_related') return 'cta';
  if (name === 'faq' || name === 'toc' || name === 'list') return 'list';
  if (name === 'table' || part === 'data') return 'table';
  if (name === 'callout') return 'callout';
  if (name === 'heading') return 'heading';

  return 'lines';
}

/** The template's shape in grey bars, top to bottom, for a card with no drawn preview. */
function Shape({ nodes }: { nodes: unknown[] }) {
  const bars = nodes
    .filter((n): n is Record<string, unknown> => typeof n === 'object' && n !== null)
    .map(barOf)
    .filter((b): b is Bar => b !== null)
    .slice(0, 14);

  return (
    <div className="gr-shape">
      {bars.map((bar, i) => (
        <div key={i} className={`gr-shape-${bar}`}>
          {bar === 'lines' || bar === 'list' ? (
            <>
              <i />
              <i />
              <i />
            </>
          ) : null}
        </div>
      ))}
    </div>
  );
}
