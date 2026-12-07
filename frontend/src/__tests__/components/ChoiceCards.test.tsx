import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ChoiceCards } from '../../components/ChoiceCards';

vi.mock('../../i18n', () => ({
  useTranslation: () => ({
    choiceCards: {
      whatWillYouDo: 'Bạn sẽ làm gì?',
      customPlaceholder: 'Hoặc nhập lựa chọn của riêng bạn...',
      go: 'Đi',
      aiSuggestions: 'Gợi ý từ AI',
      enrichTooltip: 'Làm phong phú lựa chọn bằng AI',
      newArc: 'Mở đầu một hồi truyện mới',
      travelTo: 'Đi đến {destination}',
      resolvingDestination: 'Đang xác định điểm đến...',
      dismiss: 'Bỏ qua cảnh báo',
    },
    toast: {
      aiEnrichFailed: 'Không thể làm phong phú lựa chọn',
    },
  }),
}));

vi.mock('../../lib/toast', () => ({
  showError: vi.fn(),
}));

vi.mock('../../services/supportApi', () => ({
  enrichCustomChoice: vi.fn(),
}));

// The card resolves `travelTo` (a node id) to a display name via the map API —
// mock it so tests don't hit the network.
vi.mock('../../services/mapApi', () => ({
  getMapTree: vi.fn().mockResolvedValue({
    nodes: [{ _id: 'loc-1', name: 'Khu rừng' }],
  }),
}));

vi.mock('../../services/playthroughApi', () => ({
  getPlaythrough: vi.fn().mockResolvedValue({ worldId: { _id: 'w1', name: 'World One' } }),
}));

const defaultChoices = [
  { text: 'Mở cửa', type: 'continue' as const },
  { text: 'Chạy đi', type: 'continue' as const },
  { text: 'Khám phá khu rừng', type: 'new_arc' as const, travelTo: 'loc-1' },
];

describe('ChoiceCards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('ARIA contract', () => {
    it('renders a radiogroup with aria-label', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const group = screen.getByRole('radiogroup');
      expect(group).toHaveAttribute('aria-label', 'Bạn sẽ làm gì?');
    });

    it('renders each choice as role=radio', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      expect(radios.length).toBe(3);
    });

    it('marks first choice as aria-checked initially (focused state)', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      expect(radios[0]!).toHaveAttribute('aria-checked', 'true');
      expect(radios[1]!).toHaveAttribute('aria-checked', 'false');
      expect(radios[2]!).toHaveAttribute('aria-checked', 'false');
    });

    it('only focused choice has tabIndex=0 (roving tabindex)', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      expect(radios[0]!).toHaveAttribute('tabindex', '0');
      expect(radios[1]!).toHaveAttribute('tabindex', '-1');
      expect(radios[2]!).toHaveAttribute('tabindex', '-1');
    });
  });

  describe('Keyboard navigation', () => {
    it('ArrowDown moves focus to next choice', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      fireEvent.keyDown(radios[0]!, { key: 'ArrowDown' });
      expect(radios[1]!).toHaveFocus();
      expect(radios[1]!).toHaveAttribute('aria-checked', 'true');
    });

    it('ArrowUp from first wraps to last', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      fireEvent.keyDown(radios[0]!, { key: 'ArrowUp' });
      expect(radios[2]!).toHaveFocus();
    });

    it('ArrowDown from last wraps to first', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      // Focus last via ArrowUp from first (which wraps)
      fireEvent.keyDown(radios[0]!, { key: 'ArrowUp' });
      expect(radios[2]!).toHaveFocus();
      // ArrowDown from last wraps to first
      fireEvent.keyDown(radios[2]!, { key: 'ArrowDown' });
      expect(radios[0]!).toHaveFocus();
    });

    it('Home jumps to first choice', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      fireEvent.keyDown(radios[0]!, { key: 'ArrowDown' });
      fireEvent.keyDown(radios[1]!, { key: 'Home' });
      expect(radios[0]!).toHaveFocus();
    });

    it('End jumps to last choice', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      fireEvent.keyDown(radios[0]!, { key: 'End' });
      expect(radios[2]!).toHaveFocus();
    });
  });

  describe('Click selection', () => {
    it('calls onChoiceSelect with the full structured choice on click', () => {
      const onSelect = vi.fn();
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={onSelect}
        />,
      );
      const radios = screen.getAllByRole('radio');
      fireEvent.click(radios[1]!);
      expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ text: 'Chạy đi' }));
    });

    it('does not call onChoiceSelect when isGenerating', () => {
      const onSelect = vi.fn();
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={true}
          playthroughId="p1"
          onChoiceSelect={onSelect}
        />,
      );
      const radios = screen.getAllByRole('radio');
      fireEvent.click(radios[0]!);
      expect(onSelect).not.toHaveBeenCalled();
    });
  });

  describe('Visual hierarchy', () => {
    it('renders choice text in the reading face (font-read)', () => {
      const { container } = render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const choiceText = container.querySelector('.font-read');
      expect(choiceText).toBeInTheDocument();
    });

    it('marks new-arc choices for assistive tech', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      expect(screen.getByText(/Mở đầu một hồi truyện mới/i)).toBeInTheDocument();
    });
  });

  describe('travelTo hint (backend schema)', () => {
    it('shows nothing for choices without travelTo', () => {
      const { container } = render(
        <ChoiceCards
          choices={[{ text: 'Chờ đến sáng', type: 'continue' }]}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      expect(container.textContent).not.toContain('Đi đến');
    });

    it('resolves the travelTo id to the destination name', async () => {
      const { getMapTree } = await import('../../services/mapApi');
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      // Resolve is lazy (grid onMouseEnter) — trigger it, then let the
      // microtask resolve.
      const radios = screen.getAllByRole('radio');
      fireEvent.mouseEnter(radios[0]!.closest('.grid') as HTMLElement);
      await waitFor(() => {
        expect(screen.getByText(/Đi đến Khu rừng/i)).toBeInTheDocument();
      });
      expect(getMapTree).toHaveBeenCalledWith('w1', 'p1');
    });

    it('never leaks a raw location id to the reader', async () => {
      const { container } = render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      fireEvent.mouseEnter(container.querySelector('.grid') as HTMLElement);
      await waitFor(() => {
        expect(screen.getByText(/Đi đến Khu rừng/i)).toBeInTheDocument();
      });
      expect(container.textContent).not.toContain('loc-1');
    });
  });

  describe('Generating state', () => {
    it('marks every choice aria-disabled while generating', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={true}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      screen.getAllByRole('radio').forEach((r) => {
        expect(r).toHaveAttribute('aria-disabled', 'true');
      });
    });

    it('keeps the custom input interactive again after generation ends', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      expect(screen.getByPlaceholderText(/Hoặc nhập/i)).not.toBeDisabled();
    });
  });

  describe('Custom choice input', () => {
    it('submits custom choice on Enter', () => {
      const onSelect = vi.fn();
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={onSelect}
        />,
      );
      const input = screen.getByPlaceholderText(/Hoặc nhập/i);
      fireEvent.change(input, { target: { value: 'Tùy chọn riêng' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onSelect).toHaveBeenCalledWith('Tùy chọn riêng');
    });

    it('disables custom input when isGenerating', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={true}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const input = screen.getByPlaceholderText(/Hoặc nhập/i);
      expect(input).toBeDisabled();
    });
  });

  describe('Touch target compliance', () => {
    it('choice cards have min-h-[88px] for comfortable touch', () => {
      render(
        <ChoiceCards
          choices={defaultChoices}
          isGenerating={false}
          playthroughId="p1"
          onChoiceSelect={() => {}}
        />,
      );
      const radios = screen.getAllByRole('radio');
      radios.forEach((r) => {
        expect(r).toHaveClass('min-h-[88px]');
      });
    });
  });
});

describe('ChoiceCards a11y audit (axe)', () => {
  it('passes axe-core scan', { timeout: 30000 }, async () => {
    const { axe } = await import('vitest-axe');
    const { container } = render(
      <ChoiceCards
        choices={defaultChoices}
        isGenerating={false}
        playthroughId="p1"
        onChoiceSelect={() => {}}
      />,
    );
    const results = await axe(container);
    expect(results.violations).toEqual([]);
  });
});
