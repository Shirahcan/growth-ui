import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LetterView } from '../src/everyday/newsletter/LetterView';

const letter = { from: 'Portify', subject: 'What changed', preheader: '', html: '<p>Hello</p>', text: 'Hello' } as never;
const phone = (is: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: is, addEventListener: () => {}, removeEventListener: () => {} }));

/** Seen 2 January 2027: on a phone the email stood at the width of the window and its right side was cut. */
describe('an email shown before it is sent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens as a phone gets it on a phone, and as a computer gets it elsewhere', () => {
    phone(true);
    const { unmount } = render(<LetterView letter={letter} />);
    expect(screen.getByTitle('The email on a phone')).toBeTruthy();
    unmount();
    phone(false);
    render(<LetterView letter={letter} />);
    expect(screen.getByTitle('The email on a computer')).toBeTruthy();
  });

  it('is laid out at its own width and made smaller to fit, never cut', () => {
    phone(true);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
    render(<LetterView letter={letter} />);
    fireEvent.click(screen.getByText('On a computer'));
    const frame = screen.getByTitle('The email on a computer') as HTMLIFrameElement;
    expect(frame.style.width).toBe('640px');
    expect(frame.style.transform).toBe('scale(0.5)');
  });
});
