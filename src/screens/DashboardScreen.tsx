import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Touchable } from '../components/Touchable';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { IncomeService } from '../features/transactions/services/IncomeService';
import { ExpenseService } from '../features/transactions/services/ExpenseService';
import { DebtsService } from '../features/transactions/services/DebtsService';
import { AccountService } from '../features/accounts/services/AccountService';
import { InvestmentService } from '../features/accounts/services/InvestmentService';
import { RateService } from '../features/accounts/services/RateService';
import { computeNetWorth, NetWorth } from '../features/accounts/netWorthCalc';
import { NetWorthCard } from '../features/accounts/components/NetWorthCard';
import { CategoryTotal, DebtTotal, ExpenseSummary, IncomeSummary } from '../features/transactions/types';
import { MonthSelector } from '../components/MonthSelector';
import { HeroCard } from '../components/HeroCard';
import { formatMoney } from '../core/utils/format';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';

// Interface for merged balance
interface NetBalance {
    currency_code: string;
    gold_type: string | null;
    total: number;
}

// Categories shown individually in the breakdown; the rest fold into "Diğer"
const MAX_BREAKDOWN_ROWS = 5;

const sumTRY = (rows: { currency_code: string; total_amount: number }[]) =>
    rows.filter(r => r.currency_code === 'TRY').reduce((sum, r) => sum + r.total_amount, 0);

/** Monthly income − expense per non-TRY currency/gold type (no FX conversion yet). */
const otherNetBalances = (incomes: IncomeSummary[], expenses: ExpenseSummary[]): NetBalance[] => {
    const balanceMap = new Map<string, NetBalance>();
    const add = (item: IncomeSummary | ExpenseSummary, sign: 1 | -1) => {
        if (item.currency_code === 'TRY') return;
        const key = `${item.currency_code}-${item.gold_type || 'default'}`;
        const existing = balanceMap.get(key) ?? { currency_code: item.currency_code, gold_type: item.gold_type, total: 0 };
        existing.total += sign * item.total_amount;
        balanceMap.set(key, existing);
    };
    incomes.forEach(i => add(i, 1));
    expenses.forEach(e => add(e, -1));
    return Array.from(balanceMap.values());
};

/** Top categories plus an "Other" row so the list stays short. */
const foldBreakdown = (rows: CategoryTotal[]): CategoryTotal[] => {
    if (rows.length <= MAX_BREAKDOWN_ROWS + 1) return rows;
    const rest = rows.slice(MAX_BREAKDOWN_ROWS).reduce((sum, r) => sum + r.total, 0);
    return [
        ...rows.slice(0, MAX_BREAKDOWN_ROWS),
        { category_id: '__other', name: 'Diğer kategoriler', icon: 'ellipsis-horizontal', color: null, total: rest },
    ];
};

export const DashboardScreen = () => {
    const { colors } = useTheme();
    const navigation = useNavigation<any>();
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [incomes, setIncomes] = useState<IncomeSummary[]>([]);
    const [expenses, setExpenses] = useState<ExpenseSummary[]>([]);
    const [breakdown, setBreakdown] = useState<CategoryTotal[]>([]);
    const [oweTotals, setOweTotals] = useState<DebtTotal[]>([]);
    const [receivableTotals, setReceivableTotals] = useState<DebtTotal[]>([]);
    // Gold/silver/currency bought and sold this month (TRY); not income/expense
    const [invested, setInvested] = useState({ buy: 0, sell: 0 });
    const [loading, setLoading] = useState(true);
    const [netWorth, setNetWorth] = useState<NetWorth | null>(null);

    // Not month-bound: today's balances, holdings and open debts. Shows cached
    // rates first, then recomputes if a refresh (network) brings newer ones.
    const fetchNetWorth = async (owe: DebtTotal[], receivable: DebtTotal[]) => {
        const [accounts, holdings, cached] = await Promise.all([
            AccountService.getAccounts(),
            InvestmentService.getHoldings(),
            RateService.getCachedRates(),
        ]);
        setNetWorth(computeNetWorth(accounts, holdings, owe, receivable, cached));
        setNetWorth(computeNetWorth(accounts, holdings, owe, receivable, await RateService.getRates()));
    };

    const fetchData = async () => {
        try {
            setLoading(true);
            const year = selectedDate.getFullYear();
            const month = selectedDate.getMonth() + 1;

            const [incomeRows, expenseRows, categoryRows, owe, receivable, investmentRows] = await Promise.all([
                IncomeService.getMonthlyIncomeSummary(year, month),
                ExpenseService.getMonthlyExpenseSummary(year, month),
                ExpenseService.getMonthlyCategoryBreakdown(year, month, 'TRY'),
                DebtsService.getDebtSummary('OWE'),
                DebtsService.getDebtSummary('RECEIVABLE'),
                InvestmentService.getMonthly(year, month),
            ]);

            setIncomes(incomeRows);
            setExpenses(expenseRows);
            setBreakdown(categoryRows);
            setOweTotals(owe);
            setReceivableTotals(receivable);
            setInvested(investmentRows.reduce(
                (acc, r) => {
                    const total = r.quantity * r.unit_price;
                    return r.side === 'BUY' ? { ...acc, buy: acc.buy + total } : { ...acc, sell: acc.sell + total };
                },
                { buy: 0, sell: 0 }
            ));
            setLoading(false);
            await fetchNetWorth(owe, receivable);
        } catch (error) {
            console.error('Failed to fetch dashboard data', error);
        } finally {
            setLoading(false);
        }
    };

    // Reload data when screen is focused or selectedDate changes
    useFocusEffect(
        useCallback(() => {
            fetchData();
        }, [selectedDate])
    );

    const styles = createStyles(colors);

    // requestId makes a second tap on the same tile open the form again
    const openNewRecord = (newType: 'INCOME' | 'EXPENSE') =>
        navigation.navigate('Transactions', { newType, requestId: Date.now() });

    const incomeTRY = sumTRY(incomes);
    const expenseTRY = sumTRY(expenses);
    const net = incomeTRY - expenseTRY;
    const spentRatio = incomeTRY > 0 ? expenseTRY / incomeTRY : null;
    const others = otherNetBalances(incomes, expenses);
    const breakdownRows = foldBreakdown(breakdown);
    const hasMonthData = incomeTRY > 0 || expenseTRY > 0 || others.length > 0 || invested.buy > 0 || invested.sell > 0;

    const renderDebtTile = (title: string, icon: 'arrow-up-circle' | 'arrow-down-circle', tint: string, totals: DebtTotal[]) => (
        <Touchable
            style={styles.debtTile}
            onPress={() => navigation.navigate('Debts')}
            accessibilityHint="Borçlar ekranını açar"
        >
            <View style={styles.debtTileHeader}>
                <Ionicons name={icon} size={18} color={tint} />
                <Text style={styles.debtTileTitle}>{title}</Text>
            </View>
            {totals.length === 0 ? (
                <Text style={styles.debtTileEmpty}>Yok</Text>
            ) : (
                totals.map(t => (
                    <Text key={`${t.currency_code}-${t.gold_type}`} style={styles.debtTileAmount} numberOfLines={1}>
                        {formatMoney(t.total, t.currency_code, t.gold_type)}
                    </Text>
                ))
            )}
        </Touchable>
    );

    return (
        <View style={styles.container}>
            {/* Header with Month Selector */}
            <View style={styles.header}>
                <MonthSelector value={selectedDate} onChange={setSelectedDate} />
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.scrollContent}>

                    {/* Monthly summary (TRY) */}
                    <HeroCard>
                        <Text style={styles.heroLabel}>Bu ayın neti</Text>
                        <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
                            {net > 0 ? '+' : ''}{formatMoney(net, 'TRY')}
                        </Text>
                        {!hasMonthData && <Text style={styles.heroHint}>Bu ay henüz kayıt yok.</Text>}

                        <View style={styles.flowRow}>
                            <Touchable
                                style={styles.flowItem}
                                onPress={() => openNewRecord('INCOME')}
                                accessibilityLabel="Yeni gelir ekle"
                            >
                                <View style={[styles.flowIcon, { backgroundColor: colors.income + '26' }]}>
                                    <Ionicons name="arrow-down" size={16} color={colors.income} />
                                </View>
                                <View style={styles.flowText}>
                                    <Text style={styles.flowLabel}>Gelir</Text>
                                    <Text style={styles.flowAmount} numberOfLines={1}>{formatMoney(incomeTRY, 'TRY')}</Text>
                                </View>
                                <Ionicons name="add-circle" size={22} color={colors.heroFill} />
                            </Touchable>
                            <Touchable
                                style={styles.flowItem}
                                onPress={() => openNewRecord('EXPENSE')}
                                accessibilityLabel="Yeni gider ekle"
                            >
                                <View style={[styles.flowIcon, { backgroundColor: colors.expense + '26' }]}>
                                    <Ionicons name="arrow-up" size={16} color={colors.expense} />
                                </View>
                                <View style={styles.flowText}>
                                    <Text style={styles.flowLabel}>Gider</Text>
                                    <Text style={styles.flowAmount} numberOfLines={1}>{formatMoney(expenseTRY, 'TRY')}</Text>
                                </View>
                                <Ionicons name="add-circle" size={22} color={colors.heroFill} />
                            </Touchable>
                        </View>

                        {(invested.buy > 0 || invested.sell > 0) && (
                            <Touchable
                                style={styles.investRow}
                                onPress={() => navigation.navigate('Assets')}
                                accessibilityLabel="Bu ayın yatırımları, Varlıklar'ı açar"
                            >
                                <Ionicons name="diamond" size={16} color={colors.heroText} />
                                <Text style={styles.investText} numberOfLines={2}>
                                    Altın/gümüş/döviz: alış {formatMoney(invested.buy, 'TRY')}
                                    {invested.sell > 0 ? ` · satış ${formatMoney(invested.sell, 'TRY')}` : ''}
                                </Text>
                                <Ionicons name="chevron-forward" size={16} color={colors.heroTextSecondary} />
                            </Touchable>
                        )}

                        {spentRatio !== null && (
                            <View style={styles.ratioBlock}>
                                <View style={[styles.track, styles.heroTrack]}>
                                    <View
                                        style={[
                                            styles.fill,
                                            {
                                                width: `${Math.min(spentRatio, 1) * 100}%`,
                                                backgroundColor: spentRatio > 1 ? colors.expense : colors.heroFill,
                                            },
                                        ]}
                                    />
                                </View>
                                <Text style={styles.ratioText}>
                                    {spentRatio > 1
                                        ? `Gider, geliri %${Math.round((spentRatio - 1) * 100)} aştı`
                                        : `Gelirin %${Math.round(spentRatio * 100)}'i harcandı`}
                                </Text>
                            </View>
                        )}
                    </HeroCard>

                    {/* Net worth today (all currencies in TRY) */}
                    {netWorth && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Net varlık</Text>
                            <NetWorthCard
                                netWorth={netWorth}
                                onOpenAssets={() => navigation.navigate('Assets')}
                                onOpenDebts={() => navigation.navigate('Debts')}
                            />
                        </View>
                    )}

                    {/* Spending by category (TRY) */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Harcama dağılımı</Text>
                        <View style={styles.card}>
                            {breakdownRows.length === 0 ? (
                                <Text style={styles.emptyText}>Bu ay TL gider kaydı yok.</Text>
                            ) : (
                                breakdownRows.map((row, index) => {
                                    const share = expenseTRY > 0 ? row.total / expenseTRY : 0;
                                    const tint = row.color ?? colors.textTertiary;
                                    return (
                                        <View
                                            key={row.category_id}
                                            style={[styles.breakdownRow, index > 0 && styles.breakdownRowSpaced]}
                                        >
                                            <View style={[styles.categoryIcon, { backgroundColor: tint + '26' }]}>
                                                <Ionicons
                                                    name={(row.icon ?? 'pricetag') as keyof typeof Ionicons.glyphMap}
                                                    size={16}
                                                    color={tint}
                                                />
                                            </View>
                                            <View style={styles.breakdownBody}>
                                                <View style={styles.breakdownTop}>
                                                    <Text style={styles.breakdownName} numberOfLines={1}>
                                                        {row.name ?? 'Kategorisiz'}
                                                    </Text>
                                                    <Text style={styles.breakdownAmount}>{formatMoney(row.total, 'TRY')}</Text>
                                                </View>
                                                <View style={styles.breakdownBottom}>
                                                    <View style={[styles.track, styles.breakdownTrack]}>
                                                        <View
                                                            style={[
                                                                styles.fill,
                                                                { width: `${share * 100}%`, backgroundColor: colors.primary },
                                                            ]}
                                                        />
                                                    </View>
                                                    <Text style={styles.breakdownShare}>%{Math.round(share * 100)}</Text>
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })
                            )}
                        </View>
                    </View>

                    {/* Open debts */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Borç durumu</Text>
                        <View style={styles.debtRow}>
                            {renderDebtTile('Borçlarım', 'arrow-up-circle', colors.owe, oweTotals)}
                            {renderDebtTile('Alacaklarım', 'arrow-down-circle', colors.receivable, receivableTotals)}
                        </View>
                    </View>

                    {/* Non-TRY monthly nets (cannot be added to TRY without rates) */}
                    {others.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Döviz ve altın (bu ay net)</Text>
                            <View style={styles.card}>
                                {others.map((item, index) => (
                                    <View
                                        key={`${item.currency_code}-${item.gold_type}`}
                                        style={[styles.otherRow, index > 0 && styles.breakdownRowSpaced]}
                                    >
                                        <Text style={styles.breakdownName}>
                                            {item.currency_code === 'GOLD' ? 'Altın' : item.currency_code}
                                        </Text>
                                        <Text style={styles.breakdownAmount}>
                                            {item.total > 0 ? '+' : ''}{formatMoney(item.total, item.currency_code, item.gold_type)}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    )}

                </ScrollView>
            )}
        </View>
    );
};

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    header: {
        backgroundColor: colors.surface,
        paddingTop: 4,
        paddingBottom: 16,
        paddingHorizontal: 20,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    scrollContent: {
        paddingTop: 20,
        paddingHorizontal: 16,
        paddingBottom: 40,
    },

    // Hero (inside HeroCard: hero* tokens only)
    heroLabel: {
        fontSize: 14,
        color: colors.heroTextSecondary,
        fontWeight: '500',
    },
    heroAmount: {
        fontSize: 34,
        fontWeight: '800',
        color: colors.heroText,
        marginTop: 4,
        fontVariant: ['tabular-nums'],
    },
    heroHint: {
        fontSize: 13,
        color: colors.heroTextSecondary,
        marginTop: 4,
    },
    flowRow: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 20,
    },
    flowItem: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.heroMuted,
        borderRadius: 14,
        padding: 12,
    },
    flowIcon: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 10,
    },
    flowText: {
        flex: 1,
    },
    flowLabel: {
        fontSize: 12,
        color: colors.heroTextSecondary,
    },
    flowAmount: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.heroText,
        marginTop: 2,
        fontVariant: ['tabular-nums'],
    },
    investRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: colors.heroMuted,
    },
    investText: {
        flex: 1,
        fontSize: 13,
        color: colors.heroText,
        fontVariant: ['tabular-nums'],
    },
    ratioBlock: {
        marginTop: 16,
    },
    track: {
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.surfaceMuted,
        overflow: 'hidden',
    },
    fill: {
        height: '100%',
        borderRadius: 4,
    },
    heroTrack: {
        backgroundColor: colors.heroTrack,
    },
    ratioText: {
        fontSize: 12,
        color: colors.heroTextSecondary,
        marginTop: 6,
    },

    // Sections
    section: {
        marginTop: 24,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 10,
        marginLeft: 4,
    },
    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyText: {
        color: colors.textTertiary,
        fontStyle: 'italic',
    },

    // Breakdown
    breakdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    breakdownRowSpaced: {
        marginTop: 14,
    },
    categoryIcon: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    breakdownBody: {
        flex: 1,
    },
    breakdownTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
    },
    breakdownName: {
        flexShrink: 1,
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        marginRight: 8,
    },
    breakdownAmount: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        fontVariant: ['tabular-nums'],
    },
    breakdownBottom: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 6,
    },
    breakdownTrack: {
        flex: 1,
        height: 6,
        borderRadius: 3,
    },
    breakdownShare: {
        width: 40,
        textAlign: 'right',
        fontSize: 12,
        color: colors.textSecondary,
        fontVariant: ['tabular-nums'],
    },
    otherRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },

    // Debts
    debtRow: {
        flexDirection: 'row',
        gap: 12,
    },
    debtTile: {
        flex: 1,
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: colors.border,
        minHeight: 88,
    },
    debtTileHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
    },
    debtTileTitle: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    debtTileAmount: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
        fontVariant: ['tabular-nums'],
    },
    debtTileEmpty: {
        fontSize: 14,
        color: colors.textTertiary,
    },
});
