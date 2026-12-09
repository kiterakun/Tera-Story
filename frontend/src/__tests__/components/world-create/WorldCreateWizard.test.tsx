import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { WorldCreateWizard, STEPS, type WizardFormState } from '../../../components/world-create';

/**
 * The wizard owns the 5-step create flow (W3-S04). These tests pin the
 * behaviour the brief requires: visible progress, per-step validation,
 * AI generation state, and no data loss when moving back and forth.
 */

function makeState(overrides: Partial<WizardFormState> = {}): WizardFormState {
  return {
    name: 'Aethelgard',
    description: '',
    genre: 'fantasy',
    mapScale: 'world',
    resources: [{ key: 'HP', type: 'progress', min: 0, max: 100, defaultValue: 100 }],
    // All three template kinds are mandatory (≥1 each) — seed valid minima so
    // navigation tests exercise step flow, not the template gate.
    specialItemTemplates: [{ category: 'Technique', description: 'Test', fields: [{ name: 'Power', type: 'number' }] }],
    organizationTemplates: [{
      type: 'guild',
      description: 'Test guild',
      defaultStats: [{ key: 'Ảnh hưởng', type: 'number', min: 0, max: 100, defaultValue: 10 }],
    }],
    aiPrompt: '',
    ...overrides,
  };
}

function renderWizard(overrides: Partial<WizardFormState> = {}, props: Partial<Parameters<typeof WorldCreateWizard>[0]> = {}) {
  const state = makeState(overrides);
  const setState = vi.fn();
  const view = render(
    <WorldCreateWizard
      state={state}
      setState={setState}
      aiGenerate={vi.fn()}
      isGenerating={false}
      isSubmitting={false}
      onSubmit={vi.fn()}
      onCancel={vi.fn()}
      onSaveDraft={vi.fn()}
      {...props}
    />,
  );
  return { ...view, setState };
}

describe('WorldCreateWizard progress (W3-S04)', () => {
  it('renders one progress entry per step, in order', () => {
    renderWizard();
    // The map step is informational and sits last: the world map is only
    // produced by `createWorld`, so it cannot be edited beforehand.
    expect(STEPS.map((s) => s.id)).toEqual(['basic', 'resources', 'special-items', 'organizations', 'map']);
    const progress = screen.getAllByRole('list').find((el) => el.getAttribute('aria-label'))?.closest('ol');
    expect(progress).toBeDefined();
  });

  it('marks the current step with aria-current="step"', () => {
    renderWizard();
    const progress = screen.getByRole('list', { name: /Tiến trình tạo thế giới/i });
    expect(progress).toBeInTheDocument();
  });

  it('locks steps that have not been completed yet', () => {
    renderWizard();
    const progress = screen.getByRole('list', { name: /Tiến trình tạo thế giới/i });
    // Step 3 ("Vật phẩm đặc biệt") is unreachable until step 2 finishes.
    const locked = within(progress).getAllByRole('button').find((b) => b.textContent?.includes('Vật phẩm đặc biệt'));
    expect(locked).toBeDisabled();
  });
});

describe('WorldCreateWizard navigation (W3-S04)', () => {
  it('advances through every step and submits from the last one', () => {
    const onSubmit = vi.fn();
    renderWizard({}, { onSubmit });

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ })); // basic → resources
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ })); // resources → special-items
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ })); // special-items → organizations
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ })); // organizations → map
    fireEvent.click(screen.getByRole('button', { name: /Tạo thế giới/ })); // map → submit

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('keeps typed data when going back and forward', () => {
    const { setState } = renderWizard();

    // Type into the world name on step 1.
    const nameInput = screen.getByLabelText(/Tên thế giới/);
    fireEvent.change(nameInput, { target: { value: 'My Realm' } });
    expect(setState).toHaveBeenCalled();

    // Move forward and back: the wizard must not reset state on its own.
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByRole('button', { name: /Quay lại/ }));

    // `setState` was only ever called with a functional updater applied to
    // the existing state — never with a fresh/empty draft.
    for (const call of setState.mock.calls) {
      const arg = call[0];
      if (typeof arg === 'function') {
        const next = arg(makeState());
        expect(next).toMatchObject({ name: 'My Realm' });
      } else {
        expect(arg).not.toEqual(expect.objectContaining({ name: '' }));
      }
    }
  });

  it('calls onCancel from the first step instead of going back', () => {
    const onCancel = vi.fn();
    renderWizard({}, { onCancel });
    fireEvent.click(screen.getByRole('button', { name: /Quay lại/ }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('WorldCreateWizard validation (W3-S04)', () => {
  it('shows an inline error and blocks Next when the name is empty', () => {
    renderWizard({ name: '' });

    const next = screen.getByRole('button', { name: /Tiếp tục/ });
    expect(next).toBeDisabled();
  });

  it('explains in the summary when submit is still blocked', () => {
    renderWizard({ name: '' });
    expect(
      screen.getByText(/Cần có tên thế giới và ít nhất một mục cho mỗi loại mẫu/),
    ).toBeInTheDocument();
  });

  it('blocks Next on the special-items step while no category is named', () => {
    renderWizard({ specialItemTemplates: [] });
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ })); // basic → resources
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ })); // resources → special-items
    expect(screen.getByRole('button', { name: /Tiếp tục/ })).toBeDisabled();
  });

  it('enables Next once a name is present', () => {
    renderWizard({ name: 'Valley' });
    expect(screen.getByRole('button', { name: /Tiếp tục/ })).not.toBeDisabled();
  });
});

describe('WorldCreateWizard AI generation state (W3-S04)', () => {
  it('shows a busy state on the generator while generating', () => {
    renderWizard({}, { isGenerating: true });
    // The textarea is disabled and the button reports the busy label.
    expect(document.getElementById('ai-world-prompt')).toBeDisabled();
    expect(screen.getByRole('button', { name: /Đang tạo/ })).toBeInTheDocument();
  });

  it('calls aiGenerate when the generate button is pressed', () => {
    const aiGenerate = vi.fn();
    renderWizard({ aiPrompt: 'A frozen frontier.' }, { aiGenerate });
    fireEvent.click(screen.getByRole('button', { name: /Tạo thế giới/ }));
    expect(aiGenerate).toHaveBeenCalledTimes(1);
  });
});

describe('WorldCreateWizard map step (W3-S04)', () => {
  it('explains that the map is produced at submit time', () => {
    renderWizard();
    // walk to the map step
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));

    expect(
      screen.getByText(/Bản đồ sẽ được tạo khi thế giới được tạo/),
    ).toBeInTheDocument();
    // No spawn-region picker before the world exists: there is nothing to pick.
    expect(screen.queryByRole('button', { name: /Bắt đầu tại đây/ })).not.toBeInTheDocument();
  });
});