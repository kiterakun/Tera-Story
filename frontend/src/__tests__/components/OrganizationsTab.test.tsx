/**
 * W2-S04 acceptance: a regression test proving the Organizations tab
 * actually fetches.
 *
 * Before this step the Reader never called `fetchOrganizations`, so the
 * tab rendered from an always-empty store slice: the user saw "No
 * organizations discovered yet." even when the writer agent had created
 * factions during the story.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { OrganizationsTab } from '../../components/game/tabs/OrganizationsTab';

const fetchOrganizations = vi.fn().mockResolvedValue(undefined);

let storeState: Record<string, unknown> = { organizations: [] };

vi.mock('../../stores/storyStore', () => ({
  useStoryStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({
      organizations: storeState.organizations,
      fetchOrganizations,
    }),
}));

vi.mock('../../design-system/Spinner', () => ({ Spinner: () => <div data-testid="spinner" /> }));

const t = {
  playthrough: { noOrganizations: 'No organizations discovered yet.' },
  entityStatus: { active: 'Active', disbanded: 'Disbanded', hidden: 'Hidden' },
  characterPanel: { membersCount: '{count} members', statsCount: '{count} stats' },
} as unknown as ReturnType<typeof import('../../i18n').useTranslation>;

function renderTab() {
  return render(
    <OrganizationsTab
      worldId="w-1"
      playthroughId="pt-1"
      setDetailEntity={vi.fn()}
      t={t}
    />,
  );
}

describe('OrganizationsTab wiring (W2-S04)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchOrganizations.mockResolvedValue(undefined);
    storeState = { organizations: [] };
  });

  it('calls fetchOrganizations with the real worldId + playthroughId on mount', async () => {
    renderTab();
    await waitFor(() => {
      expect(fetchOrganizations).toHaveBeenCalledWith('w-1', 'pt-1');
    });
  });

  it('shows a loading state while the fetch is in flight', async () => {
    let resolve: () => void = () => {};
    fetchOrganizations.mockImplementation(() => new Promise<void>((r) => { resolve = r; }));
    renderTab();
    expect(screen.getByTestId('spinner')).toBeInTheDocument();
    resolve!();
    await waitFor(() => expect(screen.queryByTestId('spinner')).not.toBeInTheDocument());
  });

  it('renders the empty state when the playthrough has no organizations', async () => {
    renderTab();
    await waitFor(() => {
      expect(screen.getByText(/No organizations discovered yet/i)).toBeInTheDocument();
    });
  });

  it('renders organizations once the store is populated', async () => {
    storeState = {
      organizations: [
        {
          _id: 'org-1',
          name: 'Crimson Order',
          description: 'A militant guild',
          type: 'guild',
          status: 'active',
          goals: 'Domination',
          structure: 'Council',
          memberIds: ['c1', 'c2'],
          dynamicStats: [{ k: 'Influence', v: 40, t: 'number' }],
          playthroughId: 'pt-1',
          worldId: 'w-1',
        },
      ],
    };
    renderTab();
    await waitFor(() => {
      expect(screen.getByText('Crimson Order')).toBeInTheDocument();
    });
    // Member/stat counts render, so the tab is not a stub.
    expect(screen.getByText(/2 members/i)).toBeInTheDocument();
    expect(screen.getByText(/1 stats/i)).toBeInTheDocument();
  });

  it('survives a fetch failure (empty state instead of a crash)', async () => {
    fetchOrganizations.mockRejectedValue(new Error('boom'));
    renderTab();
    await waitFor(() => {
      expect(screen.getByText(/No organizations discovered yet/i)).toBeInTheDocument();
    });
  });
});