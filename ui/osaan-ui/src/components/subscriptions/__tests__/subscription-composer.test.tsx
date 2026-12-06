import { beforeEach, describe, it, expect, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { renderWithProviders, screen, userEvent, waitFor } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';
import { SubscriptionComposer } from '../subscription-composer';

const JAVA_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2';
const skillLabel = 'Kun joku lisää osaamisen';

describe('SubscriptionComposer', () => {
  beforeEach(() => {
    server.use(
      getGetSkillsMockHandler({
        skills: [
          { id: JAVA_ID, name: 'Java' },
          { id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd4', name: 'JavaScript' },
        ],
      })
    );
  });

  async function chooseJava(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole('textbox', { name: skillLabel }), 'Java');
    await user.click(await screen.findByRole('button', { name: /^01\s*Java$/ }));
  }

  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await chooseJava(user);
    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: /avaa vahti/i }));
  }

  it('disables submit while the form is empty', () => {
    renderWithProviders(<SubscriptionComposer onCreate={vi.fn()} />);
    expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeDisabled();
  });

  // A name that nobody chose from the catalog is the free text this form used to accept
  it('keeps submit disabled and says why while the skill is typed but not chosen from the list', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SubscriptionComposer onCreate={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));

    await user.type(screen.getByRole('textbox', { name: skillLabel }), 'Pyhton');

    expect(await screen.findByText('Valitse osaaminen listasta.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeDisabled();
  });

  it('forgets the chosen skill when the text is edited again', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SubscriptionComposer onCreate={vi.fn()} />);
    await chooseJava(user);
    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeEnabled());

    await user.type(screen.getByRole('textbox', { name: skillLabel }), 'x');

    await waitFor(() => expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeDisabled());
  });

  it('submits the chosen skill by its id and empties the form once the watch is created', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(true);
    renderWithProviders(<SubscriptionComposer onCreate={onCreate} />);

    await fillAndSubmit(user);

    expect(onCreate).toHaveBeenCalledWith({ skillId: JAVA_ID, rating: 3 }, 'Java');
    await waitFor(() => expect(screen.getByRole('textbox', { name: skillLabel })).toHaveValue(''));
  });

  it('keeps the skill and rating when the watch could not be created', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(false);
    renderWithProviders(<SubscriptionComposer onCreate={onCreate} />);

    await fillAndSubmit(user);

    await waitFor(() => expect(onCreate).toHaveBeenCalled());
    expect(screen.getByRole('textbox', { name: skillLabel })).toHaveValue('Java');
    // the rating is still chosen: "or higher" shows only with one, and the form is still valid
    expect(screen.getByText('tai korkeampi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeEnabled();
  });
});
