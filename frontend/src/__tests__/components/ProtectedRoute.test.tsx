import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import { useAuthStore } from '../../stores/authStore';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/secret"
          element={
            <ProtectedRoute>
              <div>secret content</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    useAuthStore.setState({ isAuthenticated: false, hydrated: false });
  });

  it('shows spinner while auth is not yet hydrated', () => {
    renderAt('/secret');
    // Spinner role=status is rendered, no redirect yet
    expect(screen.queryByText('login page')).not.toBeInTheDocument();
    expect(screen.queryByText('secret content')).not.toBeInTheDocument();
  });

  it('redirects to /login when hydrated and not authenticated', () => {
    useAuthStore.setState({ isAuthenticated: false, hydrated: true });
    renderAt('/secret');
    expect(screen.getByText('login page')).toBeInTheDocument();
  });

  it('renders children when hydrated and authenticated', () => {
    useAuthStore.setState({ isAuthenticated: true, hydrated: true });
    renderAt('/secret');
    expect(screen.getByText('secret content')).toBeInTheDocument();
  });
});