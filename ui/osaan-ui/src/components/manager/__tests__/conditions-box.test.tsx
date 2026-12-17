import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { renderWithProviders, screen, userEvent } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';
import { ConditionsBox, type Condition } from '../conditions-box';

const onSearch = vi.fn();
const onSubscribe = vi.fn();
const subscribe = () => screen.getByRole('button', { name: /^Tilaa haku$|^Tilattu$/ });

/** The page owns the conditions; this stands in for it */
function Box({ subscribed }: { subscribed?: boolean }) {
  const [conditions, setConditions] = useState<Condition[]>([]);
  return (
    <ConditionsBox
      conditions={conditions}
      onChange={setConditions}
      onSearch={onSearch}
      onSubscribe={onSubscribe}
      subscribed={subscribed}
    />
  );
}
const search = () => screen.getByRole('button', { name: 'Hae työntekijöitä' });
const addField = () => screen.queryByRole('combobox', { name: 'Lisää osaaminen' });

async function addSkill(user: ReturnType<typeof userEvent.setup>, typed: string, option: string) {
  await user.type(addField()!, typed);
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('ConditionsBox', () => {
  beforeEach(() => {
    onSearch.mockReset();
    onSubscribe.mockReset();
    server.use(
      getGetSkillsMockHandler({
        skills: [
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', name: 'Java' },
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4', name: 'JavaScript' },
          ...['Docker', 'Go', 'Rust', 'Ada'].map((name, i) => ({ id: `dddddddd-dddd-4ddd-8ddd-dddddddddd${i}0`, name })),
        ],
      })
    );
  });

  it('cannot search or subscribe before a skill is chosen', () => {
    renderWithProviders(<Box />);

    expect(search()).toBeDisabled();
    expect(subscribe()).toBeDisabled();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('turns a skill chosen from the catalogue into a condition at level 3', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await addSkill(user, 'jav', 'Java');

    const condition = screen.getByRole('listitem');
    expect(condition).toHaveTextContent('Java');
    expect(condition).toHaveTextContent('Osaava tai parempi');
    expect(screen.getByRole('button', { name: /^3 — / })).toHaveAttribute('aria-pressed', 'true');
    expect(search()).toBeEnabled();
  });

  it('searches with the chosen skill and level', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await addSkill(user, 'jav', 'JavaScript');
    await user.click(screen.getByRole('button', { name: /^4 — / }));
    expect(screen.getByRole('listitem')).toHaveTextContent('Edistynyt tai parempi');
    await user.click(search());

    expect(onSearch).toHaveBeenCalledWith([
      { skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4', skillName: 'JavaScript', minRating: 4 },
    ]);
  });

  it('searches with every condition in the box, in the order they were added', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await addSkill(user, 'jav', 'JavaScript');
    await addSkill(user, 'doc', 'Docker');
    await user.click(search());

    expect(onSearch).toHaveBeenCalledWith([
      expect.objectContaining({ skillName: 'JavaScript', minRating: 3 }),
      expect.objectContaining({ skillName: 'Docker', minRating: 3 }),
    ]);
  });

  it('keeps a skill chosen again as the one condition it is', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await addSkill(user, 'jav', 'Java');
    await addSkill(user, 'jav', 'Java');

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(subscribe()).toBeEnabled();
  });

  it('subscribes to the conditions in the box, without searching them', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await addSkill(user, 'jav', 'Java');
    await user.click(screen.getByRole('button', { name: /^4 — / }));
    await user.click(subscribe());

    expect(onSubscribe).toHaveBeenCalledWith({
      skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
      skillName: 'Java',
      minRating: 4,
    });
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('shows Tilattu for a search that is a subscription, which still has the focus and cannot be pressed', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box subscribed />);

    await addSkill(user, 'jav', 'Java');
    subscribe().focus();
    await user.keyboard('{Enter}');

    expect(subscribe()).toHaveTextContent('Tilattu');
    expect(subscribe()).toHaveAttribute('aria-disabled', 'true');
    expect(subscribe()).toHaveFocus();
    expect(onSubscribe).not.toHaveBeenCalled();
  });

  it('says level 5 alone, as there is nothing above it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await addSkill(user, 'jav', 'Java');
    await user.click(screen.getByRole('button', { name: /^5 — / }));

    expect(screen.getByRole('listitem')).toHaveTextContent(/Asiantuntija$/);
  });

  it('takes five conditions and no more, and gives the field back when one is removed', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    for (const [typed, option] of [['jav', 'Java'], ['doc', 'Docker'], ['go', 'Go'], ['rus', 'Rust'], ['ad', 'Ada']]) {
      expect(addField()).toBeInTheDocument();
      await addSkill(user, typed, option);
    }
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(addField()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Poista ehto: Ada' }));

    expect(addField()).toBeInTheDocument();
    expect(addField()).toHaveFocus();
  });

  it('cannot search once the last condition is removed', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);
    await addSkill(user, 'jav', 'Java');

    await user.click(screen.getByRole('button', { name: 'Poista ehto: Java' }));

    expect(search()).toBeDisabled();
  });

  it('makes a subscription wait while the box holds several conditions, and says why', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);
    await addSkill(user, 'jav', 'Java');
    expect(screen.queryByText('Tilaus koskee toistaiseksi vain yhtä hakuehtoa.')).not.toBeInTheDocument();

    await addSkill(user, 'doc', 'Docker');

    expect(subscribe()).toBeDisabled();
    expect(subscribe()).toHaveAccessibleDescription('Tilaus koskee toistaiseksi vain yhtä hakuehtoa.');
    expect(search()).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Poista ehto: Docker' }));

    expect(subscribe()).toBeEnabled();
    expect(screen.queryByText('Tilaus koskee toistaiseksi vain yhtä hakuehtoa.')).not.toBeInTheDocument();
  });

  it('refuses a skill that was typed but not chosen from the catalogue', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await user.type(addField()!, 'cobol');
    await user.tab();

    expect(await screen.findByText('Valitse osaaminen luettelosta.')).toBeInTheDocument();
    expect(search()).toBeDisabled();
  });

  it('names its list, its level groups and its field', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(addField()).toHaveAttribute('placeholder', 'Lisää osaaminen…');

    await addSkill(user, 'jav', 'Java');

    expect(screen.getByRole('list', { name: 'Hakuehdot' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Vähimmäistaso: Java' })).toBeInTheDocument();
    const pressed = screen.getAllByRole('button', { name: /^\d — / }).map((b) => b.getAttribute('aria-pressed'));
    expect(pressed).toEqual(['false', 'false', 'true', 'false', 'false']);
  });

  it('puts the focus on the level of the skill just chosen, and leaves it alone otherwise', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);
    expect(document.body).toHaveFocus();

    await addSkill(user, 'jav', 'Java');
    expect(screen.getByRole('button', { name: /^3 — / })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Poista ehto: Java' }));
    await user.click(document.body);
    expect(document.body).toHaveFocus();
  });

  it('shows the error only for text left unchosen, and clears it when typing goes on', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);
    const error = 'Valitse osaaminen luettelosta.';

    await user.click(addField()!);
    await user.tab();
    expect(screen.queryByText(error)).not.toBeInTheDocument();

    await user.type(addField()!, 'cobol');
    expect(screen.queryByText(error)).not.toBeInTheDocument();

    await user.tab();
    expect(await screen.findByText(error)).toBeInTheDocument();
    expect(addField()).toHaveAttribute('aria-invalid', 'true');
    expect(addField()).toHaveAccessibleDescription(error);

    await user.type(addField()!, 'x');
    expect(screen.queryByText(error)).not.toBeInTheDocument();
  });

  it('does not complain about a field holding only spaces', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Box />);

    await user.type(addField()!, '   ');
    await user.tab();

    expect(screen.queryByText('Valitse osaaminen luettelosta.')).not.toBeInTheDocument();
  });
});
