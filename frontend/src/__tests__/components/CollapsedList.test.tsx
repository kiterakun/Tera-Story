import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CollapsedList } from '../../components/CollapsedList';

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    worldDetail: { viewDetails: 'View details', collapse: 'Collapse' },
  }),
}));

describe('CollapsedList', () => {
  it('shows a one-line view-details toggle when collapsed', () => {
    render(
      <CollapsedList collapsedLabel="Resource Templates (3)">
        {() => <ul><li>HP</li><li>MP</li><li>Gold</li></ul>}
      </CollapsedList>,
    );

    // Collapsed: summary + toggle, no leaf content.
    expect(screen.getByText('Resource Templates (3)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View details/i })).toBeInTheDocument();
    expect(screen.queryByText('HP')).not.toBeInTheDocument();
  });

  it('expands to the full list and offers a collapse toggle', () => {
    render(
      <CollapsedList collapsedLabel="Resource Templates (3)">
        {() => <ul><li>HP</li><li>MP</li><li>Gold</li></ul>}
      </CollapsedList>,
    );

    fireEvent.click(screen.getByRole('button', { name: /View details/i }));

    expect(screen.getByText('HP')).toBeInTheDocument();
    expect(screen.getByText('Gold')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Collapse/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Collapse/i }));
    expect(screen.queryByText('HP')).not.toBeInTheDocument();
  });

  it('exposes aria-expanded on the toggle', () => {
    render(
      <CollapsedList collapsedLabel="Templates (1)">
        {() => <ul><li>HP</li></ul>}
      </CollapsedList>,
    );

    const toggle = screen.getByRole('button', { name: /View details/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /Collapse/i })).toHaveAttribute('aria-expanded', 'true');
  });
});
