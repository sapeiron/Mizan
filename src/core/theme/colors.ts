// Palette source of truth: docs/DESIGN_SYSTEM.md
// Emerald theme (2026-10-28). All text tokens reach ≥4.5:1 on background,
// surface and surfaceMuted in their theme (checked with a contrast script).
export const lightColors = {
    // Backgrounds (slight green tint)
    background: '#F3F7F5',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    surfaceMuted: '#EEF5F1', // inputs, unselected chips, secondary buttons

    // Text
    text: '#0A1F16',
    textSecondary: '#3D584B',
    textTertiary: '#526B60',

    // Borders & Dividers
    border: '#D5E3DB',
    divider: '#EEF5F1',

    // Finance Colors
    income: '#157036',
    expense: '#B91C1C',
    owe: '#B93D0B',
    receivable: '#1D4ED8',
    gold: '#8F5806',

    // Accent Colors
    primary: '#047857', // deep emerald
    onPrimary: '#FFFFFF',

    // Status
    success: '#157036',
    warning: '#B45309',
    error: '#C81E1E',
    info: '#0E7490',

    // Overlays
    overlay: 'rgba(6, 24, 17, 0.55)',

    // Chart Colors
    chartBackground: '#FFFFFF',
    chartGrid: '#D5E3DB',
    chartLabel: '#3D584B',
};

export const darkColors: ThemeColors = {
    // Backgrounds (green-black)
    background: '#06120D',
    surface: '#0E1D16',
    card: '#0E1D16',
    surfaceMuted: '#15281F',

    // Text
    text: '#E9F4EE',
    textSecondary: '#9CB4A8',
    textTertiary: '#7F988C',

    // Borders & Dividers
    border: '#22392D',
    divider: '#15281F',

    // Finance Colors (lighter for contrast on dark backgrounds)
    income: '#4ADE80',
    expense: '#F87171',
    owe: '#FB923C',
    receivable: '#60A5FA',
    gold: '#FBBF24',

    // Accent Colors
    primary: '#34D399', // bright emerald; light, so it takes dark text
    onPrimary: '#052E1F',

    // Status
    success: '#4ADE80',
    warning: '#FBBF24',
    error: '#F87171',
    info: '#22D3EE',

    // Overlays
    overlay: 'rgba(0, 0, 0, 0.65)',

    // Chart Colors
    chartBackground: '#0E1D16',
    chartGrid: '#22392D',
    chartLabel: '#9CB4A8',
};

export type ThemeColors = typeof lightColors;

const WHITE = '#FFFFFF';
const DARK_INK = '#06120D';

const luminance = (hex: string): number => {
    const [r, g, b] = [1, 3, 5]
        .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * Text/icon color for content drawn on a colored background (#RRGGBB):
 * white or near-black, whichever has more contrast. Bright dark-theme
 * accents (emerald, amber, orange) need dark text; deep light-theme ones white.
 */
export const readableTextOn = (background: string): string => {
    const l = luminance(background);
    const onWhite = (1 + 0.05) / (l + 0.05);
    const onDark = (l + 0.05) / (luminance(DARK_INK) + 0.05);
    return onWhite >= onDark ? WHITE : DARK_INK;
};
