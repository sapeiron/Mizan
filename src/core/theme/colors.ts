// Palette source of truth: docs/DESIGN_SYSTEM.md
export const lightColors = {
    // Backgrounds
    background: '#F8FAFC',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    surfaceMuted: '#F1F5F9', // inputs, unselected chips, secondary buttons

    // Text
    text: '#0F172A',
    textSecondary: '#475569',
    textTertiary: '#64748B',

    // Borders & Dividers
    border: '#E2E8F0',
    divider: '#F1F5F9',

    // Finance Colors
    income: '#047857',
    expense: '#B91C1C',
    owe: '#C2410C',
    receivable: '#1D4ED8',
    gold: '#A16207',

    // Accent Colors
    primary: '#1E40AF',
    onPrimary: '#FFFFFF',

    // Status
    success: '#047857',
    warning: '#B45309',
    error: '#DC2626',
    info: '#1D4ED8',

    // Overlays
    overlay: 'rgba(15, 23, 42, 0.55)',

    // Chart Colors
    chartBackground: '#FFFFFF',
    chartGrid: '#E2E8F0',
    chartLabel: '#475569',
};

export const darkColors: ThemeColors = {
    // Backgrounds
    background: '#0F172A',
    surface: '#192134',
    card: '#192134',
    surfaceMuted: '#1E293B',

    // Text
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    textTertiary: '#8B9BB0',

    // Borders & Dividers
    border: '#334155',
    divider: '#1E293B',

    // Finance Colors (lighter for contrast on dark backgrounds)
    income: '#34D399',
    expense: '#F87171',
    owe: '#FB923C',
    receivable: '#60A5FA',
    gold: '#FBBF24',

    // Accent Colors
    primary: '#2563EB',
    onPrimary: '#FFFFFF',

    // Status
    success: '#34D399',
    warning: '#FBBF24',
    error: '#DC2626', // also used as button background with white text: keep ≥4.5:1
    info: '#60A5FA',

    // Overlays
    overlay: 'rgba(0, 0, 0, 0.65)',

    // Chart Colors
    chartBackground: '#192134',
    chartGrid: '#334155',
    chartLabel: '#94A3B8',
};

export type ThemeColors = typeof lightColors;
