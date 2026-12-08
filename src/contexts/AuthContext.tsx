import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  checkIsAdminInFirestore,
  ensureUserDocument,
  saveUserPreferences,
  subscribeToUserPreferences,
  type SyncState,
  type UserPreferences,
} from '../services/firestoreSync';
import {
  isRtlLocale,
  isValidAppLocale,
  type AiStyle,
  type AppLocale,
  type Language,
} from '../i18n/translations';
import { applyThemeToDom, isValidThemeId, type ThemeId } from '../themes/themes';

const GUEST_THEME_KEY = 'hepo_theme_id';
const GUEST_LOCALE_KEY = 'hepo_locale';

function readInitialTheme(): ThemeId {
  try {
    const saved = window.localStorage.getItem(GUEST_THEME_KEY);
    if (isValidThemeId(saved)) return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function readInitialLocale(): AppLocale {
  try {
    const saved = window.localStorage.getItem(GUEST_LOCALE_KEY);
    if (isValidAppLocale(saved)) return saved;
  } catch {
    // ignore
  }
  return 'en';
}

function toFirestoreLanguage(locale: AppLocale): Language {
  return isRtlLocale(locale) ? 'fa' : 'en';
}

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  locale: AppLocale;
  preferences: UserPreferences;
  prefSyncState: SyncState;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserSession: () => Promise<void>;
  reauthenticateGoogle: () => Promise<void>;
  setLocale: (next: AppLocale) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const initialLocale: AppLocale = typeof window !== 'undefined' ? readInitialLocale() : 'en';

const defaultPreferences: UserPreferences = {
  theme: typeof window !== 'undefined' ? readInitialTheme() : 'light',
  language: toFirestoreLanguage(initialLocale),
  aiStyle: 'standard',
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google Authentication.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait briefly before trying again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in the Firebase Console yet.';
    default: {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('client is offline') || raw.includes('unavailable')) {
        return 'Cloud sync is temporarily offline. Your session remains active.';
      }
      if (raw.trim().startsWith('{')) {
        return 'Unable to sync account settings right now.';
      }
      return raw || 'Authentication failed.';
    }
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [locale, setLocaleState] = useState<AppLocale>(initialLocale);
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences);
  const [prefSyncState, setPrefSyncState] = useState<SyncState>('idle');

  // Sync 22-theme CSS tokens and RTL/LTR direction whenever theme or locale changes
  useEffect(() => {
    applyThemeToDom(preferences.theme);
    try {
      window.localStorage.setItem(GUEST_THEME_KEY, preferences.theme);
      window.localStorage.setItem(GUEST_LOCALE_KEY, locale);
    } catch {
      // ignore
    }
    const html = document.documentElement;
    html.lang = locale;
    html.dir = isRtlLocale(locale) ? 'rtl' : 'ltr';
  }, [preferences.theme, locale]);

  useEffect(() => {
    let unsubPrefs: (() => void) | undefined;
    let settled = false;

    // Never block the landing page indefinitely on slow or restricted VPN networks
    const readyTimeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setAuthReady(true);
      }
    }, 4000);

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (unsubPrefs) {
        unsubPrefs();
        unsubPrefs = undefined;
      }

      if (firebaseUser) {
        try {
          if (firebaseUser.emailVerified) {
            await ensureUserDocument(firebaseUser).catch((docErr) => {
              const docMsg = docErr instanceof Error ? docErr.message : '';
              if (!docMsg.includes('client is offline') && !docMsg.includes('unavailable')) {
                throw docErr;
              }
            });
            unsubPrefs = subscribeToUserPreferences(firebaseUser.uid, (cloudPrefs) => {
              if (cloudPrefs) {
                setPreferences(cloudPrefs);
                setLocaleState((prev) => {
                  const savedLocal = (() => {
                    try {
                      return window.localStorage.getItem(GUEST_LOCALE_KEY);
                    } catch {
                      return null;
                    }
                  })();
                  if (!isValidAppLocale(savedLocal)) {
                    return cloudPrefs.language;
                  }
                  if (toFirestoreLanguage(prev) !== cloudPrefs.language) {
                    return cloudPrefs.language;
                  }
                  return prev;
                });
              }
            });
          }
          const adminStatus = await checkIsAdminInFirestore(firebaseUser);
          setIsAdmin(adminStatus);
        } catch (err) {
          setAuthError(mapFirebaseAuthError(err));
        }
      } else {
        setIsAdmin(false);
      }

      if (!settled) {
        settled = true;
        window.clearTimeout(readyTimeout);
        setAuthReady(true);
      }
    });

    return () => {
      window.clearTimeout(readyTimeout);
      unsubAuth();
      if (unsubPrefs) unsubPrefs();
    };
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  };

  const registerWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await sendEmailVerification(cred.user);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  };

  const sendPasswordReset = async (email: string) => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      throw err;
    }
  };

  const [, setSessionTick] = useState(0);

  const refreshUserSession = async () => {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    const refreshed = auth.currentUser;
    setUser(refreshed);
    setSessionTick((n) => n + 1);
    if (refreshed.emailVerified) {
      await ensureUserDocument(refreshed);
      const adminStatus = await checkIsAdminInFirestore(refreshed);
      setIsAdmin(adminStatus);
    }
  };

  const reauthenticateGoogle = async () => {
    if (!auth.currentUser) return;
    await reauthenticateWithPopup(auth.currentUser, googleProvider);
  };

  const updatePreferences = async (patch: Partial<UserPreferences>) => {
    const next: UserPreferences = {
      theme: (patch.theme ?? preferences.theme) as ThemeId,
      language: (patch.language ?? preferences.language) as Language,
      aiStyle: (patch.aiStyle ?? preferences.aiStyle) as AiStyle,
    };
    setPreferences(next);
    if (patch.language) {
      setLocaleState((prev) =>
        toFirestoreLanguage(prev) === patch.language ? prev : patch.language!
      );
    }

    if (user && user.emailVerified) {
      await saveUserPreferences(user.uid, next, setPrefSyncState);
    }
  };

  const setLocale = async (nextLocale: AppLocale) => {
    setLocaleState(nextLocale);
    try {
      window.localStorage.setItem(GUEST_LOCALE_KEY, nextLocale);
    } catch {
      // ignore
    }
    const firestoreLang = toFirestoreLanguage(nextLocale);
    if (preferences.language !== firestoreLang) {
      const nextPrefs: UserPreferences = {
        ...preferences,
        language: firestoreLang,
      };
      setPreferences(nextPrefs);
      if (user && user.emailVerified) {
        await saveUserPreferences(user.uid, nextPrefs, setPrefSyncState);
      }
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        authError,
        locale,
        preferences,
        prefSyncState,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshUserSession,
        reauthenticateGoogle,
        setLocale,
        updatePreferences,
        signOut,
        clearError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
