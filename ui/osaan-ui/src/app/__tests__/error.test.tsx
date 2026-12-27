import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import ErrorPage from '@/app/error';
import { renderWithProviders } from '@/test/renderWithProviders';

it('retries the failed page', async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  renderWithProviders(<ErrorPage retry={retry} />);
  expect(screen.getByRole('heading', { name: 'Jokin meni pieleen' })).toBeInTheDocument();
  expect(screen.getByText('Jokin meni pieleen. Yritä uudelleen.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));
  expect(retry).toHaveBeenCalledOnce();
});
