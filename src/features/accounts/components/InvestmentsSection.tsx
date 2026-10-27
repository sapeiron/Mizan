import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { InvestmentService } from '../services/InvestmentService';
import { RateService } from '../services/RateService';
import { InvestmentForm } from './InvestmentForm';
import { ASSET_ORDER, INVESTMENT_ASSETS, formatQuantity } from '../investmentAssets';
import { Account, Holding, InvestmentAsset, InvestmentSide, Rate } from '../../transactions/types';
import { formatMoney, roundAmount } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';
import { AppAlert } from '../../../components/AppDialog';

interface Props {
    /** All active accounts; TRY ones can fund purchases. */
    accounts: Account[];
    /** Called after a buy/sell, since linked account balances change. */
    onChanged: () => void;
}

const formatPrice = (value: number) =>
    value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatMoney(Math.abs(value), 'TRY')}`;

/** Investments block of the Varlıklar screen: portfolio, holdings, market prices. */
export function InvestmentsSection({ accounts, onChanged }: Props) {
    const { colors } = useTheme();
    const navigation = useNavigation<any>();
    const [holdings, setHoldings] = useState<Holding[]>([]);
    const [rates, setRates] = useState<Partial<Record<InvestmentAsset, Rate>>>({});
    const [refreshing, setRefreshing] = useState(false);
    const [formVisible, setFormVisible] = useState(false);
    const [formAsset, setFormAsset] = useState<InvestmentAsset | undefined>(undefined);
    const [formSide, setFormSide] = useState<InvestmentSide>('BUY');

    const load = async () => {
        try {
            // Show cached prices immediately; refresh (network, may be slow) after
            const [h, cached] = await Promise.all([InvestmentService.getHoldings(), RateService.getCachedRates()]);
            setHoldings(h);
            setRates(cached);
            setRates(await RateService.getRates());
        } catch (error) {
            console.error('Failed to load investments', error);
        }
    };

    useFocusEffect(
        useCallback(() => {
            load();
        }, [])
    );

    const refreshRates = async () => {
        try {
            setRefreshing(true);
            setRates(await RateService.refreshRates());
        } catch (error) {
            AppAlert.alert('Kurlar alınamadı', 'İnternet bağlantınızı kontrol edin. Son bilinen fiyatlar gösteriliyor.', undefined, 'warning');
        } finally {
            setRefreshing(false);
        }
    };

    const openForm = (asset?: InvestmentAsset, side: InvestmentSide = 'BUY') => {
        setFormAsset(asset);
        setFormSide(side);
        setFormVisible(true);
    };

    const styles = createStyles(colors);
    const byAssetOrder = (a: Holding, b: Holding) => ASSET_ORDER.indexOf(a.asset) - ASSET_ORDER.indexOf(b.asset);
    const open = holdings.filter(h => h.quantity > 0).sort(byAssetOrder);
    // Fully sold positions: reachable for their history and realized P/L
    const closed = holdings.filter(h => h.quantity <= 0).sort(byAssetOrder);

    // Portfolio totals use the market "alış" price (what you would get today)
    let value = 0;
    let cost = 0;
    let unpriced = 0;
    for (const h of open) {
        const rate = rates[h.asset];
        if (!rate) {
            unpriced++;
            continue;
        }
        value += h.quantity * rate.buying;
        cost += h.cost;
    }
    const pnl = roundAmount(value - cost, 'TRY');
    const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;

    const fetchedTimes = Object.values(rates).map(r => Date.parse(r!.fetched_at));
    const lastFetched = fetchedTimes.length ? new Date(Math.max(...fetchedTimes)) : null;
    const usingFallback = Object.values(rates).some(r => r!.source !== 'truncgil');
    const tradableAccounts = accounts.filter(a => a.currency_code === 'TRY');

    return (
        <>
            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Yatırımlar</Text>
                <TouchableOpacity style={styles.headerButton} onPress={() => openForm()} accessibilityLabel="Yatırım al veya sat">
                    <Ionicons name="add" size={16} color={colors.primary} />
                    <Text style={styles.headerButtonText}>Al / Sat</Text>
                </TouchableOpacity>
            </View>

            {open.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Ionicons name="trending-up" size={36} color={colors.textTertiary} />
                    <Text style={styles.emptyText}>Henüz yatırım yok.</Text>
                    <Text style={styles.emptyHint}>Altın, gümüş veya döviz alımınızı "Al / Sat" ile ekleyin.</Text>
                </View>
            ) : (
                <View style={styles.card}>
                    <Text style={styles.cardLabel}>Portföy değeri</Text>
                    <Text style={styles.cardAmount} numberOfLines={1} adjustsFontSizeToFit>
                        {formatMoney(roundAmount(value, 'TRY'), 'TRY')}
                    </Text>
                    <Text style={styles.cardDetail}>
                        Maliyet {formatMoney(roundAmount(cost, 'TRY'), 'TRY')} ·{' '}
                        <Text style={{ color: pnl >= 0 ? colors.income : colors.expense, fontWeight: '700' }}>
                            {signed(pnl)} ({pnlPct >= 0 ? '+' : '−'}%{Math.abs(pnlPct).toFixed(1)})
                        </Text>
                    </Text>
                    {unpriced > 0 && (
                        <Text style={styles.cardDetail}>{unpriced} varlığın güncel fiyatı yok, toplama dahil edilmedi.</Text>
                    )}

                    {open.map(h => {
                        const meta = INVESTMENT_ASSETS[h.asset];
                        const rate = rates[h.asset];
                        const current = rate ? h.quantity * rate.buying : null;
                        const rowPnl = current !== null ? roundAmount(current - h.cost, 'TRY') : null;
                        const tint = meta.group === 'Döviz' ? colors.income : colors.gold;
                        return (
                            <TouchableOpacity
                                key={h.asset}
                                style={styles.holdingRow}
                                onPress={() => navigation.navigate('InvestmentDetail', { asset: h.asset })}
                                accessibilityHint="Ayrıntı ve işlem geçmişi"
                            >
                                <View style={[styles.holdingIcon, { backgroundColor: tint + '26' }]}>
                                    <Ionicons name={meta.icon} size={18} color={tint} />
                                </View>
                                <View style={styles.holdingInfo}>
                                    <Text style={styles.holdingName}>{meta.label}</Text>
                                    <Text style={styles.holdingMeta}>
                                        {formatQuantity(h.quantity, h.asset)} · ort. {formatMoney(roundAmount(h.averageCost, 'TRY'), 'TRY')}
                                    </Text>
                                </View>
                                <View style={styles.holdingRight}>
                                    <Text style={styles.holdingValue}>
                                        {current !== null ? formatMoney(roundAmount(current, 'TRY'), 'TRY') : 'fiyat yok'}
                                    </Text>
                                    {rowPnl !== null && (
                                        <Text style={[styles.holdingPnl, { color: rowPnl >= 0 ? colors.income : colors.expense }]}>
                                            {signed(rowPnl)}
                                        </Text>
                                    )}
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            )}

            {closed.length > 0 && (
                <View style={styles.closedList}>
                    {closed.map(h => {
                        const realized = roundAmount(h.realized, 'TRY');
                        return (
                            <TouchableOpacity
                                key={h.asset}
                                style={styles.closedRow}
                                onPress={() => navigation.navigate('InvestmentDetail', { asset: h.asset })}
                            >
                                <Text style={styles.closedText}>{INVESTMENT_ASSETS[h.asset].label} · tamamı satıldı</Text>
                                <Text style={[styles.closedText, { color: realized >= 0 ? colors.income : colors.expense }]}>
                                    {signed(realized)}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            )}

            {/* Market prices */}
            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Güncel fiyatlar</Text>
                <TouchableOpacity
                    style={styles.headerButton}
                    onPress={refreshRates}
                    disabled={refreshing}
                    accessibilityLabel="Fiyatları yenile"
                >
                    {refreshing ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                        <Ionicons name="refresh" size={16} color={colors.primary} />
                    )}
                    <Text style={styles.headerButtonText}>Yenile</Text>
                </TouchableOpacity>
            </View>
            <View style={styles.card}>
                <View style={styles.rateHeaderRow}>
                    <Text style={[styles.rateHeader, styles.rateName]}> </Text>
                    <Text style={styles.rateHeader}>Alış</Text>
                    <Text style={styles.rateHeader}>Satış</Text>
                </View>
                {ASSET_ORDER.map(asset => {
                    const rate = rates[asset];
                    return (
                        <View key={asset} style={styles.rateRow}>
                            <Text style={[styles.rateCell, styles.rateName]} numberOfLines={1}>
                                {INVESTMENT_ASSETS[asset].label}
                            </Text>
                            <Text style={styles.rateCell}>{rate ? formatPrice(rate.buying) : '—'}</Text>
                            <Text style={styles.rateCell}>{rate ? formatPrice(rate.selling) : '—'}</Text>
                        </View>
                    );
                })}
                <Text style={styles.rateFooter}>
                    {lastFetched
                        ? `Son güncelleme ${lastFetched.toLocaleDateString('tr-TR')} ${lastFetched.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
                        : 'Henüz fiyat alınmadı; Yenile\'ye dokunun.'}
                    {usingFallback ? ' · yedek kaynak (yaklaşık)' : ''}
                </Text>
            </View>

            <InvestmentForm
                visible={formVisible}
                rates={rates}
                holdings={holdings}
                accounts={tradableAccounts}
                initialAsset={formAsset}
                initialSide={formSide}
                onClose={() => setFormVisible(false)}
                onSaved={() => {
                    setFormVisible(false);
                    load();
                    onChanged();
                }}
            />
        </>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 },
    sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginLeft: 4 },
    headerButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 18,
        backgroundColor: colors.primary + '1A',
    },
    headerButtonText: { color: colors.primary, fontWeight: '700', fontSize: 13 },

    card: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.border,
    },
    cardLabel: { fontSize: 14, color: colors.textSecondary, fontWeight: '500' },
    cardAmount: { fontSize: 28, fontWeight: '800', color: colors.text, marginTop: 4, fontVariant: ['tabular-nums'] },
    cardDetail: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },

    holdingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    holdingIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    holdingInfo: { flex: 1, marginRight: 8 },
    holdingName: { fontSize: 15, fontWeight: '700', color: colors.text },
    holdingMeta: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    holdingRight: { alignItems: 'flex-end' },
    holdingValue: { fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    holdingPnl: { fontSize: 12, fontWeight: '600', marginTop: 2, fontVariant: ['tabular-nums'] },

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

    closedList: { marginTop: 8 },
    closedRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        minHeight: 44,
        paddingHorizontal: 12,
    },
    closedText: { fontSize: 13, color: colors.textSecondary, fontVariant: ['tabular-nums'] },

    rateHeaderRow: { flexDirection: 'row', paddingBottom: 6 },
    rateHeader: { flex: 1, textAlign: 'right', fontSize: 12, color: colors.textTertiary, fontWeight: '600' },
    rateRow: { flexDirection: 'row', paddingVertical: 6 },
    rateCell: { flex: 1, textAlign: 'right', fontSize: 14, color: colors.text, fontVariant: ['tabular-nums'] },
    rateName: { flex: 1.4, textAlign: 'left', fontWeight: '600' },
    rateFooter: { fontSize: 11, color: colors.textTertiary, marginTop: 8 },
});
