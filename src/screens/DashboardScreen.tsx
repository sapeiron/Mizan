import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Dimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { BarChart } from 'react-native-gifted-charts';
import { IncomeService } from '../features/transactions/services/IncomeService';
import { ExpenseService } from '../features/transactions/services/ExpenseService';
import { IncomeSummary, ExpenseSummary } from '../features/transactions/types';
import { useTheme } from '../core/theme/ThemeContext';

// Helper to map Gold Types to readable labels
const GOLD_LABELS: Record<string, string> = {
    gram: 'Gram Altın',
    ceyrek: 'Çeyrek Altın',
    yarim: 'Yarım Altın',
    tam: 'Tam Altın',
};

// Helper to get Currency Symbols
const CURRENCY_SYMBOLS: Record<string, string> = {
    TRY: '₺',
    USD: '$',
    EUR: '€',
    GOLD: 'Altın',
};

// Interface for merged balance
interface NetBalance {
    currency_code: string;
    gold_type: string | null;
    total: number;
}

const SCREEN_WIDTH = Dimensions.get('window').width;

export const DashboardScreen = () => {
    const { colors } = useTheme();
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [incomeSummaries, setIncomeSummaries] = useState<IncomeSummary[]>([]);
    const [expenseSummaries, setExpenseSummaries] = useState<ExpenseSummary[]>([]);
    const [netBalances, setNetBalances] = useState<NetBalance[]>([]);
    const [loading, setLoading] = useState(true);

    // Chart Data State
    const [chartData, setChartData] = useState<any[]>([]);

    const fetchData = async () => {
        try {
            setLoading(true);
            const year = selectedDate.getFullYear();
            const month = selectedDate.getMonth() + 1;

            // Fetch both
            const [incomes, expenses] = await Promise.all([
                IncomeService.getMonthlyIncomeSummary(year, month),
                ExpenseService.getMonthlyExpenseSummary(year, month),
            ]);

            setIncomeSummaries(incomes);
            setExpenseSummaries(expenses);
            calculateNetBalance(incomes, expenses);
            prepareChartData(incomes, expenses);

        } catch (error) {
            console.error('Failed to fetch dashboard data', error);
        } finally {
            setLoading(false);
        }
    };

    const prepareChartData = (incomes: IncomeSummary[], expenses: ExpenseSummary[]) => {
        // Filter for TRY only for the chart to keep it simple and accurate
        const incomeTRY = incomes.find(i => i.currency_code === 'TRY')?.total_amount || 0;
        const expenseTRY = expenses.find(e => e.currency_code === 'TRY')?.total_amount || 0;

        if (incomeTRY === 0 && expenseTRY === 0) {
            setChartData([]);
            return;
        }

        const data = [
            {
                value: incomeTRY,
                label: 'Gelir',
                frontColor: colors.income,
                topLabelComponent: () => (
                    <Text style={{ color: colors.chartLabel, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>
                        {incomeTRY.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </Text>
                ),
            },
            {
                value: expenseTRY,
                label: 'Gider',
                frontColor: colors.expense,
                topLabelComponent: () => (
                    <Text style={{ color: colors.chartLabel, fontSize: 12, fontWeight: '600', marginBottom: 6 }}>
                        {expenseTRY.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
                    </Text>
                ),
            },
        ];
        setChartData(data);
    };

    const calculateNetBalance = (incomes: IncomeSummary[], expenses: ExpenseSummary[]) => {
        const balanceMap = new Map<string, NetBalance>();

        // Process Incomes
        incomes.forEach(item => {
            const key = `${item.currency_code}-${item.gold_type || 'default'}`;
            balanceMap.set(key, {
                currency_code: item.currency_code,
                gold_type: item.gold_type || null,
                total: item.total_amount
            });
        });

        // Process Expenses (Subtract)
        expenses.forEach(item => {
            const key = `${item.currency_code}-${item.gold_type || 'default'}`;
            const existing = balanceMap.get(key);

            if (existing) {
                existing.total -= item.total_amount;
            } else {
                // If no income for this currency, balance starts negative
                balanceMap.set(key, {
                    currency_code: item.currency_code,
                    gold_type: item.gold_type || null,
                    total: -item.total_amount
                });
            }
        });

        // Convert back to array
        setNetBalances(Array.from(balanceMap.values()));
    };

    // Reload data when screen is focused or selectedDate changes
    useFocusEffect(
        useCallback(() => {
            fetchData();
        }, [selectedDate])
    );

    const handlePrevMonth = () => {
        setSelectedDate(current => {
            const newDate = new Date(current);
            newDate.setMonth(newDate.getMonth() - 1);
            return newDate;
        });
    };

    const handleNextMonth = () => {
        const today = new Date();
        const current = new Date(selectedDate);

        // Prevent going to future months (simple check based on year/month)
        if (current.getFullYear() > today.getFullYear() ||
            (current.getFullYear() === today.getFullYear() && current.getMonth() >= today.getMonth())) {
            return;
        }

        setSelectedDate(current => {
            const newDate = new Date(current);
            newDate.setMonth(newDate.getMonth() + 1);
            return newDate;
        });
    };

    const isNextDisabled = () => {
        const today = new Date();
        return selectedDate.getFullYear() > today.getFullYear() ||
            (selectedDate.getFullYear() === today.getFullYear() && selectedDate.getMonth() >= today.getMonth());
    }

    const renderBalanceCard = (item: NetBalance, index: number) => {
        const isGold = item.currency_code === 'GOLD';
        let displayAmount = '';
        let displayLabel = '';

        if (isGold) {
            const typeLabel = item.gold_type ? GOLD_LABELS[item.gold_type] : 'Altın';
            if (item.gold_type === 'gram') {
                displayAmount = `${item.total.toFixed(2)} Gr`;
            } else {
                displayAmount = `${item.total} Adet`;
            }
            displayLabel = typeLabel;
        } else {
            // Standard Currency
            displayAmount = `${item.total.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${CURRENCY_SYMBOLS[item.currency_code] || item.currency_code}`;
            displayLabel = item.currency_code;
        }

        const isNegative = item.total < 0;
        const color = isNegative ? colors.expense : colors.income;

        return (
            <View key={`balance-${index}`} style={[styles.card, styles.balanceCard]}>
                <Text style={[styles.amount, { color }]}>{displayAmount}</Text>
                <Text style={styles.label}>{displayLabel} (Net)</Text>
            </View>
        );
    };

    const renderSummaryCard = (item: IncomeSummary | ExpenseSummary, index: number, type: 'INCOME' | 'EXPENSE') => {
        const isGold = item.currency_code === 'GOLD';
        let displayAmount = '';
        let displayLabel = '';

        if (isGold) {
            const typeLabel = item.gold_type ? GOLD_LABELS[item.gold_type] : 'Altın';
            if (item.gold_type === 'gram') displayAmount = `${item.total_amount.toFixed(2)} Gr`;
            else displayAmount = `${item.total_amount} Adet`;
            displayLabel = typeLabel;
        } else {
            displayAmount = `${item.total_amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ${CURRENCY_SYMBOLS[item.currency_code]}`;
            displayLabel = item.currency_code;
        }

        const amountStyle = type === 'INCOME' ? styles.amountIncome : styles.amountExpense;

        return (
            <View key={`${type}-${index}`} style={styles.card}>
                <Text style={amountStyle}>{displayAmount}</Text>
                <Text style={styles.label}>{displayLabel}</Text>
            </View>
        );
    };

    const selectedMonthName = selectedDate.toLocaleString('tr-TR', { month: 'long', year: 'numeric' });
    const styles = createStyles(colors);

    return (
        <View style={styles.container}>
            {/* Header with Month Selector */}
            <View style={styles.header}>
                <Text style={styles.headerSubtitle}>Genel Bakış</Text>

                <View style={styles.monthSelector}>
                    <TouchableOpacity onPress={handlePrevMonth} style={styles.monthButton}>
                        <Text style={styles.monthButtonText}>{'<'}</Text>
                    </TouchableOpacity>

                    <Text style={styles.headerTitle}>{selectedMonthName}</Text>

                    <TouchableOpacity
                        onPress={handleNextMonth}
                        style={[styles.monthButton, isNextDisabled() && styles.monthButtonDisabled]}
                        disabled={isNextDisabled()}
                    >
                        <Text style={[styles.monthButtonText, isNextDisabled() && styles.monthButtonTextDisabled]}>{'>'}</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.scrollContent}>

                    {/* Chart Section */}
                    {chartData.length > 0 && (
                        <View style={styles.section}>
                            <View style={styles.chartContainer}>
                                <Text style={styles.chartTitle}>Aylık Durum (TRY)</Text>
                                <BarChart
                                    data={chartData}
                                    barWidth={60}
                                    noOfSections={4}
                                    barBorderRadius={8}
                                    yAxisThickness={0}
                                    xAxisThickness={0}
                                    hideRules
                                    width={SCREEN_WIDTH - 100}
                                    height={180}
                                    spacing={60}
                                    initialSpacing={20}
                                />
                            </View>
                        </View>
                    )}

                    {/* Net Balance Section */}
                    {netBalances.length > 0 && (
                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Net Varlık</Text>
                            <View style={styles.grid}>
                                {netBalances.map(renderBalanceCard)}
                            </View>
                        </View>
                    )}

                    {/* Income Section */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Gelir Özeti</Text>
                        {incomeSummaries.length === 0 ? (
                            <Text style={styles.emptyText}>Bu ay gelir kaydı yok.</Text>
                        ) : (
                            <View style={styles.grid}>
                                {incomeSummaries.map((item, index) => renderSummaryCard(item, index, 'INCOME'))}
                            </View>
                        )}
                    </View>

                    {/* Expense Section */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Gider Özeti</Text>
                        {expenseSummaries.length === 0 ? (
                            <Text style={styles.emptyText}>Bu ay gider kaydı yok.</Text>
                        ) : (
                            <View style={styles.grid}>
                                {expenseSummaries.map((item, index) => renderSummaryCard(item, index, 'EXPENSE'))}
                            </View>
                        )}
                    </View>

                </ScrollView>
            )}
        </View>
    );
};

const createStyles = (colors: any) => StyleSheet.create({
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
        paddingTop: 60,
        paddingBottom: 20,
        paddingHorizontal: 20,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        textAlign: 'center',
        flex: 1,
    },
    headerSubtitle: {
        fontSize: 14,
        color: colors.textSecondary,
        marginBottom: 12,
        textAlign: 'center',
    },
    monthSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
        elevation: 2,
    },
    monthButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.divider,
    },
    monthButtonDisabled: {
        backgroundColor: colors.divider,
        opacity: 0.5,
    },
    monthButtonText: {
        fontSize: 18,
        color: colors.text,
        fontWeight: 'bold',
    },
    monthButtonTextDisabled: {
        color: colors.textTertiary,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 12,
        marginLeft: 4,
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    card: {
        backgroundColor: colors.card,
        borderRadius: 16,
        padding: 16,
        minWidth: '45%',
        flex: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    balanceCard: {
        backgroundColor: colors.card,
        borderColor: colors.border,
    },
    amount: {
        fontSize: 20,
        fontWeight: '800',
        marginBottom: 4,
    },
    amountIncome: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.income,
        marginBottom: 4,
    },
    amountExpense: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.expense,
        marginBottom: 4,
    },
    label: {
        fontSize: 13,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    emptyText: {
        color: colors.textTertiary,
        fontStyle: 'italic',
        marginLeft: 4,
    },
    chartContainer: {
        backgroundColor: colors.chartBackground,
        borderRadius: 16,
        padding: 20,
        paddingBottom: 10,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    chartTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.chartLabel,
        marginBottom: 20,
        alignSelf: 'flex-start',
    },
    chartLabel: {
        color: colors.chartLabel,
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 6,
    }
});
