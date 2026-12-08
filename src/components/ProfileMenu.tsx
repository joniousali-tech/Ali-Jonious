import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Globe,
  ImagePlus,
  Layers,
  LogOut,
  MessageSquare,
  Moon,
  Palette,
  Shield,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getTranslations,
  SUPPORTED_LOCALES,
  type AppLocale,
} from '../i18n/translations';
import { getThemeDefinition } from '../themes/themes';

export type AppRoute = 'home' | 'chat' | 'suite' | 'studio' | 'privacy' | 'admin' | 'auth';

interface ProfileMenuProps {
  onNavigate: (route: AppRoute) => void;
  onOpenThemes: () => void;
}

export const ProfileMenu: React.FC<ProfileMenuProps> = ({ onNavigate, onOpenThemes }) => {
  const { user, locale, setLocale, preferences, updatePreferences, signOut } = useAuth();
  const t = getTranslations(locale);
  const activeTheme = getThemeDefinition(preferences.theme);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (!user) return null;

  const displayLabel = user.displayName || user.email || 'Account';
  const initials = displayLabel.slice(0, 2).toUpperCase();

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg hepo-elevated text-sm font-medium whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ outlineColor: 'var(--accent-blue)' }}
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={displayLabel}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover"
          />
        ) : (
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold text-white"
            style={{ backgroundColor: 'var(--accent-blue)' }}
          >
            {initials}
          </span>
        )}
        <span className="max-w-[120px] truncate hidden sm:inline">{displayLabel}</span>
        <ChevronDown className="w-4 h-4 hepo-text-muted" />
      </button>

      {open && (
        <div
          className="absolute end-0 mt-2 w-72 rounded-xl hepo-card shadow-xl p-2 z-50"
          role="menu"
        >
          <div className="px-3 py-2.5 border-b hepo-border">
            <p className="text-sm font-semibold truncate">{user.displayName || 'HEPORANAZI User'}</p>
            {user.email && (
              <p className="text-xs hepo-text-muted truncate">{user.email}</p>
            )}
          </div>

          <div className="py-1.5 space-y-0.5 border-b hepo-border">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('chat');
              }}
              className="w-full px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-start"
            >
              <MessageSquare className="w-4 h-4 hepo-text-muted" />
              <span>{t.navChat}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('suite');
              }}
              className="w-full px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-start"
            >
              <Layers className="w-4 h-4" style={{ color: 'var(--accent-red)' }} />
              <span>{t.navSuite}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('studio');
              }}
              className="w-full px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-start"
            >
              <ImagePlus className="w-4 h-4 hepo-text-muted" />
              <span>{t.navStudio}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('privacy');
              }}
              className="w-full px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 hover:bg-black/5 dark:hover:bg-white/5 text-start"
            >
              <Shield className="w-4 h-4 hepo-text-muted" />
              <span>{t.privacyTitle}</span>
            </button>
          </div>

          <div className="py-2 px-3 space-y-2 border-b hepo-border">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="hepo-text-muted">{t.themeLabel}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenThemes();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md hepo-elevated font-medium max-w-[140px]"
                >
                  <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-red)' }} />
                  <span className="truncate">
                    {locale === 'fa' ? activeTheme.nameFa : activeTheme.nameEn}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Quick light/dark toggle"
                  onClick={() =>
                    void updatePreferences({
                      theme: activeTheme.isDark ? 'light' : 'dark',
                    })
                  }
                  className="p-1.5 rounded-md hepo-elevated"
                >
                  {activeTheme.isDark ? (
                    <Sun className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
                  ) : (
                    <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="hepo-text-muted flex items-center gap-1">
                <Globe className="w-3.5 h-3.5" />
                <span>{t.languageLabel}</span>
              </span>
              <select
                aria-label={t.languageLabel}
                value={locale}
                onChange={(e) => void setLocale(e.target.value as AppLocale)}
                className="px-2 py-1 rounded-md hepo-elevated font-medium text-xs focus:outline-none"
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
          </div>

          <div className="pt-1.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void signOut();
              }}
              className="w-full px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 text-red-500 hover:bg-red-500/10 text-start"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.signOut}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
