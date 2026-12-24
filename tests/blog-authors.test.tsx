import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BlogAuthors, GrowthProvider, authorBodyFrom, authorDraftFrom, type BlogAuthor } from '../src';
import { postJsonLd } from '../src/public';

const hrefFor = (tab: string) => `/admin/growth/${tab}`;

function mount(request: ReturnType<typeof vi.fn>, opts: { onNotice?: ReturnType<typeof vi.fn>; onError?: ReturnType<typeof vi.fn> } = {}) {
  return render(
    <GrowthProvider
      product="portify"
      request={request as never}
      hrefFor={hrefFor as never}
      onError={opts.onError ?? vi.fn()}
      onNotice={opts.onNotice ?? vi.fn()}
      words={{ audiences: {}, product: 'Portify' }}
    >
      <BlogAuthors onClose={vi.fn()} />
    </GrowthProvider>,
  );
}

const refusal = (errors: Record<string, string[]>) => Object.assign(new Error('refused'), { response: { status: 422, data: { errors } } });

const ada: BlogAuthor = {
  id: 3, name: 'Ada Okafor', role_line: 'RCIC, licence R512345', bio: 'Ada helps families.', photo_url: 'https://portify.example/ada.jpg', photo_alt: 'Ada',
  profile_url: 'https://www.linkedin.com/in/ada', is_default: true, sort: 0, archived: false, posts: 4, updated_at: null,
};
const ben: BlogAuthor = { id: 5, name: 'Ben Lee', role_line: null, bio: null, photo_url: null, photo_alt: null, profile_url: null, is_default: false, sort: 1, archived: true, posts: 1, updated_at: null };

/** Growth > Blog > Authors (owner 2026-12-19): the people posts name, managed in one dialog. */
describe('the blog authors manager', () => {
  it('lists each author with their role, default, post count and state, every change behind the row menu', async () => {
    const request = vi.fn(async () => ({ data: { authors: [ada, ben] } }));
    mount(request);

    expect(await screen.findByText('Ada Okafor')).toBeTruthy();
    expect(request.mock.calls[0]?.slice(0, 2)).toEqual(['GET', 'blog/authors']);
    expect(screen.getByText('RCIC, licence R512345')).toBeTruthy();
    expect(screen.getByText('Default for new posts')).toBeTruthy();
    expect(screen.getByText('4 posts')).toBeTruthy();
    expect(screen.getByText('Archived')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Actions for Ada Okafor'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Stop being the default', 'Copy profile link', 'Archive', 'Delete']);
  });

  it('an archived author offers Bring back, never Make the default', async () => {
    mount(vi.fn(async () => ({ data: { authors: [ben] } })));
    fireEvent.click(await screen.findByLabelText('Actions for Ben Lee'));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Edit', 'Bring back', 'Delete']);
  });

  it.each([[true], [false]])('archiving says new posts are left with no author only for the default one (%s)', async (isDefault) => {
    const onNotice = vi.fn();
    mount(vi.fn(async (method: string) => (method === 'GET' ? { data: { authors: [{ ...ada, is_default: isDefault }] } } : { data: { author: {} } })), { onNotice });
    fireEvent.click(await screen.findByLabelText('Actions for Ada Okafor'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));

    await waitFor(() => expect(onNotice).toHaveBeenCalled());
    expect(JSON.stringify(onNotice.mock.calls[0]).includes('New posts now start with no author')).toBe(isDefault);
  });

  it('adds an author with clean values and makes another the default', async () => {
    const onNotice = vi.fn();
    const request = vi.fn(async (method: string) => (method === 'GET' ? { data: { authors: [{ ...ada, is_default: false }] } } : { data: { author: {} } }));
    mount(request, { onNotice });

    fireEvent.click(await screen.findByRole('button', { name: 'Add an author' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Chidi Obi ' } });
    fireEvent.change(screen.getByLabelText('Role or credential (optional)'), { target: { value: 'Immigration writer' } });
    fireEvent.click(screen.getByLabelText('New posts start with this author'));
    fireEvent.click(screen.getByRole('button', { name: 'Add author' }));

    await waitFor(() =>
      expect(request).toHaveBeenCalledWith('POST', 'blog/authors', {
        name: 'Chidi Obi', role_line: 'Immigration writer', bio: null, photo_url: null, photo_alt: null, profile_url: null, is_default: true, sort: 0,
      }),
    );
    expect(onNotice).toHaveBeenCalled();

    fireEvent.click(await screen.findByLabelText('Actions for Ada Okafor'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Make the default' }));
    await waitFor(() => expect(request).toHaveBeenCalledWith('PUT', 'blog/authors/3', { is_default: true }));
  });

  it('a photo is chosen from the library in an author’s words; only an https picture is offered, as the service requires', async () => {
    const request = vi.fn(async () => ({ data: { authors: [] } }));
    const pictures = {
      list: vi.fn(async () => [{ url: 'http://localhost:8050/media/old.jpg', alt: 'Old' }, { url: 'https://cdn.example/face.jpg', alt: 'A face' }]),
    };
    render(
      <GrowthProvider product="portify" request={request as never} hrefFor={hrefFor as never} onError={vi.fn()} onNotice={vi.fn()} words={{ audiences: {}, product: 'Portify' }}>
        <BlogAuthors onClose={vi.fn()} pictures={pictures} />
      </GrowthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add an author' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose a photo' }));

    expect(await screen.findByText(/beside their name on every post they wrote/)).toBeTruthy();
    expect(screen.queryByText(/this version only/)).toBeNull();
    expect(await screen.findByText('1 picture is not shown: the blog can only show a photo with a secure (https) address.')).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Use Old' })).toBeNull();
    fireEvent.click(await screen.findByRole('listitem', { name: 'Use A face' }));
    expect(await screen.findByRole('button', { name: 'Choose another photo' })).toBeTruthy();
    expect(screen.getByLabelText('What the photo shows')).toHaveProperty('value', 'A face');
  });

  it('an upload that comes back without an https address is not picked, and the picker says why', async () => {
    const request = vi.fn(async () => ({ data: { authors: [] } }));
    const pictures = {
      list: vi.fn(async () => []),
      upload: vi.fn(async () => ({ url: 'http://localhost:8050/media/new.png', alt: null })),
    };
    const { container } = render(
      <GrowthProvider product="portify" request={request as never} hrefFor={hrefFor as never} onError={vi.fn()} onNotice={vi.fn()} words={{ audiences: {}, product: 'Portify' }}>
        <BlogAuthors onClose={vi.fn()} pictures={pictures} />
      </GrowthProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add an author' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose a photo' }));
    await screen.findByText(/beside their name on every post they wrote/);
    const input = container.ownerDocument.querySelector('input[type=file]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'face.png', { type: 'image/png' })] } });

    expect((await screen.findByRole('alert')).textContent).toBe('The picture was added to the library, but its address is not a secure (https) one, so the blog could not show it as a photo.');
    expect(screen.queryByRole('button', { name: 'Choose another photo' })).toBeNull();
  });

  it('shows the service refusal in place when an author posts name is deleted', async () => {
    const request = vi.fn(async (method: string) => {
      if (method === 'DELETE') throw refusal({ author: ['4 posts name this author. Archive the author instead: the posts keep them.'] });

      return { data: { authors: [ada] } };
    });
    const onError = vi.fn();
    mount(request, { onError });

    fireEvent.click(await screen.findByLabelText('Actions for Ada Okafor'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('4 posts name this author. Archive the author instead: the posts keep them.')).toBeTruthy();
    expect(onError).not.toHaveBeenCalled();
  });

  it('the draft round-trips an author and empty words go as null', () => {
    expect(authorBodyFrom(authorDraftFrom(ada))).toEqual({
      name: 'Ada Okafor', role_line: 'RCIC, licence R512345', bio: 'Ada helps families.', photo_url: 'https://portify.example/ada.jpg', photo_alt: 'Ada',
      profile_url: 'https://www.linkedin.com/in/ada', is_default: true, sort: 0,
    });
  });
});

describe("the article's author for search engines", () => {
  const site = { origin: 'https://portify.example', name: 'Portify' };
  const base = { slug: 'p', title: 'T', answer: 'A', published_at: null, updated_at: null, category: null, reader_questions: [] };

  it('a listed author is a full Person: job title, bio, photo and profile link', () => {
    const [article] = postJsonLd({ ...base, author_name: 'Ada Okafor', author: ada } as never, site as never);
    expect(article?.author).toEqual({
      '@type': 'Person', name: 'Ada Okafor', jobTitle: 'RCIC, licence R512345', description: 'Ada helps families.',
      image: 'https://portify.example/ada.jpg', url: 'https://www.linkedin.com/in/ada', sameAs: ['https://www.linkedin.com/in/ada'],
    });
  });

  it('a typed name stays a bare Person', () => {
    const [article] = postJsonLd({ ...base, author_name: 'Someone' } as never, site as never);
    expect(article?.author).toEqual({ '@type': 'Person', name: 'Someone' });
  });
});
