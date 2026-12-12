import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoogleUpdateFrame, LinkedInArticleFrame, LinkedInPostFrame, MediumStoryFrame } from '../src';
import { linkedinArticleCopy, linkedinPostText, markdownBlocks, mediumCopy } from '../src/blog/share/compose';

const brand = { name: 'Acme' };
const long = 'A'.repeat(250);

/** The four destination previews (growth templates mirror C3a): the reference's cut-offs, expanders and labels. */
describe('the share frames', () => {
  it('cuts a LinkedIn post at 210 characters and "see more" opens the rest', () => {
    render(<LinkedInPostFrame fields={{ hook: long }} brand={brand} />);

    expect(screen.getByText('A'.repeat(210), { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '…see more' }));
    expect(screen.queryByRole('button', { name: '…see more' })).toBeNull();
    expect(screen.getByText(long)).toBeTruthy();
  });

  it('shows a short LinkedIn post whole, with the brand and no broken picture', () => {
    const { container } = render(<LinkedInPostFrame fields={{ hook: 'Short.' }} brand={brand} />);

    expect(screen.queryByRole('button', { name: '…see more' })).toBeNull();
    expect(screen.getByText('Acme')).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Cover image')).toBeTruthy();
  });

  it('cuts a Google update at 80 characters with "More" and draws its pill button', () => {
    render(<GoogleUpdateFrame fields={{ kind: 'update', text: long, button: 'Book', link: 'https://acme.example/x' }} brand={brand} />);

    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Book' }).getAttribute('href')).toBe('https://acme.example/x');
    expect(screen.getByText('Update · Just now')).toBeTruthy();
  });

  it('draws the LinkedIn article card, its sections, takeaways and the link back', () => {
    render(
      <LinkedInArticleFrame
        fields={{ headline: 'The rule', share: 'Read this.', hook: 'Open.', sections: [{ heading: 'Step one', body: 'Do it.' }], takeaways: ['First'], source_url: 'https://acme.example/blog/rule', image_url: 'https://acme.example/c.jpg', image_alt: 'A cover' }}
        brand={brand}
        width="mobile"
      />,
    );

    expect(screen.getAllByText('The rule').length).toBe(2);
    expect(screen.getByText('Acme on LinkedIn · 1 min read')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Step one' })).toBeTruthy();
    expect(screen.getByText('Key takeaways')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'https://acme.example/blog/rule' })).toBeTruthy();
    expect(screen.getAllByAltText('A cover').length).toBe(2);
  });

  it('draws a Medium story from its Markdown with its tags', () => {
    render(<MediumStoryFrame fields={{ title: 'Why', subtitle: 'Because', body: '## Part\nOne line.\n\n- a\n- b', tags: ['Canada'] }} brand={brand} />);

    expect(screen.getByRole('heading', { name: 'Part' })).toBeTruthy();
    expect(screen.getByText('a')).toBeTruthy();
    expect(screen.getByText('Canada')).toBeTruthy();
  });
});

describe('what is copied out', () => {
  it('puts the LinkedIn post together in reading order, the source after the figure', () => {
    const text = linkedinPostText({ hook: 'H', pain: 'P', scenario: 'S', insights: [{ heading: 'I1', body: 'B1' }], data_stat: '12%', data_source: 'https://canada.ca/x', portify: 'Fit', question: 'Q?', hashtags: '#a #b #c' });

    expect(text).toBe('H\n\nP\n\nS\n\nI1\nB1\n\n12% (Source: https://canada.ca/x)\n\nFit\n\nQ?\n\n#a #b #c');
  });

  it('copies articles as formatted text with headings and a plain fallback', () => {
    const li = linkedinArticleCopy({ headline: 'T', hook: 'O', sections: [{ heading: 'S1', body: 'B' }], takeaways: ['K'], source_url: 'https://x.example/p' });
    expect(li.html).toContain('<h1>T</h1>');
    expect(li.html).toContain('<h2>S1</h2>');
    expect(li.html).toContain('<li>K</li>');
    expect(li.text).toContain('Read the full guide: https://x.example/p');

    const md = mediumCopy({ title: 'T', body: 'P <b>' });
    expect(md.html).toContain('<p>P &lt;b&gt;</p>');
  });

  it('reads only headings, bullets and paragraphs from Markdown', () => {
    expect(markdownBlocks('## A\n\ntext\nmore\n\n- x\n- y')).toEqual([
      { kind: 'h2', text: 'A' },
      { kind: 'p', text: 'text more' },
      { kind: 'ul', text: '', items: ['x', 'y'] },
    ]);
  });
});
