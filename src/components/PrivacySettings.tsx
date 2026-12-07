import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Download,
  LogOut,
  Shield,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { translations } from '../i18n/translations';
import {
  deleteAllConversations,
  deleteConversationCascade,
  deleteUserAccountCascade,
  exportUserDataFromFirestore,
  subscribeToConversations,
  type ConversationRecord,
} from '../services/firestoreSync';
import type { AppRoute } from './ProfileMenu';

interface PrivacySettingsProps {
  onNavigate: (route: AppRoute) => void;
}

export const PrivacySettings: React.FC<PrivacySettingsProps> = ({ onNavigate }) => {
  const { user, preferences, reauthenticateGoogle, signOut } = useAuth();
  const t = translations[preferences.language];

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    return subscribeToConversations(
      user.uid,
      (items) => setConversations(items),
      () => undefined
    );
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="p-6 rounded-2xl hepo-card space-y-4">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5" style={{ color: 'var(--accent-blue)' }} />
            <h1 className="text-xl font-bold">{t.privacyTitle}</h1>
          </div>
          <p className="text-sm hepo-text-muted leading-relaxed">{t.privacyDesc}</p>
          <p className="text-sm hepo-text-muted leading-relaxed">{t.aiProcessingDisclosure}</p>
          <p className="text-sm hepo-text-muted leading-relaxed">{t.retentionDisclosure}</p>
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="px-4 py-2 rounded-xl text-sm font-medium text-white"
            style={{ backgroundColor: 'var(--accent-blue)' }}
          >
            {t.signIn}
          </button>
        </div>
      </div>
    );
  }

  const handleExport = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const payload = await exportUserDataFromFirestore(user.uid);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `heporanazi-export-${user.uid}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Export downloaded.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteAllConversations(user.uid);
      setConfirmClear(false);
      setStatusMsg('All cloud conversations deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to clear conversations.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteUserAccountCascade(user);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/requires-recent-login') {
        try {
          await reauthenticateGoogle();
          await deleteUserAccountCascade(user);
          return;
        } catch (reauthErr) {
          setErrorMsg(
            reauthErr instanceof Error
              ? reauthErr.message
              : 'Please sign out and sign back in to confirm account deletion.'
          );
        }
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Account deletion failed.');
      }
    } finally {
      setBusy(false);
      setConfirmDeleteAccount(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Policy & Isolation Summary */}
      <div className="p-6 rounded-2xl hepo-card space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5" style={{ color: 'var(--accent-blue)' }} />
            <h1 className="text-xl font-bold">{t.privacyTitle}</h1>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="px-3 py-1.5 rounded-lg hepo-elevated text-xs font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>

        <p className="text-sm hepo-text-muted leading-relaxed">{t.privacyDesc}</p>
        <p className="text-xs hepo-text-muted leading-relaxed">{t.aiProcessingDisclosure}</p>
        <p className="text-xs hepo-text-muted leading-relaxed">{t.retentionDisclosure}</p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-500 text-xs">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-500 text-xs">
          {errorMsg}
        </div>
      )}

      {/* Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleExport()}
          className="p-4 rounded-xl hepo-card flex items-center justify-between text-sm font-medium hover:border-[var(--accent-blue)] transition-colors"
        >
          <span>{t.exportData}</span>
          <Download className="w-4 h-4 hepo-text-muted" />
        </button>

        <button
          type="button"
          disabled={busy || conversations.length === 0}
          onClick={() => setConfirmClear(true)}
          className="p-4 rounded-xl hepo-card flex items-center justify-between text-sm font-medium text-amber-500 disabled:opacity-40"
        >
          <span>{t.deleteAllHistory}</span>
          <Trash2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => setConfirmDeleteAccount(true)}
          className="p-4 rounded-xl hepo-card flex items-center justify-between text-sm font-medium text-red-500"
        >
          <span>{t.deleteAccount}</span>
          <AlertOctagon className="w-4 h-4" />
        </button>
      </div>

      {confirmClear && (
        <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>Permanently delete all {conversations.length} cloud conversations?</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-3 py-1.5 rounded-lg hepo-card"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleClearAll()}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-medium"
            >
              Confirm Delete All
            </button>
          </div>
        </div>
      )}

      {confirmDeleteAccount && (
        <div className="p-4 rounded-xl border border-red-500/40 bg-red-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>
            This permanently deletes your profile, conversations, messages, settings, and authentication identity.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteAccount(false)}
              className="px-3 py-1.5 rounded-lg hepo-card"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDeleteAccount()}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium"
            >
              Delete Forever
            </button>
          </div>
        </div>
      )}

      {/* Saved Conversations Management */}
      <section className="p-5 rounded-2xl hepo-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Saved Conversations</h2>
          <span className="text-xs hepo-text-muted tabular-nums">{conversations.length}</span>
        </div>
        {conversations.length === 0 ? (
          <p className="text-xs hepo-text-muted">{t.noConversations}</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {conversations.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 py-2 border-b hepo-border last:border-b-0 text-xs"
              >
                <span className="truncate">{c.title}</span>
                <button
                  type="button"
                  onClick={() => void deleteConversationCascade(user.uid, c.id)}
                  className="text-red-500 p-1 rounded hover:bg-red-500/10 shrink-0"
                  title={t.deleteLabel}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
