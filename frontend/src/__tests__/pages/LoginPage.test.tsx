import { describe, expect, it, vi, beforeEach } from 'vitest';
import LoginPage from '../../pages/LoginPage';
import { renderWithRouter, screen } from '../test-utils';

const { loginMock } = vi.hoisted(() => ({ loginMock: vi.fn() }));

vi.mock('../../stores/authStore', () => {
  const state = {
    user: null,
    isAuthenticated: false,
    isLoading: false,
    login: loginMock,
    register: vi.fn(),
    logout: vi.fn(),
    loadUser: vi.fn(),
  };

  return {
    useAuthStore: vi.fn((selector) => selector(state)),
  };
});

vi.mock('../../stores/settingsStore', () => {
  const state = { settings: { language: 'en' }, isLoading: false };

  return {
    useSettingsStore: vi.fn((selector) => selector(state)),
  };
});

describe('LoginPage smoke test', () => {
  it('renders without crashing', () => {
    renderWithRouter(<LoginPage />);

    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
  });
});

describe('LoginPage a11y contract (W3-S01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('labels both inputs and ties them to the input id', () => {
    renderWithRouter(<LoginPage />);

    // The label wraps a decorative asterisk, so match by regex, not exact text.
    expect(screen.getByLabelText(/Email/)).toHaveAttribute('id', 'login-email');
    expect(screen.getByLabelText(/Password/)).toHaveAttribute('id', 'login-password');
    expect(screen.getByLabelText(/Email/)).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText(/Password/)).toHaveAttribute('type', 'password');
  });

  it('marks the inputs required for assistive tech', () => {
    renderWithRouter(<LoginPage />);

    expect(screen.getByLabelText(/Email/)).toHaveAttribute('aria-required', 'true');
    expect(screen.getByLabelText(/Password/)).toHaveAttribute('aria-required', 'true');
  });

  it('uses autocomplete hints for password managers', () => {
    renderWithRouter(<LoginPage />);

    expect(screen.getByLabelText(/Email/)).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText(/Password/)).toHaveAttribute('autocomplete', 'current-password');
  });

  it('keeps the error region out of the DOM until a failure occurs', () => {
    renderWithRouter(<LoginPage />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('links to the register page', () => {
    renderWithRouter(<LoginPage />);
    expect(screen.getByRole('link', { name: 'Register' })).toHaveAttribute('href', '/register');
  });
});