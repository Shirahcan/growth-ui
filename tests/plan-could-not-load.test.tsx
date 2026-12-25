import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthProvider, PlanCalendar, PlanIdeasView, PlanRadarView, RefreshQueueView } from '../src';

/** A Plan view whose first read fails: it says so and offers Try again, never "nothing here" and never an endless wait. */
const views = [
  ['ideas', <PlanIdeasView key="i" month="2026-11" onMonth={vi.fn()} />, /ideas could not be loaded/, /Nothing to suggest yet/,
    { month: '2026-11', plan_due: '2026-11-28', accepted: 0, ideas: [] }],
  ['calendar', <PlanCalendar key="c" month="2026-11" onMonth={vi.fn()} />, /calendar could not be loaded/, /^Mon$/, { items: [] }],
  ['radar', <PlanRadarView key="r" />, /radar could not be loaded/, /Nothing new/, { signals: [] }],
  ['needs a refresh', <RefreshQueueView key="q" postHref={(uuid) => uuid} />, /could not be checked/, /Nothing needs a refresh/, { items: [] }],
] as const;

describe('a Plan view that could not be read', () => {
  it.each(views)('%s says so, and Try again reads it', async (_name, ui, failure, empty, data) => {
    const request = vi.fn().mockRejectedValueOnce(new Error('No answer from the server')).mockResolvedValue({ data });
    const onError = vi.fn();
    render(
      <GrowthProvider product="portify" request={request as never} hrefFor={((tab: string) => tab) as never} onError={onError} words={{ assistant: 'Porter', audiences: {} }}>
        {ui}
      </GrowthProvider>,
    );
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');

    expect((await screen.findByRole('alert')).textContent).toMatch(failure);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(empty)).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(empty)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
