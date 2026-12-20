/*
 * @shirahcan/growth-ui/public: the reader-facing blog (blog on growth-service S8b-1). Built WITHOUT the
 * 'use client' mark, so a product's server components render it and pass it functions (a Link, a column): a
 * 'use client' module would hand a server component client references, and a function cannot cross that line.
 * Nothing here holds state or reads a provider.
 */
export { PublicBlogList, BlogCategoryRow, BlogCardGrid, BlogPager, BlogLeadStory, BlogCardCover, BlogCardByline } from './PublicBlogList';
export type { PublicBlogListProps } from './PublicBlogList';
export { PublicPostArticle } from './PublicPostArticle';
export { PublicBlogAuthorPage } from './PublicBlogAuthorPage';
export type { PublicBlogAuthorPageProps } from './PublicBlogAuthorPage';
export type { PublicPostArticleProps, PublicPostColumn, PublicPostPart } from './PublicPostArticle';
// G8b: a landing page with no design of its own (server-safe).
export { PublicLandingFrame } from './PublicLandingFrame';
export type { PublicLandingFrameProps } from './PublicLandingFrame';
export { blogDate, blogDateLine, blogPageHref, blogPageParam } from './dates';
export { postHead, postJsonLd } from './postHead';
export { MEDIA_WIDTHS, isStoredMedia, mediaAt, responsiveMedia } from './media';
export type { PostHead, PostHeadSite, PostHeadSource } from './postHead';
export { DEFAULT_PUBLIC_PATHS, DEFAULT_PUBLIC_WORDS, authorPath, categoryPath, postPath } from './types';
export type {
  BlogListMeta,
  PublicBlogCard,
  PublicBlogCardAuthor,
  PublicBlogCover,
  PublicBlogCategory,
  PublicBlogCta,
  PublicBlogPaths,
  PublicBlogPost,
  PublicBlogSource,
  PublicBlogWords,
  PublicLink,
  PublicReaderQuestion,
} from './types';
export { themeStyle } from '../theme';
export type { GrowthTheme } from '../theme';

// G7e3: a growth document's social card, drawn by the product's share-card page (a server component).
export { GrowthShareCard, growthCardStyle, readableOn, type GrowthCardPayload, type GrowthCardRenderer } from '../cards/GrowthShareCard';
