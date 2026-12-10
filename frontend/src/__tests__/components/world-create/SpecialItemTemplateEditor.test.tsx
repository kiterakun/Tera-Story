{/* Test bổ sung cho SpecialItemTemplateEditor (W3-S04). */}
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SpecialItemTemplateEditor } from '../../../components/world-create/SpecialItemTemplateEditor';

const base = { templates: [], onChange: vi.fn() };

describe('SpecialItemTemplateEditor (W3-S04)', () => {
  it('adds an empty template category when Add is pressed', () => {
    const onChange = vi.fn();
    render(<SpecialItemTemplateEditor {...base} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Thêm/ }));
    expect(onChange).toHaveBeenCalledWith([{ category: '', description: '', fields: [] }]);
  });

  it('flags an empty category with an accessible inline error', () => {
    render(
      <SpecialItemTemplateEditor
        {...base}
        templates={[{ category: '', description: '', fields: [] }]}
      />,
    );
    const input = screen.getByLabelText(/Tên danh mục/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    // The error text is wired to the input via aria-describedby.
    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)).toHaveTextContent('Vui lòng nhập tên danh mục');
  });

  it('keeps existing fields when a new one is added', () => {
    const onChange = vi.fn();
    render(
      <SpecialItemTemplateEditor
        {...base}
        onChange={onChange}
        templates={[
          {
            category: 'Skill',
            description: '',
            fields: [{ name: 'rank', type: 'text' as const }],
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Thêm trường/ }));
    expect(onChange).toHaveBeenCalledWith([
      {
        category: 'Skill',
        description: '',
        fields: [
          { name: 'rank', type: 'text' },
          { name: '', type: 'text' },
        ],
      },
    ]);
  });

  it('toggles the required flag on a field', () => {
    const onChange = vi.fn();
    render(
      <SpecialItemTemplateEditor
        {...base}
        onChange={onChange}
        templates={[{
          category: 'Skill',
          description: '',
          fields: [{ name: 'power', type: 'number' as const }],
        }]}
      />,
    );
    fireEvent.click(screen.getByLabelText('Bắt buộc'));
    expect(onChange).toHaveBeenCalledWith([{
      category: 'Skill',
      description: '',
      fields: [{ name: 'power', type: 'number', required: true }],
    }]);
  });

  it('comma-splits enum options into an array', () => {
    const onChange = vi.fn();
    render(
      <SpecialItemTemplateEditor
        {...base}
        onChange={onChange}
        templates={[
          {
            category: 'Element',
            description: '',
            fields: [{ name: 'affinity', type: 'enum' as const, options: ['fire'] }],
          },
        ]}
      />,
    );
    const optionsInput = screen.getByLabelText(/Tùy chọn 1/);
    fireEvent.change(optionsInput, { target: { value: 'fire, water, air' } });
    expect(onChange).toHaveBeenCalledWith([
      {
        category: 'Element',
        description: '',
        fields: [{ name: 'affinity', type: 'enum', options: ['fire', 'water', 'air'] }],
      },
    ]);
  });
});