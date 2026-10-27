import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../core/theme/ThemeContext';
import { Category } from '../features/transactions/types';

interface Props {
    categories: Category[];
    value: string | null;
    onChange: (id: string) => void;
}

/** Grid of icon tiles for choosing a transaction category (4 per row). */
export function CategoryPicker({ categories, value, onChange }: Props) {
    const { colors } = useTheme();

    return (
        <View style={styles.grid} accessibilityRole="radiogroup">
            {categories.map(category => {
                const selected = category.id === value;
                const tint = category.color ?? colors.primary;
                return (
                    <Pressable
                        key={category.id}
                        onPress={() => onChange(category.id)}
                        android_ripple={{ color: colors.border }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        accessibilityLabel={category.name}
                        style={({ pressed }) => [
                            styles.tile,
                            {
                                backgroundColor: selected ? tint + '1F' : colors.surface,
                                borderColor: selected ? tint : colors.border,
                                opacity: pressed ? 0.85 : 1,
                            },
                        ]}
                    >
                        <View style={[styles.iconCircle, { backgroundColor: tint + '26' }]}>
                            <Ionicons
                                name={(category.icon ?? 'pricetag') as keyof typeof Ionicons.glyphMap}
                                size={20}
                                color={tint}
                            />
                        </View>
                        <Text numberOfLines={1} style={[styles.label, { color: colors.text }]}>
                            {category.name}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    tile: {
        width: '23.5%',
        minHeight: 76,
        borderRadius: 12,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
        paddingHorizontal: 4,
        overflow: 'hidden',
    },
    iconCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 6,
    },
    label: {
        fontSize: 12,
        fontWeight: '600',
    },
});
