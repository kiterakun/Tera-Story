import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { ShareDialog } from '../../components/ShareDialog';
import { createShareToken } from '../../services/shareApi';

vi.mock('../../services/shareApi', () => ({ createShareToken: vi.fn() }));
vi.mock('../../lib/toast', () => ({ showSuccess: vi.fn(), showError: vi.fn() }));

const token = 'abcdefghijklmnopqrstuvwxyz012345';

describe('ShareDialog', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('renders nothing when closed', () => {
    render(<ShareDialog playthroughId="p1" open={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(createShareToken).not.toHaveBeenCalled();
  });

  it('mints a v1 token on open and shows its public URL, expiry and visibility copy', async () => {
    vi.mocked(createShareToken).mockResolvedValue({ token, expiresAt: '2099-01-01' });
    const { container } = render(<ShareDialog playthroughId="p1" open onClose={vi.fn()} />);

    expect(await screen.findByLabelText('URL chia sẻ')).toHaveValue(`${window.location.origin}/share/${token}`);
    expect(createShareToken).toHaveBeenCalledWith('p1', expect.any(AbortSignal));
    expect(screen.getAllByText(/công khai trong 30 ngày/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/chỉ ẩn tên và avatar/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/View count/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mở trong tab mới/ })).toHaveAttribute('href', `${window.location.origin}/share/${token}`);
    expect((await axe(container)).violations).toEqual([]);
  });

  it('shows a recoverable error without closing the dialog when token creation fails', async () => {
    vi.mocked(createShareToken).mockRejectedValue(new Error('Forbidden'));
    const onClose = vi.fn();
    render(<ShareDialog playthroughId="p1" open onClose={onClose} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tạo liên kết chia sẻ');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('copies the token URL to the clipboard', async () => {
    vi.mocked(createShareToken).mockResolvedValue({ token, expiresAt: '2099-01-01' });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ShareDialog playthroughId="p1" open onClose={vi.fn()} />);

    await screen.findByLabelText('URL chia sẻ');
    await userEvent.click(screen.getByRole('button', { name: /Sao chép liên kết/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/${token}`));
  });

  it('closes on Escape and restores focus to the invoking control', async () => {
    vi.mocked(createShareToken).mockResolvedValue({ token, expiresAt: '2099-01-01' });
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const onClose = vi.fn();
    const { rerender } = render(<ShareDialog playthroughId="p1" open onClose={onClose} />);
    await screen.findByLabelText('URL chia sẻ');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    rerender(<ShareDialog playthroughId="p1" open={false} onClose={onClose} />);
    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});
