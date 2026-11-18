import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { InstallmentService } from '../services/InstallmentService';
import { AccountService } from '../../accounts/services/AccountService';
import { Account } from '../types';
import { formatMoney, parseLocalDate, toLocalDateString } from '../../../core/utils/format';
import { useTheme } from '../../../core/theme/ThemeContext';
import { ThemeColors } from '../../../core/theme/colors';
import { AppAlert } from '../../../components/AppDialog';
import { AccountPicker } from '../../../components/AccountPicker';

interface DueCard {
    account_id: string;
    account_name: string;
    currency_code: string;
    total: number;
    count: number;
}

interface Props {
    visible: boolean;
    /** Pays everything due on or before this date (YYYY-MM-DD). */
    upTo: string;
    onClose: () => void;
    onPaid: () => void;
}

/** "Ekstreyi Öde": pays every single purchase and installment of a card due by `upTo` at once. */
export function CardPaymentModal({ visible, upTo, onClose, onPaid }: Props) {
    const { colors } = useTheme();
    const [cards, setCards] = useState<DueCard[]>([]);
    const [cardId, setCardId] = useState<string | null>(null);
    const [sources, setSources] = useState<Account[]>([]);
    const [sourceId, setSourceId] = useState<string | null>(null);
    const [paying, setPaying] = useState(false);

    useEffect(() => {
        if (!visible) return;
        setSourceId(null);
        Promise.all([InstallmentService.getDueByCard(upTo), AccountService.getAccounts()])
            .then(([due, accounts]) => {
                setCards(due);
                setCardId(due[0]?.account_id ?? null);
                setSources(accounts.filter(a => a.type !== 'CREDIT_CARD'));
            })
            .catch(error => console.error('Failed to load card dues', error));
    }, [visible, upTo]);

    const card = cards.find(c => c.account_id === cardId) ?? null;
    const cardSources = card ? sources.filter(a => a.currency_code === card.currency_code) : [];

    const handlePay = async () => {
        if (!card) return;
        try {
            setPaying(true);
            await InstallmentService.payDue(card.account_id, upTo, sourceId, toLocalDateString(new Date()));
            onPaid();
        } catch (error: any) {
            AppAlert.alert('Ödenemedi', error?.message || 'Kart borcu ödenirken bir hata oluştu.', undefined, 'error');
        } finally {
            setPaying(false);
        }
    };

    const styles = createStyles(colors);

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={styles.content}>
                    <View style={styles.header}>
                        <Text style={styles.title}>Ekstreyi Öde</Text>
                        <Pressable onPress={onClose} style={styles.closeButton} accessibilityLabel="Kapat" hitSlop={4}>
                            <Ionicons name="close" size={22} color={colors.text} />
                        </Pressable>
                    </View>
                    <Text style={styles.subtitle}>
                        {parseLocalDate(upTo).toLocaleDateString('tr-TR')} tarihine kadar ödenecek tek çekim harcamalar ve taksitler
                    </Text>

                    {cards.length === 0 ? (
                        <Text style={styles.empty}>Bu tarihe kadar ödenecek kart borcu yok.</Text>
                    ) : (
                        <ScrollView style={styles.list}>
                            {cards.map(c => {
                                const selected = c.account_id === cardId;
                                return (
                                    <Pressable
                                        key={c.account_id}
                                        onPress={() => {
                                            setCardId(c.account_id);
                                            setSourceId(null);
                                        }}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected }}
                                        style={[styles.cardRow, selected && { borderColor: colors.primary, backgroundColor: colors.primary + '14' }]}
                                    >
                                        <Ionicons
                                            name={selected ? 'radio-button-on' : 'radio-button-off'}
                                            size={20}
                                            color={selected ? colors.primary : colors.textTertiary}
                                        />
                                        <View style={styles.cardText}>
                                            <Text style={styles.cardName}>{c.account_name}</Text>
                                            <Text style={styles.cardMeta}>{c.count} ödeme</Text>
                                        </View>
                                        <Text style={styles.cardAmount}>{formatMoney(c.total, c.currency_code)}</Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                    )}

                    {card && cardSources.length > 0 && (
                        <>
                            <Text style={styles.label}>Hangi hesaptan?</Text>
                            <AccountPicker
                                accounts={cardSources}
                                value={sourceId}
                                noneLabel="Hesapsız"
                                onChange={account => setSourceId(account?.id ?? null)}
                            />
                        </>
                    )}

                    {card && (
                        <>
                            <Text style={styles.hint}>
                                Her harcama ve taksit bugünün tarihiyle gider olur, kart borcundan düşer. Bu tutarı ayrıca bankadan karta transfer etmeyin.
                            </Text>
                            <Pressable style={styles.payButton} onPress={handlePay} disabled={paying}>
                                {paying ? (
                                    <ActivityIndicator color={colors.onPrimary} />
                                ) : (
                                    <Text style={styles.payText}>Öde · {formatMoney(card.total, card.currency_code)}</Text>
                                )}
                            </Pressable>
                        </>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: 20 },
    content: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border, maxHeight: '85%' },
    header: { flexDirection: 'row', alignItems: 'center' },
    title: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.text },
    closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
    subtitle: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },
    empty: { fontSize: 14, color: colors.textTertiary, fontStyle: 'italic', paddingVertical: 8 },
    list: { flexGrow: 0 },
    cardRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 56,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: colors.border,
        marginBottom: 8,
    },
    cardText: { flex: 1 },
    cardName: { fontSize: 15, fontWeight: '600', color: colors.text },
    cardMeta: { fontSize: 12, color: colors.textTertiary, marginTop: 2 },
    cardAmount: { fontSize: 15, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    label: { fontSize: 14, marginTop: 8, marginBottom: 6, color: colors.textSecondary },
    hint: { fontSize: 12, color: colors.textTertiary, marginTop: 10, lineHeight: 17 },
    payButton: {
        minHeight: 50,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        marginTop: 14,
    },
    payText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
});
