import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen, userEvent } from '@/test/utils/renderWithProviders';
import { setMockAuthState } from '@/test/mocks/handlers';
import { mockAdminUser } from '@/test/mocks/data';
import App from '../App';

describe('App routing', () => {
  it('redirects / to the skills page', async () => {
    setMockAuthState(mockAdminUser);

    renderWithProviders(<App />, { initialRoute: '/' });

    expect(await screen.findByRole('heading', { name: 'Osaamiset' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Osaamiset' })).toHaveClass('Mui-selected');
  });

  it('navigates to the employees page from the left navigation', async () => {
    setMockAuthState(mockAdminUser);
    const user = userEvent.setup();

    renderWithProviders(<App />, { initialRoute: '/skills' });

    await user.click(await screen.findByRole('button', { name: 'Työntekijät' }));

    expect(await screen.findByText('Employees (not implemented)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Työntekijät' })).toHaveClass('Mui-selected');
    expect(screen.queryByRole('heading', { name: 'Osaamiset' })).not.toBeInTheDocument();
  });
});
