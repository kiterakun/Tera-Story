import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ResourceTemplatesStep } from '../../../components/world-create/ResourceTemplatesStep';

describe('ResourceTemplatesStep', () => {
  it('renders the resource section', () => {
    render(
      <ResourceTemplatesStep
        resources={[{ key: 'HP', type: 'progress', min: 0, max: 100, defaultValue: 100 }]}
        setResources={() => undefined}
      />,
    );
    expect(screen.getByDisplayValue('HP')).toBeInTheDocument();
  });
});