import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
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
import { formatMoney, roundAmount } from '../core/utils/format';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';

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

    const handleMovementPress = (movement: AccountMovement) => {
        if (movement.kind === 'INVESTMENT') {
            navigation.navigate('InvestmentDetail', { asset: movement.asset });
            return;
        }
        if (movement.kind === 'TX') {
            AppAlert.alert(
                movement.category_name ?? 'İşlem',
                'Gelir ve gider kayıtlarını İşlemler sekmesinden düzenleyebilir veya silebilirsiniz.',
                undefined,
                'info'
            );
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
                : (item.category_icon ?? 'pricetag');
        const title = assetMeta
            ? `${assetMeta.label} ${item.side === 'BUY' ? 'alımı' : 'satışı'}`
            : isTransfer
                ? `${item.direction === 'IN' ? 'Gelen' : 'Giden'} transfer · ${item.other_account_name ?? 'Diğer hesap'}`
                : item.category_name ?? 'İşlem';

        return (
            <TouchableOpacity style={styles.row} onPress={() => handleMovementPress(item)}>
                <View style={[styles.rowIcon, { backgroundColor: tint + '26' }]}>
                    <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={18} color={tint} />
                </View>
                <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>
                        {new Date(item.date).toLocaleDateString('tr-TR')}
                        {item.note ? ` · ${item.note}` : ''}
                    </Text>
                </View>
                <Text style={[styles.rowAmount, { color: positive ? colors.income : colors.expense }]}>
                    {positive ? '+' : '−'}{formatMoney(Math.abs(item.signed_amount), account.currency_code)}
                </Text>
            </TouchableOpacity>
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
                            <Text style={styles.cardLabel}>{isCard ? 'Kart borcu' : 'Bakiye'}</Text>
                            <Text style={styles.cardAmount} numberOfLines={1} adjustsFontSizeToFit>
                                {formatMoney(isCard ? debt : account.balance, account.currency_code)}
                            </Text>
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
                                    <TouchableOpacity style={styles.actionButton} onPress={() => setTransferVisible(true)}>
                                        <Ionicons name="swap-horizontal" size={18} color={colors.primary} />
                                        <Text style={styles.actionText}>Transfer</Text>
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity style={styles.actionButton} onPress={() => setEditVisible(true)}>
                                    <Ionicons name="create-outline" size={18} color={colors.primary} />
                                    <Text style={styles.actionText}>Düzenle</Text>
                                </TouchableOpacity>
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
