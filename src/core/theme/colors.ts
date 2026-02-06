export const lightColors = {
    // Backgrounds
    background: '#F5F5F5',
    surface: '#FFFFFF',
    card: '#FFFFFF',

    // Text
    text: '#1A1A1A',
    textSecondary: '#666666',
    textTertiary: '#999999',

    // Borders & Dividers
    border: '#E0E0E0',
    divider: '#EEEEEE',

    // Finance Colors
    income: '#4CAF50',
    expense: '#F44336',
    debt: '#FF5722',
    receivable: '#2196F3',

    // Accent Colors
    primary: '#2196F3',
    secondary: '#9C27B0',
    accent: '#FF9800',

    // Status
    success: '#4CAF50',
    warning: '#FF9800',
    error: '#F44336',
    info: '#2196F3',

    // Chart Colors
    chartBackground: '#FFFFFF',
    chartGrid: '#E0E0E0',
    chartLabel: '#666666',
};

export const darkColors = {
    // Backgrounds
    background: '#121212',
    surface: '#1E1E1E',
    card: '#2A2A2A',

    // Text
    text: '#FFFFFF',
    textSecondary: '#B0B0B0',
    textTertiary: '#808080',

    // Borders & Dividers
    border: '#3A3A3A',
    divider: '#2A2A2A',

    // Finance Colors (slightly adjusted for dark mode)
    income: '#66BB6A',
    expense: '#EF5350',
    debt: '#FF7043',
    receivable: '#42A5F5',

    // Accent Colors
    primary: '#42A5F5',
    secondary: '#AB47BC',
    accent: '#FFA726',

    // Status
    success: '#66BB6A',
    warning: '#FFA726',
    error: '#EF5350',
    info: '#42A5F5',

    // Chart Colors
    chartBackground: '#1E1E1E',
    chartGrid: '#3A3A3A',
    chartLabel: '#B0B0B0',
};

export type ThemeColors = typeof lightColors;
