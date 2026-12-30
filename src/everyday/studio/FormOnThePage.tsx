import type { ReactNode } from 'react';
import { LandingForm, type LandingFormProps } from '../../landing/public/LandingForm';
import type { LandingPage } from '../../landing/types';
import { useRead } from '../host';

/** Never called: the form on the page being written sends nothing. */
const nothing = () => Promise.reject(new Error('Nothing is sent from here.'));

/** The form as this sign-up page asks it, for the page it is written on. Its words are changed in the page's steps. */
export function FormOnThePage({ uuid, look, waiting }: { uuid: string; look?: LandingFormProps['look']; /** Until it is known what the page asks. */ waiting: ReactNode }) {
  const { data } = useRead<{ page: LandingPage }>(`landing-pages/${encodeURIComponent(uuid)}`);
  const p = data?.page;
  if (!p) return <>{waiting}</>;

  return <LandingForm preview look={look} asks={p.asks} questionLabel={p.question_label} buttonLabel={p.button_label} consentLabel={p.consent_label} submit={nothing} />;
}
