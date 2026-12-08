import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Globe, ImagePlus, Layers, Moon, Palette, Shield, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  getTranslations,
  isRtlLocale,
  SUPPORTED_LOCALES,
  type AppLocale,
} from '../i18n/translations';
import { getThemeDefinition, THEMES } from '../themes/themes';
import type { AppRoute } from './ProfileMenu';
import { KineticRedBackdrop } from './KineticRedBackdrop';
import { KineticPrismStage } from './KineticPrismStage';

const FEATURED_SWATCHES = THEMES.filter((t) =>
  [
    'light',
    'dark',
    'ivory-gold',
    'cobalt-snow',
    'emerald-mint',
    'sakura-blush',
    'midnight-gold',
    'cyber-neon',
    'royal-amethyst',
    'tokyo-synth',
  ].includes(t.id)
);

export const HomeLanding: React.FC<{
  onNavigate: (route: AppRoute) => void;
  onOpenThemes: () => void;
}> = ({ onNavigate, onOpenThemes }) => {
  const { user, locale, setLocale, preferences, updatePreferences } = useAuth();
  const t = getTranslations(locale);

  const isFa = locale === 'fa';
  const isRtl = isRtlLocale(locale);
  const activeTheme = getThemeDefinition(preferences.theme);

  return (
    <div className="relative overflow-hidden">
      <KineticRedBackdrop />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-16">
        {/* Editorial Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col justify-between py-2 space-y-8"
          >
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 text-xs hepo-text-muted">
                <span className="font-semibold" style={{ color: 'var(--accent-red)' }}>
                  HEPORANAZI
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isFa
                    ? 'دستیار هوشمند، سوئیت چندزبانه، ساخت تصویر رایگان'
                    : 'AI Assistant, Multilingual Suite, Free Image Studio'}
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.15]">
                {t.heroTitle}
              </h1>

              <p className="text-base sm:text-lg hepo-text-muted leading-relaxed max-w-2xl">
                {t.heroSubtitle}
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(user ? 'chat' : 'auth')}
                  className="px-6 py-3 rounded-xl text-sm font-semibold hepo-crimson-btn inline-flex items-center gap-2 min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <span>{t.startAssistant}</span>
                  <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate(user ? 'suite' : 'auth')}
                  className="px-5 py-3 rounded-xl text-sm font-medium hepo-elevated inline-flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5 min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <Layers className="w-4 h-4" style={{ color: 'var(--accent-red)' }} />
                  <span>{t.navSuite}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate(user ? 'studio' : 'auth')}
                  className="px-5 py-3 rounded-xl text-sm font-medium hepo-elevated inline-flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5 min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="w-4 h-4" style={{ color: 'var(--accent-red)' }} />
                  <span>{t.navStudio}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('privacy')}
                  className="px-5 py-3 rounded-xl text-sm font-medium hepo-card hepo-card-interactive transition-transform duration-200 hover:-translate-y-0.5 min-h-[44px] whitespace-nowrap shrink-0"
                >
                  {t.privacyControlCta}
                </button>
              </div>

              {/* Workspace Language, Appearance & Instant 22-Theme Swatch Strip */}
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="px-3 py-1.5 rounded-lg hepo-card text-xs font-medium inline-flex items-center gap-2 hover:border-[var(--accent-red)] transition-colors">
                    <Globe className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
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
                          {loc.nativeName} ({loc.dir.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void updatePreferences({
                        theme: activeTheme.isDark ? 'light' : 'dark',
                      })
                    }
                    className="px-3.5 py-2 rounded-lg hepo-card text-xs font-medium inline-flex items-center gap-2 hover:border-[var(--accent-red)] transition-colors"
                  >
                    {activeTheme.isDark ? (
                      <Sun className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
                    ) : (
                      <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
                    )}
                    <span>{activeTheme.isDark ? t.lightMode : t.darkMode}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenThemes}
                    className="px-3.5 py-2 rounded-lg hepo-elevated text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                  >
                    <Palette className="w-3.5 h-3.5" style={{ color: 'var(--accent-red)' }} />
                    <span>
                      {isFa
                        ? `گالری ۲۲ تم (${activeTheme.nameFa})`
                        : `22 Themes (${activeTheme.nameEn})`}
                    </span>
                  </button>
                </div>

                {/* Live Theme Quick-Swatch Dock */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {FEATURED_SWATCHES.map((swatch) => {
                    const selected = preferences.theme === swatch.id;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        onClick={() => void updatePreferences({ theme: swatch.id })}
                        title={isFa ? swatch.nameFa : swatch.nameEn}
                        aria-label={isFa ? swatch.nameFa : swatch.nameEn}
                        className={`w-7 h-7 rounded-full border-2 transition-transform duration-150 hover:scale-110 flex items-center justify-center ${
                          selected ? 'scale-110 ring-2 ring-offset-1' : ''
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${swatch.bgMain} 48%, ${swatch.accent} 52%)`,
                          borderColor: selected ? swatch.accent : 'var(--border-subtle)',
                        }}
                      />
                    );
                  })}
                  <button
                    type="button"
                    onClick={onOpenThemes}
                    className="px-2.5 py-1 rounded-lg hepo-card text-[11px] font-medium hepo-text-muted hover:text-[var(--text-primary)]"
                  >
                    {isFa ? '+ همه ۲۲ تم' : '+ All 22'}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5"
          >
            <KineticPrismStage isFa={isRtl} />
          </motion.div>
        </section>

        {/* Asymmetric Core Capabilities Grid */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.12 }}
            className="md:col-span-5 p-6 rounded-2xl hepo-card hepo-card-interactive space-y-2.5 hover:-translate-y-0.5"
          >
            <div className="text-xs font-semibold" style={{ color: 'var(--accent-red)' }}>
              {isFa ? '۰۱. دستیار علمی، صوت و ساخت سند' : '01. AI Chat, Voice & Document Export'}
            </div>
            <h2 className="text-base font-semibold">
              {isFa
                ? 'تحلیل تصویر و ویس + خروجی Word و PDF'
                : 'Vision, Voice Input & Word / PDF Export'}
            </h2>
            <p className="text-sm hepo-text-muted leading-relaxed">
              {isFa
                ? 'پاسخ مستقیم با میکروفون فارسی/انگلیسی، تحلیل تصویر، صوت، PDF و کد همراه با ساخت فوری فایل Word و PDF.'
                : 'Speak via microphone, analyze images, audio, PDFs, or code, and export formatted Word (.docx) or PDF documents.'}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.18 }}
            className="md:col-span-4 p-6 rounded-2xl hepo-card hepo-card-interactive space-y-2.5 hover:-translate-y-0.5"
          >
            <div className="text-xs font-semibold" style={{ color: 'var(--accent-red)' }}>
              {isFa ? '۰۲. استودیو رایگان ساخت تصویر' : '02. Free Image Studio'}
            </div>
            <h2 className="text-base font-semibold">
              {isFa ? 'تولید تصویر با متن فارسی و انگلیسی' : 'Generate Images from Text'}
            </h2>
            <p className="text-sm hepo-text-muted leading-relaxed">
              {isFa
                ? 'تبدیل توضیحات فارسی و انگلیسی به تصویر با انتخاب نسبت تصویر و سبک هنری، بدون نیاز به هزینه یا کارت بانکی.'
                : 'Turn Persian or English prompts into custom images across multiple aspect ratios and visual styles at zero cost.'}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.24 }}
            className="md:col-span-3 p-6 rounded-2xl hepo-card hepo-card-interactive space-y-2.5 hover:-translate-y-0.5"
          >
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4" style={{ color: 'var(--accent-red)' }} />
              <h2 className="text-base font-semibold">
                {isFa ? '۲۲ تم و ابر خصوصی' : '22 Themes & Private Cloud'}
              </h2>
            </div>
            <p className="text-sm hepo-text-muted leading-relaxed">
              {isFa
                ? 'پشتیبانی از ۲۲ تم اختصاصی روشن و تیره با همگام‌سازی ابری و ایزوله‌سازی کامل داده‌های کاربری.'
                : 'Customize across 22 light & dark palettes synced privately per UID under Firestore Security Rules.'}
            </p>
          </motion.div>
        </section>
      </div>
    </div>
  );
};
