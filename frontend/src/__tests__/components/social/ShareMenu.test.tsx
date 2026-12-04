import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { ShareMenu } from '../../../components/social/ShareMenu';

vi.mock('../../../lib/toast', () => ({ showSuccess: vi.fn(), showError: vi.fn() }));

const token = 'abcdefghijklmnopqrstuvwxyz012345';

describe('ShareMenu', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the trigger button with the share title', () => {
    render(<ShareMenu token={token} />);
    expect(screen.getByRole('button', { name: /Chia sẻ|Share/ })).toBeInTheDocument();
  });

  it('shows the public token URL and 30-day privacy copy when opened', async () => {
    render(<ShareMenu token={token} />);
    await userEvent.click(screen.getByRole('button', { name: /Chia sẻ|Share/ }));

    expect(screen.getByRole('textbox', { name: /Xem trước URL chia sẻ/ })).toHaveValue(
      `${window.location.origin}/share/${token}`,
    );
    expect(screen.getAllByText(/công khai trong 30 ngày/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/chỉ ẩn tên và avatar/i).length).toBeGreaterThan(0);
  });

  it('closes on Escape and restores focus to the trigger', async () => {
    render(<ShareMenu token={token} />);
    const trigger = screen.getByRole('button', { name: /Chia sẻ|Share/ });
    await userEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('copies only the public token URL', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<ShareMenu token={token} />);
    await userEvent.click(screen.getByRole('button', { name: /Chia sẻ|Share/ }));
    fireEvent.click(screen.getByRole('button', { name: /Sao chép link/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/${token}`));
    vi.unstubAllGlobals();
  });

  it('refuses to render a legacy share id as a token', async () => {
    render(<ShareMenu token="legacy-share-id" />);
    await userEvent.click(screen.getByRole('button', { name: /Chia sẻ|Share/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Token chia sẻ không hợp lệ/);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('has no axe violations closed or open', async () => {
    const { container } = render(<ShareMenu token={token} />);
    expect((await axe(container)).violations).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: /Chia sẻ|Share/ }));
    expect((await axe(document.body)).violations).toEqual([]);
  });
});
