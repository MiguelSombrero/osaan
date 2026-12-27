import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { renderWithProviders, screen, userEvent } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';
import { SkillCombobox } from '../skill-combobox';

const onSelect = vi.fn();

function Combobox() {
  const [value, setValue] = useState('');
  return (
    <>
      <SkillCombobox value={value} onChange={setValue} onSelect={onSelect} placeholder="Lisää osaaminen…" />
      <button type="button">next</button>
    </>
  );
}

const input = () => screen.getByRole('combobox');

/** The option the input says is active, as a screen reader finds it. */
const activeOption = () =>
  document.getElementById(input().getAttribute('aria-activedescendant') ?? '');

describe('SkillCombobox', () => {
  beforeEach(() => {
    onSelect.mockReset();
    server.use(
      getGetSkillsMockHandler({
        page: 0, size: 12, totalElements: 2, totalPages: 1, first: true, last: true,
        skills: [
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', name: 'Java', approved: true, source: 'ADMIN' as const },
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4', name: 'JavaScript', approved: true, source: 'ADMIN' as const },
        ],
      })
    );
  });

  async function openSuggestions(user: ReturnType<typeof userEvent.setup>) {
    renderWithProviders(<Combobox />);
    expect(input()).toHaveAttribute('aria-expanded', 'false');
    await user.type(input(), 'Jav');
    await screen.findByRole('option', { name: 'Java' });
  }

  it('says the suggestions are open and which one the arrow keys have reached', async () => {
    const user = userEvent.setup();
    await openSuggestions(user);

    expect(input()).toHaveAttribute('aria-expanded', 'true');
    expect(input()).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
    expect(activeOption()).toBeNull();

    await user.keyboard('{ArrowDown}');
    expect(activeOption()).toBe(screen.getByRole('option', { name: 'Java' }));
    expect(activeOption()).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowDown}');
    expect(activeOption()).toBe(screen.getByRole('option', { name: 'JavaScript' }));

    await user.keyboard('{ArrowUp}');
    expect(activeOption()).toBe(screen.getByRole('option', { name: 'Java' }));

    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'Java' }));
    expect(input()).toHaveAttribute('aria-expanded', 'false');
    expect(input()).not.toHaveAttribute('aria-activedescendant');
  });

  it('closes the suggestions when focus leaves, without stopping on one', async () => {
    const user = userEvent.setup();
    await openSuggestions(user);

    await user.tab();

    expect(screen.getByRole('button', { name: 'next' })).toHaveFocus();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('names the list of suggestions after the placeholder', async () => {
    const user = userEvent.setup();
    await openSuggestions(user);

    expect(screen.getByRole('listbox', { name: 'Lisää osaaminen…' })).toBeInTheDocument();
  });

  it('says when it is invalid, and what describes the problem', () => {
    renderWithProviders(
      <SkillCombobox value="" onChange={vi.fn()} onSelect={onSelect} placeholder="Lisää osaaminen…" invalid describedBy="why" />
    );

    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(input()).toHaveAttribute('aria-describedby', 'why');
  });
});
