import { useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { AlertCircle, UserPlus } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useTranslation } from '../i18n';
import { Button, Input } from '../design-system';
import { BookBrand } from '../components/journal/BookBrand';
import { ThemeArtwork } from '../components/journal/ThemeArtwork';

/**
 * Register — illustrated travel-journal split layout with single book branding
 * and accessible error association. Same contract as LoginPage (W3-S01).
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
    } catch {
      setError(t.register.failed);
    }
  };

  return (
    <div className="grid grid-cols-1 min-h-screen bg-bg text-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      {/* Illustrated margin — cropped banner on mobile, full feathered plate on desktop */}
      <ThemeArtwork
        variant="margin"
        className="h-40 w-full sm:h-52 lg:order-2 lg:h-full lg:min-h-screen"
      />

      {/* Editorial form folio — keeps bottom padding clear for mobile virtual keyboards */}
      <main className="min-w-0 flex flex-col px-5 pb-12 pt-6 sm:px-10 lg:order-1 lg:px-14 lg:py-12">
        <div className="mx-auto flex w-full max-w-[400px] items-center justify-between">
          <BookBrand />
        </div>

        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-6 lg:py-10">
          <header className="mb-7">
            <h1 className="font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
              {t.register.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-2 sm:text-base">
              {t.register.subtitle}
            </p>
          </header>

          {error && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-2.5 rd-control border border-danger/40 bg-danger-soft px-3.5 py-3 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5" noValidate>
            <Input
              id="register-username"
              type="text"
              label={t.register.username}
              placeholder={t.register.usernamePlaceholder}
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="bg-surface text-base"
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
              className="bg-surface text-base"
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
              className="bg-surface text-base"
            />

            <div className="pt-1">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isLoading}
                className="w-full rd-control"
                leftIcon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
              >
                {isLoading ? t.register.registering : t.register.registerBtn}
              </Button>
            </div>
          </form>

          <p className="mt-7 border-t border-line pt-5 text-sm text-ink-2">
            {t.register.hasAccount}{' '}
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center font-medium text-accent underline-offset-4 hover:underline"
            >
              {t.register.login}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
