import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { RatingBar } from '../rating-bar';
import { RatingInput } from '../rating-input';

const filled = (parts: Element[]) => parts.map((part) => (part as HTMLElement).style.backgroundColor !== '');

// A level is told by how many parts are filled, so that colour is not the only difference
describe('rating fill', () => {
  it('fills as many segments as the rating and names it', () => {
    renderWithProviders(<RatingBar rating={3} />);

    const bar = screen.getByRole('img', { name: '3/5 Osaava' });
    expect(filled([...bar.children])).toEqual([true, true, true, false, false]);
  });

  it('fills the input up to the chosen level', () => {
    renderWithProviders(<RatingInput value={2} onChange={vi.fn()} />);

    expect(filled(screen.getAllByRole('button'))).toEqual([true, true, false, false, false]);
  });
});
