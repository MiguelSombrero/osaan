import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, userEvent, within } from '@/test/renderWithProviders';
import { SkillCard } from '../skill-card';

const skill = { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', name: 'Java' };

function renderCard(selected: boolean) {
  const onToggle = vi.fn();
  renderWithProviders(
    <SkillCard skill={skill} selected={selected} rating={null} onToggle={onToggle} onRate={vi.fn()} />
  );
  return onToggle;
}

describe('SkillCard', () => {
  // A screen reader announces a control inside a control as one, and focus enters both
  it('keeps its buttons outside the checkbox', () => {
    renderCard(true);

    const checkbox = screen.getByRole('checkbox', { name: 'Java' });
    expect(within(checkbox).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Poista Java' })).toBeInTheDocument();
  });

  it('selects and deselects the skill from the keyboard', async () => {
    const user = userEvent.setup();
    const onToggle = renderCard(true);

    screen.getByRole('checkbox', { name: 'Java' }).focus();
    await user.keyboard(' ');

    expect(onToggle).toHaveBeenCalledWith(skill);
  });

  // The closed rating control is drawn with no height: focus would land on nothing visible
  it('keeps the rating buttons out of reach until the skill is selected', () => {
    renderCard(false);

    expect(screen.getByRole('button', { name: '3 — Osaava' }).closest('[inert]')).not.toBeNull();
  });

  it('claims no level of your own for a skill you do not have', () => {
    renderCard(false);

    expect(screen.getByRole('checkbox', { name: 'Java' })).not.toHaveAttribute('aria-describedby');
  });
});
