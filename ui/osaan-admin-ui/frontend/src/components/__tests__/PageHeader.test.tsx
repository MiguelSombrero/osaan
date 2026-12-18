import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageHeader } from '../PageHeader';

describe('PageHeader', () => {
  it('names the page with the one h1 and describes it', () => {
    render(<PageHeader title="Osaamiset" description="Hallitse osaamisia." />);

    expect(screen.getByRole('heading', { level: 1, name: 'Osaamiset' })).toBeInTheDocument();
    expect(screen.getByText('Hallitse osaamisia.')).toBeInTheDocument();
  });

  it('shows the page action beside the title, and none when there is none', () => {
    const { rerender } = render(<PageHeader title="Osaamiset" action={<button>Lisää</button>} />);
    expect(screen.getByRole('button', { name: 'Lisää' })).toBeInTheDocument();

    rerender(<PageHeader title="Osaamiset" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
