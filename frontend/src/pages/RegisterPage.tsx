import { useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { AlertCircle, UserPlus } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useTranslation } from '../i18n';
import { Button, Input } from '../design-system';

/**
 * Register — controlled form, accessible error association.
 * Same contract as LoginPage (W3-S01).
 */
export default function RegisterPage() {
  const t = useTranslation();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const register = useAuthStore(s => s.register);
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
      await register(username, email, password);
      navigate('/worlds');
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message || t.register.failed
        : err instanceof Error ? err.message : t.register.failed;
      setError(message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg p-4">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 sm:p-8 shadow-[var(--shadow-2)]">
        <div className="text-center mb-8">
          <h1 className="font-display text-3xl sm:text-4xl text-ink mb-2">{t.login.title}</h1>
          <p className="text-ink-2 text-sm">{t.register.subtitle}</p>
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
            id="register-username"
            type="text"
            label={t.register.username}
            placeholder={t.register.usernamePlaceholder}
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={error || undefined}
          />
          <Input
            id="register-email"
            type="email"
            label={t.register.email}
            placeholder={t.register.emailPlaceholder}
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error || undefined}
          />
          <Input
            id="register-password"
            type="password"
            label={t.register.password}
            placeholder={t.register.passwordPlaceholder}
            autoComplete="new-password"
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
            leftIcon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
          >
            {isLoading ? t.register.registering : t.register.registerBtn}
          </Button>
        </form>

        <p className="text-center text-ink-2 mt-6 text-sm">
          {t.register.hasAccount}{' '}
          <Link to="/login" className="font-medium text-accent hover:text-accent/80 min-h-[44px] inline-flex items-center">
            {t.register.login}
          </Link>
        </p>
      </div>
    </div>
  );
}