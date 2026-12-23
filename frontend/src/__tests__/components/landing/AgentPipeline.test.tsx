import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AgentPipeline } from '../../../components/landing/AgentPipeline';
import { ScrollReveal } from '../../../components/landing/ScrollReveal';

// test-setup forces 'tera-lang' = 'vi', so copy comes from the VI tree.
describe('AgentPipeline', () => {
  it('renders all six generation phases', () => {
    render(
      <MemoryRouter>
        <AgentPipeline />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Sau mỗi quyết định, Tera-Story/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByText('Đọc bối cảnh')).toBeInTheDocument();
    expect(screen.getByText('Viết chương mới')).toBeInTheDocument();
    expect(screen.getByText('Cập nhật trạng thái')).toBeInTheDocument();
    expect(screen.getByText('Ghi nhận hệ quả')).toBeInTheDocument();
    expect(screen.getByText('Di chuyển')).toBeInTheDocument();
    expect(screen.getByText('Hoàn tất chương')).toBeInTheDocument();
  });
});

describe('ScrollReveal', () => {
  it('shows its children (IntersectionObserver absent in jsdom → visible)', () => {
    render(<ScrollReveal>revealed content</ScrollReveal>);
    expect(screen.getByText('revealed content')).toBeInTheDocument();
  });
});
