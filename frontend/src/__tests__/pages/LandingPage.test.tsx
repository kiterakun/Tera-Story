import { afterEach, describe, expect, it, vi } from 'vitest';
import LandingPage from '../../pages/LandingPage';
import * as valley from '../../components/landing/valleyScene';
import { act, fireEvent, renderWithRouter, screen } from '../test-utils';

function finishStage(container: HTMLElement) {
  // React listens for the prefixed event in jsdom, which lacks AnimationEvent.
  const type = 'AnimationEvent' in window ? 'animationend' : 'webkitAnimationEnd';
  fireEvent(container.querySelector('.ts-clock')!, new Event(type, { bubbles: true }));
}

const auth = vi.hoisted(() => ({ isAuthenticated: false }));

vi.mock('../../stores/authStore', () => {
  const state = {
    user: null,
    get isAuthenticated() { return auth.isAuthenticated; },
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    loadUser: vi.fn(),
  };

  return {
    useAuthStore: vi.fn((selector) => selector(state)),
  };
});

vi.mock('../../stores/settingsStore', () => {
  const state = {
    settings: { language: 'vi' },
    isLoading: false,
  };
  return {
    useSettingsStore: vi.fn((selector) => selector(state)),
  };
});

describe('LandingPage smoke test', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    auth.isAuthenticated = false;
    localStorage.setItem('tera-lang', 'vi');
  });

  it('renders the public landing content and auth CTAs', () => {
    renderWithRouter(<LandingPage />);

    // test-setup forces 'tera-lang' = 'vi', so all visible copy must come from the VI translation tree.
    expect(screen.getByRole('heading', { level: 1, name: /Mỗi lựa chọn, một câu chuyện/i })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Bắt đầu chuyến đi/i })[0]).toHaveAttribute('href', '/register');
    expect(screen.getAllByRole('link', { name: /Đăng nhập/i })[0]).toHaveAttribute('href', '/login');
    expect(screen.getByRole('heading', { name: /Cách hoạt động/i })).toBeInTheDocument();
    // The placeholder media guide was removed — no nav link or section.
    expect(screen.queryByRole('link', { name: /Hướng dẫn Media/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Thả tài sản điện ảnh của riêng bạn/i })).not.toBeInTheDocument();
  });

  it('takes a returning player to their worlds', () => {
    auth.isAuthenticated = true;
    renderWithRouter(<LandingPage />);
    expect(screen.getAllByRole('link', { name: 'Thế giới của tôi' })[0]).toHaveAttribute('href', '/worlds');
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Đăng ký' })).toBeNull();
  });

  it('lets visitors explore both branches without leaving the preview', () => {
    renderWithRouter(<LandingPage />);
    expect(screen.getByRole('link', { name: 'Xem cách chơi' })).toHaveAttribute('href', '#preview');
    fireEvent.click(screen.getByRole('button', { name: 'Tạo nhân vật' }));
    const name = screen.getByRole('textbox', { name: 'Tên nhân vật' });
    fireEvent.change(name, { target: { value: 'An' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mở chương đầu' }));
    expect(screen.getByText(/“An!”/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bước theo những đốm lửa' }));
    expect(screen.getByRole('heading', { name: 'Người gác cổng' })).toHaveFocus();
    expect(screen.queryByText(/Bạn đưa ra ý tưởng/)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lựa chọn khác' }));
    expect(screen.getByText(/“An!”/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tắt đèn và lắng nghe' }));
    expect(screen.getByText(/Bạn phát hiện lối đi bí mật/)).toBeInTheDocument();
    expect(screen.queryByText('Người gác cổng')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xem lại từ đầu' }));
    expect(screen.getByRole('heading', { name: 'Thành Vân Môn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chương mới' })).toBeDisabled();
  });

  it('pauses on demand, advances the introduction and waits for a choice', () => {
    const { container } = renderWithRouter(<LandingPage />);
    const finish = () => finishStage(container);
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng giới thiệu' }));
    finish();
    expect(screen.getByRole('heading', { name: 'Thành Vân Môn' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục giới thiệu' }));
    finish();
    expect(screen.getByRole('textbox')).toHaveValue('Linh');
    finish();
    expect(screen.getByText(/“Linh!”/)).toBeInTheDocument();
    expect(container.querySelector('.ts-clock')).toBeNull();
    expect(screen.getByRole('button', { name: 'Lựa chọn' })).toHaveAttribute('aria-current', 'step');
  });

  it('stops advancing when the visitor edits the name', () => {
    const { container } = renderWithRouter(<LandingPage />);
    finishStage(container);
    act(() => screen.getByRole('textbox').focus());
    finishStage(container);
    expect(screen.getByRole('button', { name: 'Tiếp tục giới thiệu' })).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('keeps the current branch when a guest switches languages', () => {
    renderWithRouter(<LandingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Lựa chọn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bước theo những đốm lửa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển sang tiếng Anh' }));
    expect(localStorage.getItem('tera-lang')).toBe('en');
    expect(screen.getByRole('heading', { name: 'The gatekeeper' })).toBeInTheDocument();
    expect(screen.getByText('Read the context')).toBeInTheDocument();
  });

  it('supports pausing animation and dismissing the menu with Escape', () => {
    renderWithRouter(<LandingPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng hiệu ứng' }));
    expect(screen.getByRole('button', { name: 'Tiếp tục hiệu ứng' })).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Mở trình đơn' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(toggle, { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('keeps the original cover and skips the motion layer for reduced motion', () => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...preference, matches: true });
    const { container } = renderWithRouter(<LandingPage />);
    expect(container.querySelector('.ts-landscape img')).toBeVisible();
    expect(container.querySelector('.ts-landscape canvas')).not.toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tạm dừng hiệu ứng' })).toBeNull();
  });

  it('stops the cover clock and resumes the existing scene without restarting it', async () => {
    const draw = vi.fn();
    const create = vi.spyOn(valley, 'createValleyScene').mockReturnValue(draw);
    const original = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode');
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D);
    const request = vi.fn(() => 19);
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', request);
    vi.stubGlobal('cancelAnimationFrame', cancel);
    try {
      const { container } = renderWithRouter(<LandingPage />);
      await act(async () => {});
      expect(container.querySelector('.ts-landscape canvas')).toBeVisible();
      expect(draw).toHaveBeenCalledWith(0);
      fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng hiệu ứng' }));
      expect(cancel).toHaveBeenCalledWith(19);
      const requests = request.mock.calls.length;
      fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục hiệu ứng' }));
      expect(request.mock.calls.length).toBeGreaterThan(requests);
      expect(create).toHaveBeenCalledTimes(1);
    } finally {
      if (original) Object.defineProperty(HTMLImageElement.prototype, 'decode', original);
      else Reflect.deleteProperty(HTMLImageElement.prototype, 'decode');
    }
  });
});
