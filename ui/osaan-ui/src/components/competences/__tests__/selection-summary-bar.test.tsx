import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SelectionSummaryBar } from '@/components/competences/selection-summary-bar';
import { renderWithProviders } from '@/test/renderWithProviders';

describe('SelectionSummaryBar', () => {
  // Closed, the bar is only hidden from sight, so an enabled button would still take the keyboard
  it.each([
    { when: 'nothing is picked', selectedCount: 0, unratedCount: 0, enabled: false },
    { when: 'a picked skill has no rating', selectedCount: 2, unratedCount: 1, enabled: false },
    { when: 'every picked skill is rated', selectedCount: 2, unratedCount: 0, enabled: true },
  ])('offers Save only when there is something complete to save: $when', ({ selectedCount, unratedCount, enabled }) => {
    renderWithProviders(
      <SelectionSummaryBar selectedCount={selectedCount} unratedCount={unratedCount} onSave={vi.fn()} isSaving={false} />
    );

    const save = screen.getByRole('button', { name: 'Tallenna profiili' });

    if (enabled) expect(save).toBeEnabled();
    else expect(save).toBeDisabled();
  });
});
