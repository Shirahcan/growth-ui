/**
 * Smaller copies of a stored picture (growth go-live phase 06, 2026-12-20).
 *
 * The public picture store answers `/media/{id}.{ext}?w=480|960|1600` with a WebP that wide (or the original when the
 * picture is already narrower). Only an address of that store gets a `srcSet`; any other picture (an outside address,
 * a data URL) is drawn as given, since nobody promises it can be resized.
 */
export const MEDIA_WIDTHS = [480, 960, 1600] as const;

const STORED = /^(?:https?:\/\/[^/?#]+)?\/media\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/i;

/** Whether an address is a picture in the product's own store (and so has smaller copies). */
export function isStoredMedia(url: string | null | undefined): url is string {
  return typeof url === 'string' && STORED.test(url.trim());
}

/** The address of one width of a stored picture; any other address unchanged. */
export function mediaAt(url: string, width: (typeof MEDIA_WIDTHS)[number]): string {
  return isStoredMedia(url) ? `${url.trim()}?w=${width}` : url;
}

/**
 * The `src`, `srcSet` and `sizes` for a picture that fills a frame of the given `sizes`. A stored picture loads the
 * smallest copy that fills its frame; anything else loads as given.
 */
export function responsiveMedia(url: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  if (!isStoredMedia(url)) return { src: url };
  const base = url.trim();

  return {
    src: `${base}?w=960`,
    srcSet: MEDIA_WIDTHS.map((w) => `${base}?w=${w} ${w}w`).join(', '),
    sizes,
  };
}
