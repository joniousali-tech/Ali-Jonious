import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import type { AppRoute } from './components/ProfileMenu';
import { HomeLanding } from './components/HomeLanding';
import { AuthScreen } from './components/AuthScreen';
import { ChatWorkspace } from './components/ChatWorkspace';
import { AiSuitePage } from './components/AiSuitePage';
import { ImageStudio } from './components/ImageStudio';
import { PrivacySettings } from './components/PrivacySettings';
import { AdminDashboard } from './components/AdminDashboard';
import { ThemePickerModal } from './components/ThemePickerModal';

const AppShell: React.FC = () => {
  const { user, authReady, isAdmin } = useAuth();
  const [route, setRoute] = useState<AppRoute>('home');
  const [themesOpen, setThemesOpen] = useState(false);
  const [studioInitialPrompt, setStudioInitialPrompt] = useState<string | null>(null);

  // Redirect away from auth screen once verified & signed in
  useEffect(() => {
    if (user && user.emailVerified && route === 'auth') {
      setRoute('chat');
    }
  }, [user, route]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center hepo-surface-main">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent-red)' }} />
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
    if (route === 'suite') {
      if (!user || !user.emailVerified) {
        return <AuthScreen onSuccess={() => setRoute('suite')} onNavigate={setRoute} />;
      }
      return (
        <AiSuitePage
          onSendToImageStudio={(prompt) => {
            setStudioInitialPrompt(prompt);
            setRoute('studio');
          }}
        />
      );
    }
    if (route === 'studio') {
      if (!user || !user.emailVerified) {
        return <AuthScreen onSuccess={() => setRoute('studio')} onNavigate={setRoute} />;
      }
      return (
        <ImageStudio
          initialPrompt={studioInitialPrompt}
          onInitialPromptConsumed={() => setStudioInitialPrompt(null)}
        />
      );
    }
    if (route === 'privacy') {
      return <PrivacySettings onNavigate={setRoute} />;
    }
    if (route === 'admin') {
      if (!user || !isAdmin) {
        return <HomeLanding onNavigate={setRoute} onOpenThemes={() => setThemesOpen(true)} />;
      }
      return <AdminDashboard />;
    }
    return <HomeLanding onNavigate={setRoute} onOpenThemes={() => setThemesOpen(true)} />;
  };

  return (
    <div className="min-h-screen flex flex-col hepo-surface-main">
      <Navbar
        activeRoute={route}
        onNavigate={setRoute}
        onOpenThemes={() => setThemesOpen(true)}
      />
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={route}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {renderPage()}
          </motion.div>
        </AnimatePresence>
      </main>
      <ThemePickerModal open={themesOpen} onClose={() => setThemesOpen(false)} />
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
