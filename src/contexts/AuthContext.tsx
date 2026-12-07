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
import type { AiStyle, Language } from '../i18n/translations';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  preferences: UserPreferences;
  prefSyncState: SyncState;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshUserSession: () => Promise<void>;
  reauthenticateGoogle: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
}

const defaultPreferences: UserPreferences = {
  theme: 'dark',
  language: 'en',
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
    default:
      return err instanceof Error ? err.message : 'Authentication failed.';
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences);
  const [prefSyncState, setPrefSyncState] = useState<SyncState>('idle');

  // Sync DOM theme and RTL/LTR direction whenever preferences change
  useEffect(() => {
    const html = document.documentElement;
    if (preferences.theme === 'dark') {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
    html.lang = preferences.language;
    html.dir = preferences.language === 'fa' ? 'rtl' : 'ltr';
  }, [preferences.theme, preferences.language]);

  useEffect(() => {
    let unsubPrefs: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (unsubPrefs) {
        unsubPrefs();
        unsubPrefs = undefined;
      }

      if (firebaseUser) {
        try {
          if (firebaseUser.emailVerified) {
            await ensureUserDocument(firebaseUser);
            unsubPrefs = subscribeToUserPreferences(firebaseUser.uid, (cloudPrefs) => {
              if (cloudPrefs) {
                setPreferences(cloudPrefs);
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

      setAuthReady(true);
    });

    return () => {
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
      theme: (patch.theme ?? preferences.theme) as 'dark' | 'light',
      language: (patch.language ?? preferences.language) as Language,
      aiStyle: (patch.aiStyle ?? preferences.aiStyle) as AiStyle,
    };
    setPreferences(next);

    if (user && user.emailVerified) {
      await saveUserPreferences(user.uid, next, setPrefSyncState);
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
        preferences,
        prefSyncState,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshUserSession,
        reauthenticateGoogle,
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
