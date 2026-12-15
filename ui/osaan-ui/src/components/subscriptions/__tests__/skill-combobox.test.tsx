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
      <SkillCombobox value={value} onChange={setValue} onSelect={onSelect} />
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
        skills: [
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', name: 'Java' },
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4', name: 'JavaScript' },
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

  describe('as a form field', () => {
    function Field({ invalid }: { invalid?: boolean }) {
      const [value, setValue] = useState('');
      return (
        <SkillCombobox
          variant="field"
          value={value}
          onChange={setValue}
          onSelect={onSelect}
          placeholder="Lisää osaaminen…"
          invalid={invalid}
          describedBy={invalid ? 'why' : undefined}
        />
      );
    }

    it('lists plain names under the placeholder, with no heading or numbers', async () => {
      const user = userEvent.setup();
      renderWithProviders(<Field />);
      await user.type(input(), 'Jav');

      const list = await screen.findByRole('listbox', { name: 'Lisää osaaminen…' });
      expect(screen.queryByText('Osaamisrekisteri')).not.toBeInTheDocument();
      expect(list).not.toHaveTextContent(/0\d/);
      expect(screen.queryByText('›')).not.toBeInTheDocument();
    });

    it('says when it is invalid, and what describes the problem', () => {
      renderWithProviders(<Field invalid />);

      expect(input()).toHaveAttribute('aria-invalid', 'true');
      expect(input()).toHaveAttribute('aria-describedby', 'why');
    });
  });

  it('keeps its heading, numbers and marker by default', async () => {
    const user = userEvent.setup();
    await openSuggestions(user);

    expect(screen.getByRole('listbox', { name: 'Osaamisrekisteri' })).toHaveTextContent('01Java');
    expect(screen.getByText('›')).toBeInTheDocument();
    expect(input()).not.toHaveAttribute('aria-invalid');
  });
});
