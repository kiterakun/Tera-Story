/**
 * ProtagonistGuard (W3-S05) — the link out of the reader must always be
 * actionable: both ids come from the reader's `useParams`, so a guard
 * rendered without them must not produce a broken `/worlds//playthroughs/…`
 * URL. (Design/DESIGN.md §5: "guard quay lại đúng worldId/playthroughId
 * từ URL, không dùng store fallback".)
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'vitest-axe';
import { ProtagonistGuard } from '../../../components/story-reader/ProtagonistGuard';

const renderGuard = (props: {
  worldId: string;
  playthroughId: string;
  onNavigate?: (path: string) => void;
}) =>
  render(
    <MemoryRouter>
      <ProtagonistGuard worldId={props.worldId} playthroughId={props.playthroughId} onNavigate={props.onNavigate ?? vi.fn()} />
    </MemoryRouter>,
  );

describe('ProtagonistGuard (W3-S05)', () => {
  it('navigates to the create route built from real URL params', () => {
    const onNavigate = vi.fn();
    renderGuard({ worldId: 'w-1', playthroughId: 'pt-1', onNavigate });

    fireEvent.click(screen.getByRole('button', { name: /Tạo nhân vật chính/i }));
    expect(onNavigate).toHaveBeenCalledWith(
      '/worlds/w-1/playthroughs/pt-1/characters/create?role=protagonist',
    );
  });

  it('always sends role=protagonist so the form defaults correctly', () => {
    const onNavigate = vi.fn();
    renderGuard({ worldId: 'w-1', playthroughId: 'pt-1', onNavigate });

    fireEvent.click(screen.getByRole('button', { name: /Tạo nhân vật chính/i }));
    const path = onNavigate.mock.calls[0]![0];
    expect(path).toContain('?role=protagonist');
  });

  it('never emits a route with empty id segments', () => {
    const onNavigate = vi.fn();
    renderGuard({ worldId: 'w-1', playthroughId: 'pt-1', onNavigate });
    fireEvent.click(screen.getByRole('button', { name: /Tạo nhân vật chính/i }));

    const path = onNavigate.mock.calls[0]![0];
    expect(path).not.toMatch(/\/\/|\/undefined/);
  });

  it('shows a notice instead of a broken link when the context is missing', () => {
    const onNavigate = vi.fn();
    renderGuard({ worldId: '', playthroughId: '', onNavigate });

    expect(screen.queryByRole('button', { name: /Tạo nhân vật chính/i })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Về thế giới/i }));
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('renders the required explanation copy', () => {
    renderGuard({ worldId: 'w-1', playthroughId: 'pt-1' });
    expect(
      screen.getByText(/Bạn phải tạo nhân vật chính trước khi bắt đầu câu chuyện/i),
    ).toBeInTheDocument();
  });

  it('has no axe violations with a full context', async () => {
    const { container } = renderGuard({ worldId: 'w-1', playthroughId: 'pt-1' });
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });

  it('has no axe violations without a context', async () => {
    const { container } = renderGuard({ worldId: '', playthroughId: '' });
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});