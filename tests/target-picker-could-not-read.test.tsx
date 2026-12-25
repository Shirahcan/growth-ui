import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthProvider, TargetPicker } from '../src';

/** Who a newsletter reaches: what could not be read is said, so nobody sends to a list they meant to leave out. */
describe('the audience picker when a read fails', () => {
  it('says the mailing lists and the people search could not be read', async () => {
    const request = vi.fn(async (_method: string, path: string) => {
      if (path.startsWith('audience/lists') || path.startsWith('audience/people')) throw new Error('No answer from the server');
      return { data: path.startsWith('audience/platform-groups') ? { groups: [] } : { reach: 3, left_out: [] } };
    });
    render(
      <GrowthProvider product="portify" request={request as never} hrefFor={((tab: string) => tab) as never} onError={vi.fn()} words={{ product: 'Portify', audiences: {} }}>
        <TargetPicker value={{ mode: 'all', include: [], exclude: [] }} onChange={vi.fn()} />
      </GrowthProvider>,
    );

    expect(await screen.findByText(/mailing lists could not be read/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Find someone by name or email'), { target: { value: 'Maria' } });
    expect(await screen.findByText(/does not mean nobody matches/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Find someone by name or email'), { target: { value: 'Mari' } });
    expect(screen.queryByText(/does not mean nobody matches/)).toBeNull();
  });
});
