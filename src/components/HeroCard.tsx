import React, { ReactNode } from 'react';
import { StyleProp, StyleSheet, ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme } from '../core/theme/ThemeContext';

interface Props {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
}

/**
 * Summary card at the top of a screen. Emerald gradient in the dark theme,
 * plain white card in the light theme (heroGradient is a single color there).
 * Content inside must use the hero* color tokens.
 */
export function HeroCard({ children, style }: Props) {
    const { colors } = useTheme();
    return (
        <LinearGradient
            colors={colors.heroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.card, { borderColor: colors.heroBorder }, style]}
        >
            {children}
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    card: {
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        overflow: 'hidden',
    },
});
