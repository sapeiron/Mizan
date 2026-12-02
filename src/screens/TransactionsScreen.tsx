import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { Touchable } from '../components/Touchable';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { TransactionService } from '../features/transactions/services/TransactionService';
import { IncomeService } from '../features/transactions/services/IncomeService';
import { ExpenseService } from '../features/transactions/services/ExpenseService';
import { DebtsService } from '../features/transactions/services/DebtsService';
import { InstallmentService } from '../features/transactions/services/InstallmentService';
import { InvestmentRecord, InvestmentAsset, Transaction, TransactionType } from '../features/transactions/types';
import { InvestmentService } from '../features/accounts/services/InvestmentService';
import { INVESTMENT_ASSETS, formatQuantity } from '../features/accounts/investmentAssets';
import { TransactionForm } from '../features/transactions/components/TransactionForm';
import { MonthSelector } from '../components/MonthSelector';
import { SegmentedControl, SegmentOption } from '../components/SegmentedControl';
import { AppAlert } from '../components/AppDialog';
import { formatMoney } from '../core/utils/format';
import { ReportService } from '../core/services/ReportService';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';

type Filter = 'ALL' | TransactionType | 'INVESTMENT';

const FILTER_OPTIONS: SegmentOption<Filter>[] = [
    { label: 'Tümü', value: 'ALL' },
    { label: 'Gelir', value: 'INCOME' },
    { label: 'Gider', value: 'EXPENSE' },
    { label: 'Yatırım', value: 'INVESTMENT' },
];

/** List rows: income/expense records and gold/silver/currency buys and sells. */
type ListRow = (Transaction & { rowKind?: undefined }) | (InvestmentRecord & { rowKind: 'INVESTMENT' });

const investmentTotal = (r: InvestmentRecord) => Math.round(r.quantity * r.unit_price * 100) / 100;

const formatTransactionAmount = (item: Transaction) =>
    formatMoney(item.amount, item.currency_code, item.gold_type);

/** "Taksit 3/12", or "Kart ödemesi" for a single card purchase (one-installment plan). */
const installmentLabel = (item: Transaction) =>
    item.installment_count === 1 ? 'Kart ödemesi' : `Taksit ${item.installment_no}/${item.installment_count ?? '?'}`;

export default function TransactionsScreen() {
    const { colors } = useTheme();
    const [listMonth, setListMonth] = useState<Date>(new Date());
    const [filter, setFilter] = useState<Filter>('ALL');
    const [records, setRecords] = useState<Transaction[]>([]);
    const [investments, setInvestments] = useState<InvestmentRecord[]>([]);
    const [loading, setLoading] = useState(false);

    // Add / edit form
    const [formVisible, setFormVisible] = useState(false);
    const [formType, setFormType] = useState<TransactionType>('EXPENSE');
    const [editing, setEditing] = useState<Transaction | null>(null);
    const [exporting, setExporting] = useState(false);

    // Opened from the dashboard's Gelir/Gider tiles: straight into a new record
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const newType: TransactionType | undefined = route.params?.newType;
    useEffect(() => {
        if (!newType) return;
        setEditing(null);
        setFormType(newType);
        setFormVisible(true);
        // Consumed: going back to the tab must not reopen the form
        navigation.setParams({ newType: undefined });
    }, [newType, route.params?.requestId]);

    const handleExport = async () => {
        try {
            setExporting(true);
            await ReportService.exportMonth(listMonth.getFullYear(), listMonth.getMonth() + 1);
        } catch (error: any) {
            AppAlert.alert('Rapor oluşturulamadı', error?.message || 'Excel dosyası hazırlanırken bir hata oluştu.', undefined, 'error');
        } finally {
            setExporting(false);
        }
    };

    const loadRecords = async () => {
        try {
            setLoading(true);
            const year = listMonth.getFullYear();
            const month = listMonth.getMonth() + 1;
            const [data, inv] = await Promise.all([
                TransactionService.getMonthlyTransactions(year, month),
                InvestmentService.getMonthly(year, month),
            ]);
            setRecords(data);
            setInvestments(inv);
        } catch (error) {
            console.error('Failed to load transactions', error);
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadRecords();
        }, [listMonth])
    );

    const openNew = () => {
        setEditing(null);
        setFormType(filter === 'INCOME' ? 'INCOME' : 'EXPENSE');
        setFormVisible(true);
    };

    const openEdit = (item: Transaction) => {
        if (item.installment_plan_id) {
            AppAlert.alert(
                installmentLabel(item),
                'Bu kayıt bir kart ödemesi. Borçlar > Kart sekmesinden görebilirsiniz; bu kaydı silerseniz ödeme geri alınır ve tutar kart borcuna döner.',
                undefined,
                'info'
            );
            return;
        }
        if (item.debt_id) {
            AppAlert.alert(
                'Otomatik kayıt',
                item.type === 'EXPENSE'
                    ? 'Bu kayıt bir borç ödemesinden otomatik oluşturuldu. Değiştirmek için Borçlar ekranını kullanın; silerseniz ödeme geri alınır.'
                    : 'Bu kayıt bir alacak tahsilatından otomatik oluşturuldu. Değiştirmek için Borçlar ekranını kullanın; silerseniz tahsilat geri alınır.',
                undefined,
                'info'
            );
            return;
        }
        setEditing(item);
        setFormVisible(true);
    };

    const handleSaved = () => {
        setFormVisible(false);
        setEditing(null);
        loadRecords();
    };

    const handleDelete = (item: Transaction) => {
        const isExpense = item.type === 'EXPENSE';
        const message = item.installment_plan_id
            ? `${installmentLabel(item)} geri alınacak; tutar yeniden ödenmemiş olur ve kart borcuna eklenir.`
            : item.debt_id
            ? `${formatTransactionAmount(item)} tutarındaki ${isExpense ? 'borç ödemesi' : 'tahsilat'} geri alınacak ve ${isExpense ? 'borç' : 'alacak'} tekrar açılacak.`
            : `${formatTransactionAmount(item)} tutarındaki ${isExpense ? 'gider' : 'gelir'} kaydını silmek istiyor musunuz?`;

        AppAlert.alert(
            'Kaydı Sil',
            message,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            if (item.installment_plan_id) {
                                await InstallmentService.revertPayment(item.id);
                            } else if (item.debt_id) {
                                await DebtsService.revertPayment(item.id);
                            } else if (isExpense) {
                                await ExpenseService.deleteExpense(item.id);
                            } else {
                                await IncomeService.deleteIncome(item.id);
                            }
                            await loadRecords();
                        } catch (e) {
                            AppAlert.alert('Silinemedi', 'Kayıt silinirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);
    const investmentRows: ListRow[] = investments.map(r => ({ ...r, rowKind: 'INVESTMENT' as const }));
    const visible: ListRow[] =
        filter === 'INVESTMENT'
            ? investmentRows
            : filter === 'ALL'
                ? [...records, ...investmentRows].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
                : records.filter(r => r.type === filter);
    const sumTRY = (type: TransactionType) =>
        records.filter(r => r.type === type && r.currency_code === 'TRY').reduce((sum, r) => sum + r.amount, 0);
    // Net money put into gold/silver/currency this month (buys − sells)
    const investedTRY = investments.reduce((sum, r) => sum + (r.side === 'BUY' ? 1 : -1) * investmentTotal(r), 0);

    const renderInvestment = (item: InvestmentRecord) => {
        const meta = INVESTMENT_ASSETS[item.asset as InvestmentAsset];
        const buy = item.side === 'BUY';
        const tint = meta.group === 'Döviz' ? colors.income : colors.gold;
        return (
            <Touchable
                style={styles.recordCard}
                onPress={() => navigation.navigate('InvestmentDetail', { asset: item.asset })}
                accessibilityHint="Yatırım detayını açar"
            >
                <View style={[styles.recordIcon, { backgroundColor: tint + '26' }]}>
                    <Ionicons name={meta.icon} size={18} color={tint} />
                </View>
                <View style={styles.recordInfo}>
                    <Text style={[styles.recordAmount, { color: tint }]}>
                        {buy ? '−' : '+'}{formatMoney(investmentTotal(item), 'TRY')}
                    </Text>
                    <Text style={styles.recordMeta} numberOfLines={1}>
                        {meta.label} {buy ? 'alışı' : 'satışı'} · {formatQuantity(item.quantity, item.asset as InvestmentAsset)}
                        {item.account_name ? ` · ${item.account_name}` : ''} · {new Date(item.date).toLocaleDateString('tr-TR')}
                    </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} style={styles.linkIcon} />
            </Touchable>
        );
    };

    const renderItem = ({ item }: { item: ListRow }) => {
        if (item.rowKind === 'INVESTMENT') return renderInvestment(item);
        const isExpense = item.type === 'EXPENSE';
        const tint = item.category_color ?? (isExpense ? colors.expense : colors.income);
        return (
            <Touchable style={styles.recordCard} onPress={() => openEdit(item)} accessibilityHint="Düzenlemek için dokunun">
                <View style={[styles.recordIcon, { backgroundColor: tint + '26' }]}>
                    <Ionicons
                        name={(item.category_icon ?? 'pricetag') as keyof typeof Ionicons.glyphMap}
                        size={18}
                        color={tint}
                    />
                </View>
                <View style={styles.recordInfo}>
                    <Text style={[styles.recordAmount, { color: isExpense ? colors.expense : colors.income }]}>
                        {isExpense ? '−' : '+'}{formatTransactionAmount(item)}
                    </Text>
                    <Text style={styles.recordMeta} numberOfLines={1}>
                        {item.category_name ? `${item.category_name} · ` : ''}
                        {item.account_name ? `${item.account_name} · ` : ''}
                        {item.installment_plan_id ? `${installmentLabel(item)} · ` : ''}
                        {new Date(item.date).toLocaleDateString('tr-TR')}
                        {item.note ? ` · ${item.note}` : ''}
                    </Text>
                </View>
                {item.debt_id && <Ionicons name="link" size={16} color={colors.textTertiary} style={styles.linkIcon} />}
                <Touchable
                    style={styles.deleteButton}
                    onPress={() => handleDelete(item)}
                    accessibilityLabel="Kaydı sil"
                >
                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                </Touchable>
            </Touchable>
        );
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <View style={styles.monthRow}>
                    <View style={styles.monthSelector}>
                        <MonthSelector value={listMonth} onChange={setListMonth} />
                    </View>
                    <Touchable
                        style={styles.exportButton}
                        onPress={handleExport}
                        disabled={exporting}
                        accessibilityLabel="Bu ayın raporunu Excel olarak aktar"
                    >
                        {exporting ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <Ionicons name="download-outline" size={22} color={colors.primary} />
                        )}
                    </Touchable>
                </View>
                <View style={styles.totals}>
                    <Text style={styles.totalText}>
                        Gelir <Text style={[styles.totalAmount, { color: colors.income }]}>{formatMoney(sumTRY('INCOME'), 'TRY')}</Text>
                    </Text>
                    <Text style={styles.totalText}>
                        Gider <Text style={[styles.totalAmount, { color: colors.expense }]}>{formatMoney(sumTRY('EXPENSE'), 'TRY')}</Text>
                    </Text>
                    {investments.length > 0 && (
                        <Text style={styles.totalText}>
                            Yatırım <Text style={[styles.totalAmount, { color: colors.gold }]}>
                                {investedTRY >= 0 ? '−' : '+'}{formatMoney(Math.abs(investedTRY), 'TRY')}
                            </Text>
                        </Text>
                    )}
                </View>
                <SegmentedControl options={FILTER_OPTIONS} value={filter} onChange={setFilter} />
            </View>

            {loading && records.length === 0 ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={visible}
                    renderItem={renderItem}
                    keyExtractor={item => `${item.rowKind ?? 'TX'}-${item.id}`}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Ionicons name="receipt-outline" size={40} color={colors.textTertiary} />
                            <Text style={styles.emptyText}>Bu ay için kayıt yok.</Text>
                            <Text style={styles.emptyHint}>Eklemek için + butonuna dokunun.</Text>
                        </View>
                    }
                />
            )}

            {/* FAB Add Button */}
            <Touchable style={styles.fab} onPress={openNew} accessibilityLabel="Yeni kayıt ekle">
                <Ionicons name="add" size={30} color={colors.onPrimary} />
            </Touchable>

            <TransactionForm
                visible={formVisible}
                initialType={formType}
                editing={editing}
                onClose={() => {
                    setFormVisible(false);
                    setEditing(null);
                }}
                onSaved={handleSaved}
            />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    monthRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    monthSelector: { flex: 1 },
    exportButton: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: colors.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    header: {
        backgroundColor: colors.surface,
        paddingTop: 4,
        paddingBottom: 12,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        gap: 10,
    },
    totals: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        flexWrap: 'wrap',
        columnGap: 12,
    },
    totalText: { fontSize: 13, color: colors.textSecondary },
    totalAmount: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },

    listContent: { padding: 16, paddingBottom: 96 },
    recordCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        paddingVertical: 12,
        paddingLeft: 12,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    recordIcon: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    recordInfo: { flex: 1 },
    recordAmount: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
    recordMeta: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    linkIcon: { marginLeft: 6 },
    deleteButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

    emptyState: { alignItems: 'center', marginTop: 60, gap: 6 },
    emptyText: { color: colors.textSecondary, fontSize: 16 },
    emptyHint: { color: colors.textTertiary, fontSize: 13 },

    fab: {
        position: 'absolute',
        bottom: 24,
        right: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 6,
    },
});
