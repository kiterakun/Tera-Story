import { useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { AlertCircle, LogIn } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useTranslation } from '../i18n';
import { Button, Input } from '../design-system';

/**
 * Login — controlled form with an accessible error association.
 *
 * The email/password inputs come from the `Input` primitive so the label
 * association, `aria-invalid`, focus ring and 44px touch target all match
 * the rest of the app (DESIGN.md §4). The server error message stays a
 * single `role="alert"` region tied to the form via `aria-describedby`.
 */
export default function LoginPage() {
  const t = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const login = useAuthStore(s => s.login);
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const isLoading = useAuthStore(s => s.isLoading);
  const navigate = useNavigate();

  if (isAuthenticated) {
    return <Navigate to="/worlds" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await login(email, password);
      navigate('/worlds');
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || t.login.failed
        : err instanceof Error ? err.message : t.login.failed;
      setError(message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 sm:p-8 shadow-[var(--shadow-2)]">
        <div className="text-center mb-8">
          <h1 className="font-display text-3xl sm:text-4xl text-ink mb-2">{t.login.title}</h1>
          <p className="text-ink-2 text-sm">{t.login.subtitle}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <Input
            id="login-email"
            type="email"
            label={t.login.email}
            placeholder={t.login.emailPlaceholder}
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error || undefined}
          />
          <Input
            id="login-password"
            type="password"
            label={t.login.password}
            placeholder={t.login.passwordPlaceholder}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error || undefined}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isLoading}
            className="w-full"
            leftIcon={<LogIn className="w-4 h-4" aria-hidden="true" />}
          >
            {isLoading ? t.login.loggingIn : t.login.loginBtn}
          </Button>
        </form>

        <p className="text-center text-ink-2 mt-6 text-sm">
          {t.login.noAccount}{' '}
          <Link to="/register" className="font-medium text-accent hover:text-accent/80 min-h-[44px] inline-flex items-center">
            {t.login.register}
          </Link>
        </p>
      </div>
    </div>
  );
}