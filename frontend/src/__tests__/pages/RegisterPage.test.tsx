import { describe, expect, it, vi, beforeEach } from 'vitest';
import RegisterPage from '../../pages/RegisterPage';
import { renderWithRouter, screen } from '../test-utils';

const { registerMock } = vi.hoisted(() => ({ registerMock: vi.fn() }));

vi.mock('../../stores/authStore', () => {
  const state = {
    user: null,
    isAuthenticated: false,
    isLoading: false,
    login: vi.fn(),
    register: registerMock,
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

describe('RegisterPage smoke test', () => {
  it('renders without crashing', () => {
    renderWithRouter(<RegisterPage />);

    expect(screen.getByRole('button', { name: 'Register' })).toBeInTheDocument();
  });
});

describe('RegisterPage a11y contract (W3-S01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('labels all three inputs', () => {
    renderWithRouter(<RegisterPage />);

    // The label wraps a decorative asterisk, so match by regex, not exact text.
    expect(screen.getByLabelText(/Username/)).toHaveAttribute('id', 'register-username');
    expect(screen.getByLabelText(/Email/)).toHaveAttribute('id', 'register-email');
    expect(screen.getByLabelText(/Password/)).toHaveAttribute('id', 'register-password');
  });

  it('uses the new-password autocomplete hint', () => {
    renderWithRouter(<RegisterPage />);
    expect(screen.getByLabelText(/Password/)).toHaveAttribute('autocomplete', 'new-password');
  });

  it('keeps the error region out of the DOM until a failure occurs', () => {
    renderWithRouter(<RegisterPage />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('links to the login page', () => {
    renderWithRouter(<RegisterPage />);
    expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
  });
});