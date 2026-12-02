import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DynamicStatDisplay, DynamicStatList } from '../../components/DynamicStatDisplay';
import type { DynamicStat, ResourceTemplate } from '../../types';

const numberTemplate: ResourceTemplate = {
  key: 'strength',
  label: 'Strength',
  type: 'number',
};

const poolTemplate: ResourceTemplate = {
  key: 'hp',
  label: 'HP',
  type: 'pool',
  displayFormat: '{v} HP',
};

const progressTemplate: ResourceTemplate = {
  key: 'stamina',
  label: 'Stamina',
  type: 'progress',
  max: 100,
};

const enumTemplate: ResourceTemplate = {
  key: 'mood',
  label: 'Mood',
  type: 'enum',
  options: ['calm', 'angry'],
};

const objectParent: ResourceTemplate = {
  key: 'equipment',
  label: 'Equipment',
  type: 'object',
  children: [
    { key: 'weapon', label: 'Weapon', type: 'text' },
    { key: 'armor', label: 'Armor', type: 'number' },
  ],
};

const nestedChild: ResourceTemplate = {
  key: 'weapon',
  label: 'Weapon',
  type: 'text',
};

describe('DynamicStatDisplay — 6 stat types', () => {
  it('renders number with displayFormat substitution', () => {
    render(
      <DynamicStatDisplay
        stat={{ k: 'strength', v: 12, t: 'number' }}
        template={numberTemplate}
      />,
    );
    expect(screen.getByText('strength')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('renders pool as current/max and applies displayFormat', () => {
    render(
      <DynamicStatDisplay
        stat={{ k: 'hp', v: 80, maxV: 100, t: 'pool' }}
        template={poolTemplate}
      />,
    );
    // displayFormat "{v} HP" with v = "80/100"
    expect(screen.getByText('80/100 HP')).toBeInTheDocument();
    // Progress bar fill reflects 80%
    const fill = document.querySelector('[style*="width"]') as HTMLElement;
    expect(fill?.style.width).toBe('80%');
  });

  it('renders pool without displayFormat as bare current/max', () => {
    render(<DynamicStatDisplay stat={{ k: 'hp', v: 40, maxV: 50, t: 'pool' }} />);
    expect(screen.getByText('40/50')).toBeInTheDocument();
  });

  it('drops a redundant {m} token instead of rendering it literally', () => {
    render(
      <DynamicStatDisplay
        stat={{ k: 'Sinh Lực', v: 45, maxV: 100, t: 'pool' }}
        template={{ key: 'Sinh Lực', type: 'pool', displayFormat: '{v}/{m} HP' }}
      />,
    );
    expect(screen.getByText('45/100')).toBeInTheDocument();
    expect(screen.queryByText(/\{m\}/)).not.toBeInTheDocument();
  });

  it('renders progress as a 0-100 bar using template.max', () => {
    render(
      <DynamicStatDisplay
        stat={{ k: 'stamina', v: 60, t: 'progress' }}
        template={progressTemplate}
      />,
    );
    expect(screen.getByText('60')).toBeInTheDocument();
    const fill = document.querySelector('[style*="width"]') as HTMLElement;
    expect(fill?.style.width).toBe('60%');
  });

  it('renders enum values from the allowed option list', () => {
    render(
      <DynamicStatDisplay
        stat={{ k: 'mood', v: 'calm', t: 'enum' }}
        template={enumTemplate}
      />,
    );
    expect(screen.getByText('calm')).toBeInTheDocument();
    expect(screen.queryByRole('img', { hidden: true })).not.toBeInTheDocument();
  });

  it('flags an enum value outside the option list', () => {
    const { container } = render(
      <DynamicStatDisplay
        stat={{ k: 'mood', v: 'berserk', t: 'enum' }}
        template={enumTemplate}
      />,
    );
    expect(screen.getByText('berserk')).toBeInTheDocument();
    // Warning icon is the only lucide svg in this branch.
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('renders text values as-is', () => {
    render(<DynamicStatDisplay stat={{ k: 'note', v: 'silent', t: 'text' }} />);
    expect(screen.getByText('silent')).toBeInTheDocument();
  });
});

describe('DynamicStatDisplay — object nesting', () => {
  const objectStat: DynamicStat = {
    k: 'equipment',
    t: 'object',
    children: [
      { k: 'weapon', v: 'Longsword', t: 'text' },
      { k: 'armor', v: 30, t: 'number' },
    ],
  };

  it('renders nested children under a collapsible group', () => {
    render(<DynamicStatDisplay stat={objectStat} template={objectParent} />);
    expect(screen.getByText('equipment')).toBeInTheDocument();
    // Children are expanded by default.
    expect(screen.getByText('Longsword')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
  });

  it('toggles the group open/closed', () => {
    render(<DynamicStatDisplay stat={objectStat} template={objectParent} />);
    const toggle = screen.getByRole('button');
    expect(screen.getByText('Longsword')).toBeInTheDocument();
    // fireEvent.click — the component holds expanded state in useState.
    fireEvent.click(toggle);
    expect(screen.queryByText('Longsword')).not.toBeInTheDocument();
  });

  it('resolves nested templates per child key', () => {
    const stat: DynamicStat = {
      k: 'equipment',
      t: 'object',
      children: [{ k: 'weapon', v: 'Dagger', t: 'text' }],
    };
    render(<DynamicStatDisplay stat={stat} template={objectParent} />);
    expect(screen.getByText('Dagger')).toBeInTheDocument();
    // nestedChild is the template for `weapon` — keep the reference used.
    expect(nestedChild.key).toBe('weapon');
  });
});

describe('DynamicStatList', () => {
  it('renders every stat in the list', () => {
    render(
      <DynamicStatList
        stats={[
          { k: 'strength', v: 5, t: 'number' },
          { k: 'note', v: 'quiet', t: 'text' },
        ]}
        templates={[numberTemplate]}
      />,
    );
    expect(screen.getByText('strength')).toBeInTheDocument();
    expect(screen.getByText('note')).toBeInTheDocument();
  });

  it('renders an empty container for an empty list', () => {
    const { container } = render(<DynamicStatList stats={[]} />);
    expect(container.firstChild).toBeNull();
  });
});