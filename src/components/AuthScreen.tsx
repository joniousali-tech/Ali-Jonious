import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { translations } from '../i18n/translations';
import type { AppRoute } from './ProfileMenu';

interface AuthScreenProps {
  onSuccess?: () => void;
  onNavigate?: (route: AppRoute) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess, onNavigate }) => {
  const {
    user,
    preferences,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshUserSession,
    signOut,
    authError,
    clearError,
  } = useAuth();

  const t = translations[preferences.language];
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (user && !user.emailVerified) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl p-8 hepo-card space-y-5">
          <div className="flex items-center gap-3">
            <Mail className="w-6 h-6" style={{ color: 'var(--accent-blue)' }} />
            <h2 className="text-xl font-bold">{t.verifyEmailTitle}</h2>
          </div>

          <p className="text-sm hepo-text-muted leading-relaxed">
            {t.verifyEmailBody} ({user.email})
          </p>

          {statusMessage && (
            <div className="p-3 rounded-lg border text-xs flex items-center gap-2 text-emerald-500 border-emerald-500/40 bg-emerald-500/10">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {authError && (
            <div className="p-3 rounded-lg border text-xs flex items-center gap-2 text-red-500 border-red-500/40 bg-red-500/10">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await refreshUserSession();
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-medium text-white flex items-center justify-center gap-2"
              style={{ backgroundColor: 'var(--accent-blue)' }}
            >
              <RefreshCw className="w-4 h-4" />
              <span>{t.refreshVerification}</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await resendVerificationEmail();
                  setStatusMessage('Verification email sent.');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full py-2.5 px-4 rounded-xl text-sm font-medium hepo-elevated"
            >
              {t.resendVerification}
            </button>

            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full py-2 text-xs hepo-text-muted hover:underline"
            >
              {t.signOut}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogleLogin = async () => {
    clearError();
    setStatusMessage(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      onSuccess?.();
    } catch {
      // Error surfaced via authError state
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setStatusMessage(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onSuccess?.();
      } else if (mode === 'register') {
        await registerWithEmail(email, password);
        setStatusMessage('Account created. Verification email sent.');
      } else {
        await sendPasswordReset(email);
        setStatusMessage(t.resetSent);
      }
    } catch {
      // Error surfaced via authError state
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[78vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl p-8 hepo-card space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-white text-sm"
              style={{
                background: 'linear-gradient(135deg, var(--accent-blue), var(--accent-purple))',
              }}
            >
              H
            </div>
            <span className="text-lg font-bold tracking-tight">HEPORANAZI</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight pt-1">
            {mode === 'login'
              ? t.signIn
              : mode === 'register'
                ? t.createAccount
                : t.forgotPassword}
          </h1>
          <p className="text-sm hepo-text-muted leading-relaxed">{t.privacyBrief}</p>
        </div>

        {authError && (
          <div
            role="alert"
            className="p-3 rounded-lg border text-sm flex items-start gap-2 text-red-500 border-red-500/40 bg-red-500/10"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        {statusMessage && (
          <div className="p-3 rounded-lg border text-sm flex items-start gap-2 text-emerald-500 border-emerald-500/40 bg-emerald-500/10">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogleLogin}
          className="w-full py-2.5 px-4 rounded-xl font-medium hepo-elevated flex items-center justify-center gap-3 transition-opacity hover:opacity-90 disabled:opacity-50 min-h-[44px]"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
          )}
          <span>{t.continueWithGoogle}</span>
        </button>

        <div className="flex items-center gap-3 text-xs hepo-text-muted">
          <div className="h-px flex-1 bg-current opacity-20" />
          <span>{preferences.language === 'fa' ? 'یا' : 'OR'}</span>
          <div className="h-px flex-1 bg-current opacity-20" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5 hepo-text-muted">
              {t.emailLabel}
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border hepo-border bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium mb-1.5 hepo-text-muted">
                {t.passwordLabel}
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border hepo-border bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-blue)]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-medium text-white flex items-center justify-center gap-2 disabled:opacity-50 min-h-[44px]"
            style={{ backgroundColor: 'var(--accent-blue)' }}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === 'login'
                ? t.signIn
                : mode === 'register'
                  ? t.createAccount
                  : t.forgotPassword}
            </span>
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {mode !== 'login' && (
            <button
              type="button"
              onClick={() => {
                clearError();
                setStatusMessage(null);
                setMode('login');
              }}
              className="hover:underline"
              style={{ color: 'var(--accent-blue)' }}
            >
              {t.backToSignIn}
            </button>
          )}
          {mode !== 'register' && (
            <button
              type="button"
              onClick={() => {
                clearError();
                setStatusMessage(null);
                setMode('register');
              }}
              className="hover:underline"
              style={{ color: 'var(--accent-blue)' }}
            >
              {t.createAccount}
            </button>
          )}
          {mode !== 'reset' && (
            <button
              type="button"
              onClick={() => {
                clearError();
                setStatusMessage(null);
                setMode('reset');
              }}
              className="hover:underline"
              style={{ color: 'var(--accent-blue)' }}
            >
              {t.forgotPassword}
            </button>
          )}
        </div>

        <div className="pt-4 border-t hepo-border flex items-start gap-2 text-xs hepo-text-muted">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-blue)' }} />
          <div>
            <p>{t.termsNotice}</p>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="underline mt-1"
                style={{ color: 'var(--accent-blue)' }}
              >
                {t.privacyTitle}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
