import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { InvestmentService } from '../features/accounts/services/InvestmentService';
import { RateService } from '../features/accounts/services/RateService';
import { AccountService } from '../features/accounts/services/AccountService';
import { InvestmentForm } from '../features/accounts/components/InvestmentForm';
import { INVESTMENT_ASSETS, formatQuantity } from '../features/accounts/investmentAssets';
import { Account, Holding, InvestmentAsset, InvestmentSide, InvestmentTransaction, Rate } from '../features/transactions/types';
import { AppAlert } from '../components/AppDialog';
import { formatMoney, roundAmount } from '../core/utils/format';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors, readableTextOn } from '../core/theme/colors';

const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatMoney(Math.abs(value), 'TRY')}`;

export default function InvestmentDetailScreen() {
    const { colors } = useTheme();
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const asset: InvestmentAsset = route.params.asset;
    const meta = INVESTMENT_ASSETS[asset];

    const [holdings, setHoldings] = useState<Holding[]>([]);
    const [rates, setRates] = useState<Partial<Record<InvestmentAsset, Rate>>>({});
    const [transactions, setTransactions] = useState<InvestmentTransaction[]>([]);
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [formVisible, setFormVisible] = useState(false);
    const [formSide, setFormSide] = useState<InvestmentSide>('BUY');

    const load = async () => {
        try {
            const [h, r, txs, accs] = await Promise.all([
                InvestmentService.getHoldings(),
                RateService.getCachedRates(),
                InvestmentService.getTransactions(asset),
                AccountService.getAccounts(),
            ]);
            setHoldings(h);
            setRates(r);
            setTransactions(txs);
            setAccounts(accs);
        } catch (error) {
            console.error('Failed to load investment', error);
        }
    };

    useFocusEffect(
        useCallback(() => {
            navigation.setOptions({ title: meta.label });
            load();
        }, [asset])
    );

    const handleDelete = (t: InvestmentTransaction) => {
        AppAlert.alert(
            t.side === 'BUY' ? 'Alımı sil' : 'Satışı sil',
            `${formatQuantity(t.quantity, asset)} × ${formatMoney(t.unit_price, 'TRY')} kaydı silinecek.` +
                (t.account_id ? ' Bağlı hesabın bakiyesi de eski haline döner.' : ''),
            [
                { text: 'İptal', style: 'cancel' },
                {
                    text: 'Sil',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await InvestmentService.deleteTransaction(t.id);
                            load();
                        } catch (error: any) {
                            AppAlert.alert('Silinemedi', error?.message || 'Kayıt silinemedi.', undefined, 'error');
                        }
                    },
                },
            ],
            'warning'
        );
    };

    const openForm = (side: InvestmentSide) => {
        setFormSide(side);
        setFormVisible(true);
    };

    const styles = createStyles(colors);
    const holding = holdings.find(h => h.asset === asset);
    const rate = rates[asset];
    const quantity = holding?.quantity ?? 0;
    const value = rate ? quantity * rate.buying : null;
    const unrealized = value !== null && holding ? roundAmount(value - holding.cost, 'TRY') : null;
    const realized = holding ? roundAmount(holding.realized, 'TRY') : 0;
    const accountNames = new Map(accounts.map(a => [a.id, a.name]));
    const tint = meta.group === 'Döviz' ? colors.income : colors.gold;

    const renderTransaction = ({ item }: { item: InvestmentTransaction }) => {
        const isBuy = item.side === 'BUY';
        const accountName = item.account_id ? accountNames.get(item.account_id) : null;
        return (
            <TouchableOpacity style={styles.row} onPress={() => handleDelete(item)} accessibilityHint="Silmek için dokunun">
                <View style={[styles.rowIcon, { backgroundColor: (isBuy ? colors.primary : colors.owe) + '26' }]}>
                    <Ionicons name={isBuy ? 'arrow-down' : 'arrow-up'} size={18} color={isBuy ? colors.primary : colors.owe} />
                </View>
                <View style={styles.rowInfo}>
                    <Text style={styles.rowTitle}>
                        {isBuy ? 'Alım' : 'Satım'} · {formatQuantity(item.quantity, asset)}
                    </Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>
                        {new Date(item.date).toLocaleDateString('tr-TR')} · birim {formatMoney(item.unit_price, 'TRY')}
                        {accountName ? ` · ${accountName}` : ''}
                        {item.note ? ` · ${item.note}` : ''}
                    </Text>
                </View>
                <Text style={styles.rowAmount}>{formatMoney(roundAmount(item.quantity * item.unit_price, 'TRY'), 'TRY')}</Text>
            </TouchableOpacity>
        );
    };

    return (
        <View style={styles.container}>
            <FlatList
                data={transactions}
                keyExtractor={item => item.id}
                renderItem={renderTransaction}
                contentContainerStyle={styles.content}
                ListHeaderComponent={
                    <>
                        <View style={styles.card}>
                            <View style={styles.titleRow}>
                                <View style={[styles.assetIcon, { backgroundColor: tint + '26' }]}>
                                    <Ionicons name={meta.icon} size={20} color={tint} />
                                </View>
                                <View>
                                    <Text style={styles.cardLabel}>Elinizdeki</Text>
                                    <Text style={styles.quantity}>{formatQuantity(quantity, asset)}</Text>
                                </View>
                            </View>

                            <View style={styles.statGrid}>
                                <View style={styles.stat}>
                                    <Text style={styles.statLabel}>Güncel değer</Text>
                                    <Text style={styles.statValue}>{value !== null ? formatMoney(roundAmount(value, 'TRY'), 'TRY') : '—'}</Text>
                                </View>
                                <View style={styles.stat}>
                                    <Text style={styles.statLabel}>Maliyet</Text>
                                    <Text style={styles.statValue}>{formatMoney(roundAmount(holding?.cost ?? 0, 'TRY'), 'TRY')}</Text>
                                </View>
                                <View style={styles.stat}>
                                    <Text style={styles.statLabel}>Ortalama maliyet</Text>
                                    <Text style={styles.statValue}>{formatMoney(roundAmount(holding?.averageCost ?? 0, 'TRY'), 'TRY')}</Text>
                                </View>
                                <View style={styles.stat}>
                                    <Text style={styles.statLabel}>Kâr / zarar</Text>
                                    <Text style={[styles.statValue, unrealized !== null && { color: unrealized >= 0 ? colors.income : colors.expense }]}>
                                        {unrealized !== null ? signed(unrealized) : '—'}
                                    </Text>
                                </View>
                            </View>

                            {realized !== 0 && (
                                <Text style={styles.cardDetail}>
                                    Satışlardan gerçekleşen:{' '}
                                    <Text style={{ color: realized >= 0 ? colors.income : colors.expense, fontWeight: '700' }}>
                                        {signed(realized)}
                                    </Text>
                                </Text>
                            )}
                            {rate && (
                                <Text style={styles.cardDetail}>
                                    Piyasa: alış {formatMoney(rate.buying, 'TRY')} · satış {formatMoney(rate.selling, 'TRY')}
                                </Text>
                            )}

                            <View style={styles.actions}>
                                <TouchableOpacity style={[styles.actionButton, { backgroundColor: colors.primary }]} onPress={() => openForm('BUY')}>
                                    <Text style={[styles.actionText, { color: readableTextOn(colors.primary) }]}>Al</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.actionButton, { backgroundColor: colors.owe }, quantity <= 0 && styles.disabled]}
                                    onPress={() => openForm('SELL')}
                                    disabled={quantity <= 0}
                                >
                                    <Text style={[styles.actionText, { color: readableTextOn(colors.owe) }]}>Sat</Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <Text style={styles.sectionTitle}>İşlem geçmişi</Text>
                    </>
                }
                ListEmptyComponent={<Text style={styles.emptyText}>Bu varlık için işlem yok.</Text>}
            />

            <InvestmentForm
                visible={formVisible}
                rates={rates}
                holdings={holdings}
                accounts={accounts.filter(a => a.currency_code === 'TRY')}
                initialAsset={asset}
                initialSide={formSide}
                onClose={() => setFormVisible(false)}
                onSaved={() => {
                    setFormVisible(false);
                    load();
                }}
            />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 40 },
    card: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    assetIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    cardLabel: { fontSize: 13, color: colors.textSecondary },
    quantity: { fontSize: 26, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
    statGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, marginHorizontal: -6 },
    stat: { width: '50%', paddingHorizontal: 6, paddingVertical: 8 },
    statLabel: { fontSize: 12, color: colors.textTertiary },
    statValue: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
    cardDetail: { fontSize: 12, color: colors.textSecondary, marginTop: 6 },
    actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
    actionButton: { flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    actionText: { fontSize: 16, fontWeight: '700' },
    disabled: { opacity: 0.4 },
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
    rowAmount: { fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    emptyText: { color: colors.textTertiary, textAlign: 'center', marginTop: 12 },
});
