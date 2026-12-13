/**
 * Design tokens — flat constant object.
 *
 * Import across apps, use inline, or mirror in CSS via --color-* variables.
 * Semantic aliases sit at the top; primitives are suffixed for clarity.
 */

export const color = {
  // Semantic
  success: '#15803d',
  successHover: '#16a34a',
  danger: '#b91c1c',
  dangerHover: '#991b1b',
  warning: '#b45309',
  warningHover: '#d97706',
  info: '#1e40af',
  infoHover: '#2563eb',

  // Text
  textPrimary: '#1f2937',
  textSecondary: '#6b7280',
  textDisabled: '#9ca3af',
  textWhite: '#ffffff',
  textSlate: '#64748b',

  // Background
  bgPrimary: '#f3f4f6',
  bgSurface: '#ffffff',
  bgHover: '#f3f4f6',
  bgDanger: '#fef2f2',
  bgSuccess: '#f0fdf4',
  bgInfo: '#eff6ff',
  bgMuted: '#f9fafb',
  bgSlate: '#f8fafc',

  // Border
  borderDefault: '#d1d5db',
  borderSecondary: '#e5e7eb',
  borderSlate: '#e2e8f0',
  borderDanger: '#fecaca',
  borderSuccess: '#bbf7d0',
  borderBlue: '#bfdbfe',
  borderWarning: '#fde68a',

  // Accent
  blue: '#2563eb',
  blueHover: '#1d4ed8',
  purple: '#7c3aed',
  purpleDark: '#5b21b6',
  purpleBg: '#ede9fe',
  orange: '#ea580c',
  indigo: '#4338ca',
  indigoDark: '#3730a3',
  indigoBg: '#eef2ff',
  blueDark: '#1e3a8a',
  blueBg: '#dbeafe',
  redDark: '#dc2626',
  redBg: '#fee2e2',
  greenBg: '#dcfce7',
  amberBg: '#fffbeb',
  redAccent: '#ef4444',
  calendar: '#4285f4',
} as const;

export type ColorKey = keyof typeof color;
export type ColorValue = typeof color[ColorKey];
