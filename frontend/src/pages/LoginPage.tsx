import { useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { AlertCircle, LogIn } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useTranslation } from '../i18n';
import { Button, Input } from '../design-system';
import logo from '../assets/logo.png';

/**
 * Login — controlled form with an accessible error association.
 *
 * The email/password inputs come from the `Input` primitive so the label
 * association, `aria-invalid`, focus ring and 44px touch target all match
 * the rest of the app (DESIGN.md §4). The server error message stays a
 * single `role="alert"` region tied to the form via `aria-describedby`.
 *
 * The card carries the product logo + wordmark and sits on a soft material
 * wash so the entry point feels like the same premium product as the app.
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
    } catch {
      // One translated form-level alert; per-field copies would be announced
      // two or three times by screen readers (Input emits role="alert").
      setError(t.login.failed);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg p-4">
      {/* Soft material wash — never a hard gradient. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent-soft via-bg to-highlight-soft"
      />
      <div className="relative w-full max-w-md rounded-3xl border border-line bg-surface/90 p-6 shadow-[var(--shadow-2)] backdrop-blur sm:p-8">
        <div className="mb-8 flex flex-col items-center text-center">
          <img
            src={logo}
            alt="Tera-Story"
            className="h-14 w-14 rounded-2xl shadow-[var(--shadow-1)]"
          />
          <Link
            to="/"
            className="mt-3 rounded font-display text-lg text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Tera·Story
          </Link>
          <h1 className="mt-4 font-display text-3xl text-ink sm:text-4xl">{t.login.title}</h1>
          <p className="mt-2 text-sm text-ink-2">{t.login.subtitle}</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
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