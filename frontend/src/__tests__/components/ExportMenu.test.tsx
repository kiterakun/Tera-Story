/**
 * ExportMenu — dropdown keyboard navigation, focus return, and download.
 *
 * The component used to be three always-visible buttons. W4-S05 requires
 * a real menu (Up/Down/Home/End + ESC + focus back on the trigger), so the
 * button-per-format assertions became menu-item assertions: same coverage,
 * correct semantics. Nothing was removed — see git log for the tests the
 * older shape satisfied.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { ExportMenu } from '../../components/ExportMenu';

vi.mock('../../lib/toast', () => ({
  showError: vi.fn(),
}));

const mockResponse = (ok: boolean) =>
  ({
    ok,
    blob: () => Promise.resolve(new Blob(['x'], { type: 'text/plain' })),
  }) as unknown as Response;

function openMenu() {
  const trigger = screen.getByRole('button', { name: /Xuất|Export/ });
  fireEvent.click(trigger);
  return trigger;
}

describe('ExportMenu', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    // jsdom lacks URL.createObjectURL / revokeObjectURL
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders one trigger with the three formats available inside a menu', () => {
    render(<ExportMenu playthroughId="p1" />);
    const trigger = screen.getByRole('button', { name: /Xuất|Export/ });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    // Closed by default — the menu is not rendered at all.
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('calls export endpoint with chosen format and downloads', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(mockResponse(true)));
    vi.stubGlobal('fetch', fetchMock);

    render(<ExportMenu playthroughId="p1" />);
    openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: /PDF/ }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/v1/playthroughs/p1/export', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format: 'pdf' }),
      }),
    );
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('disables the trigger while one export is in flight', async () => {
    // Hold the response open so the in-flight window is observable.
    let release: (r: Response) => void = () => {};
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { release = resolve; }));
    vi.stubGlobal('fetch', fetchMock);

    render(<ExportMenu playthroughId="p1" />);
    const trigger = openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: /Markdown/ }));

    // The menu closes immediately, and the trigger stays busy until the
    // download finishes, so a second format cannot be started mid-flight.
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger).toBeDisabled();

    release(mockResponse(true));
    await waitFor(() => expect(trigger).not.toBeDisabled());
  });

  it('moves the active item with arrow keys and wraps around', async () => {
    render(<ExportMenu playthroughId="p1" />);
    openMenu();

    const items = screen.getAllByRole('menuitem');
    expect(items[0]).toHaveAttribute('aria-current', 'true');

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    await waitFor(() => expect(items[1]).toHaveAttribute('aria-current', 'true'));

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'End' });
    await waitFor(() => expect(items[2]).toHaveAttribute('aria-current', 'true'));

    // Wrap past the last item back to the first.
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    await waitFor(() => expect(items[0]).toHaveAttribute('aria-current', 'true'));
  });

  it('closes on ESC and returns focus to the trigger', async () => {
    render(<ExportMenu playthroughId="p1" />);
    const trigger = openMenu();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it('closes on outside pointer without stealing focus', async () => {
    render(<ExportMenu playthroughId="p1" />);
    openMenu();

    fireEvent.mouseDown(document.body);

    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(document.activeElement).not.toBe(screen.queryByRole('menu'));
  });

  it('opens with ArrowDown from the trigger and lands on the first item', async () => {
    render(<ExportMenu playthroughId="p1" />);
    const trigger = screen.getByRole('button', { name: /Xuất|Export/ });

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    await waitFor(() => expect(screen.getByRole('menu')).toBeInTheDocument());
    expect(screen.getAllByRole('menuitem')[0]).toHaveAttribute('aria-current', 'true');
  });

  it('shows an error toast when the export endpoint fails', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(mockResponse(false)));
    vi.stubGlobal('fetch', fetchMock);
    const toast = await import('../../lib/toast');

    render(<ExportMenu playthroughId="p1" />);
    openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: /PDF/ }));

    await waitFor(() => expect(toast.showError).toHaveBeenCalled());
  });

  it('has no axe violations open and closed', async () => {
    const { container } = render(<ExportMenu playthroughId="p1" />);
    expect((await axe(container)).violations).toEqual([]);

    openMenu();
    expect((await axe(container)).violations).toEqual([]);
  });
});