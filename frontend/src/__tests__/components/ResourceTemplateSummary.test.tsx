import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ResourceTemplateSummary } from '../../components/ResourceTemplateSummary';
import type { ResourceTemplate } from '../../types';

describe('ResourceTemplateSummary', () => {
  it('renders number template with default and range', () => {
    const tpl: ResourceTemplate = { key: 'strength', type: 'number', defaultValue: 10, min: 1, max: 20 };
    render(<ResourceTemplateSummary template={tpl} />);
    expect(screen.getByText('strength')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText(/\[ 1 \.\.\. 20 \]/)).toBeInTheDocument();
  });

  it('renders enum options as chips', () => {
    const tpl: ResourceTemplate = { key: 'rank', type: 'enum', defaultValue: 'A', options: ['A', 'B', 'C'] };
    render(<ResourceTemplateSummary template={tpl} />);
    expect(screen.getByText('rank')).toBeInTheDocument();
    expect(screen.getAllByText('A').length).toBeGreaterThan(0);
    expect(screen.getByText('B')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
  });

  it('renders nested object children recursively', () => {
    const tpl: ResourceTemplate = {
      key: 'attributes',
      type: 'object',
      children: [
        { key: 'str', type: 'number', defaultValue: 5 },
        { key: 'sub', type: 'object', children: [{ key: 'deep', type: 'text', defaultValue: 'x' }] },
      ],
    };
    render(<ResourceTemplateSummary template={tpl} />);
    expect(screen.getByText('attributes')).toBeInTheDocument();
    expect(screen.getByText('str')).toBeInTheDocument();
    expect(screen.getByText('sub')).toBeInTheDocument();
    expect(screen.getByText('deep')).toBeInTheDocument();
  });
});