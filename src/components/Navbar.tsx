import React, { useState } from 'react';
import { Globe, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { translations } from '../i18n/translations';
import { ProfileMenu, type AppRoute } from './ProfileMenu';

interface NavbarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeRoute, onNavigate }) => {
  const { user, isAdmin, preferences, updatePreferences, signOut } = useAuth();
  const t = translations[preferences.language];
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'home', label: t.navHome },
    { id: 'chat', label: t.navChat },
    { id: 'privacy', label: t.navPrivacy },
  ];
  if (isAdmin) {
    navItems.push({ id: 'admin', label: t.navAdmin });
  }

  const handleSelect = (route: AppRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b hepo-border backdrop-blur-md bg-[#F6F8FC]/85 dark:bg-[#080D18]/85">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2"
          style={{ color: 'var(--text-primary)' }}
        >
          HEPORANAZI
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  isActive
                    ? 'border-[var(--accent-blue)] text-[var(--text-primary)]'
                    : 'border-transparent hepo-text-muted hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action or Profile Menu + Mobile Drawer trigger */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <ProfileMenu onNavigate={handleSelect} />
          ) : (
            <button
              type="button"
              onClick={() => handleSelect('auth')}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent-blue)' }}
            >
              {t.signIn}
            </button>
          )}

          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-lg hepo-elevated min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t hepo-border px-4 py-4 space-y-3 hepo-surface-secondary">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium text-start ${
                  activeRoute === item.id
                    ? 'hepo-card font-semibold'
                    : 'hepo-text-muted'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="pt-3 border-t hepo-border flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void updatePreferences({
                  theme: preferences.theme === 'dark' ? 'light' : 'dark',
                })
              }
              className="px-3 py-2 rounded-lg hepo-card text-xs font-medium inline-flex items-center gap-1.5"
            >
              {preferences.theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{preferences.theme === 'dark' ? t.darkMode : t.lightMode}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void updatePreferences({
                  language: preferences.language === 'en' ? 'fa' : 'en',
                })
              }
              className="px-3 py-2 rounded-lg hepo-card text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{preferences.language === 'en' ? 'فارسی' : 'English'}</span>
            </button>

            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void signOut();
                }}
                className="px-3 py-2 rounded-lg hepo-card text-xs font-medium text-red-500 ms-auto"
              >
                {t.signOut}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
