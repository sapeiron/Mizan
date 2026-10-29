import React, { useEffect, useRef } from 'react';
import { ScrollView, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../core/theme/ThemeContext';
import { Account, AccountType } from '../features/transactions/types';

const TYPE_ICONS: Record<AccountType, keyof typeof Ionicons.glyphMap> = {
    BANK: 'business',
    CASH: 'cash',
    CREDIT_CARD: 'card',
};

interface Props {
    accounts: Account[];
    value: string | null;
    onChange: (account: Account | null) => void;
    /** Label of the "no account" chip; omit to require an account. */
    noneLabel?: string;
}

/** Horizontally scrolling chips for choosing an account. */
export function AccountPicker({ accounts, value, onChange, noneLabel }: Props) {
    const { colors } = useTheme();
    const scrollRef = useRef<ScrollView>(null);
    // x offset of each chip, so a selection made in code is scrolled into view
    const chipX = useRef<Record<string, number>>({});

    const scrollToChip = (key: string) => {
        const x = chipX.current[key];
        if (x !== undefined) scrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
    };

    useEffect(() => {
        if (value) scrollToChip(value);
    }, [value]);

    const chip = (key: string, label: string, selected: boolean, onPress: () => void, icon?: keyof typeof Ionicons.glyphMap) => (
        <Pressable
            key={key}
            onPress={onPress}
            onLayout={event => {
                chipX.current[key] = event.nativeEvent.layout.x;
                // Preselected before layout (e.g. installment form): scroll once measured
                if (key === value) scrollToChip(key);
            }}
            android_ripple={{ color: colors.border }}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            style={({ pressed }) => [
                styles.chip,
                {
                    backgroundColor: selected ? colors.primary : colors.surfaceMuted,
                    borderColor: selected ? colors.primary : colors.border,
                    opacity: pressed ? 0.85 : 1,
                },
            ]}
        >
            {icon && <Ionicons name={icon} size={16} color={selected ? colors.onPrimary : colors.textSecondary} />}
            <Text numberOfLines={1} style={[styles.label, { color: selected ? colors.onPrimary : colors.text }]}>
                {label}
            </Text>
        </Pressable>
    );

    return (
        <ScrollView ref={scrollRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {noneLabel !== undefined && chip('__none', noneLabel, value === null, () => onChange(null))}
            {accounts.map(account =>
                chip(
                    account.id,
                    `${account.name} · ${account.currency_code}`,
                    account.id === value,
                    () => onChange(account),
                    TYPE_ICONS[account.type]
                )
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    row: {
        gap: 8,
        paddingRight: 8,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 44,
        paddingHorizontal: 14,
        borderRadius: 22,
        borderWidth: 1,
        overflow: 'hidden',
        maxWidth: 220,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
    },
});
