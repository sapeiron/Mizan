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

    // Hero (summary) cards: plain white in light theme (gradient of one color)
    heroGradient: ['#FFFFFF', '#FFFFFF'] as string[],
    heroText: '#0A1F16',
    heroTextSecondary: '#3D584B',
    heroMuted: '#EEF5F1', // boxes inside the hero card
    heroBorder: '#D5E3DB',
    heroTrack: '#EEF5F1',
    heroFill: '#047857',
};

// Dark (2026-10-29 rev.): near-neutral charcoal with a hint of green and
// clearly stepped layers (the first all-green-black version read as murky);
// colour comes from emerald accents and the gradient hero cards.
export const darkColors: ThemeColors = {
    // Backgrounds
    background: '#0C1210',
    surface: '#151C19',
    card: '#151C19',
    surfaceMuted: '#1E2723',

    // Text (near-white with a mint tint)
    text: '#F1F7F4',
    textSecondary: '#A3B5AD',
    textTertiary: '#879A92',

    // Borders & Dividers
    border: '#2B3631',
    divider: '#1E2723',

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
    chartBackground: '#151C19',
    chartGrid: '#2B3631',
    chartLabel: '#A3B5AD',

    // Hero (summary) cards: deep emerald gradient with white text
    // (all text ≥4.5:1 at every stop, checked with the contrast script)
    heroGradient: ['#033B2E', '#05513D', '#066A4D'],
    heroText: '#FFFFFF',
    heroTextSecondary: 'rgba(236, 253, 245, 0.9)',
    heroMuted: 'rgba(255, 255, 255, 0.08)',
    heroBorder: 'rgba(255, 255, 255, 0.10)',
    heroTrack: 'rgba(255, 255, 255, 0.18)',
    heroFill: '#A7F3D0',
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
