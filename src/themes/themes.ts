export type ThemeId =
  | 'light'
  | 'dark'
  | 'ivory-gold'
  | 'cobalt-snow'
  | 'emerald-mint'
  | 'sakura-blush'
  | 'sand-terracotta'
  | 'arctic-cyan'
  | 'lavender-mist'
  | 'matcha-cream'
  | 'nordic-slate'
  | 'coral-sunrise'
  | 'midnight-gold'
  | 'cyber-neon'
  | 'royal-amethyst'
  | 'emerald-matrix'
  | 'deep-ocean'
  | 'magma-ember'
  | 'rose-noir'
  | 'tokyo-synth'
  | 'carbon-teal'
  | 'space-indigo';

export interface ThemeDefinition {
  id: ThemeId;
  isDark: boolean;
  nameEn: string;
  nameFa: string;
  taglineEn: string;
  taglineFa: string;
  bgMain: string;
  bgSecondary: string;
  bgCard: string;
  bgElevated: string;
  bgNav: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentDeep: string;
  accentRgb: string;
  borderSubtle: string;
  borderAccent: string;
  ambientGlow: string;
}

function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function buildGlow(rgb: string, isDark: boolean): string {
  const a1 = isDark ? 0.14 : 0.085;
  const a2 = isDark ? 0.09 : 0.05;
  return [
    `radial-gradient(circle at 14% 0%, rgba(${rgb}, ${a1}), transparent 46%)`,
    `radial-gradient(circle at 86% 12%, rgba(${rgb}, ${a2}), transparent 42%)`,
  ].join(', ');
}

function makeLightTheme(
  id: ThemeId,
  nameEn: string,
  nameFa: string,
  taglineEn: string,
  taglineFa: string,
  bgMain: string,
  bgSecondary: string,
  bgElevated: string,
  accent: string,
  accentDeep: string,
  textPrimary = '#111318',
  textSecondary = '#525866'
): ThemeDefinition {
  const accentRgb = hexToRgbTuple(accent);
  return {
    id,
    isDark: false,
    nameEn,
    nameFa,
    taglineEn,
    taglineFa,
    bgMain,
    bgSecondary,
    bgCard: '#FFFFFF',
    bgElevated,
    bgNav: `${bgMain}E0`,
    textPrimary,
    textSecondary,
    accent,
    accentDeep,
    accentRgb,
    borderSubtle: 'rgba(17, 19, 24, 0.09)',
    borderAccent: `rgba(${accentRgb}, 0.24)`,
    ambientGlow: buildGlow(accentRgb, false),
  };
}

function makeDarkTheme(
  id: ThemeId,
  nameEn: string,
  nameFa: string,
  taglineEn: string,
  taglineFa: string,
  bgMain: string,
  bgSecondary: string,
  bgCard: string,
  bgElevated: string,
  accent: string,
  accentDeep: string,
  textPrimary = '#F8FAFC',
  textSecondary = '#A1A8B8'
): ThemeDefinition {
  const accentRgb = hexToRgbTuple(accent);
  return {
    id,
    isDark: true,
    nameEn,
    nameFa,
    taglineEn,
    taglineFa,
    bgMain,
    bgSecondary,
    bgCard,
    bgElevated,
    bgNav: `${bgMain}DE`,
    textPrimary,
    textSecondary,
    accent,
    accentDeep,
    accentRgb,
    borderSubtle: 'rgba(255, 255, 255, 0.1)',
    borderAccent: `rgba(${accentRgb}, 0.28)`,
    ambientGlow: buildGlow(accentRgb, true),
  };
}

export const THEMES: ThemeDefinition[] = [
  // Original 2 Core Themes
  makeLightTheme(
    'light',
    'Crimson Atelier',
    'سفید و قرمز لاکی (اصلی)',
    'Pure white porcelain with crimson accents',
    'طراحی سفید مینیمال با جزئیات قرمز لاکی',
    '#FFFFFF',
    '#FAFAFC',
    '#FFF5F5',
    '#DC2626',
    '#991B1B'
  ),
  makeDarkTheme(
    'dark',
    'Obsidian Crimson',
    'مشکی و قرمز یاقوتی',
    'Deep obsidian slate with luminous ruby',
    'پس‌زمینه مشکی عمیق با درخشش قرمز یاقوتی',
    '#0B0B0F',
    '#121218',
    '#171720',
    '#21181C',
    '#EF4444',
    '#DC2626'
  ),

  // 10 New Light Themes
  makeLightTheme(
    'ivory-gold',
    'Royal Ivory & Gold',
    'عاجی و طلایی سلطنتی',
    'Warm museum paper with burnished gold',
    'کاغذ عاجی گرم با حاشیه‌های طلایی لوکس',
    '#FFFDF7',
    '#FBF7EC',
    '#FEF5E0',
    '#B45309',
    '#78350F',
    '#1C1917',
    '#57534E'
  ),
  makeLightTheme(
    'cobalt-snow',
    'Cobalt Snow',
    'برفی و آبی کبالت',
    'Crisp glacier white with electric cobalt',
    'سفید یخی شفاف با آبی کبالت مهندسی',
    '#F8FAFF',
    '#F0F5FF',
    '#E8F0FE',
    '#2563EB',
    '#1D4ED8',
    '#0F172A',
    '#475569'
  ),
  makeLightTheme(
    'emerald-mint',
    'Emerald Paper',
    'سفید زمردی',
    'Fresh botanical white with vivid emerald',
    'سفید لطیف طبیعت‌گرا با رنگ سبز زمردی',
    '#F7FCF9',
    '#EFF8F3',
    '#E2F6EB',
    '#059669',
    '#047857',
    '#0F1F18',
    '#4B6358'
  ),
  makeLightTheme(
    'sakura-blush',
    'Sakura Silk',
    'ابریشم صورتی ساکورا',
    'Soft blossom cream with rose magenta',
    'کرم ابریشمی لطیف با صورتی رز درخشان',
    '#FFF9FA',
    '#FDF2F5',
    '#FCE7EF',
    '#DB2777',
    '#9D174D',
    '#1F1219',
    '#6B4D5B'
  ),
  makeLightTheme(
    'sand-terracotta',
    'Desert Terracotta',
    'شنزار و سفال گرم',
    'Sunlit architectural sand & burnt clay',
    'معماری کویری روشن با رنگ سفال و آجر',
    '#FAF6F1',
    '#F4EDE4',
    '#FBE9DC',
    '#C2410C',
    '#9A3412',
    '#1F1713',
    '#66554C'
  ),
  makeLightTheme(
    'arctic-cyan',
    'Arctic Frost',
    'یخچال فیروزه‌ای',
    'Cool polar studio with crisp cyan',
    'فضای قطبی روشن با فیروزه‌ای درخشان',
    '#F5FBFC',
    '#EBF6F9',
    '#DFF3F7',
    '#0891B2',
    '#0E7490',
    '#0D1B22',
    '#4A6470'
  ),
  makeLightTheme(
    'lavender-mist',
    'Lavender Studio',
    'یاسی و بنفش ملایم',
    'Velvet mist white with royal violet',
    'مه یاسی سفید با بنفش سلطنتی شفاف',
    '#FAF8FF',
    '#F3EFFD',
    '#ECE5FF',
    '#7C3AED',
    '#5B21B6',
    '#171324',
    '#5B5273'
  ),
  makeLightTheme(
    'matcha-cream',
    'Matcha Cream',
    'کرم و سبز ماچا',
    'Organic tea-house cream with olive leaf',
    'کرم ملایم با طیف سبز ماچا و زیتونی',
    '#F8FAF5',
    '#EFF4E8',
    '#E6F0D8',
    '#4D7C0F',
    '#3F6212',
    '#161D11',
    '#526146'
  ),
  makeLightTheme(
    'nordic-slate',
    'Nordic Fog',
    'خاکستری اسکاندیناوی',
    'Minimal Nordic mist with deep teal',
    'سادگی اسکاندیناوی با سبزآبی سنگین',
    '#F4F6F9',
    '#EAEFF4',
    '#DFECEA',
    '#0F766E',
    '#115E59',
    '#111827',
    '#4B5563'
  ),
  makeLightTheme(
    'coral-sunrise',
    'Coral Sunrise',
    'سپید و مرجانی طلوع',
    'Luminous dawn white with vibrant coral',
    'سفید سپیده‌دم با رنگ مرجانی پرانرژی',
    '#FFF9F6',
    '#FDF1EC',
    '#FFE6DF',
    '#E11D48',
    '#BE123C',
    '#1D1214',
    '#6B4F53'
  ),

  // 10 New Dark Themes
  makeDarkTheme(
    'midnight-gold',
    'Midnight Gold',
    'شب و طلایی لوکس',
    'Matte onyx black with liquid amber gold',
    'سیاه مات لوکس با طلای مذاب درخشان',
    '#09090B',
    '#111115',
    '#17171D',
    '#241E14',
    '#F59E0B',
    '#D97706'
  ),
  makeDarkTheme(
    'cyber-neon',
    'Cyber Neon',
    'نئون سایبری',
    'Futuristic dark grid with electric cyan',
    'شبکه آینده‌نگر با فیروزه‌ای نئونی سایبری',
    '#070913',
    '#0C1121',
    '#11182E',
    '#102438',
    '#06B6D4',
    '#0891B2'
  ),
  makeDarkTheme(
    'royal-amethyst',
    'Royal Amethyst',
    'آمیتیست شبانه',
    'Deep velvet night with radiant amethyst',
    'شب مخملی با درخشش بنفش آمیتیست',
    '#0D0914',
    '#140E21',
    '#1B142B',
    '#28193E',
    '#A855F7',
    '#9333EA'
  ),
  makeDarkTheme(
    'emerald-matrix',
    'Emerald Matrix',
    'ماتریکس زمردی',
    'Terminal dark forest with luminous emerald',
    'تم کدنویسی تاریک با زمرد درخشان',
    '#050D09',
    '#0A1711',
    '#0F2017',
    '#132B1E',
    '#10B981',
    '#059669'
  ),
  makeDarkTheme(
    'deep-ocean',
    'Deep Ocean',
    'اقیانوس عمیق',
    'Abyssal navy with bioluminescent sky blue',
    'آبی سرمه‌ای عمیق اقیانوسی با آبی آسمانی',
    '#06101B',
    '#0B1929',
    '#102236',
    '#132B45',
    '#38BDF8',
    '#0284C7'
  ),
  makeDarkTheme(
    'magma-ember',
    'Volcanic Magma',
    'آتشفشان و اخگر',
    'Charred basalt stone with glowing ember',
    'سنگ آتشفشانی سیاه با نارنجی اخگر گداخته',
    '#100807',
    '#1A0E0C',
    '#231311',
    '#331A12',
    '#F97316',
    '#EA580C'
  ),
  makeDarkTheme(
    'rose-noir',
    'Velvet Rose Noir',
    'رز مشکی مخملی',
    'Dark plum shadows with scarlet rose',
    'سایه تیره مخملی با رز سرخ اشرافی',
    '#11080E',
    '#1A0D16',
    '#24131E',
    '#331727',
    '#F43F5E',
    '#E11D48'
  ),
  makeDarkTheme(
    'tokyo-synth',
    'Tokyo Synthwave',
    'توکیو سینث‌ویو',
    'Midnight neon horizon with magenta pulse',
    'افق شبانه توکیو با نبض سرخابی نئون',
    '#0E081A',
    '#160D29',
    '#1E1336',
    '#30183D',
    '#EC4899',
    '#DB2777'
  ),
  makeDarkTheme(
    'carbon-teal',
    'Carbon Titanium',
    'کربن تیتانیوم',
    'Precision dark alloy with titanium teal',
    'آلیاژ کربن تیتانیوم با سبزآبی دقیق',
    '#0B1012',
    '#11191C',
    '#162126',
    '#152B2D',
    '#14B8A6',
    '#0D9488'
  ),
  makeDarkTheme(
    'space-indigo',
    'Deep Cosmos',
    'کیهان لاجوردی',
    'Starfield dark slate with cosmic indigo',
    'تاریکی اعماق فضا با رنگ نیلی کهکشانی',
    '#080A18',
    '#0F132B',
    '#151A38',
    '#1E244D',
    '#6366F1',
    '#4F46E5'
  ),
];

export const ALL_THEME_IDS: ThemeId[] = THEMES.map((t) => t.id);

const THEME_MAP = new Map<ThemeId, ThemeDefinition>(THEMES.map((t) => [t.id, t]));

export function isValidThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_MAP.has(value as ThemeId);
}

export function getThemeDefinition(id: string | undefined | null): ThemeDefinition {
  if (id && THEME_MAP.has(id as ThemeId)) {
    return THEME_MAP.get(id as ThemeId)!;
  }
  return THEMES[0];
}

export function applyThemeToDom(themeId: string | undefined | null): ThemeDefinition {
  const theme = getThemeDefinition(themeId);
  if (typeof document === 'undefined') return theme;

  const html = document.documentElement;
  if (theme.isDark) {
    html.classList.add('dark');
  } else {
    html.classList.remove('dark');
  }
  html.dataset.theme = theme.id;

  const s = html.style;
  s.setProperty('--bg-main', theme.bgMain);
  s.setProperty('--bg-secondary', theme.bgSecondary);
  s.setProperty('--bg-card', theme.bgCard);
  s.setProperty('--bg-elevated', theme.bgElevated);
  s.setProperty('--bg-nav', theme.bgNav);
  s.setProperty('--text-primary', theme.textPrimary);
  s.setProperty('--text-secondary', theme.textSecondary);
  s.setProperty('--accent-red', theme.accent);
  s.setProperty('--accent-red-deep', theme.accentDeep);
  s.setProperty('--accent-blue', theme.accent);
  s.setProperty('--accent-purple', theme.accentDeep);
  s.setProperty('--accent-rgb', theme.accentRgb);
  s.setProperty('--border-subtle', theme.borderSubtle);
  s.setProperty('--border-accent', theme.borderAccent);
  s.setProperty('--ambient-glow', theme.ambientGlow);

  return theme;
}
