import { GoogleUpdateFrame, LinkedInArticleFrame, LinkedInPostFrame, MediumStoryFrame, type ChannelKind, type FrameProps } from './ShareFrames';

/**
 * Each channel's frame by its kind: ONE map, read by Share this post (a piece made from a post) and the Templates page (a
 * channel template, growth templates mirror F3), so both draw a LinkedIn post exactly the same way.
 */
export const CHANNEL_FRAMES: Record<ChannelKind, (props: FrameProps) => React.JSX.Element> = {
  linkedin_post: LinkedInPostFrame,
  linkedin_article: LinkedInArticleFrame,
  google_post: GoogleUpdateFrame,
  medium: MediumStoryFrame,
};

/** What each channel kind is called on a card. */
export const CHANNEL_LABELS: Record<ChannelKind, string> = {
  linkedin_post: 'LinkedIn post',
  linkedin_article: 'LinkedIn article',
  google_post: 'Google Business update',
  medium: 'Medium story',
};
