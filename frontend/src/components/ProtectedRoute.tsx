import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { Spinner } from '../design-system/Spinner';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const hydrated = useAuthStore(s => s.hydrated);

  // Wait for auth hydration before redirecting — prevents flash of login on F5
  if (!hydrated) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Spinner size="lg" className="h-8 w-8 text-info" />
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}