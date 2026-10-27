import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { AccountService } from '../features/accounts/services/AccountService';
import { AccountForm } from '../features/accounts/components/AccountForm';
import { TransferForm } from '../features/accounts/components/TransferForm';
import { Account, AccountType } from '../features/transactions/types';
import { formatMoney, roundAmount } from '../core/utils/format';
import { useTheme } from '../core/theme/ThemeContext';
import { ThemeColors } from '../core/theme/colors';

const TYPE_META: Record<AccountType, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
    BANK: { label: 'Banka', icon: 'business' },
    CASH: { label: 'Nakit', icon: 'cash' },
    CREDIT_CARD: { label: 'Kredi kartı', icon: 'card' },
};

interface CurrencyTotal {
    currency: string;
    assets: number; // positive balances
    cardDebt: number; // credit card debt, as a positive number
}

/** Per-currency totals; currencies are not converted (no rates yet). */
const totalsByCurrency = (accounts: Account[]): CurrencyTotal[] => {
    const map = new Map<string, CurrencyTotal>();
    for (const a of accounts) {
        const t = map.get(a.currency_code) ?? { currency: a.currency_code, assets: 0, cardDebt: 0 };
        if (a.type === 'CREDIT_CARD') {
            t.cardDebt += Math.max(0, -a.balance);
        } else {
            t.assets += a.balance;
        }
        map.set(a.currency_code, t);
    }
    // TRY first
    return Array.from(map.values()).sort((x, y) => (x.currency === 'TRY' ? -1 : y.currency === 'TRY' ? 1 : 0));
};

export default function AssetsScreen() {
    const { colors } = useTheme();
    const navigation = useNavigation<any>();
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [loading, setLoading] = useState(true);
    const [formVisible, setFormVisible] = useState(false);
    const [editing, setEditing] = useState<Account | null>(null);
    const [transferVisible, setTransferVisible] = useState(false);

    const loadAccounts = async () => {
        try {
            setLoading(true);
            setAccounts(await AccountService.getAccounts());
        } catch (error) {
            console.error('Failed to load accounts', error);
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadAccounts();
        }, [])
    );

    const openNew = () => {
        setEditing(null);
        setFormVisible(true);
    };

    const openEdit = (account: Account) => {
        setEditing(account);
        setFormVisible(true);
    };

    const handleSaved = () => {
        setFormVisible(false);
        setEditing(null);
        loadAccounts();
    };

    const styles = createStyles(colors);
    const totals = totalsByCurrency(accounts);

    const renderAccount = (account: Account) => {
        const meta = TYPE_META[account.type];
        const isCard = account.type === 'CREDIT_CARD';
        const debt = Math.max(0, -account.balance);
        const tint = isCard ? colors.owe : account.type === 'CASH' ? colors.income : colors.primary;

        const details: string[] = [];
        if (isCard && account.credit_limit) {
            const available = roundAmount(account.credit_limit - debt, account.currency_code);
            details.push(`Limit ${formatMoney(account.credit_limit, account.currency_code)} · Kullanılabilir ${formatMoney(available, account.currency_code)}`);
        }
        if (isCard && (account.statement_day || account.due_day)) {
            details.push(
                [account.statement_day && `Kesim ${account.statement_day}`, account.due_day && `Son ödeme ${account.due_day}`]
                    .filter(Boolean)
                    .join(' · ')
            );
        }

        return (
            <TouchableOpacity
                key={account.id}
                style={styles.accountCard}
                onPress={() => navigation.navigate('AccountDetail', { accountId: account.id })}
                onLongPress={() => openEdit(account)}
                accessibilityHint="Hareketleri görmek için dokunun, düzenlemek için basılı tutun"
            >
                <View style={[styles.accountIcon, { backgroundColor: tint + '26' }]}>
                    <Ionicons name={meta.icon} size={20} color={tint} />
                </View>
                <View style={styles.accountInfo}>
                    <Text style={styles.accountName} numberOfLines={1}>{account.name}</Text>
                    <Text style={styles.accountMeta}>{meta.label} · {account.currency_code}</Text>
                    {details.map(line => (
                        <Text key={line} style={styles.accountDetail} numberOfLines={1}>{line}</Text>
                    ))}
                </View>
                <View style={styles.accountRight}>
                    {isCard ? (
                        <>
                            <Text style={[styles.accountBalance, { color: debt > 0 ? colors.owe : colors.text }]}>
                                {formatMoney(debt, account.currency_code)}
                            </Text>
                            <Text style={styles.accountBalanceLabel}>borç</Text>
                        </>
                    ) : (
                        <Text style={[styles.accountBalance, account.balance < 0 && { color: colors.expense }]}>
                            {formatMoney(account.balance, account.currency_code)}
                        </Text>
                    )}
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <View style={styles.container}>
            {loading && accounts.length === 0 ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.content}>
                    {/* Totals per currency */}
                    {totals.length > 0 && (
                        <View style={styles.summaryCard}>
                            {totals.map((t, index) => (
                                <View key={t.currency} style={index > 0 && styles.summarySpaced}>
                                    <Text style={styles.summaryLabel}>
                                        {index === 0 ? 'Hesaplardaki net' : `${t.currency} hesapları`}
                                    </Text>
                                    <Text
                                        style={index === 0 ? styles.summaryAmount : styles.summaryAmountSmall}
                                        numberOfLines={1}
                                        adjustsFontSizeToFit
                                    >
                                        {formatMoney(roundAmount(t.assets - t.cardDebt, t.currency), t.currency)}
                                    </Text>
                                    {t.cardDebt > 0 && (
                                        <Text style={styles.summaryDetail}>
                                            Varlık {formatMoney(roundAmount(t.assets, t.currency), t.currency)} · Kart borcu {formatMoney(roundAmount(t.cardDebt, t.currency), t.currency)}
                                        </Text>
                                    )}
                                </View>
                            ))}
                        </View>
                    )}

                    {/* Accounts */}
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, styles.sectionTitleInline]}>Hesaplar</Text>
                        {accounts.length >= 2 && (
                            <TouchableOpacity
                                style={styles.transferButton}
                                onPress={() => setTransferVisible(true)}
                                accessibilityLabel="Hesaplar arası transfer"
                            >
                                <Ionicons name="swap-horizontal" size={16} color={colors.primary} />
                                <Text style={styles.transferText}>Transfer</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                    {accounts.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <Ionicons name="wallet-outline" size={36} color={colors.textTertiary} />
                            <Text style={styles.emptyText}>Henüz hesap yok.</Text>
                            <Text style={styles.emptyHint}>Banka hesabı, nakit veya kredi kartı eklemek için + butonuna dokunun.</Text>
                        </View>
                    ) : (
                        accounts.map(renderAccount)
                    )}

                    {/* Investments (Faz 5) */}
                    <Text style={styles.sectionTitle}>Yatırımlar</Text>
                    <View style={styles.emptyCard}>
                        <Ionicons name="trending-up" size={36} color={colors.textTertiary} />
                        <Text style={styles.emptyText}>Altın, gümüş ve döviz yatırımları yakında burada.</Text>
                    </View>
                </ScrollView>
            )}

            {/* FAB Add Button */}
            <TouchableOpacity style={styles.fab} onPress={openNew} accessibilityLabel="Yeni hesap ekle">
                <Ionicons name="add" size={30} color={colors.onPrimary} />
            </TouchableOpacity>

            <AccountForm
                visible={formVisible}
                editing={editing}
                onClose={() => {
                    setFormVisible(false);
                    setEditing(null);
                }}
                onSaved={handleSaved}
            />
            <TransferForm
                visible={transferVisible}
                accounts={accounts}
                onClose={() => setTransferVisible(false)}
                onSaved={() => {
                    setTransferVisible(false);
                    loadAccounts();
                }}
            />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    content: { padding: 16, paddingBottom: 96 },

    summaryCard: {
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 8,
    },
    summarySpaced: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.border },
    summaryLabel: { fontSize: 14, color: colors.textSecondary, fontWeight: '500' },
    summaryAmount: { fontSize: 32, fontWeight: '800', color: colors.text, marginTop: 4, fontVariant: ['tabular-nums'] },
    summaryAmountSmall: { fontSize: 20, fontWeight: '700', color: colors.text, marginTop: 2, fontVariant: ['tabular-nums'] },
    summaryDetail: { fontSize: 12, color: colors.textTertiary, marginTop: 4 },

    sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 20, marginBottom: 10, marginLeft: 4 },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 },
    sectionTitleInline: { marginTop: 0, marginBottom: 0 },
    transferButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 18,
        backgroundColor: colors.primary + '1A',
    },
    transferText: { color: colors.primary, fontWeight: '700', fontSize: 13 },

    accountCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 14,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    accountIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    accountInfo: { flex: 1, marginRight: 8 },
    accountName: { fontSize: 16, fontWeight: '700', color: colors.text },
    accountMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    accountDetail: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    accountRight: { alignItems: 'flex-end' },
    accountBalance: { fontSize: 16, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    accountBalanceLabel: { fontSize: 11, color: colors.textTertiary, marginTop: 2 },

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
