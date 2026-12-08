import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Moon, Palette, Sun, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { THEMES, type ThemeId } from '../themes/themes';

interface ThemePickerModalProps {
  open: boolean;
  onClose: () => void;
}

type ThemeFilter = 'all' | 'light' | 'dark';

export const ThemePickerModal: React.FC<ThemePickerModalProps> = ({ open, onClose }) => {
  const { locale, preferences, updatePreferences } = useAuth();
  const isFa = locale === 'fa';
  const [filter, setFilter] = useState<ThemeFilter>('all');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const visibleThemes = useMemo(() => {
    if (filter === 'light') return THEMES.filter((t) => !t.isDark);
    if (filter === 'dark') return THEMES.filter((t) => t.isDark);
    return THEMES;
  }, [filter]);

  const handleSelectTheme = (id: ThemeId) => {
    void updatePreferences({ theme: id });
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={isFa ? 'گالری ۲۲ تم ظاهری' : 'Theme Gallery'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-4xl max-h-[86vh] flex flex-col rounded-2xl hepo-card shadow-2xl overflow-hidden"
          >
            <header className="px-5 py-4 border-b hepo-border flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: 'var(--accent-red)' }}
                >
                  <Palette className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold">
                    {isFa ? 'گالری ۲۲ تم اختصاصی' : '22 Curated Visual Themes'}
                  </h2>
                  <p className="text-xs hepo-text-muted">
                    {isFa
                      ? 'تم دلخواه را انتخاب کنید تا کل سایت و گرافیک متحرک بلافاصله تغییر رنگ دهد.'
                      : 'Select any palette to transform surfaces, accents, and kinetic graphics live.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 p-1 rounded-xl border hepo-border hepo-surface-secondary text-xs">
                  {(
                    [
                      ['all', isFa ? 'همه (۲۲)' : 'All (22)', null],
                      ['light', isFa ? 'روشن (۱۱)' : 'Light (11)', Sun],
                      ['dark', isFa ? 'تیره (۱۱)' : 'Dark (11)', Moon],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`px-2.5 py-1 rounded-lg font-medium inline-flex items-center gap-1 transition-colors ${
                        filter === key
                          ? 'text-white'
                          : 'hepo-text-muted hover:text-[var(--text-primary)]'
                      }`}
                      style={filter === key ? { backgroundColor: 'var(--accent-red)' } : undefined}
                    >
                      {Icon && <Icon className="w-3 h-3" />}
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="p-2 rounded-xl hepo-elevated hover:opacity-85 transition-opacity"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visibleThemes.map((theme) => {
                const isActive = preferences.theme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => handleSelectTheme(theme.id)}
                    className={`group text-start rounded-2xl p-3 border transition-all duration-200 hover:-translate-y-0.5 ${
                      isActive ? 'ring-2' : 'hepo-border'
                    }`}
                    style={{
                      backgroundColor: theme.bgSecondary,
                      borderColor: isActive ? theme.accent : theme.borderSubtle,
                      boxShadow: isActive
                        ? `0 10px 26px -10px rgba(${theme.accentRgb}, 0.45)`
                        : undefined,
                    }}
                  >
                    {/* Live Mini Workspace Preview */}
                    <div
                      className="h-20 rounded-xl p-2.5 mb-2.5 relative overflow-hidden border flex flex-col justify-between"
                      style={{
                        backgroundColor: theme.bgMain,
                        backgroundImage: theme.ambientGlow,
                        borderColor: theme.borderSubtle,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rotate-45 inline-block"
                            style={{ backgroundColor: theme.accent }}
                          />
                          <span
                            className="h-2 w-14 rounded-full opacity-80"
                            style={{ backgroundColor: theme.textPrimary }}
                          />
                        </div>
                        <span
                          className="h-4 px-1.5 rounded text-[9px] font-bold text-white inline-flex items-center"
                          style={{ backgroundColor: theme.accent }}
                        >
                          AI
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <div
                          className="col-span-2 h-7 rounded-lg border px-2 flex items-center gap-1"
                          style={{
                            backgroundColor: theme.bgCard,
                            borderColor: theme.borderSubtle,
                          }}
                        >
                          <span
                            className="h-1.5 w-8 rounded-full"
                            style={{ backgroundColor: theme.textSecondary }}
                          />
                        </div>
                        <div
                          className="h-7 rounded-lg border flex items-center justify-center"
                          style={{
                            backgroundColor: theme.bgElevated,
                            borderColor: theme.borderAccent,
                          }}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: theme.accent }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div
                          className="text-sm font-bold truncate"
                          style={{ color: theme.textPrimary }}
                        >
                          {isFa ? theme.nameFa : theme.nameEn}
                        </div>
                        <div
                          className="text-[11px] truncate mt-0.5"
                          style={{ color: theme.textSecondary }}
                        >
                          {isFa ? theme.taglineFa : theme.taglineEn}
                        </div>
                      </div>

                      {isActive ? (
                        <span
                          className="w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0 mt-0.5"
                          style={{ backgroundColor: theme.accent }}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      ) : (
                        <span
                          className="w-4 h-4 rounded-full shrink-0 mt-1 border"
                          style={{
                            backgroundColor: theme.accent,
                            borderColor: theme.borderSubtle,
                          }}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
