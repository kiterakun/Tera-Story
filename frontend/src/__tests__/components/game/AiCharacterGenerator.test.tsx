{/* Test bổ sung cho AiCharacterGenerator (W3-S05) — vai trò chip,
   trạng thái disabled, preview theo field thật, i18n. */}
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AiCharacterGenerator } from '../../../components/game/AiCharacterGenerator';

const baseProps = {
  prompt: '',
  onChange: vi.fn(),
  onGenerate: vi.fn(),
  isGenerating: false,
};

describe('AiCharacterGenerator (W3-S05)', () => {
  it('keeps the generate control disabled until the prompt has content', () => {
    render(<AiCharacterGenerator {...baseProps} prompt="" />);
    expect(screen.getByRole('button', { name: /Tạo bằng AI|Generate/i })).toBeDisabled();
  });

  it('enables the generate control once the prompt is non-empty', () => {
    render(<AiCharacterGenerator {...baseProps} prompt="a cartographer" />);
    expect(screen.getByRole('button', { name: /Tạo bằng AI|Generate/i })).toBeEnabled();
  });

  it('calls onGenerate from the primary action', () => {
    const onGenerate = vi.fn();
    render(<AiCharacterGenerator {...baseProps} prompt="a healer" onGenerate={onGenerate} />);
    fireEvent.click(screen.getByRole('button', { name: /Tạo bằng AI|Generate/i }));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it('disables the prompt textarea while generating', () => {
    render(<AiCharacterGenerator {...baseProps} prompt="x" isGenerating />);
    expect(screen.getByRole('textbox', { name: /Tạo nhân vật bằng AI/i })).toBeDisabled();
  });

  it('shows role and tone chip groups with pressed state', () => {
    render(<AiCharacterGenerator {...baseProps} prompt="x" />);
    const roleGroup = screen.getByRole('group', { name: /Chip vai trò/i });
    expect(roleGroup).toBeInTheDocument();
    const chip = buttonInGroup(roleGroup, /Nhân vật chính/i);
    fireEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
  });

  it('routes the error message and retry through props', () => {
    const onClearError = vi.fn();
    render(
      <AiCharacterGenerator
        {...baseProps}
        errorMessage="Quota exceeded"
        onClearError={onClearError}
      />,
    );
    expect(screen.getByTestId('ai-character-error')).toHaveTextContent('Quota exceeded');
    fireEvent.click(screen.getByTestId('ai-retry-button'));
    expect(onClearError).toHaveBeenCalledTimes(1);
  });

  it('shows a live preview with the real character fields', () => {
    render(
      <AiCharacterGenerator
        {...baseProps}
        previewName="Sable"
        previewRole="protagonist"
        previewDescription="A cartographer who never travelled."
      />,
    );
    const preview = screen.getByTestId('ai-character-preview');
    expect(preview).toHaveTextContent('Sable');
    expect(preview).toHaveTextContent('protagonist');
    expect(preview).toHaveTextContent('A cartographer who never travelled.');
  });

  it('hides the preview while generating', () => {
    render(
      <AiCharacterGenerator
        {...baseProps}
        isGenerating
        previewName="Sable"
        previewDescription="A cartographer."
      />,
    );
    expect(screen.queryByTestId('ai-character-preview')).not.toBeInTheDocument();
  });
});

/** Query helper: a button inside a given role="group" element. */
function buttonInGroup(group: HTMLElement, name: RegExp | string) {
  const found = screen.getByRole('button', { name });
  if (!group.contains(found)) {
    throw new Error(`button ${name} not found inside ${group.getAttribute('aria-label')}`);
  }
  return found;
}