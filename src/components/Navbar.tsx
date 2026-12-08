import React, { useState } from 'react';
import { Globe, Menu, Moon, Palette, Sun, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getTranslations,
  SUPPORTED_LOCALES,
  type AppLocale,
} from '../i18n/translations';
import { getThemeDefinition } from '../themes/themes';
import { ProfileMenu, type AppRoute } from './ProfileMenu';

interface NavbarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenThemes: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeRoute,
  onNavigate,
  onOpenThemes,
}) => {
  const { user, isAdmin, locale, setLocale, preferences, updatePreferences, signOut } = useAuth();
  const t = getTranslations(locale);
  const isFa = locale === 'fa';
  const activeTheme = getThemeDefinition(preferences.theme);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppRoute; label: string }> = [
    { id: 'home', label: t.navHome },
    { id: 'chat', label: t.navChat },
    { id: 'suite', label: t.navSuite },
    { id: 'studio', label: t.navStudio },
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
    <header
      className="sticky top-0 z-40 border-b hepo-border backdrop-blur-md transition-colors"
      style={{ backgroundColor: 'var(--bg-nav)' }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 flex items-center gap-2"
          style={{ color: 'var(--text-primary)' }}
        >
          <span
            className="w-2.5 h-2.5 rotate-45 inline-block shrink-0"
            style={{ backgroundColor: 'var(--accent-red)' }}
            aria-hidden="true"
          />
          <span>HEPORANAZI</span>
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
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

        {/* Zone 3: Language switcher + Theme gallery trigger + Auth/Profile + Mobile Drawer */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hepo-elevated min-h-[38px]">
            <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-red)' }} />
            <select
              aria-label={t.languageLabel}
              value={locale}
              onChange={(e) => void setLocale(e.target.value as AppLocale)}
              className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option
                  key={loc.code}
                  value={loc.code}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {loc.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenThemes}
            title={isFa ? 'انتخاب از ۲۲ تم' : 'Choose from 22 themes'}
            aria-label={isFa ? 'گالری تم‌ها' : 'Theme Gallery'}
            className="p-2 sm:px-3 sm:py-1.5 rounded-lg hepo-elevated text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity min-h-[38px]"
          >
            <Palette className="w-4 h-4" style={{ color: 'var(--accent-red)' }} />
            <span className="hidden sm:inline">{isFa ? '۲۲ تم' : 'Themes'}</span>
          </button>

          {user ? (
            <ProfileMenu onNavigate={handleSelect} onOpenThemes={onOpenThemes} />
          ) : (
            <button
              type="button"
              onClick={() => handleSelect('auth')}
              className="px-4 py-2 rounded-lg text-sm font-medium hepo-crimson-btn whitespace-nowrap shrink-0"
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
              onClick={() => {
                setMobileOpen(false);
                onOpenThemes();
              }}
              className="px-3 py-2 rounded-lg hepo-elevated text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Palette className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
              <span>{isFa ? activeTheme.nameFa : activeTheme.nameEn}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void updatePreferences({
                  theme: activeTheme.isDark ? 'light' : 'dark',
                })
              }
              className="px-3 py-2 rounded-lg hepo-card text-xs font-medium inline-flex items-center gap-1.5"
            >
              {activeTheme.isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{activeTheme.isDark ? t.lightMode : t.darkMode}</span>
            </button>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hepo-card text-xs font-medium">
              <Globe className="w-3.5 h-3.5" />
              <select
                aria-label={t.languageLabel}
                value={locale}
                onChange={(e) => void setLocale(e.target.value as AppLocale)}
                className="bg-transparent text-xs font-medium focus:outline-none"
              >
                {SUPPORTED_LOCALES.map((loc) => (
                  <option
                    key={loc.code}
                    value={loc.code}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {loc.nativeName}
                  </option>
                ))}
              </select>
            </div>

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
