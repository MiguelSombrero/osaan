import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { renderWithProviders, screen, userEvent } from '@/test/utils/renderWithProviders';
import { ErrorBoundary } from '../ErrorBoundary';

function Broken(): never {
  throw new Error('Cannot read properties of undefined');
}

// Throws until `healed.value` is set, as a page does until its cause has passed
const healed = { value: false };
function Flaky() {
  if (!healed.value) throw new Error('Cannot read properties of undefined');
  return <p>Page is back</p>;
}

describe('ErrorBoundary', () => {
  it('explains in the chosen language, without the error message', () => {
    renderWithProviders(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Jokin meni vikaan' })).toBeVisible();
    expect(screen.getByText(/^Sivun näyttäminen epäonnistui\./)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Yritä uudelleen' })).toBeInTheDocument();
    expect(screen.queryByText(/Cannot read properties/)).not.toBeInTheDocument();
  });

  // Only retry, or leaving the page, brings the children back: a re-render must not
  it('keeps showing the error while the key stays the same', () => {
    healed.value = false;
    const { rerender } = renderWithProviders(
      <ErrorBoundary resetKey="a">
        <Flaky />
      </ErrorBoundary>
    );

    healed.value = true;
    rerender(
      <ErrorBoundary resetKey="a">
        <Flaky />
      </ErrorBoundary>
    );

    expect(screen.getByRole('heading', { name: 'Jokin meni vikaan' })).toBeVisible();
    expect(screen.queryByText('Page is back')).not.toBeInTheDocument();
  });

  it('shows the page again when retry is pressed and the cause has passed', async () => {
    healed.value = false;
    const user = userEvent.setup();
    renderWithProviders(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>
    );

    healed.value = true;
    await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));

    expect(screen.getByText('Page is back')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Jokin meni vikaan' })).not.toBeInTheDocument();
  });

  // The navigation stays on screen beside the error, so a click on it has to get out of it
  it('clears the error when its key changes, as when the user goes to another page', async () => {
    healed.value = false;
    const user = userEvent.setup();
    function Host() {
      const [page, setPage] = useState('a');
      return (
        <>
          <button onClick={() => setPage('b')}>Go to b</button>
          <ErrorBoundary resetKey={page}>{page === 'a' ? <Broken /> : <p>Page b</p>}</ErrorBoundary>
        </>
      );
    }
    renderWithProviders(<Host />);
    expect(screen.getByRole('heading', { name: 'Jokin meni vikaan' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Go to b' }));

    expect(screen.getByText('Page b')).toBeInTheDocument();
  });

  it('on its own, outside the shell, also offers a reload', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ErrorBoundary standalone>
        <Broken />
      </ErrorBoundary>
    );

    expect(screen.getByRole('main')).toContainElement(screen.getByRole('heading', { level: 1 }));
    await user.click(screen.getByRole('button', { name: 'Lataa sivu uudelleen' }));

    expect(window.location.reload).toHaveBeenCalled();
  });
});
