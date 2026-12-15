import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { renderWithProviders, screen, userEvent } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';
import { ConditionsBox } from '../conditions-box';

const onSearch = vi.fn();
const search = () => screen.getByRole('button', { name: 'Hae työntekijöitä' });
const addField = () => screen.queryByRole('combobox', { name: 'Lisää osaaminen' });

async function addSkill(user: ReturnType<typeof userEvent.setup>, typed: string, option: string) {
  await user.type(addField()!, typed);
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('ConditionsBox', () => {
  beforeEach(() => {
    onSearch.mockReset();
    server.use(
      getGetSkillsMockHandler({
        skills: [
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', name: 'Java' },
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4', name: 'JavaScript' },
        ],
      })
    );
  });

  it('cannot search before a skill is chosen', () => {
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);

    expect(search()).toBeDisabled();
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('turns a skill chosen from the catalogue into a condition at level 3', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);

    await addSkill(user, 'jav', 'Java');

    const condition = screen.getByRole('listitem');
    expect(condition).toHaveTextContent('Java');
    expect(condition).toHaveTextContent('Osaava tai parempi');
    expect(screen.getByRole('button', { name: /^3 — / })).toHaveAttribute('aria-pressed', 'true');
    expect(search()).toBeEnabled();
  });

  it('searches with the chosen skill and level', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);

    await addSkill(user, 'jav', 'JavaScript');
    await user.click(screen.getByRole('button', { name: /^4 — / }));
    expect(screen.getByRole('listitem')).toHaveTextContent('Edistynyt tai parempi');
    await user.click(search());

    expect(onSearch).toHaveBeenCalledWith({ skillName: 'JavaScript', minRating: 4 });
  });

  it('says level 5 alone, as there is nothing above it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);

    await addSkill(user, 'jav', 'Java');
    await user.click(screen.getByRole('button', { name: /^5 — / }));

    expect(screen.getByRole('listitem')).toHaveTextContent(/Asiantuntija$/);
  });

  it('takes one condition until the search takes more, and gives the field back when it is removed', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);

    await addSkill(user, 'jav', 'Java');
    expect(addField()).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Poista ehto: Java' }));

    expect(addField()).toBeInTheDocument();
    expect(addField()).toHaveFocus();
    expect(search()).toBeDisabled();
  });

  it('refuses a skill that was typed but not chosen from the catalogue', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);

    await user.type(addField()!, 'cobol');
    await user.tab();

    expect(await screen.findByText('Valitse osaaminen luettelosta.')).toBeInTheDocument();
    expect(search()).toBeDisabled();
  });

  it('names its list, its level groups and its field', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);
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
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);
    expect(document.body).toHaveFocus();

    await addSkill(user, 'jav', 'Java');
    expect(screen.getByRole('button', { name: /^3 — / })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Poista ehto: Java' }));
    await user.click(document.body);
    expect(document.body).toHaveFocus();
  });

  it('shows the error only for text left unchosen, and clears it when typing goes on', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);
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
    renderWithProviders(<ConditionsBox onSearch={onSearch} />);

    await user.type(addField()!, '   ');
    await user.tab();

    expect(screen.queryByText('Valitse osaaminen luettelosta.')).not.toBeInTheDocument();
  });
});
