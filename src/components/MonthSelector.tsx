import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../core/theme/ThemeContext';

interface Props {
    /** Any date inside the selected month. */
    value: Date;
    onChange: (firstOfMonth: Date) => void;
}

/**
 * Previous / next month switcher. Future months are disabled.
 * Always emits the 1st of the month: Date.setMonth on e.g. the 31st
 * overflows (Oct 31 -> "Sep 31" -> Oct 1) and the month would not change.
 */
export function MonthSelector({ value, onChange }: Props) {
    const { colors } = useTheme();
    const today = new Date();
    const isNextDisabled =
        value.getFullYear() > today.getFullYear() ||
        (value.getFullYear() === today.getFullYear() && value.getMonth() >= today.getMonth());

    const shift = (delta: number) => onChange(new Date(value.getFullYear(), value.getMonth() + delta, 1));
    const label = value.toLocaleString('tr-TR', { month: 'long', year: 'numeric' });

    return (
        <View style={[styles.container, { backgroundColor: colors.surfaceMuted }]}>
            <TouchableOpacity onPress={() => shift(-1)} style={styles.button} accessibilityLabel="Önceki ay">
                <Ionicons name="chevron-back" size={22} color={colors.text} />
            </TouchableOpacity>

            <Text style={[styles.label, { color: colors.text }]}>{label}</Text>

            <TouchableOpacity
                onPress={() => shift(1)}
                style={[styles.button, isNextDisabled && styles.buttonDisabled]}
                disabled={isNextDisabled}
                accessibilityLabel="Sonraki ay"
            >
                <Ionicons
                    name="chevron-forward"
                    size={22}
                    color={isNextDisabled ? colors.textTertiary : colors.text}
                />
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        padding: 6,
    },
    button: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    buttonDisabled: {
        opacity: 0.5,
    },
    label: {
        flex: 1,
        fontSize: 18,
        fontWeight: '700',
        textAlign: 'center',
    },
});
