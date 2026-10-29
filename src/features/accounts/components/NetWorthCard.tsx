import React from 'react';
import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NetWorth } from '../netWorthCalc';
import { formatMoney } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';

interface Props {
    netWorth: NetWorth;
    onOpenAssets: () => void;
    onOpenDebts: () => void;
}

interface Part {
    key: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    value: number;
    /** Liabilities are subtracted from the total. */
    liability: boolean;
    onPress: () => void;
}

/** Dashboard card: total net worth in TRY and what it is made of. */
export function NetWorthCard({ netWorth, onOpenAssets, onOpenDebts }: Props) {
    const { colors } = useTheme();
    const styles = createStyles(colors);

    const parts: Part[] = [
        { key: 'accounts', label: 'Hesaplar', icon: 'wallet', color: colors.primary, value: netWorth.accounts, liability: false, onPress: onOpenAssets },
        { key: 'investments', label: 'Yatırımlar', icon: 'trending-up', color: colors.gold, value: netWorth.investments, liability: false, onPress: onOpenAssets },
        { key: 'receivables', label: 'Alacaklar', icon: 'arrow-down-circle', color: colors.receivable, value: netWorth.receivables, liability: false, onPress: onOpenDebts },
        { key: 'cards', label: 'Kart borçları', icon: 'card', color: colors.expense, value: netWorth.cardDebt, liability: true, onPress: onOpenAssets },
        { key: 'debts', label: 'Borçlar', icon: 'arrow-up-circle', color: colors.owe, value: netWorth.debts, liability: true, onPress: onOpenDebts },
    ].filter((p): p is Part => p.value > 0);

    const gross = parts.reduce((sum, p) => sum + p.value, 0);

    return (
        <View style={styles.card}>
            <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(netWorth.total, 'TRY')}
            </Text>
            <Text style={styles.caption}>Döviz ve altın bugünkü alış kuruyla TL'ye çevrildi.</Text>

            {parts.length === 0 ? (
                <Text style={styles.emptyText}>Hesap, yatırım veya borç ekleyince burada görünür.</Text>
            ) : (
                <>
                    {/* Share of each part in assets + liabilities */}
                    <View style={styles.bar}>
                        {parts.map(p => (
                            <View key={p.key} style={{ flex: p.value / gross, backgroundColor: p.color }} />
                        ))}
                    </View>

                    {parts.map(p => (
                        <Pressable
                            key={p.key}
                            onPress={p.onPress}
                            android_ripple={{ color: colors.surfaceMuted }}
                            style={({ pressed }) => [styles.row, pressed && Platform.OS === 'ios' && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`${p.label} ${p.liability ? 'eksi ' : ''}${formatMoney(p.value, 'TRY')}`}
                        >
                            <View style={[styles.dot, { backgroundColor: p.color }]} />
                            <Ionicons name={p.icon} size={16} color={p.color} />
                            <Text style={styles.rowLabel}>{p.label}</Text>
                            <Text style={[styles.rowAmount, p.liability && { color: colors.expense }]}>
                                {p.liability ? '−' : ''}{formatMoney(p.value, 'TRY')}
                            </Text>
                        </Pressable>
                    ))}
                </>
            )}

            {netWorth.missingRates.length > 0 && (
                <View style={styles.warning}>
                    <Ionicons name="alert-circle" size={16} color={colors.owe} />
                    <Text style={styles.warningText}>
                        {netWorth.missingRates.join(', ')} kuru henüz alınamadı; toplama eklenmedi.
                    </Text>
                </View>
            )}
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    total: {
        fontSize: 28,
        fontWeight: '800',
        color: colors.text,
        fontVariant: ['tabular-nums'],
    },
    caption: {
        fontSize: 12,
        color: colors.textTertiary,
        marginTop: 2,
    },
    emptyText: {
        color: colors.textTertiary,
        fontStyle: 'italic',
        marginTop: 12,
    },
    bar: {
        flexDirection: 'row',
        height: 10,
        borderRadius: 5,
        overflow: 'hidden',
        gap: 2,
        marginTop: 16,
        marginBottom: 6,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 44,
        gap: 8,
    },
    pressed: {
        opacity: 0.7,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    rowLabel: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
    },
    rowAmount: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        fontVariant: ['tabular-nums'],
    },
    warning: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
        marginTop: 10,
    },
    warningText: {
        flex: 1,
        fontSize: 12,
        color: colors.textSecondary,
    },
});
