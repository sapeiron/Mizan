import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { Touchable } from '../components/Touchable';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { AccountService } from '../features/accounts/services/AccountService';
import { TransferService } from '../features/accounts/services/TransferService';
import { AccountForm } from '../features/accounts/components/AccountForm';
import { TransferForm } from '../features/accounts/components/TransferForm';
import { Account, AccountMovement } from '../features/transactions/types';
import { AppAlert } from '../components/AppDialog';
import { INVESTMENT_ASSETS } from '../features/accounts/investmentAssets';
import { InvestmentAsset } from '../features/transactions/types';
import { formatMoney, parseLocalDate, roundAmount, toLocalDateString } from '../core/utils/format';
import { InstallmentService } from '../features/transactions/services/InstallmentService';
import { nextDueDate } from '../features/transactions/installmentCalc';
import { InstallmentPlanModal } from '../features/transactions/components/InstallmentPlanModal';
import { ExpenseService } from '../features/transactions/services/ExpenseService';
import { IncomeService } from '../features/transactions/services/IncomeService';
import { DebtsService } from '../features/transactions/services/DebtsService';
import { InstallmentPlanSummary } from '../features/transactions/types';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';

const shortDate = (date: string) => parseLocalDate(date).toLocaleDateString('tr-TR');

/** Due date of the card's current statement: the next due day, or month end without one. */
const currentDueDate = (dueDay: number | null) => {
    const now = new Date();
    return dueDay
        ? nextDueDate(toLocalDateString(now), dueDay)
        : toLocalDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0));
};

export default function AccountDetailScreen() {
    const { colors } = useTheme();
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const accountId: string = route.params.accountId;

    const [account, setAccount] = useState<Account | null>(null);
    const [allAccounts, setAllAccounts] = useState<Account[]>([]);
    const [movements, setMovements] = useState<AccountMovement[]>([]);
    const [loading, setLoading] = useState(true);
    const [editVisible, setEditVisible] = useState(false);
    const [transferVisible, setTransferVisible] = useState(false);
    // Card only: unpaid plan amounts in the current statement and later
    const [cardDues, setCardDues] = useState<{ due: number; later: number; upTo: string } | null>(null);
    const [openPlan, setOpenPlan] = useState<InstallmentPlanSummary | null>(null);

    const load = async () => {
        try {
            setLoading(true);
            const [acc, accounts, moves] = await Promise.all([
                AccountService.getAccount(accountId),
                AccountService.getAccounts(),
                TransferService.getAccountMovements(accountId),
            ]);
            setAccount(acc);
            setAllAccounts(accounts);
            setMovements(moves);
            if (acc?.type === 'CREDIT_CARD') {
                const upTo = currentDueDate(acc.due_day);
                setCardDues({ ...(await InstallmentService.getCardDues(acc.id, upTo)), upTo });
            }
            if (acc) navigation.setOptions({ title: acc.name });
        } catch (error) {
            console.error('Failed to load account', error);
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            load();
        }, [accountId])
    );

    const handleEdited = async () => {
        setEditVisible(false);
        const acc = await AccountService.getAccount(accountId);
        // Archived from the form: leave the detail screen
        if (!acc || acc.is_archived) {
            navigation.goBack();
            return;
        }
        load();
    };

    /** Deletes a plain income/expense or undoes a debt payment, from this screen. */
    const deleteTransaction = (movement: AccountMovement) => {
        const isExpense = movement.signed_amount < 0;
        AppAlert.alert(
            'Kaydı sil',
            movement.debt_id
                ? `Bu ${isExpense ? 'borç ödemesi' : 'tahsilat'} geri alınacak ve kayıt tekrar açılacak.`
                : `${formatMoney(Math.abs(movement.signed_amount), account!.currency_code)} tutarındaki ${isExpense ? 'gider' : 'gelir'} kaydı silinecek; hesap bakiyesi buna göre değişir.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            if (movement.debt_id) await DebtsService.revertPayment(movement.id);
                            else if (isExpense) await ExpenseService.deleteExpense(movement.id);
                            else await IncomeService.deleteIncome(movement.id);
                            load();
                        } catch (e) {
                            AppAlert.alert('Silinemedi', 'Kayıt silinirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const handleMovementPress = async (movement: AccountMovement) => {
        if (movement.plan_id) {
            const plan = (await InstallmentService.getPlans()).find(p => p.id === movement.plan_id);
            if (plan) {
                setOpenPlan(plan);
            } else if (movement.kind === 'TX') {
                // Left over from a deleted plan: remove the record itself
                deleteTransaction(movement);
            }
            return;
        }
        if (movement.kind === 'OPENING') {
            AppAlert.alert(
                'Açılış tutarı',
                'Hesap açılırken girilen bakiye veya borç (sonradan yapılan düzeltmeler dahil). Hesabı düzenleyerek değiştirebilirsiniz.',
                undefined,
                'info'
            );
            return;
        }
        if (movement.kind === 'INVESTMENT') {
            navigation.navigate('InvestmentDetail', { asset: movement.asset });
            return;
        }
        if (movement.kind === 'TX') {
            // An ordinary expense on a card (entered before K12): offer to move it to the Kart tab
            if (account?.type === 'CREDIT_CARD' && movement.signed_amount < 0 && !movement.debt_id) {
                AppAlert.alert(
                    movement.category_name ?? 'Kart gideri',
                    `Bu ${formatMoney(-movement.signed_amount, account.currency_code)} tutarındaki gideri henüz ödemediyseniz Kart sekmesine taşıyın: ekstresinin son ödeme tarihinde ödenecek görünür, "Öde" ile ödenince gider olur. Ödediyseniz taşımayın.`,
                    [
                        {
                            text: 'Kart Sekmesine Taşı',
                            onPress: async () => {
                                try {
                                    await InstallmentService.convertExpenseToCardPurchase(movement.id);
                                    load();
                                } catch (e: any) {
                                    AppAlert.alert('Taşınamadı', e?.message || 'Kayıt taşınırken bir hata oluştu.', undefined, 'error');
                                }
                            },
                        },
                        { text: 'Sil', style: 'destructive', onPress: () => deleteTransaction(movement) },
                        { text: 'İptal', style: 'cancel' },
                    ],
                    'info'
                );
                return;
            }
            deleteTransaction(movement);
            return;
        }
        AppAlert.alert(
            'Transferi sil',
            `${movement.other_account_name ?? 'Diğer hesap'} ile yapılan bu transfer silinecek; iki hesabın bakiyesi de eski haline döner.`,
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await TransferService.deleteTransfer(movement.id);
                            load();
                        } catch (e) {
                            AppAlert.alert('Silinemedi', 'Transfer silinirken bir hata oluştu.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const styles = createStyles(colors);

    if (loading && !account) {
        return (
            <View style={[styles.container, styles.center]}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }
    if (!account) {
        return (
            <View style={[styles.container, styles.center]}>
                <Text style={styles.emptyText}>Hesap bulunamadı.</Text>
            </View>
        );
    }

    const isCard = account.type === 'CREDIT_CARD';
    const debt = Math.max(0, -account.balance);

    const renderMovement = ({ item }: { item: AccountMovement }) => {
        const isTransfer = item.kind === 'TRANSFER';
        const assetMeta = item.kind === 'INVESTMENT' && item.asset ? INVESTMENT_ASSETS[item.asset as InvestmentAsset] : null;
        const positive = item.signed_amount > 0;
        const tint = assetMeta
            ? (assetMeta.group === 'Döviz' ? colors.income : colors.gold)
            : isTransfer ? colors.primary : item.category_color ?? (positive ? colors.income : colors.expense);
        const icon = assetMeta
            ? assetMeta.icon
            : isTransfer
                ? (item.direction === 'IN' ? 'arrow-down' : 'arrow-up')
                : item.kind === 'OPENING'
                    ? 'flag'
                    : item.kind === 'CARD_PAYMENT'
                        ? 'checkmark-circle'
                        : item.kind === 'CARD_PREPAID'
                            ? 'checkmark-done'
                        : (item.category_icon ?? 'pricetag');
        const single = item.installment_count === 1;
        const title = assetMeta
            ? `${assetMeta.label} ${item.side === 'BUY' ? 'alımı' : 'satışı'}`
            : isTransfer
                ? `${item.direction === 'IN' ? 'Gelen' : 'Giden'} transfer · ${item.other_account_name ?? 'Diğer hesap'}`
                : item.kind === 'OPENING'
                    ? (isCard ? 'Açılış borcu' : 'Açılış bakiyesi')
                    : item.kind === 'CARD_PURCHASE'
                        ? item.note ?? item.category_name ?? 'Kart harcaması'
                        : item.kind === 'CARD_PAYMENT'
                            ? (single ? 'Kart ödemesi' : `${item.installment_no}. taksit ödemesi`)
                            : item.kind === 'CARD_PREPAID'
                                ? `${item.installment_no} taksit önceden ödendi`
                            : item.category_name ?? 'İşlem';
        // Second line: what a card plan is and where it stands
        const detail =
            item.kind === 'CARD_PURCHASE'
                ? [
                      single ? 'Tek çekim' : `${item.installment_count} taksit`,
                      item.unpaid_count === 0
                          ? 'ödendi'
                          : single
                              ? `${shortDate(item.next_due_date!)} ödenecek`
                              : `${item.installment_count! - item.unpaid_count!}/${item.installment_count} ödendi · sonraki ${shortDate(item.next_due_date!)}`,
                  ].join(' · ')
                : item.kind === 'CARD_PAYMENT'
                    ? `${item.other_account_name ?? 'Hesapsız'} · ${item.note ?? ''}`
                    : item.kind === 'CARD_PREPAID'
                        ? `${item.note ?? ''} · uygulamadan önce`
                    : item.note;

        return (
            <Touchable style={styles.row} onPress={() => handleMovementPress(item)}>
                <View style={[styles.rowIcon, { backgroundColor: tint + '26' }]}>
                    <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={18} color={tint} />
                </View>
                <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>
                        {shortDate(item.date.slice(0, 10))}
                        {detail ? ` · ${detail}` : ''}
                    </Text>
                </View>
                <Text style={[styles.rowAmount, { color: positive ? colors.income : colors.expense }]}>
                    {positive ? '+' : '−'}{formatMoney(Math.abs(item.signed_amount), account.currency_code)}
                </Text>
            </Touchable>
        );
    };

    return (
        <View style={styles.container}>
            <FlatList
                data={movements}
                keyExtractor={item => `${item.kind}-${item.id}`}
                renderItem={renderMovement}
                contentContainerStyle={styles.content}
                ListHeaderComponent={
                    <>
                        {/* Balance card */}
                        <View style={styles.card}>
                            <Text style={styles.cardLabel}>{isCard ? 'Toplam kalan borç' : 'Bakiye'}</Text>
                            <Text style={styles.cardAmount} numberOfLines={1} adjustsFontSizeToFit>
                                {formatMoney(isCard ? debt : account.balance, account.currency_code)}
                            </Text>
                            {isCard && cardDues && (
                                <View style={styles.breakdown}>
                                    <View style={styles.breakdownRow}>
                                        <Text style={styles.breakdownLabel}>
                                            Bu ekstre · son ödeme {shortDate(cardDues.upTo)}
                                        </Text>
                                        <Text style={styles.breakdownAmount}>
                                            {formatMoney(Math.max(0, roundAmount(debt - cardDues.later, account.currency_code)), account.currency_code)}
                                        </Text>
                                    </View>
                                    <View style={styles.breakdownRow}>
                                        <Text style={styles.breakdownLabel}>Sonraki aylar</Text>
                                        <Text style={styles.breakdownAmount}>
                                            {formatMoney(cardDues.later, account.currency_code)}
                                        </Text>
                                    </View>
                                </View>
                            )}
                            {isCard && account.credit_limit ? (
                                <Text style={styles.cardDetail}>
                                    Limit {formatMoney(account.credit_limit, account.currency_code)} · Kullanılabilir{' '}
                                    {formatMoney(roundAmount(account.credit_limit - debt, account.currency_code), account.currency_code)}
                                </Text>
                            ) : null}
                            {isCard && (account.statement_day || account.due_day) ? (
                                <Text style={styles.cardDetail}>
                                    {[account.statement_day && `Kesim ${account.statement_day}`, account.due_day && `Son ödeme ${account.due_day}`]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </Text>
                            ) : null}

                            <View style={styles.actions}>
                                {allAccounts.length >= 2 && (
                                    <Touchable style={styles.actionButton} onPress={() => setTransferVisible(true)}>
                                        <Ionicons name="swap-horizontal" size={18} color={colors.primary} />
                                        <Text style={styles.actionText}>Transfer</Text>
                                    </Touchable>
                                )}
                                <Touchable style={styles.actionButton} onPress={() => setEditVisible(true)}>
                                    <Ionicons name="create-outline" size={18} color={colors.primary} />
                                    <Text style={styles.actionText}>Düzenle</Text>
                                </Touchable>
                            </View>
                        </View>

                        <Text style={styles.sectionTitle}>Hareketler</Text>
                    </>
                }
                ListEmptyComponent={<Text style={styles.emptyText}>Bu hesapta henüz hareket yok.</Text>}
            />

            <AccountForm
                visible={editVisible}
                editing={account}
                onClose={() => setEditVisible(false)}
                onSaved={handleEdited}
            />
            <InstallmentPlanModal plan={openPlan} onClose={() => setOpenPlan(null)} onChanged={load} />
            <TransferForm
                visible={transferVisible}
                accounts={allAccounts}
                initialFromId={account.id}
                onClose={() => setTransferVisible(false)}
                onSaved={() => {
                    setTransferVisible(false);
                    load();
                }}
            />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { justifyContent: 'center', alignItems: 'center' },
    content: { padding: 16, paddingBottom: 40 },

    card: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardLabel: { fontSize: 14, color: colors.textSecondary, fontWeight: '500' },
    cardAmount: { fontSize: 32, fontWeight: '800', color: colors.text, marginTop: 4, fontVariant: ['tabular-nums'] },
    cardDetail: { fontSize: 12, color: colors.textTertiary, marginTop: 4 },
    breakdown: { marginTop: 12, marginBottom: 4, gap: 6 },
    breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
    breakdownLabel: { flex: 1, fontSize: 13, color: colors.textSecondary },
    breakdownAmount: { fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
    actionButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        minHeight: 44,
        borderRadius: 12,
        backgroundColor: colors.primary + '1A',
    },
    actionText: { color: colors.primary, fontWeight: '700', fontSize: 14 },

    sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 24, marginBottom: 10, marginLeft: 4 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    rowIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    rowInfo: { flex: 1, marginRight: 8 },
    rowTitle: { fontSize: 14, fontWeight: '600', color: colors.text },
    rowMeta: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    rowAmount: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
    emptyText: { color: colors.textTertiary, textAlign: 'center', marginTop: 12 },
});
