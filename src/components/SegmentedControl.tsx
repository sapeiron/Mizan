import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../core/theme/ThemeContext';
import { readableTextOn } from '../core/theme/colors';

export interface SegmentOption<T> {
    label: string;
    value: T;
}

interface Props<T> {
    options: SegmentOption<T>[];
    value: T;
    onChange: (value: T) => void;
    /** Background of the selected segment. Defaults to theme primary. */
    activeColor?: string;
}

/**
 * Row of tappable chips for picking one value from a short list.
 * Replaces the native Picker, whose selected text was invisible in dark mode.
 */
export function SegmentedControl<T extends string>({ options, value, onChange, activeColor }: Props<T>) {
    const { colors } = useTheme();
    const accent = activeColor ?? colors.primary;

    return (
        <View style={styles.row} accessibilityRole="radiogroup">
            {options.map(option => {
                const selected = option.value === value;
                return (
                    <Pressable
                        key={option.value}
                        onPress={() => onChange(option.value)}
                        android_ripple={{ color: colors.border }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                            styles.segment,
                            {
                                backgroundColor: selected ? accent : colors.surfaceMuted,
                                borderColor: selected ? accent : colors.border,
                                opacity: pressed ? 0.85 : 1,
                            },
                        ]}
                    >
                        <Text
                            numberOfLines={1}
                            style={[styles.label, { color: selected ? readableTextOn(accent) : colors.text }]}
                        >
                            {option.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        gap: 8,
    },
    segment: {
        flex: 1,
        minHeight: 44,
        borderRadius: 10,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 6,
        overflow: 'hidden',
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
    },
});
