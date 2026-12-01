{/* Test bổ sung cho OrganizationTemplateEditor (W3-S04). */}
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OrganizationTemplateEditor } from '../../../components/world-create/OrganizationTemplateEditor';

const base = { templates: [], onChange: vi.fn() };

describe('OrganizationTemplateEditor (W3-S04)', () => {
  it('adds an organization type with an empty default stat list', () => {
    const onChange = vi.fn();
    render(<OrganizationTemplateEditor {...base} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /Thêm/ }));
    expect(onChange).toHaveBeenCalledWith([{ type: '', description: '', defaultStats: [] }]);
  });

  it('flags an empty type with an accessible inline error', () => {
    render(
      <OrganizationTemplateEditor
        {...base}
        templates={[{ type: '', description: '', defaultStats: [] }]}
      />,
    );
    const input = screen.getByLabelText(/Tên loại/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const describedBy = input.getAttribute('aria-describedby');
    expect(document.getElementById(describedBy as string)).toHaveTextContent('Vui lòng nhập tên loại tổ chức');
  });

  it('routes default-stat edits back through the template', () => {
    const onChange = vi.fn();
    render(
      <OrganizationTemplateEditor
        {...base}
        onChange={onChange}
        templates={[{ type: 'Kingdom', description: '', defaultStats: [] }]}
      />,
    );
    // Each organization embeds a ResourceTemplateEditor; adding a stat there
    // must update the parent template, not a detached copy.
    fireEvent.click(screen.getByRole('button', { name: /Thêm chỉ số/ }));
    expect(onChange).toHaveBeenCalledWith([
      {
        type: 'Kingdom',
        description: '',
        defaultStats: [{ key: 'Res1', type: 'number', defaultValue: 0 }],
      },
    ]);
  });
});