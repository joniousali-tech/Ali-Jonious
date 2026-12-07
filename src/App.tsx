import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import type { AppRoute } from './components/ProfileMenu';
import { HomeLanding } from './components/HomeLanding';
import { AuthScreen } from './components/AuthScreen';
import { ChatWorkspace } from './components/ChatWorkspace';
import { PrivacySettings } from './components/PrivacySettings';
import { AdminDashboard } from './components/AdminDashboard';

const AppShell: React.FC = () => {
  const { user, authReady, isAdmin } = useAuth();
  const [route, setRoute] = useState<AppRoute>('home');

  // Redirect away from auth screen once verified & signed in
  useEffect(() => {
    if (user && user.emailVerified && route === 'auth') {
      setRoute('chat');
    }
  }, [user, route]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center hepo-surface-main">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent-blue)' }} />
      </div>
    );
  }

  const renderPage = () => {
    if (route === 'auth') {
      return <AuthScreen onSuccess={() => setRoute('chat')} onNavigate={setRoute} />;
    }
    if (route === 'chat') {
      if (!user || !user.emailVerified) {
        return <AuthScreen onSuccess={() => setRoute('chat')} onNavigate={setRoute} />;
      }
      return <ChatWorkspace />;
    }
    if (route === 'privacy') {
      return <PrivacySettings onNavigate={setRoute} />;
    }
    if (route === 'admin') {
      if (!user || !isAdmin) {
        return <HomeLanding onNavigate={setRoute} />;
      }
      return <AdminDashboard />;
    }
    return <HomeLanding onNavigate={setRoute} />;
  };

  return (
    <div className="min-h-screen flex flex-col hepo-surface-main">
      <Navbar activeRoute={route} onNavigate={setRoute} />
      <main className="flex-1">{renderPage()}</main>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
