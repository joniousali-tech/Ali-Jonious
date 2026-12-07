import React, { useState } from 'react';
import { ArrowRight, Globe, Moon, Shield, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { translations } from '../i18n/translations';
import type { AppRoute } from './ProfileMenu';

export const HomeLanding: React.FC<{ onNavigate: (route: AppRoute) => void }> = ({
  onNavigate,
}) => {
  const { user, preferences, updatePreferences } = useAuth();
  const t = translations[preferences.language];
  const [imgFailed, setImgFailed] = useState(false);

  const isFa = preferences.language === 'fa';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-16">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between py-2 space-y-8">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 text-xs hepo-text-muted">
              <span>HEPORANAZI Platform</span>
              <span aria-hidden="true">·</span>
              <span>{isFa ? 'دستیار هوشمند و ابر خصوصی' : 'AI Assistant & Private Cloud'}</span>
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
                className="px-6 py-3 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 transition-opacity hover:opacity-90 min-h-[44px]"
                style={{ backgroundColor: 'var(--accent-blue)' }}
              >
                <span>{t.startAssistant}</span>
                <ArrowRight className={`w-4 h-4 ${isFa ? 'rotate-180' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="px-6 py-3 rounded-xl text-sm font-medium hepo-elevated transition-opacity hover:opacity-90 min-h-[44px]"
              >
                {t.privacyControlCta}
              </button>
            </div>

            {/* Secondary Workspace Controls (Language & Theme) */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  void updatePreferences({
                    language: preferences.language === 'en' ? 'fa' : 'en',
                  })
                }
                className="px-3.5 py-2 rounded-lg hepo-card text-xs font-medium inline-flex items-center gap-2"
              >
                <Globe className="w-3.5 h-3.5" style={{ color: 'var(--accent-blue)' }} />
                <span>{preferences.language === 'en' ? 'Switch to فارسی (RTL)' : 'Switch to English (LTR)'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void updatePreferences({
                    theme: preferences.theme === 'dark' ? 'light' : 'dark',
                  })
                }
                className="px-3.5 py-2 rounded-lg hepo-card text-xs font-medium inline-flex items-center gap-2"
              >
                {preferences.theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5" style={{ color: 'var(--accent-purple)' }} />
                ) : (
                  <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-purple)' }} />
                )}
                <span>{preferences.theme === 'dark' ? t.lightMode : t.darkMode}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="h-full min-h-[260px] rounded-2xl overflow-hidden hepo-card relative">
            {!imgFailed ? (
              <img
                src="/src/assets/images/hero_editorial_backdrop_1796626872676.jpg"
                alt="HEPORANAZI architectural visual"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover min-h-[260px]"
              />
            ) : (
              <div
                className="w-full h-full min-h-[260px] flex items-center justify-center p-8"
                style={{
                  background:
                    'radial-gradient(circle at 30% 30%, rgba(85,167,255,0.18), transparent 60%), var(--bg-secondary)',
                }}
              >
                <span className="text-xl font-bold tracking-tight">HEPORANAZI</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Core Capabilities Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl hepo-card space-y-2.5">
          <h2 className="text-base font-semibold">
            {isFa ? 'دستیار علمی، کدنویسی و تحقیق' : 'Honest General-Purpose AI'}
          </h2>
          <p className="text-sm hepo-text-muted leading-relaxed">
            {isFa
              ? 'پاسخ مستقیم به پرسش‌های علمی، ریاضی، برنامه‌نویسی، ترجمه و پژوهش بدون منبع‌سازی جعلی و با ۶ سبک پاسخ‌گویی.'
              : 'Direct answers for science, math, coding, translation, and research across 6 communication styles — explaining uncertainty honestly.'}
          </p>
        </div>

        <div className="p-6 rounded-2xl hepo-card space-y-2.5">
          <h2 className="text-base font-semibold">
            {isFa ? 'رابط کامل فارسی (RTL) و انگلیسی (LTR)' : 'Bilingual RTL & LTR Workspace'}
          </h2>
          <p className="text-sm hepo-text-muted leading-relaxed">
            {isFa
              ? 'طراحی دقیق با فونت فارسی وزیرمتن، پشتیبانی از فرمول‌های ریاضی، جدول‌ها و بلوک‌های کد در پوسته‌های روشن و تیره.'
              : 'Crafted with Vazirmatn Persian RTL and clean English LTR typography, supporting LaTeX math, tables, and code blocks in dark or light mode.'}
          </p>
        </div>

        <div className="p-6 rounded-2xl hepo-card space-y-2.5">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4" style={{ color: 'var(--accent-blue)' }} />
            <h2 className="text-base font-semibold">
              {isFa ? 'ایزوله‌سازی کامل داده‌های ابری' : 'Private Cloud Isolation'}
            </h2>
          </div>
          <p className="text-sm hepo-text-muted leading-relaxed">
            {isFa
              ? 'تاریخچه گفتگوها و تنظیمات فقط به شناسه گوگل شما محدود است و برای سایر کاربران و مدیران غیرقابل دسترسی است.'
              : 'Conversations and settings are isolated per authenticated Google UID under strict Firestore Security Rules.'}
          </p>
        </div>
      </section>
    </div>
  );
};
