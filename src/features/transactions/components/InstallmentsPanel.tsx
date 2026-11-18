import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Touchable } from '../../../components/Touchable';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { InstallmentService } from '../services/InstallmentService';
import { InstallmentPlanSummary } from '../types';
import { formatMoney, parseLocalDate, toLocalDateString } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../../../core/theme/colors';
import { InstallmentPlanModal } from './InstallmentPlanModal';
import { CardPaymentModal } from './CardPaymentModal';
import { HeroCard } from '../../../components/HeroCard';

/** Last day of the current month (YYYY-MM-DD). */
const monthEnd = () => {
    const now = new Date();
    return toLocalDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0));
};

interface Props {
    /** Changes when a plan was added elsewhere, to reload. */
    reloadKey: number;
}

/**
 * "Kart" tab of the Debts screen: what the cards owe this month (single
 * purchases and installments, K12), statement payment, and every plan.
 */
export function InstallmentsPanel({ reloadKey }: Props) {
    const { colors } = useTheme();
    const [plans, setPlans] = useState<InstallmentPlanSummary[]>([]);
    const [monthTotals, setMonthTotals] = useState<{ currency_code: string; total: number; paid: number }[]>([]);
    const [openPlan, setOpenPlan] = useState<InstallmentPlanSummary | null>(null);
    const [dueByCard, setDueByCard] = useState<{ currency_code: string; total: number }[]>([]);
    const [payVisible, setPayVisible] = useState(false);
    const [showFinished, setShowFinished] = useState(false);

    const load = async () => {
        try {
            const now = new Date();
            const [p, totals, due] = await Promise.all([
                InstallmentService.getPlans(),
                InstallmentService.getMonthlyTotals(now.getFullYear(), now.getMonth() + 1),
                InstallmentService.getDueByCard(monthEnd()),
            ]);
            setPlans(p);
            setMonthTotals(totals);
            setDueByCard(due);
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

    const styles = createStyles(colors);
    const active = plans.filter(p => p.next_date !== null);
    const today = toLocalDateString(new Date());
    // Unpaid up to the end of this month (overdue ones included), per currency
    const dueTotals = new Map<string, number>();
    for (const d of dueByCard) dueTotals.set(d.currency_code, (dueTotals.get(d.currency_code) ?? 0) + d.total);
    const finishedPlans = plans.filter(p => p.next_date === null);
    // Remaining totals per currency across unfinished plans
    const remainingByCurrency = new Map<string, number>();
    for (const p of active) {
        remainingByCurrency.set(p.currency_code, (remainingByCurrency.get(p.currency_code) ?? 0) + p.remaining_amount);
    }

    return (
        <ScrollView contentContainerStyle={styles.content}>
            <HeroCard style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>Bu ay ödenecek kart borcu</Text>
                <Text style={styles.summaryAmount}>
                    {dueTotals.size === 0
                        ? formatMoney(0, 'TRY')
                        : Array.from(dueTotals.entries()).map(([c, v]) => formatMoney(v, c)).join(' + ')}
                </Text>
                {monthTotals.length > 0 && (
                    <Text style={styles.summaryDetail}>
                        Bu ay toplam {monthTotals.map(t => formatMoney(t.total, t.currency_code)).join(' + ')} · ödenen{' '}
                        {monthTotals.map(t => formatMoney(t.paid, t.currency_code)).join(' + ')}
                    </Text>
                )}
                <Text style={styles.summaryDetail}>
                    {active.length === 0
                        ? 'Ödenecek kart harcaması veya taksit yok.'
                        : `${active.length} açık kayıt · kalan toplam ${Array.from(remainingByCurrency.entries())
                              .map(([c, v]) => formatMoney(v, c))
                              .join(' + ')}`}
                </Text>
                {dueTotals.size > 0 && (
                    <Touchable style={styles.statementButton} onPress={() => setPayVisible(true)}>
                        <Text style={styles.statementButtonText}>Ekstreyi Öde</Text>
                    </Touchable>
                )}
            </HeroCard>

            {plans.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Ionicons name="card-outline" size={36} color={colors.textTertiary} />
                    <Text style={styles.emptyText}>Henüz kart harcaması yok.</Text>
                    <Text style={styles.emptyHint}>+ ile kredi kartından tek çekim veya taksitli bir harcama ekleyin.</Text>
                </View>
            ) : (
                [...active, ...(showFinished ? finishedPlans : [])].map(plan => {
                    const finished = plan.next_date === null;
                    const single = plan.installment_count === 1;
                    const progress = plan.paid_count / plan.installment_count;
                    const overdue = !finished && plan.next_date! < today;
                    return (
                        <Touchable
                            key={plan.id}
                            style={[styles.planCard, finished && styles.planFinished]}
                            onPress={() => setOpenPlan(plan)}
                            accessibilityHint="Taksit ödemek veya planı görmek için dokunun"
                        >
                            <View style={styles.planHeader}>
                                <View style={styles.planTitleBlock}>
                                    <Text style={styles.planTitle} numberOfLines={1}>{plan.description}</Text>
                                    <Text style={styles.planMeta}>
                                        {plan.account_name ?? 'Kart'} ·{' '}
                                        {single
                                            ? `tek çekim${plan.purchase_date ? ' · ' + parseLocalDate(plan.purchase_date).toLocaleDateString('tr-TR') : ''}`
                                            : `toplam ${formatMoney(plan.total_amount, plan.currency_code)}`}
                                    </Text>
                                </View>
                                {finished ? (
                                    <View style={[styles.badge, { backgroundColor: colors.income + '26' }]}>
                                        <Text style={[styles.badgeText, { color: colors.income }]}>Bitti</Text>
                                    </View>
                                ) : single ? (
                                    <Text style={styles.planCount}>{formatMoney(plan.total_amount, plan.currency_code)}</Text>
                                ) : (
                                    <Text style={styles.planCount}>{plan.paid_count}/{plan.installment_count}</Text>
                                )}
                            </View>

                            {!single && (
                                <View style={styles.track}>
                                    <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: finished ? colors.income : colors.primary }]} />
                                </View>
                            )}

                            {!finished && (
                                <View style={styles.planFooter}>
                                    <Text style={[styles.planDetail, overdue && { color: colors.expense }]}>
                                        {single ? 'Son ödeme' : `${plan.next_no}. taksit`} {parseLocalDate(plan.next_date!).toLocaleDateString('tr-TR')}
                                        {overdue ? ' (gecikti)' : ''}
                                        {single ? '' : ` · ${formatMoney(plan.next_amount ?? 0, plan.currency_code)}\nkalan ${formatMoney(plan.remaining_amount, plan.currency_code)}`}
                                    </Text>
                                    <View style={styles.payChip}>
                                        <Text style={styles.payChipText}>Öde</Text>
                                    </View>
                                </View>
                            )}
                        </Touchable>
                    );
                })
            )}

            {finishedPlans.length > 0 && (
                <Touchable style={styles.finishedToggle} onPress={() => setShowFinished(v => !v)}>
                    <Text style={styles.finishedToggleText}>Ödenenler ({finishedPlans.length})</Text>
                    <Ionicons name={showFinished ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
                </Touchable>
            )}

            <InstallmentPlanModal plan={openPlan} onClose={() => setOpenPlan(null)} onChanged={load} />
            <CardPaymentModal
                visible={payVisible}
                upTo={monthEnd()}
                onClose={() => setPayVisible(false)}
                onPaid={() => {
                    setPayVisible(false);
                    load();
                }}
            />
        </ScrollView>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    content: { padding: 16, paddingBottom: 96 },
    // Inside HeroCard: hero* tokens only
    summaryCard: { marginBottom: 16 },
    summaryLabel: { fontSize: 14, color: colors.heroTextSecondary, fontWeight: '500' },
    summaryAmount: { fontSize: 28, fontWeight: '800', color: colors.heroText, marginTop: 4, fontVariant: ['tabular-nums'] },
    summaryDetail: { fontSize: 13, color: colors.heroTextSecondary, marginTop: 4 },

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
    statementButton: {
        marginTop: 14,
        minHeight: 44,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.heroFill,
    },
    statementButtonText: { color: readableTextOn(colors.heroFill), fontWeight: '700', fontSize: 15 },
    finishedToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 4, marginTop: 4 },
    finishedToggleText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
    planFooter: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
    planDetail: { flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
    payChip: { backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
    payChipText: { color: colors.onPrimary, fontWeight: '700', fontSize: 13 },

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
