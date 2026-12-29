export const Colors = {
  background: '#09090b',
  surface: '#18181b',
  surfaceLight: '#27272a',
  border: 'rgba(255,255,255,0.08)',
  borderFocus: '#10b981',
  primary: '#10b981',
  primaryLight: '#34d399',
  primaryDim: 'rgba(16,185,129,0.15)',
  primaryGlow: 'rgba(16,185,129,0.3)',
  accent: '#fbbf24',
  accentDim: 'rgba(251,191,36,0.15)',
  textPrimary: '#ffffff',
  textSecondary: '#c7cbd1',
  textMuted: '#a1a1aa',
  textDanger: '#f87171',
  danger: '#ef4444',
  dangerDim: 'rgba(239,68,68,0.12)',
  warning: '#fbbf24',
  warningDim: 'rgba(251,191,36,0.12)',
  success: '#10b981',
  successDim: 'rgba(16,185,129,0.12)',
  overlay: 'rgba(0,0,0,0.75)',
  purple: '#818cf8',
  purpleDim: 'rgba(129,140,248,0.15)',
  rose: '#fb7185',
  roseDim: 'rgba(251,113,133,0.15)',
};

export const Spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };

export const Radius = { sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, full: 999 };

export const FontSize = {
  xs: 11, sm: 13, md: 15, lg: 17, xl: 20,
  xxl: 24, title: 28, hero: 34,
};

export const FontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  black: '900' as const,
};
