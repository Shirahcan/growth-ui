import { describe, expect, it } from 'vitest';
import { isStoredMedia, mediaAt, responsiveMedia } from '../src/public/media';

const ID = '0198f2c4-5a1b-7c3d-9e8f-0123456789ab';

/** Smaller copies of a stored picture (growth go-live phase 06). */
describe('stored picture sizes', () => {
  it('knows the product’s own picture store, relative or absolute, and nothing else', () => {
    expect(isStoredMedia(`/media/${ID}.jpg`)).toBe(true);
    expect(isStoredMedia(`https://portify.shirah.co/media/${ID}.webp`)).toBe(true);
    expect(isStoredMedia(`/media/${ID}.gif`)).toBe(false);
    expect(isStoredMedia(`/media/${ID}.jpg?w=480`)).toBe(false);
    expect(isStoredMedia('https://images.example.com/cover.jpg')).toBe(false);
    expect(isStoredMedia(null)).toBe(false);
  });

  it('asks the store for the widths it makes, and leaves any other picture as given', () => {
    const r = responsiveMedia(`/media/${ID}.jpg`, '100vw');
    expect(r.src).toBe(`/media/${ID}.jpg?w=960`);
    expect(r.srcSet).toBe(`/media/${ID}.jpg?w=480 480w, /media/${ID}.jpg?w=960 960w, /media/${ID}.jpg?w=1600 1600w`);
    expect(r.sizes).toBe('100vw');

    expect(responsiveMedia('https://images.example.com/cover.jpg', '100vw')).toEqual({ src: 'https://images.example.com/cover.jpg' });
    expect(mediaAt(`/media/${ID}.png`, 480)).toBe(`/media/${ID}.png?w=480`);
    expect(mediaAt('https://elsewhere.example/a.png', 480)).toBe('https://elsewhere.example/a.png');
  });
});
