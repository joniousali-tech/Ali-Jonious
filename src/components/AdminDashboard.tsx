import React, { useEffect, useState } from 'react';
import { Activity, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getTranslations } from '../i18n/translations';
import { authedFetch } from '../services/apiClient';

interface AdminOverview {
  system: {
    status: string;
    startedAt: string;
    uptimeSeconds: number;
    aiModel: string;
    aiConfigured: boolean;
    geminiConfigured?: boolean;
    groqConfigured?: boolean;
    openaiConfigured?: boolean;
    deepseekConfigured?: boolean;
  };
  usage: {
    totalChatRequests: number;
  };
  recentErrors: Array<{
    id: string;
    scope: string;
    message: string;
    at: string;
  }>;
}

export const AdminDashboard: React.FC = () => {
  const { user, isAdmin, locale } = useAuth();
  const t = getTranslations(locale);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await authedFetch('/api/admin/overview');
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to load admin overview.');
      setOverview(data as AdminOverview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin load error.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && isAdmin) {
      void loadData();
    }
  }, [user, isAdmin]);

  if (!user || !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="p-6 rounded-2xl hepo-card text-sm text-red-500">
          Administrator authorization is required to view this section.
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{t.adminTitle}</h1>
          <p className="text-xs hepo-text-muted flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5" style={{ color: 'var(--accent-blue)' }} />
            <span>{t.adminNotice}</span>
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadData()}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-50"
          style={{ backgroundColor: 'var(--accent-blue)' }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-500 text-xs">
          {error}
        </div>
      )}

      {loading || !overview ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-24 rounded-2xl hepo-card animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl hepo-card space-y-1">
              <span className="text-xs hepo-text-muted">System Status</span>
              <div className="text-lg font-bold flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-500" />
                <span>{overview.system.status}</span>
              </div>
              <p className="text-xs hepo-text-muted tabular-nums">
                Uptime: {overview.system.uptimeSeconds}s · Model: {overview.system.aiModel}
              </p>
            </div>

            <div className="p-5 rounded-2xl hepo-card space-y-1">
              <span className="text-xs hepo-text-muted">AI Chat Requests</span>
              <div className="text-2xl font-bold tabular-nums">{overview.usage.totalChatRequests}</div>
              <p className="text-xs hepo-text-muted">
                Gemini: {overview.system.geminiConfigured ? 'Ready' : 'Missing'} · Groq:{' '}
                {overview.system.groqConfigured ? 'Ready' : 'Off'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl hepo-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">Recent Server Error Logs</h2>
            {overview.recentErrors.length === 0 ? (
              <p className="text-xs hepo-text-muted">No recent server errors recorded.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {overview.recentErrors.map((err) => (
                  <div
                    key={err.id}
                    className="text-xs py-1.5 border-b hepo-border last:border-b-0 flex flex-wrap justify-between gap-2"
                  >
                    <span>
                      <strong className="me-2">[{err.scope}]</strong>
                      <span className="hepo-text-muted">{err.message}</span>
                    </span>
                    <span className="hepo-text-muted tabular-nums">
                      {new Date(err.at).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
