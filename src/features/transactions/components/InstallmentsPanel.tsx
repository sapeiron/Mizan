import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { InstallmentService } from '../services/InstallmentService';
import { InstallmentPlanSummary } from '../types';
import { formatMoney, parseLocalDate } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';
import { AppAlert } from '../../../components/AppDialog';

interface Props {
    /** Changes when a plan was added elsewhere, to reload. */
    reloadKey: number;
}

/** "Taksitler" tab of the Debts screen: this month's load and every card installment plan. */
export function InstallmentsPanel({ reloadKey }: Props) {
    const { colors } = useTheme();
    const [plans, setPlans] = useState<InstallmentPlanSummary[]>([]);
    const [monthTotals, setMonthTotals] = useState<{ currency_code: string; total: number }[]>([]);

    const load = async () => {
        try {
            const now = new Date();
            const [p, totals] = await Promise.all([
                InstallmentService.getPlans(),
                InstallmentService.getMonthlyTotals(now.getFullYear(), now.getMonth() + 1),
            ]);
            setPlans(p);
            setMonthTotals(totals);
        } catch (error) {
            console.error('Failed to load installments', error);
        }
    };

    useFocusEffect(
        useCallback(() => {
            load();
        }, [])
    );
    useEffect(() => {
        load();
    }, [reloadKey]);

    const handleDelete = (plan: InstallmentPlanSummary) => {
        AppAlert.alert(
            'Taksit planını sil',
            `"${plan.description}" planı ve ${plan.installment_count} taksiti silinecek; kartın borcu da buna göre azalır.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await InstallmentService.deletePlan(plan.id);
                            load();
                        } catch (e) {
                            AppAlert.alert('Silinemedi', 'Plan silinirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);
    const active = plans.filter(p => p.next_date !== null);
    // Remaining totals per currency across unfinished plans
    const remainingByCurrency = new Map<string, number>();
    for (const p of active) {
        remainingByCurrency.set(p.currency_code, (remainingByCurrency.get(p.currency_code) ?? 0) + p.remaining_amount);
    }

    return (
        <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>Bu ayın taksitleri</Text>
                <Text style={styles.summaryAmount}>
                    {monthTotals.length === 0
                        ? formatMoney(0, 'TRY')
                        : monthTotals.map(t => formatMoney(t.total, t.currency_code)).join(' + ')}
                </Text>
                <Text style={styles.summaryDetail}>
                    {active.length === 0
                        ? 'Devam eden taksit yok.'
                        : `${active.length} devam eden plan · kalan ${Array.from(remainingByCurrency.entries())
                              .map(([c, v]) => formatMoney(v, c))
                              .join(' + ')}`}
                </Text>
            </View>

            {plans.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Ionicons name="card-outline" size={36} color={colors.textTertiary} />
                    <Text style={styles.emptyText}>Henüz taksitli alışveriş yok.</Text>
                    <Text style={styles.emptyHint}>+ ile kredi kartından taksitli bir gider ekleyin.</Text>
                </View>
            ) : (
                plans.map(plan => {
                    const finished = plan.next_date === null;
                    const progress = plan.paid_count / plan.installment_count;
                    return (
                        <TouchableOpacity
                            key={plan.id}
                            style={[styles.planCard, finished && styles.planFinished]}
                            onPress={() => handleDelete(plan)}
                            accessibilityHint="Planı silmek için dokunun"
                        >
                            <View style={styles.planHeader}>
                                <View style={styles.planTitleBlock}>
                                    <Text style={styles.planTitle} numberOfLines={1}>{plan.description}</Text>
                                    <Text style={styles.planMeta}>
                                        {plan.account_name ?? 'Kart'} · toplam {formatMoney(plan.total_amount, plan.currency_code)}
                                    </Text>
                                </View>
                                {finished ? (
                                    <View style={[styles.badge, { backgroundColor: colors.income + '26' }]}>
                                        <Text style={[styles.badgeText, { color: colors.income }]}>Bitti</Text>
                                    </View>
                                ) : (
                                    <Text style={styles.planCount}>{plan.paid_count}/{plan.installment_count}</Text>
                                )}
                            </View>

                            <View style={styles.track}>
                                <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: finished ? colors.income : colors.primary }]} />
                            </View>

                            {!finished && (
                                <Text style={styles.planDetail}>
                                    Sonraki {parseLocalDate(plan.next_date!).toLocaleDateString('tr-TR')} ·{' '}
                                    {formatMoney(plan.next_amount ?? 0, plan.currency_code)} · kalan{' '}
                                    {formatMoney(plan.remaining_amount, plan.currency_code)}
                                </Text>
                            )}
                        </TouchableOpacity>
                    );
                })
            )}
        </ScrollView>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    content: { padding: 16, paddingBottom: 96 },
    summaryCard: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 16,
    },
    summaryLabel: { fontSize: 14, color: colors.textSecondary, fontWeight: '500' },
    summaryAmount: { fontSize: 28, fontWeight: '800', color: colors.text, marginTop: 4, fontVariant: ['tabular-nums'] },
    summaryDetail: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },

    planCard: {
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    planFinished: { opacity: 0.7 },
    planHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    planTitleBlock: { flex: 1, marginRight: 8 },
    planTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
    planMeta: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    planCount: { fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
    badgeText: { fontSize: 12, fontWeight: '700' },
    track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: 3 },
    planDetail: { fontSize: 12, color: colors.textSecondary, marginTop: 8 },

    emptyCard: {
        alignItems: 'center',
        gap: 6,
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyText: { color: colors.textSecondary, fontSize: 15, textAlign: 'center' },
    emptyHint: { color: colors.textTertiary, fontSize: 13, textAlign: 'center' },
});
