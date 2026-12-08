import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen } from '@/test/utils/renderWithProviders';
import { ErrorBoundary } from '../ErrorBoundary';

function Broken(): never {
  throw new Error('Cannot read properties of undefined');
}

describe('ErrorBoundary', () => {
  it('explains in the chosen language, without the error message', () => {
    renderWithProviders(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Jokin meni vikaan');
    expect(screen.getByRole('button', { name: 'Yritä uudelleen' })).toBeInTheDocument();
    expect(screen.queryByText(/Cannot read properties/)).not.toBeInTheDocument();
  });
});
