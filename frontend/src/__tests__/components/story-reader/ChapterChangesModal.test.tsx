import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ChapterChangesModal } from '../../../components/story-reader/ChapterChangesModal';
import { api } from '../../../services/api';

vi.mock('../../../services/api', () => ({
  api: { get: vi.fn() },
}));

const mockedGet = vi.mocked(api.get);

const SAMPLE = {
  status: 'success',
  data: {
    chapterIndex: 3,
    playerChoice: 'Head into the woods',
    newCharacters: [{ name: 'New NPC', description: 'A stranger', role: 'npc' }],
    newItems: [{ name: 'New Sword', description: 'Sharp', rarity: 'rare' }],
    newSpecialItems: [{ name: 'New Skill', description: 'Learned', category: 'abilities', rarity: 'rare' }],
    newOrganizations: [{ name: 'New Guild', type: 'guild', description: '' }],
    travel: { to: 'Whispering Woods', toId: 'loc1' },
  },
};

describe('ChapterChangesModal', () => {
  it('shows the chapter changes summary when open', async () => {
    mockedGet.mockResolvedValueOnce({ data: SAMPLE } as never);

    render(
      <ChapterChangesModal
        open
        onClose={() => {}}
        playthroughId="p1"
        chapterId="ch1"
        title="Changes in 4"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('New NPC')).toBeInTheDocument();
    });
    expect(screen.getByText('New Sword')).toBeInTheDocument();
    expect(screen.getByText('New Skill')).toBeInTheDocument();
    expect(screen.getByText('New Guild')).toBeInTheDocument();
    expect(screen.getByText(/Traveled to Whispering Woods|Đã di chuyển đến Whispering Woods/)).toBeInTheDocument();
  });

  it('does not fetch when closed', () => {
    mockedGet.mockClear();
    render(
      <ChapterChangesModal
        open={false}
        onClose={() => {}}
        playthroughId="p1"
        chapterId="ch1"
        title="Changes in 4"
      />,
    );
    expect(mockedGet).not.toHaveBeenCalled();
  });
});